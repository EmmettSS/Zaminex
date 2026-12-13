from copy import deepcopy
from types import SimpleNamespace
from django.test import SimpleTestCase
from django.core.exceptions import ValidationError
from apps.basics.deal_behaviors import validate_behavior, policy_for_version, validate_party_counts


def sample():
    return {'roles': [
        {'code': 'role_a', 'label': 'واگذارکننده', 'group': 'supplier', 'source': 'owners', 'minimum': 1, 'maximum': 10, 'required_at': 'contract', 'signature': True},
        {'code': 'role_b', 'label': 'پذیرنده', 'group': 'applicant', 'source': 'inquiry', 'minimum': 1, 'maximum': None, 'required_at': 'contract', 'signature': True},
        {'code': 'role_c', 'label': 'ناظر', 'group': 'independent', 'source': 'manual', 'minimum': 0, 'maximum': 5, 'required_at': 'signature', 'signature': False}],
        'ownership': {'enabled': False, 'from_roles': [], 'to_roles': [], 'require_positive': True},
        'supply': 'keep', 'parallel': 'keep', 'conflict_groups': [], 'inquiry': 'keep',
        'commission': {'enabled': False, 'debtors': []}, 'financial_mapping': {}, 'duration': {}}


class DynamicBehaviorPolicyTests(SimpleTestCase):
    def test_arbitrary_three_roles_and_no_money(self):
        self.assertEqual(len(validate_behavior(sample())['roles']), 3)

    def test_missing_snapshot_never_defaults_to_sale(self):
        with self.assertRaises(ValidationError):
            policy_for_version(SimpleNamespace(behavior_snapshot={}))

    def test_duplicate_role_rejected(self):
        policy = sample()
        policy['roles'].append(policy['roles'][0])
        with self.assertRaises(ValidationError):
            validate_behavior(policy)

    def test_optional_role_does_not_block_contract(self):
        validate_party_counts(sample(), [{'contact': 1, 'role': 'role_a'}, {'contact': 2, 'role': 'role_b'}], 'contract')

    def test_distinct_contact_count_not_assignment_count(self):
        policy = sample()
        policy['roles'][0]['minimum'] = 2
        with self.assertRaises(ValidationError):
            validate_party_counts(policy, [{'contact': 1, 'role': 'role_a'}, {'contact': 1, 'role': 'role_a'}, {'contact': 2, 'role': 'role_b'}], 'contract')

    def test_same_contact_can_attend_negotiation_on_both_sides(self):
        validate_party_counts(sample(), [{'contact': 1, 'role': 'role_a'}, {'contact': 1, 'role': 'role_b'}], 'negotiation')

    def test_same_contact_conflict_still_rejected_at_contract_stages(self):
        for stage in ('contract', 'signature', 'finalize'):
            with self.subTest(stage=stage), self.assertRaises(ValidationError):
                validate_party_counts(sample(), [{'contact': 1, 'role': 'role_a'}, {'contact': 1, 'role': 'role_b'}], stage)

    def test_financial_mapping_requires_numeric_matching_unit(self):
        policy = sample()
        policy['financial_mapping'] = {'sale_price': 'note'}
        with self.assertRaises(ValidationError):
            validate_behavior(policy, terms_schema={'fields': [{'key': 'note', 'type': 'text', 'unit': ''}]})

from django.test import TestCase
from apps.basics.models import DealBehavior, DealBehaviorRevision, DealPartyRole, DealType, DealTypeVersion


class DynamicBehaviorDatabaseTests(TestCase):
    def setUp(self):
        self.policy = sample()
        for role in self.policy['roles']:
            DealPartyRole.objects.create(code=role['code'], display_name=role['label'])
        self.base = DealBehavior.objects.create(display_name='آزمایشی پایه دلخواه')
        self.revision = DealBehaviorRevision.objects.create(behavior=self.base, policy=self.policy, status='PUBLISHED')
        self.kind = DealType.objects.create(name='dynamic_test', display_name='آزمایشی معامله')

    def test_publish_snapshot_immutable_and_independent_of_retired_role(self):
        version = DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=self.revision, status='PUBLISHED')
        role = DealPartyRole.objects.get(code='role_a')
        role.display_name = 'عنوان جدید'
        role.is_active = False
        role.save()
        version.refresh_from_db()
        self.assertEqual(policy_for_version(version)['roles'][0]['label'], 'واگذارکننده')
        self.assertEqual(len(version.behavior_snapshot['roles']), 3)
        version.behavior_snapshot['supply'] = 'stop_all'
        with self.assertRaises(ValidationError):
            version.save()

    def test_family_not_in_model_or_serialized_api(self):
        self.assertNotIn('family', [f.name for f in DealType._meta.fields])
        self.assertNotIn('family', [f.name for f in DealTypeVersion._meta.fields])
        from apps.crm.serializers import DealTypeVersionSerializer
        version = DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=self.revision)
        self.assertNotIn('family', DealTypeVersionSerializer(version).data)

    def test_publishing_inactive_role_fails(self):
        DealPartyRole.objects.filter(code='role_a').update(is_active=False)
        with self.assertRaises(ValidationError):
            DealBehaviorRevision.objects.create(behavior=self.base, policy=self.policy, status='PUBLISHED')

    def test_publish_rejects_commission_policy_for_another_deal_type(self):
        from apps.crm.models import CommissionPolicyVersion
        other = DealType.objects.create(name='other_dynamic', display_name='آزمایشی نوع دیگر')
        commission = CommissionPolicyVersion.objects.create(name='آزمایشی سیاست دیگر', deal_type=other,
            version_number=1, calculation_method='FLAT', parameters={'flat_amount': '1000'}, status='PUBLISHED')
        policy = sample()
        policy['commission'] = {'enabled': True, 'policy_version': commission.pk,
            'debtors': [{'role': 'role_a', 'percent': '100', 'split': 'equal'}]}
        revision = DealBehaviorRevision.objects.create(behavior=self.base, policy=policy, status='PUBLISHED')
        with self.assertRaises(ValidationError):
            DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=revision, status='PUBLISHED')
        valid = DealTypeVersion.objects.create(deal_type=other, behavior_revision=revision, status='PUBLISHED')
        self.assertEqual(valid.behavior_snapshot['commission']['policy_version'], commission.pk)

    def test_publishing_existing_draft_rechecks_retired_base_and_role(self):
        draft = DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=self.revision)
        self.base.is_active = False
        self.base.save()
        draft.status = 'PUBLISHED'
        with self.assertRaises(ValidationError):
            draft.save()
        self.base.is_active = True
        self.base.save()
        DealPartyRole.objects.filter(code='role_a').update(is_active=False)
        with self.assertRaises(ValidationError):
            draft.save()

    def test_catalog_exposes_listing_financial_mapping_labels(self):
        from apps.basics.models import Attribute
        from apps.basics.serializers import DealTypeSerializer
        Attribute.objects.create(name='custom_security', display_name='آزمایشی وجه تضمین', entity='deal_term', data_type='integer', unit='تومان')
        policy = sample()
        policy['financial_mapping'] = {'deposit': 'custom_security'}
        revision = DealBehaviorRevision.objects.create(behavior=self.base, policy=policy, status='PUBLISHED')
        DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=revision, status='PUBLISHED',
            terms_schema={'fields': [{'key': 'custom_security', 'label': 'وجه تضمین', 'type': 'integer', 'unit': 'تومان', 'required': False}]})
        fields = DealTypeSerializer(self.kind).data.get('financialFields', [])
        self.assertEqual(fields, [{'target': 'deposit', 'key': 'custom_security', 'label': 'وجه تضمین', 'unit': 'تومان'}])

    def test_revision_numbers_allocated_without_rewriting_published(self):
        second = DealBehaviorRevision.objects.create(behavior=self.base, policy=self.policy)
        self.assertEqual(second.version_number, 2)
        DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=self.revision)
        self.revision.policy['supply'] = 'stop_all'
        with self.assertRaises(ValidationError):
            self.revision.save()

class DynamicPolicyHardeningTests(SimpleTestCase):
    def test_malformed_ownership_roles_are_validation_errors(self):
        policy = sample()
        policy['ownership']['from_roles'] = [{}]
        with self.assertRaises(ValidationError):
            validate_behavior(policy)

    def test_generic_duration_uses_selected_keys(self):
        from apps.basics.terms import validate_terms
        schema = {'fields': [{'key': k, 'type': 'date', 'label': k, 'required': False} for k in ['custom_start', 'custom_end']], 'duration': {'start': 'custom_start', 'end': 'custom_end'}}
        with self.assertRaises(ValidationError):
            validate_terms(schema, {'custom_start': '2026-11-14', 'custom_end': '2026-11-13'})
        validate_terms(schema, {'custom_start': '2026-11-13', 'custom_end': '2026-11-14'})

class DynamicBehaviorApiTests(TestCase):
    def setUp(self):
        from apps.accounts.models import User
        from django.contrib.auth.models import Group
        from apps.accounts.models import GROUP_SYSTEM_MANAGER
        from rest_framework.test import APIRequestFactory
        self.admin = User.objects.create_user(username='dynamic_api_admin')
        self.admin.groups.add(Group.objects.get_or_create(name=GROUP_SYSTEM_MANAGER)[0])
        self.viewer = User.objects.create_user(username='dynamic_api_viewer')
        self.factory = APIRequestFactory()

    def request(self, view, method, body, *, pk=None, user=None, action=None):
        from rest_framework.test import force_authenticate
        req = getattr(self.factory, method)('/', body, format='json')
        force_authenticate(req, user or self.admin)
        response = view.as_view({method: action or {'post': 'create', 'patch': 'partial_update', 'get': 'list'}[method]})(req, **({'pk': pk} if pk else {}))
        return response

    def test_generated_role_three_party_publication_and_conflict_response(self):
        from apps.basics.deal_behavior_api import DealPartyRoleViewSet, DealBehaviorViewSet, DealBehaviorRevisionViewSet
        policy = sample()
        for role in policy['roles']:
            response = self.request(DealPartyRoleViewSet, 'post', {'display_name': role['label']})
            self.assertEqual(response.status_code, 201)
            role['code'] = response.data['code']
        response = self.request(DealBehaviorViewSet, 'post', {'display_name': 'آزمایشی پایه بی‌نام ثابت'})
        self.assertEqual(response.status_code, 201)
        base_id = response.data['id']
        created = self.request(DealBehaviorRevisionViewSet, 'post', {'behavior': base_id, 'policy': policy})
        self.assertEqual(created.status_code, 201)
        row_id = created.data['id']
        stale = self.request(DealBehaviorRevisionViewSet, 'patch', {'policy': policy, 'revision': 0}, pk=row_id)
        self.assertEqual(stale.status_code, 409)
        published = self.request(DealBehaviorRevisionViewSet, 'post', {'revision': 1}, pk=row_id, action='publish')
        self.assertEqual(published.status_code, 200)
        self.assertEqual(published.data['status'], 'PUBLISHED')
        self.assertEqual(len(published.data['policy']['roles']), 3)
        self.assertNotIn('family', published.data)

    def test_general_manager_cannot_write_base_definitions(self):
        from django.contrib.auth.models import Group
        from apps.accounts.models import User, GROUP_GENERAL_MANAGER
        from apps.basics.deal_behavior_api import DealBehaviorViewSet
        general = User.objects.create_user(username='dynamic_api_general')
        general.groups.add(Group.objects.get_or_create(name=GROUP_GENERAL_MANAGER)[0])
        response = self.request(DealBehaviorViewSet, 'post', {'display_name': 'آزمایشی محدودیت مدیرکل'}, user=general)
        self.assertEqual(response.status_code, 403)
        self.assertFalse(DealBehavior.objects.filter(display_name='آزمایشی محدودیت مدیرکل').exists())

    def test_ordinary_user_cannot_write_sensitive_behavior(self):
        from apps.basics.deal_behavior_api import DealBehaviorViewSet
        response = self.request(DealBehaviorViewSet, 'post', {'display_name': 'آزمایشی ممنوع'}, user=self.viewer)
        self.assertEqual(response.status_code, 403)
        self.assertFalse(DealBehavior.objects.filter(display_name='آزمایشی ممنوع').exists())

class SnapshotRevalidationTests(TestCase):
    setUp = DynamicBehaviorDatabaseTests.setUp
    def test_unchanged_published_revision_survives_role_rename_and_retirement(self):
        original = self.revision.policy
        role = DealPartyRole.objects.get(code='role_a')
        role.display_name = 'عنوان تازه'
        role.is_active = False
        role.save()
        self.revision.save()
        self.revision.refresh_from_db()
        self.assertEqual(self.revision.policy, original)

    def test_malformed_duration_rejected(self):
        policy = sample()
        policy['duration'] = []
        with self.assertRaises(ValidationError):
            validate_behavior(policy)


class CustomEnglishIdentifierTests(TestCase):
    def test_term_key_is_customizable_and_invalid_or_duplicate_keys_are_rejected(self):
        from apps.basics.serializers import TermFieldSerializer
        body = {'key': ' custom_price ', 'label': 'آزمایشی مبلغ', 'type': 'integer', 'unit': 'تومان'}
        serializer = TermFieldSerializer(data=body)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        field = serializer.save()
        self.assertEqual(field.name, 'custom_price')
        duplicate = TermFieldSerializer(data={**body, 'key': 'custom_price'})
        self.assertFalse(duplicate.is_valid())
        invalid = TermFieldSerializer(data={**body, 'key': 'مبلغ'})
        self.assertFalse(invalid.is_valid())
        update = TermFieldSerializer(field, data={'key': 'renamed_price'}, partial=True)
        self.assertTrue(update.is_valid(), update.errors)
        self.assertEqual(update.save().name, 'renamed_price')

    def test_role_code_can_be_chosen_and_unused_role_can_be_renamed(self):
        from apps.basics.deal_behavior_api import RoleSerializer
        serializer = RoleSerializer(data={'code': ' custom_observer ', 'display_name': 'آزمایشی ناظر'})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        role = serializer.save()
        self.assertEqual(role.code, 'custom_observer')
        update = RoleSerializer(role, data={'code': 'custom_witness'}, partial=True)
        self.assertTrue(update.is_valid(), update.errors)
        self.assertEqual(update.save().code, 'custom_witness')

    def test_referenced_role_and_field_identifiers_stay_stable(self):
        from apps.basics.models import Attribute
        from apps.basics.serializers import TermFieldSerializer
        from apps.basics.deal_behavior_api import RoleSerializer
        from apps.common.test_deal_schemas import dynamic_version_fixture
        kind = DealType.objects.create(name='identifier_test', display_name='آزمایشی شناسه')
        version = dynamic_version_fixture(kind, 'SALE')
        role = DealPartyRole.objects.get(code=version.behavior_snapshot['roles'][0]['code'])
        update = RoleSerializer(role, data={'code': 'replace_used'}, partial=True)
        self.assertFalse(update.is_valid())
        field = Attribute.objects.get(name='sale_price', entity='deal_term')
        update = TermFieldSerializer(field, data={'key': 'replace_used'}, partial=True)
        self.assertFalse(update.is_valid())

    def test_term_rename_becoming_referenced_returns_correctable_serializer_error(self):
        from apps.basics.models import Attribute
        from apps.basics.serializers import TermFieldSerializer
        from rest_framework.exceptions import ValidationError as ApiValidationError
        field = Attribute.objects.create(entity='deal_term', display_name='آزمایشی رقابت فرم', data_type='integer', unit='تومان')
        serializer = TermFieldSerializer(field, data={'key':'renamed_after_validation'}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        policy = sample()
        for role in policy['roles']:
            definition = DealPartyRole.objects.create(display_name=role['label'])
            role['code'] = definition.code
        policy['financial_mapping'] = {'sale_price': field.name}
        DealBehaviorRevision.objects.create(behavior=DealBehavior.objects.create(display_name='آزمایشی ارجاع همزمان'), policy=policy, status='PUBLISHED')
        with self.assertRaises(ApiValidationError):
            serializer.save()
        field.refresh_from_db()
        self.assertNotEqual(field.name, 'renamed_after_validation')


class PublishedUnusedBehaviorEditTests(DynamicBehaviorApiTests):
    def setUp(self):
        super().setUp()
        self.policy = sample()
        for role in self.policy['roles']:
            DealPartyRole.objects.create(code=role['code'], display_name=role['label'])
        self.base = DealBehavior.objects.create(display_name='آزمایشی اصلاح قواعد')
        self.row = DealBehaviorRevision.objects.create(behavior=self.base, policy=self.policy, status='PUBLISHED')
        self.policy = deepcopy(self.row.policy)
        self.kind = DealType.objects.create(name='unused_rule_edit_test', display_name='آزمایشی نوع')

    def test_published_unused_can_patch_same_version_with_usage_metadata(self):
        from apps.basics.deal_behavior_api import DealBehaviorRevisionViewSet
        policy = deepcopy(self.policy)
        policy['supply'] = 'stop_linked'
        response = self.request(DealBehaviorRevisionViewSet, 'patch', {'policy': policy, 'revision': self.row.revision}, pk=self.row.pk)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data['is_editable'])
        self.assertEqual(response.data['usage_count'], 0)
        listed = self.request(DealBehaviorRevisionViewSet, 'get', {})
        rows = listed.data.get('results', []) if isinstance(listed.data, dict) else listed.data
        listed_row = next(item for item in rows if item['id'] == self.row.pk)
        self.assertTrue(listed_row['is_editable'])
        self.assertEqual(listed_row['usage_count'], 0)
        self.row.refresh_from_db()
        self.assertEqual(self.row.policy['supply'], 'stop_linked')
        self.assertEqual(self.row.version_number, 1)
        self.assertEqual(self.row.status, 'PUBLISHED')
        self.assertEqual(self.row.revision, 2)

    def test_draft_form_reference_locks_published_policy_in_api_and_model(self):
        from apps.basics.deal_behavior_api import DealBehaviorRevisionViewSet, RevisionSerializer
        DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=self.row)
        data = RevisionSerializer(self.row).data
        self.assertFalse(data['is_editable'])
        self.assertEqual(data['usage_count'], 1)
        policy = deepcopy(self.policy)
        policy['supply'] = 'stop_all'
        response = self.request(DealBehaviorRevisionViewSet, 'patch', {'policy': policy, 'revision': self.row.revision}, pk=self.row.pk)
        self.assertEqual(response.status_code, 400)
        self.row.policy = policy
        with self.assertRaises(ValidationError):
            self.row.save()

    def test_invalid_unused_published_edit_is_rejected_without_saving(self):
        from apps.basics.deal_behavior_api import DealBehaviorRevisionViewSet
        response = self.request(DealBehaviorRevisionViewSet, 'patch', {'policy': {'roles': []}, 'revision': self.row.revision}, pk=self.row.pk)
        self.assertEqual(response.status_code, 400)
        self.row.refresh_from_db()
        self.assertEqual(self.row.policy, self.policy)
        self.assertEqual(self.row.revision, 1)

    def test_unused_published_identity_stays_fixed(self):
        other = DealBehavior.objects.create(display_name='آزمایشی پایه دوم')
        self.row.behavior = other
        with self.assertRaises(ValidationError):
            self.row.save()

    def test_first_attachment_refreshes_stale_policy_after_edit(self):
        stale = DealBehaviorRevision.objects.get(pk=self.row.pk)
        self.row.policy = {**self.row.policy, 'supply': 'stop_all'}
        self.row.save()
        version = DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=stale, behavior_snapshot=deepcopy(stale.policy))
        self.assertEqual(version.behavior_snapshot['supply'], 'stop_all')


from django.test import TransactionTestCase


class BehaviorEditAttachmentConcurrencyTests(TransactionTestCase):
    setUp = DynamicBehaviorDatabaseTests.setUp

    def test_first_attachment_and_unused_edit_share_one_consistent_policy(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        from django.db import connections
        gate = Barrier(2)
        def worker(index):
            connections.close_all()
            try:
                source = DealBehaviorRevision.objects.get(pk=self.revision.pk)
                gate.wait(timeout=10)
                if index == 0:
                    source.policy = {**source.policy, 'supply': 'stop_all'}
                    try:
                        source.save()
                        return 'edited'
                    except ValidationError:
                        return 'locked'
                return DealTypeVersion.objects.create(deal_type_id=self.kind.pk, behavior_revision=source, behavior_snapshot=deepcopy(source.policy)).pk
            finally:
                connections.close_all()
        with ThreadPoolExecutor(max_workers=2) as pool:
            result = list(pool.map(worker, range(2)))
        self.revision.refresh_from_db()
        version = DealTypeVersion.objects.get(pk=result[1])
        self.assertEqual(version.behavior_snapshot, self.revision.policy)
        self.assertIn(result[0], ['edited', 'locked'])


class LiveConflictSettingsTests(PublishedUnusedBehaviorEditTests):
    def test_groups_editable_on_base_after_form_attachment_without_touching_snapshot(self):
        from apps.basics.deal_behavior_api import DealBehaviorViewSet
        version = DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=self.row)
        snapshot = deepcopy(version.behavior_snapshot)
        response = self.request(DealBehaviorViewSet, 'patch', {'revision': self.base.revision, 'conflict_groups': ['آزمایشی انتقال']}, pk=self.base.pk)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['conflict_groups'], ['آزمایشی انتقال'])
        version.refresh_from_db()
        self.assertEqual(version.behavior_snapshot, snapshot)
        self.row.refresh_from_db()
        self.assertEqual(self.row.policy, self.policy)

    def test_live_commission_patch_after_attachment_preserves_snapshot_and_stale_guard(self):
        from apps.basics.deal_behavior_api import DealBehaviorViewSet
        version = DealTypeVersion.objects.create(deal_type=self.kind, behavior_revision=self.row)
        before = deepcopy(version.behavior_snapshot)
        body = {'revision':self.base.revision,'commission_config':{'enabled':False,'allocation_mode':'per_role','debtors':[]}}
        response = self.request(DealBehaviorViewSet,'patch',body,pk=self.base.pk)
        self.assertEqual(response.status_code,200,response.data)
        self.assertEqual(response.data['commission_config']['enabled'],False)
        version.refresh_from_db()
        self.assertEqual(version.behavior_snapshot,before)
        self.assertEqual(self.request(DealBehaviorViewSet,'patch',body,pk=self.base.pk).status_code,409)

    def test_invalid_groups_rejected(self):
        from apps.basics.deal_behavior_api import DealBehaviorViewSet
        response = self.request(DealBehaviorViewSet, 'patch', {'revision': self.base.revision, 'conflict_groups': ['']}, pk=self.base.pk)
        self.assertEqual(response.status_code, 400)


class LiveConflictBulkProtectionTests(DynamicBehaviorDatabaseTests):
    def test_bulk_groups_write_cannot_bypass_shared_lock(self):
        with self.assertRaises(ValidationError):
            DealBehavior.objects.filter(pk=self.base.pk).update(conflict_groups=['آزمایشی'])
