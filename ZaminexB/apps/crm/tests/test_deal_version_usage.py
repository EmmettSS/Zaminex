from copy import deepcopy
from django.test import TestCase, TransactionTestCase
from django.core.exceptions import ValidationError
from django.db import connection, transaction, close_old_connections
from rest_framework.test import APIRequestFactory, force_authenticate
from apps.accounts.models import User
from apps.basics.models import Attribute, DealType, DealTypeVersion, DealPartyRole
from apps.basics.terms import build_terms_schema
from apps.basics.tests.test_central_terms import behavior_for_test
from apps.crm.models import Contact, Inquiry, InquiryPreference, ContractVersionConfiguration
from apps.crm.views import DealTypeVersionViewSet
from apps.crm.services.contract_layout import default_layout


class VersionFixture:
    def setUp(self):
        self.user = User.objects.create(username='usage_admin', is_superuser=True, is_staff=True)
        self.kind = DealType.objects.create(name='usage_test', display_name='آزمایشی مصرف')
        self.field = Attribute.objects.create(entity='deal_term', name='usage_note', display_name='آزمایشی', data_type='text')
        self.version = DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=behavior_for_test(),
            status='PUBLISHED', terms_schema=build_terms_schema([{'definition_id':self.field.pk}]))
        self.inquiry = Inquiry.objects.create(contact=Contact.objects.create(full_name='آزمایشی'))

    def payload(self, **changes):
        return dict(expected_updated_at=self.version.updated_at.isoformat(), create_new_version=False,
                    fields=[{'definition_id':self.field.pk, 'label':'عنوان نسخه'}], **changes)

    def request_save(self, payload=None, user=None):
        request = APIRequestFactory().post('/', payload or self.payload(), format='json')
        force_authenticate(request, user or self.user)
        return DealTypeVersionViewSet.as_view({'post':'save_form'})(request, pk=self.version.pk)

    def used(self):
        return InquiryPreference.objects.create(inquiry=self.inquiry, deal_type=self.kind, deal_type_version=self.version)


class VersionUsageTests(VersionFixture, TestCase):
    def test_unused_published_saves_same_identity_and_label_override(self):
        response = self.request_save()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['id'], self.version.pk)
        self.assertEqual(response.data['version_number'], 1)
        self.assertEqual(response.data['status'], 'PUBLISHED')
        self.assertEqual(response.data['terms_schema']['fields'][0]['label'], 'عنوان نسخه')
        self.field.refresh_from_db()
        self.assertEqual(self.field.display_name, 'آزمایشی')

    def test_model_allows_unused_schema_edit(self):
        self.version.terms_schema['fields'][0]['label'] = 'تازه'
        self.version.save()
        self.version.refresh_from_db()
        self.assertEqual(self.version.terms_schema['fields'][0]['label'], 'تازه')

    def test_used_and_removed_reference_stays_locked(self):
        preference = self.used()
        preference.delete()
        response = self.request_save()
        self.assertEqual(response.status_code, 409, response.data)
        self.version.refresh_from_db()
        self.assertTrue(self.version.has_been_used)
        self.version.terms_schema['fields'][0]['label'] = 'غیرمجاز'
        with self.assertRaises(ValidationError):
            self.version.save()

    def test_queryset_reference_latches_and_switch_preserves_old_latch(self):
        preference = InquiryPreference.objects.create(inquiry=self.inquiry, deal_type=self.kind)
        InquiryPreference.objects.filter(pk=preference.pk).update(deal_type_version=self.version)
        InquiryPreference.objects.filter(pk=preference.pk).update(deal_type_version=None)
        self.assertEqual(self.request_save().status_code, 409)

    def test_history_only_reference_latches_both_json_keys(self):
        from apps.listings.models import PropertyFile, PropertyFileVersion
        from apps.properties.models import Property
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=100)
        listing = PropertyFile.objects.create(property=prop, title='آزمایشی', created_by=self.user, status='DRAFT')
        for key in ['deal_type_version_id', 'terms_schema_version']:
            version = DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=self.version.behavior_revision, status='PUBLISHED')
            PropertyFileVersion.objects.bulk_create([PropertyFileVersion(property_file=listing, version_number=10+version.pk, snapshot={key:str(version.pk)})])
            version.refresh_from_db()
            self.assertTrue(version.has_been_used, key)
            PropertyFileVersion.objects.filter(property_file=listing).delete()
            version.refresh_from_db()
            self.assertTrue(version.has_been_used)

    def test_clone_copies_configuration_and_publishes_atomically(self):
        self.used()
        config = ContractVersionConfiguration.objects.create(deal_type_version=self.version,
            layout=default_layout(), general_terms={'title':'آزمایشی','body':'متن آزمایشی'}, revision=7)
        payload = self.payload(); payload['create_new_version'] = True
        response = self.request_save(payload)
        self.assertEqual(response.status_code, 201, response.data)
        clone = DealTypeVersion.objects.get(pk=response.data['id'])
        self.assertEqual(clone.version_number, 2)
        self.assertEqual(clone.status, 'PUBLISHED')
        self.assertEqual(clone.contract_configuration.layout, config.layout)
        self.assertEqual(clone.contract_configuration.general_terms['body'], config.general_terms['body'])
        self.assertEqual(clone.behavior_snapshot, self.version.behavior_snapshot)
        self.version.refresh_from_db()
        self.assertEqual(self.version.terms_schema['fields'][0]['label'], 'آزمایشی')

    def test_new_inline_definition_rolls_back_when_later_selection_invalid(self):
        payload = self.payload(); payload['create_new_version'] = True
        payload['fields'] = [{'new_definition':{'key':'inline_rollback','label':'آزمایشی','type':'text'}}, {'definition_id':999999}]
        response = self.request_save(payload)
        self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(Attribute.objects.filter(name='inline_rollback').exists())
        self.assertEqual(self.kind.versions.count(), 1)

    def test_inline_definition_created_only_with_successful_save(self):
        payload = self.payload(); payload['fields'] = [{'new_definition':{'key':'inline_success','label':'آزمایشی تازه','type':'text'}}]
        response = self.request_save(payload)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['terms_schema']['fields'][0]['definition_id'], Attribute.objects.get(name='inline_success').pk)

    def test_stale_and_repeated_clone_rejected(self):
        payload = self.payload(); payload['create_new_version'] = True
        response = self.request_save(payload)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(self.request_save(payload).status_code, 409)
        self.assertEqual(self.kind.versions.count(), 2)

    def test_permission_and_usage_metadata(self):
        request = APIRequestFactory().get('/')
        force_authenticate(request, self.user)
        self.used()
        response = DealTypeVersionViewSet.as_view({'get':'usage'})(request)
        self.assertEqual(response.status_code, 200)
        row = next(row for row in response.data if row['id'] == self.version.pk)
        self.assertEqual(row['usage_counts']['inquiry_preferences'], 1)
        self.assertTrue(row['has_been_used'])
        self.assertFalse(row['can_edit_in_place'])
        outsider = User.objects.create(username='usage_outsider')
        self.assertEqual(self.request_save(user=outsider).status_code, 403)
        force_authenticate(request, outsider)
        self.assertEqual(DealTypeVersionViewSet.as_view({'get':'usage'})(request).status_code, 403)

    def test_revalidates_inactive_roles_for_unused_published(self):
        DealPartyRole.objects.filter(code=self.version.behavior_snapshot['roles'][0]['code']).update(is_active=False)
        self.assertEqual(self.request_save().status_code, 400)

    def test_archived_keeps_status_draft_publishes(self):
        for status in ['ARCHIVED','DRAFT']:
            version = DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=self.version.behavior_revision, status=status)
            self.version = version
            response = self.request_save()
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual(response.data['status'], 'ARCHIVED' if status == 'ARCHIVED' else 'PUBLISHED')

    def test_all_actual_fk_sources_count(self):
        from apps.listings.models import PropertyFile
        from apps.properties.models import Property
        from apps.crm.models import Introduction, Deal, Contract
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=100)
        listing = PropertyFile.objects.create(property=prop, title='آزمایشی', created_by=self.user, status='DRAFT', deal_type=self.kind, deal_type_version=self.version)
        intro = Introduction.objects.create(inquiry=self.inquiry, property_file=listing)
        deal = Deal.objects.create(introduction=intro, property_file=listing, inquiry=self.inquiry, deal_type_version=self.version)
        Contract.objects.create(deal=deal, deal_type_version=self.version)
        self.used()
        from apps.basics.version_usage import usage_for_version
        counts = usage_for_version(self.version)['usage_counts']
        self.assertEqual(counts, dict(unranged_appraisal_requirements=0, property_files=1, history=1, inquiry_preferences=1, deals=1, contracts=1))

    def test_introduction_snapshot_reference_is_historical_usage(self):
        from apps.listings.models import PropertyFile
        from apps.properties.models import Property
        from apps.crm.models import Introduction
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=100)
        listing = PropertyFile.objects.create(property=prop, title='آزمایشی', created_by=self.user, status='DRAFT')
        Introduction.objects.create(inquiry=self.inquiry, property_file=listing, introduced_terms_snapshot={'deal_type_version_id':self.version.pk})
        self.assertEqual(self.request_save().status_code, 409)

    def test_unused_rejects_financial_mapping_removal_and_unit_override(self):
        from apps.basics.models import DealBehavior, DealBehaviorRevision
        money = Attribute.objects.create(entity='deal_term', name='usage_price', display_name='آزمایشی مبلغ', data_type='integer', unit='تومان')
        policy = deepcopy(self.version.behavior_snapshot); policy['financial_mapping'] = {'sale_price':money.name}
        revision = DealBehaviorRevision.objects.create(behavior=DealBehavior.objects.create(display_name='آزمایشی مالی'), policy=policy, status='PUBLISHED')
        self.version = DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=revision, terms_schema=build_terms_schema([{'definition_id':money.pk}]), status='PUBLISHED')
        self.assertEqual(self.request_save().status_code, 400)
        payload = self.payload(); payload['fields'] = [{'definition_id':money.pk, 'unit':'درصد'}]
        self.assertEqual(self.request_save(payload).status_code, 400)

    def test_conflicts_distinguish_usage_from_stale(self):
        payload = self.payload(); payload['expected_updated_at'] = '2000-01-01T00:00:00Z'
        self.assertEqual(self.request_save(payload).data['code'], 'version_stale')
        self.used()
        self.assertEqual(self.request_save().data['code'], 'version_used')

    def test_consumed_model_noop_does_not_revalidate_retired_role(self):
        self.used()
        DealPartyRole.objects.filter(code=self.version.behavior_snapshot['roles'][0]['code']).update(is_active=False)
        self.version.save()
        self.version.refresh_from_db()
        self.assertTrue(self.version.has_been_used)

    def test_clone_invalid_config_rolls_back_inline_field(self):
        ContractVersionConfiguration.objects.create(deal_type_version=self.version, layout={'invalid': True})
        payload = self.payload(); payload['create_new_version'] = True
        payload['fields'] = [{'new_definition': {'key':'invalid_config_field','label':'آزمایشی','type':'text'}}]
        self.assertEqual(self.request_save(payload).status_code, 400)
        self.assertFalse(Attribute.objects.filter(name='invalid_config_field').exists())
        self.assertEqual(self.kind.versions.count(), 1)

    def test_configuration_change_invalidates_form_edit_token(self):
        from apps.crm.views import ContractTermsTemplateViewSet
        request = APIRequestFactory().post('/', {'version_id':self.version.pk, 'revision':0, 'layout':default_layout(), 'general_terms':{'title':'آزمایشی','body':'تازه'}}, format='json')
        force_authenticate(request, self.user)
        response = ContractTermsTemplateViewSet.as_view({'post':'configuration'})(request)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(self.request_save().status_code, 409)

    def test_direct_save_revalidates_general_terms_configuration(self):
        ContractVersionConfiguration.objects.create(deal_type_version=self.version,
            layout=default_layout(), general_terms={'unexpected':'invalid'})
        payload = self.payload(); payload['fields'] = [{'new_definition':{'key':'invalid_direct_config','label':'آزمایشی','type':'text'}}]
        self.assertEqual(self.request_save(payload).status_code, 400)
        self.assertFalse(Attribute.objects.filter(name='invalid_direct_config').exists())

    def test_edit_old_unused_does_not_become_latest(self):
        newer = DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=self.version.behavior_revision, status='PUBLISHED')
        self.assertEqual(self.request_save().status_code, 200)
        self.assertEqual(self.kind.versions.filter(status='PUBLISHED').order_by('-version_number').first().pk, newer.pk)


class VersionUsageRaceTests(VersionFixture, TransactionTestCase):
    def test_first_use_wins_then_editor_conflicts(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Event
        acquired, release, editing = Event(), Event(), Event()
        payload = self.payload()
        def consume():
            close_old_connections()
            try:
                with transaction.atomic():
                    InquiryPreference.objects.create(inquiry_id=self.inquiry.pk, deal_type_id=self.kind.pk, deal_type_version_id=self.version.pk)
                    acquired.set()
                    if not release.wait(10):
                        raise RuntimeError('Editor never entered')
            finally:
                close_old_connections()
        def edit():
            close_old_connections()
            try:
                editing.set()
                return self.request_save(payload).status_code
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as pool:
            use = pool.submit(consume)
            self.assertTrue(acquired.wait(10))
            save = pool.submit(edit)
            self.assertTrue(editing.wait(10))
            release.set()
            use.result(15)
            self.assertEqual(save.result(15), 409)

    def test_stale_related_version_is_refreshed_before_property_validation(self):
        from apps.listings.models import PropertyFile
        from apps.properties.models import Property
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=100)
        listing = PropertyFile(property=prop, title='آزمایشی', created_by=self.user, status='DRAFT', deal_type=self.kind,
                               deal_type_version=self.version, terms={self.field.name:'old'})
        payload = self.payload(); payload['fields'] = []
        self.assertEqual(self.request_save(payload).status_code, 200)
        with self.assertRaises(ValidationError):
            listing.save()
        self.assertFalse(PropertyFile.objects.filter(property=prop).exists())

    def test_editor_first_consumer_waits_and_rejects_stale_schema(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Event
        from apps.listings.models import PropertyFile
        from apps.properties.models import Property
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=100)
        listing = PropertyFile(property=prop, title='آزمایشی', created_by=self.user, status='DRAFT',
            deal_type=self.kind, deal_type_version=self.version, terms={self.field.name:'stale'})
        edited, release, consuming, consumed = Event(), Event(), Event(), Event()
        payload = self.payload(); payload['fields'] = []
        def edit():
            close_old_connections()
            try:
                with transaction.atomic():
                    response = self.request_save(payload)
                    edited.set()
                    if not release.wait(10):
                        raise RuntimeError('Consumer never entered')
                    return response.status_code
            finally:
                close_old_connections()
        def consume():
            close_old_connections()
            try:
                consuming.set()
                try:
                    listing.save()
                except ValidationError:
                    return 'invalid'
                return 'saved'
            finally:
                consumed.set()
                close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as pool:
            save = pool.submit(edit)
            self.assertTrue(edited.wait(10))
            use = pool.submit(consume)
            self.assertTrue(consuming.wait(10))
            try:
                self.assertFalse(consumed.wait(0.2), 'Consumer crossed an uncommitted schema edit')
            finally:
                release.set()
            self.assertEqual(save.result(15), 200)
            self.assertEqual(use.result(15), 'invalid')
        self.assertFalse(PropertyFile.objects.filter(property=prop).exists())

    def test_meeting_takes_graph_lock_before_deal_row(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Event
        from apps.crm.services.inquiry_workflow import schedule_deal_meeting
        reached, release = Event(), Event()
        def schedule():
            close_old_connections()
            def pause(execute, sql, params, many, context):
                if 'FROM "crm_deal"' in sql and 'FOR UPDATE' in sql:
                    reached.set()
                    if not release.wait(10):
                        raise RuntimeError('Lock check never completed')
                return execute(sql, params, many, context)
            try:
                with connection.execute_wrapper(pause):
                    try:
                        schedule_deal_meeting(999999, self.user, {'cancel':True})
                    except Exception as exc:
                        from apps.crm.models import Deal
                        if not isinstance(exc, Deal.DoesNotExist):
                            raise
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=1) as pool:
            work = pool.submit(schedule)
            self.assertTrue(reached.wait(10))
            try:
                with transaction.atomic():
                    with connection.cursor() as cursor:
                        cursor.execute('SELECT pg_try_advisory_xact_lock(184602, 6124)')
                        acquired = cursor.fetchone()[0]
                self.assertFalse(acquired, 'Row-lock query started before taking graph lock')
            finally:
                release.set()
            work.result(15)

    def test_configuration_refreshes_cached_public_save_token(self):
        from apps.basics.definition_cache import get_public_catalog
        from apps.crm.views import ContractTermsTemplateViewSet
        before = next(row for row in get_public_catalog() if row['id'] == self.version.pk)
        request = APIRequestFactory().post('/', {'version_id':self.version.pk, 'revision':0,
            'layout':default_layout(), 'general_terms':{'title':'آزمایشی','body':'تازه'}}, format='json')
        force_authenticate(request, self.user)
        self.assertEqual(ContractTermsTemplateViewSet.as_view({'post':'configuration'})(request).status_code, 200)
        after = next(row for row in get_public_catalog() if row['id'] == self.version.pk)
        self.assertNotEqual(before['updated_at'], after['updated_at'])
        payload = self.payload(); payload['expected_updated_at'] = after['updated_at']
        self.assertEqual(self.request_save(payload).status_code, 200)

    def test_viewing_completion_takes_graph_lock_before_inquiry_row(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Event
        from django.utils import timezone
        from apps.crm.models import Introduction, Viewing
        from apps.listings.models import PropertyFile
        from apps.properties.models import Property
        from apps.crm.services.inquiry_workflow import complete_viewing
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=100)
        listing = PropertyFile.objects.create(property=prop, title='آزمایشی', created_by=self.user, status='DRAFT')
        intro = Introduction.objects.create(inquiry=self.inquiry, property_file=listing)
        viewing = Viewing.objects.create(introduction=intro, scheduled_at=timezone.now())
        reached, release = Event(), Event()
        def complete():
            close_old_connections()
            def pause(execute, sql, params, many, context):
                if 'FROM "crm_inquiry"' in sql and 'FOR UPDATE' in sql:
                    reached.set()
                    if not release.wait(10):
                        raise RuntimeError('Lock check never completed')
                return execute(sql, params, many, context)
            try:
                with connection.execute_wrapper(pause):
                    return complete_viewing(viewing.pk, self.user, {'result':'INTERESTED'})[1]
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=1) as pool:
            work = pool.submit(complete)
            self.assertTrue(reached.wait(10))
            try:
                with transaction.atomic():
                    with connection.cursor() as cursor:
                        cursor.execute('SELECT pg_try_advisory_xact_lock(184602, 6124)')
                        acquired = cursor.fetchone()[0]
                self.assertFalse(acquired, 'Viewing row-lock query preceded graph lock')
            finally:
                release.set()
            self.assertTrue(work.result(15))
        viewing.refresh_from_db()
        self.assertEqual(viewing.result, 'INTERESTED')
