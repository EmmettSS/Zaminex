"""One-shot, delegated completion of manager-owned unranged appraisals."""
from copy import deepcopy
from datetime import timedelta

from django.apps import apps
from django.contrib.auth.models import Group, Permission
from django.core.cache import cache
from django.core.exceptions import PermissionDenied, ValidationError
from django.db.models.deletion import ProtectedError
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.exceptions import ValidationError as APIValidationError, PermissionDenied as APIPermissionDenied

from apps.accounts.models import SalesRange, ScopeMembership, User
from apps.basics.models import City, DealType, District, MarketingChannel, Province
from apps.common.test_deal_schemas import dynamic_version_fixture
from apps.crm.models import Contact, PropertyRegistrationRequest
from apps.crm.services import supply_workflow as workflow
from apps.listings.models import PropertyFile
from apps.properties.models import Property


@override_settings(CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}})
class UnrangedAppraisalSupplyTests(TestCase):
    def setUp(self):
        cache.clear()
        for kind, code in [('incoming', 'OWNER_REFERRAL'), ('publish', 'WEBSITE')]:
            MarketingChannel.objects.get_or_create(kind=kind, code=code, defaults={'label': 'آزمایشی'})
        self.owner = User.objects.create_user(username='unranged-owner آزمایشی', role='INTERNAL_MANAGER')
        self.appraiser = User.objects.create_user(username='unranged-appraiser آزمایشی', role='AGENT')
        self.other = User.objects.create_user(username='unranged-other آزمایشی', role='AGENT')
        self.owner_group = self.grant(self.owner, 'case.create', 'case.view', 'contact.view',
            'case.accept_lead', 'case.assign', 'case.appraise', 'listing.create', 'property_file.assign', 'property.view')
        role_group = Group.objects.get_or_create(name='INTERNAL_MANAGER')[0]
        role_group.permissions.clear()
        self.owner.groups.add(role_group)
        for person in (self.appraiser, self.other):
            self.grant(person, 'case.appraise', 'case.view', 'property.view', 'contact.view')
        self.contact = Contact.objects.create(full_name='مالک آزمایشی بدون رنج', created_by=self.owner)
        province = Province.objects.create(name='استان آزمایشی بدون رنج')
        city = City.objects.create(name='شهر آزمایشی بدون رنج', province=province)
        self.district = District.objects.create(name='محله آزمایشی بدون رنج', city=city)
        self.sale = DealType.objects.create(name='فروش آزمایشی بدون رنج')
        self.rent = DealType.objects.create(name='اجاره آزمایشی بدون رنج')
        self.sale_version = dynamic_version_fixture(self.sale, 'SALE')
        self.rent_version = dynamic_version_fixture(self.rent, 'RENT')
        self.scope = SalesRange.objects.create(name='رنج عرضه آزمایشی')
        self.scope.deal_types.add(self.sale, self.rent)
        self.scope.districts.add(self.district)
        ScopeMembership.objects.create(sales_range=self.scope, user=self.owner,
            membership_role='MANAGER', started_at=timezone.now())
        ScopeMembership.objects.create(sales_range=self.scope, user=self.appraiser,
            membership_role='MEMBER', started_at=timezone.now())

    def grant(self, user, *codes):
        group = Group.objects.create(name='unranged-grants-' + str(user.pk))
        permissions = list(Permission.objects.filter(codename__in=codes))
        self.assertEqual({p.codename for p in permissions}, set(codes))
        group.permissions.add(*permissions)
        user.groups.set([group])
        return group

    def create(self, **overrides):
        return workflow.create_property_case(self.owner, {
            'contact': self.contact.pk, 'sales_range': None,
            'assigned_to': self.appraiser.pk, 'due_at': timezone.now() + timedelta(days=2),
            'appraisal_deal_type_ids': [self.sale.pk, self.rent.pk], **overrides,
        })

    def instruction(self, case):
        return apps.get_model('crm', 'UnrangedAppraisalInstruction').objects.get(case=case)

    def workspace(self, case):
        case.refresh_from_db()
        return {'version': case.version, 'address': 'نشانی کامل آزمایشی', 'area': 90,
            'district': self.district.pk, 'property_type': 'APARTMENT',
            'report_text': 'گزارش کارشناسی کامل آزمایشی', 'is_complete': True,
            'appraisal_supplies': [
                {'deal_type_id': self.sale.pk, 'sales_range_id': self.scope.pk,
                 'terms': {'sale_price': 1000000}, 'description': 'فروش آزمایشی'},
                {'deal_type_id': self.rent.pk, 'sales_range_id': self.scope.pk,
                 'terms': {'deposit': 100000, 'monthly_rent': 1000}, 'description': 'اجاره آزمایشی'},
            ]}

    def test_creation_pins_published_versions_and_manager_without_creating_supplies(self):
        case = self.create()
        instruction = self.instruction(case)
        self.assertEqual(instruction.owner_id, self.owner.pk)
        self.assertIsNone(instruction.submitted_at)
        requirements = apps.get_model('crm', 'UnrangedAppraisalRequirement').objects.filter(instruction=instruction)
        self.assertEqual(set(requirements.values_list('deal_type_version_id', flat=True)),
                         {self.sale_version.pk, self.rent_version.pk})
        self.assertFalse(PropertyFile.objects.exists())
        with self.assertRaises((ProtectedError, ValidationError)):
            type(self.sale_version).objects.filter(pk=self.sale_version.pk).delete()

    def test_new_unranged_manager_creation_requires_nonempty_valid_types_atomically(self):
        for ids in (None, [], [99999999], [True]):
            with self.subTest(ids=ids):
                before = PropertyRegistrationRequest.objects.count()
                with self.assertRaises(ValidationError):
                    self.create(appraisal_deal_type_ids=ids)
                self.assertEqual(PropertyRegistrationRequest.objects.count(), before)

    def test_inactive_or_unpublished_type_is_rejected(self):
        self.sale.is_active = False
        self.sale.save(update_fields=['is_active'])
        with self.assertRaises(ValidationError):
            self.create()
        unpublished = DealType.objects.create(name='نوع بدون نسخه آزمایشی')
        with self.assertRaises(ValidationError):
            self.create(appraisal_deal_type_ids=[unpublished.pk])

    def test_ranged_creation_rejects_instruction_input_but_legacy_payload_is_unchanged(self):
        with self.assertRaises(ValidationError):
            self.create(sales_range=self.scope.pk)
        data = {'contact': self.contact.pk, 'sales_range': self.scope.pk,
                'assigned_to': self.appraiser.pk, 'due_at': timezone.now() + timedelta(days=2)}
        case = workflow.create_property_case(self.owner, data)
        self.assertEqual(case.sales_range_id, self.scope.pk)
        self.assertFalse(apps.get_model('crm', 'UnrangedAppraisalInstruction').objects.filter(case=case).exists())

    def test_first_save_completes_and_assigns_all_supply_drafts_to_manager(self):
        case = self.create()
        workflow.save_workspace(case, self.appraiser, self.workspace(case))
        case.refresh_from_db()
        self.assertEqual(case.status, 'COMPLETED')
        self.assertEqual(case.resulting_property.review_status, 'APPROVED')
        instruction = self.instruction(case)
        self.assertIsNotNone(instruction.submitted_at)
        self.assertEqual(instruction.submitted_by_id, self.appraiser.pk)
        listings = list(PropertyFile.objects.filter(property=case.resulting_property))
        self.assertEqual({x.deal_type_id for x in listings}, {self.sale.pk, self.rent.pk})
        for listing in listings:
            self.assertEqual((listing.assigned_to_id, listing.created_by_id, listing.status),
                             (self.owner.pk, self.appraiser.pk, 'DRAFT'))
            route = listing.range_routes.get()
            self.assertEqual((route.assigned_to_id, route.sales_range_id, route.state),
                             (self.owner.pk, self.scope.pk, 'ASSIGNED'))
        self.assertFalse(self.appraiser.groups.filter(permissions__codename='listing.create').exists())

    def test_invalid_second_supply_rolls_back_property_appraisal_and_lock_then_allows_retry(self):
        case = self.create()
        data = self.workspace(case)
        data['appraisal_supplies'][1]['terms'] = {}
        before = Property.objects.count()
        with self.assertRaises((ValidationError, APIValidationError)):
            workflow.save_workspace(case, self.appraiser, data)
        case.refresh_from_db()
        self.assertIsNone(case.resulting_property_id)
        self.assertEqual(Property.objects.count(), before)
        self.assertFalse(PropertyFile.objects.exists())
        self.assertIsNone(self.instruction(case).submitted_at)
        workflow.save_workspace(case, self.appraiser, self.workspace(case))
        self.assertIsNotNone(self.instruction(case).submitted_at)

    def test_missing_extra_or_duplicate_requirement_is_rejected_without_sealing(self):
        case = self.create()
        for mode in ('missing', 'duplicate', 'extra'):
            with self.subTest(mode=mode):
                data = self.workspace(case)
                if mode == 'missing':
                    data['appraisal_supplies'].pop()
                else:
                    extra = deepcopy(data['appraisal_supplies'][0])
                    if mode == 'extra':
                        extra['deal_type_id'] = 99999999
                    data['appraisal_supplies'].append(extra)
                with self.assertRaises((ValidationError, APIValidationError)):
                    workflow.save_workspace(case, self.appraiser, data)
                self.assertIsNone(self.instruction(case).submitted_at)
                self.assertFalse(PropertyFile.objects.exists())

    def test_only_assigned_appraiser_can_submit_even_when_owner_is_manager(self):
        case = self.create()
        for actor in (self.owner, self.other):
            with self.subTest(actor=actor.pk):
                with self.assertRaises(PermissionDenied):
                    workflow.save_workspace(case, actor, self.workspace(case))
                self.assertIsNone(self.instruction(case).submitted_at)

    def test_owner_permission_revocation_prevents_delegated_supply_creation(self):
        for code in ('listing.create', 'property_file.assign'):
            with self.subTest(code=code):
                case = self.create()
                permission = Permission.objects.get(codename=code)
                self.owner_group.permissions.remove(permission)
                with self.assertRaises(PermissionDenied):
                    workflow.save_workspace(case, self.appraiser, self.workspace(case))
                self.assertIsNone(self.instruction(case).submitted_at)
                self.owner_group.permissions.add(permission)

    def test_appraiser_permission_revocation_prevents_completion_without_sealing(self):
        case = self.create()
        permission = Permission.objects.get(codename='case.appraise')
        for group in self.appraiser.groups.all():
            group.permissions.remove(permission)
        actor = User.objects.get(pk=self.appraiser.pk)
        with self.assertRaises(PermissionDenied):
            workflow.save_workspace(case, actor, self.workspace(case))
        self.assertIsNone(self.instruction(case).submitted_at)
        self.assertFalse(PropertyFile.objects.exists())

    def test_instruction_payload_exposes_pinned_terms_and_available_manager_ranges(self):
        from apps.crm.services.unranged_appraisal import instruction_payload
        case = self.create()
        payload = instruction_payload(case, self.appraiser)
        self.assertEqual(payload['owner_id'], self.owner.pk)
        requirements = {row['deal_type_id']: row for row in payload['requirements']}
        self.assertEqual(set(requirements), {self.sale.pk, self.rent.pk})
        self.assertEqual(requirements[self.sale.pk]['deal_type_version_id'], self.sale_version.pk)
        self.assertEqual(requirements[self.sale.pk]['terms_schema'], self.sale_version.terms_schema)
        self.assertEqual([row['id'] for row in requirements[self.sale.pk]['ranges']], [self.scope.pk])

    def test_supply_range_without_geography_coverage_is_rejected(self):
        case = self.create()
        outside = SalesRange.objects.create(name='خارج قلمرو آزمایشی')
        outside.deal_types.add(self.sale, self.rent)
        for target in (outside, self.scope):
            with self.subTest(target=target.pk):
                if target == self.scope:
                    self.scope.districts.clear()
                data = self.workspace(case)
                data['appraisal_supplies'][0]['sales_range_id'] = target.pk
                with self.assertRaises((ValidationError, APIValidationError, PermissionDenied, APIPermissionDenied)):
                    workflow.save_workspace(case, self.appraiser, data)
                self.assertIsNone(self.instruction(case).submitted_at)

    def test_first_success_locks_workspace_direct_property_and_reopen_for_original_appraiser(self):
        case = self.create()
        workflow.save_workspace(case, self.appraiser, self.workspace(case))
        case.refresh_from_db()
        for attempt in (
            lambda: workflow.save_workspace(case, self.appraiser, self.workspace(case)),
            lambda: workflow.ensure_property_edit_access(case.resulting_property, self.appraiser),
            lambda: workflow.guard_property_appraisal(case.resulting_property, self.appraiser),
            lambda: workflow.reopen_appraisal(case, self.appraiser, 'تلاش بازگشایی آزمایشی'),
        ):
            with self.assertRaises((ValidationError, APIValidationError, PermissionDenied, APIPermissionDenied)):
                attempt()
        self.assertEqual(PropertyFile.objects.filter(property=case.resulting_property).count(), 2)

    def test_historical_no_instruction_workspace_keeps_repeatable_save(self):
        case = PropertyRegistrationRequest.objects.create(contact=self.contact, created_by=self.owner,
            assigned_to=self.appraiser, lead_status='ACCEPTED', acceptance_status='ACCEPTED',
            due_at=timezone.now() + timedelta(days=2))
        for area in (80, 85):
            case.refresh_from_db()
            workflow.save_workspace(case, self.appraiser, {'version': case.version, 'area': area,
                'address': 'نشانی آزمایشی تاریخی', 'district': self.district.pk})
        case.refresh_from_db()
        self.assertEqual(case.resulting_property.area, 85)

    def add_commercial_grants(self, user):
        group = user.groups.exclude(name='INTERNAL_MANAGER').first()
        group.permissions.add(*Permission.objects.filter(codename__in=(
            'listing.create', 'listing.edit', 'listing.view', 'property_file.assign', 'listing.status', 'property.edit')))

    def test_completed_delegated_appraiser_cannot_offer_or_create_extra_supply_with_existing_grants(self):
        from apps.crm.services.appraisal_supply import appraisal_supply_options, create_selected_appraisal_supply
        self.add_commercial_grants(self.appraiser)
        extra = DealType.objects.create(name='عرضه اضافه آزمایشی')
        dynamic_version_fixture(extra, 'SALE')
        self.scope.deal_types.add(extra)
        case = self.create()
        workflow.save_workspace(case, self.appraiser, self.workspace(case))
        case.refresh_from_db()
        self.assertEqual(appraisal_supply_options(case, self.appraiser), [])
        with self.assertRaises(PermissionDenied):
            create_selected_appraisal_supply(case.pk, self.appraiser,
                deal_type_id=extra.pk, sales_range_id=self.scope.pk)
        self.assertEqual(PropertyFile.objects.filter(property=case.resulting_property).count(), 2)

    def test_delegated_appraiser_with_manager_membership_cannot_create_more_supplies(self):
        from apps.crm.services.supply_access import can_create_supply, can_operate_supply
        self.add_commercial_grants(self.appraiser)
        ScopeMembership.objects.filter(user=self.appraiser).update(membership_role='MANAGER')
        self.add_commercial_grants(self.owner)
        case = self.create()
        workflow.save_workspace(case, self.appraiser, self.workspace(case))
        case.refresh_from_db()
        self.assertFalse(can_create_supply(self.appraiser, case.resulting_property, self.sale.pk))
        self.assertTrue(can_create_supply(self.owner, case.resulting_property, self.sale.pk))
        listing = PropertyFile.objects.filter(property=case.resulting_property).first()
        self.assertFalse(can_operate_supply(self.appraiser, listing))
        self.assertTrue(can_operate_supply(self.owner, listing))

    def test_owner_self_completion_keeps_independent_commercial_rights(self):
        from apps.crm.services.supply_access import can_operate_supply
        self.add_commercial_grants(self.owner)
        case = self.create(assigned_to=self.owner.pk)
        workflow.save_workspace(case, self.owner, self.workspace(case))
        case.refresh_from_db()
        for listing in PropertyFile.objects.filter(property=case.resulting_property):
            self.assertTrue(can_operate_supply(self.owner, listing))

    def png(self):
        from io import BytesIO
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile
        image = BytesIO()
        Image.new('RGB', (4, 4), 'white').save(image, format='PNG')
        return SimpleUploadedFile('آزمایشی.png', image.getvalue(), content_type='image/png')

    def test_multipart_workspace_saves_image_and_atomic_invalid_terms_leave_no_media(self):
        import json
        from pathlib import Path
        from django.conf import settings
        from apps.common.testing import CRMAPIClient
        from apps.properties.models import PropertyImage
        client = CRMAPIClient()
        client.force_authenticate(self.appraiser)
        case = self.create()
        before_files = set(Path(settings.MEDIA_ROOT).rglob('*'))
        payload = self.workspace(case)
        payload['appraisal_supplies'][1]['terms'] = {}
        response = client.post(f'/crm/api/property-cases/{case.pk}/save_workspace/',
            {'workspace': json.dumps(payload), 'images': [self.png()]}, format='multipart')
        self.assertEqual(response.status_code, 400, response.data)
        case.refresh_from_db()
        self.assertIsNone(case.resulting_property_id)
        self.assertIsNone(self.instruction(case).submitted_at)
        self.assertFalse(PropertyImage.objects.exists())
        self.assertEqual({p for p in Path(settings.MEDIA_ROOT).rglob('*') if p.is_file()},
                         {p for p in before_files if p.is_file()})
        response = client.post(f'/crm/api/property-cases/{case.pk}/save_workspace/',
            {'workspace': json.dumps(self.workspace(case)), 'images': [self.png()]}, format='multipart')
        self.assertEqual(response.status_code, 200, response.data)
        case.refresh_from_db()
        self.assertEqual(case.status, 'COMPLETED')
        self.assertEqual(case.resulting_property.images.count(), 1)
        self.assertTrue(Path(case.resulting_property.images.get().image.path).is_file())

    def test_outer_serializer_failure_rolls_back_database_and_written_image(self):
        import json
        from pathlib import Path
        from unittest.mock import patch
        from django.conf import settings
        from apps.common.testing import CRMAPIClient
        from apps.crm.views import PropertyCaseViewSet
        from apps.properties.models import PropertyImage
        case = self.create()
        client = CRMAPIClient()
        client.force_authenticate(self.appraiser)
        before_files = {p for p in Path(settings.MEDIA_ROOT).rglob('*') if p.is_file()}
        with patch.object(PropertyCaseViewSet, 'get_serializer', side_effect=RuntimeError('آزمایشی شکست خروجی')):
            with self.assertRaises(RuntimeError):
                client.post(f'/crm/api/property-cases/{case.pk}/save_workspace/',
                    {'workspace': json.dumps(self.workspace(case)), 'images': [self.png()]}, format='multipart')
        case.refresh_from_db()
        self.assertIsNone(case.resulting_property_id)
        self.assertIsNone(self.instruction(case).submitted_at)
        self.assertFalse(PropertyImage.objects.exists())
        self.assertFalse(PropertyFile.objects.exists())
        self.assertEqual({p for p in Path(settings.MEDIA_ROOT).rglob('*') if p.is_file()}, before_files)

    def test_instruction_cannot_be_converted_to_ranged_case_before_or_after_completion(self):
        from apps.crm import services
        for completed in (False, True):
            with self.subTest(completed=completed):
                case = self.create()
                if completed:
                    workflow.save_workspace(case, self.appraiser, self.workspace(case))
                    case.refresh_from_db()
                with self.assertRaises((ValidationError, PermissionDenied)):
                    services.transfer_sales_range(case, self.owner, self.scope,
                        'تبدیل مأموریت آزمایشی', {'version': case.version})
                case.refresh_from_db()
                self.assertIsNone(case.sales_range_id)
                self.assertEqual(case.assigned_to_id, self.appraiser.pk)

    def test_identical_multipart_retry_replays_without_second_save_or_media(self):
        import json
        from apps.common.testing import CRMAPIClient
        client = CRMAPIClient()
        client.force_authenticate(self.appraiser)
        case = self.create()
        payload = self.workspace(case)
        url = f'/crm/api/property-cases/{case.pk}/save_workspace/'
        first = client.post(url, {'workspace': json.dumps(payload), 'images': [self.png()]},
            format='multipart', HTTP_IDEMPOTENCY_KEY='unranged-first-save-retry')
        self.assertEqual(first.status_code, 200, first.data)
        second = client.post(url, {'workspace': json.dumps(payload), 'images': [self.png()]},
            format='multipart', HTTP_IDEMPOTENCY_KEY='unranged-first-save-retry')
        self.assertEqual(second.status_code, 200, second.data)
        self.assertEqual(first.json(), second.json())
        case.refresh_from_db()
        self.assertEqual(case.resulting_property.images.count(), 1)
        self.assertEqual(case.resulting_property.property_files.count(), 2)


from django.test import TransactionTestCase


@override_settings(CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}})
class UnrangedAppraisalConcurrentTests(TransactionTestCase):
    setUp = UnrangedAppraisalSupplyTests.setUp
    grant = UnrangedAppraisalSupplyTests.grant
    create = UnrangedAppraisalSupplyTests.create
    workspace = UnrangedAppraisalSupplyTests.workspace
    instruction = UnrangedAppraisalSupplyTests.instruction

    def test_simultaneous_submission_commits_exactly_one_property_and_supply_set(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        from django.db import close_old_connections, connection
        if connection.vendor != 'postgresql':
            self.skipTest('Real PostgreSQL row locking required')
        case = self.create()
        payload = self.workspace(case)
        barrier = Barrier(2)

        def submit():
            close_old_connections()
            try:
                actor = User.objects.get(pk=self.appraiser.pk)
                local_case = PropertyRegistrationRequest.objects.get(pk=case.pk)
                barrier.wait(timeout=15)
                try:
                    workflow.save_workspace(local_case, actor, deepcopy(payload))
                    return 'saved'
                except (ValidationError, APIValidationError, PermissionDenied, APIPermissionDenied, workflow.CaseVersionConflict):
                    return 'rejected'
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = list(pool.map(lambda _: submit(), range(2)))
        self.assertCountEqual(outcomes, ['saved', 'rejected'])
        case.refresh_from_db()
        self.assertEqual(case.status, 'COMPLETED')
        self.assertIsNotNone(self.instruction(case).submitted_at)
        self.assertEqual(Property.objects.count(), 1)
        self.assertEqual(PropertyFile.objects.filter(property=case.resulting_property).count(), 2)
