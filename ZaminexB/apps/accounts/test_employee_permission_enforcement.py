"""Permission-boundary regression tests; no database or browser required."""
from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch

from django.core.exceptions import PermissionDenied
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.accounts.permissions import has_permission
from apps.crm import models
from apps.crm.views import (PropertyCrmViewSet, PropertyFileCrmViewSet,
    IntroductionViewSet, ViewingViewSet, DealViewSet, ContractViewSet,
    CommissionViewSet, PaymentViewSet, PropertyCaseViewSet, InquiryViewSet)
from apps.listings.views import PropertyFileViewSet
from apps.properties.serializers import PropertySerializer
from apps.properties.views import PropertyViewSet


class EmployeePermissionBoundaryTests(SimpleTestCase):
    roles = ('RANGE_MANAGER', 'AGENT', 'GENERAL_MANAGER', 'INTERNAL_MANAGER', 'FINANCE', 'CUSTOM')

    def setUp(self):
        from rest_framework.views import APIView
        throttle_patch = patch.object(APIView, 'get_throttles', return_value=[])
        throttle_patch.start()
        self.addCleanup(throttle_patch.stop)

    def user(self):
        return SimpleNamespace(pk=11, is_authenticated=True, is_active=True, is_superuser=False)

    def test_legacy_supply_grants_cannot_override_revocation(self):
        for suffix in ('create', 'edit', 'status'):
            with self.subTest(suffix=suffix), patch('apps.accounts.permissions.user_group_names', return_value={'RANGE_MANAGER'}), patch('apps.accounts.permissions.permission_codes_for_user', return_value={f'property_file.{suffix}'}):
                self.assertFalse(has_permission(self.user(), f'listing.{suffix}'))
                self.assertFalse(has_permission(self.user(), f'property_file.{suffix}'))

    def test_legacy_call_sites_use_the_canonical_supply_grant(self):
        for suffix in ('create', 'edit', 'status'):
            with self.subTest(suffix=suffix), patch('apps.accounts.permissions.user_group_names', return_value={'RANGE_MANAGER'}), patch('apps.accounts.permissions.permission_codes_for_user', return_value={f'listing.{suffix}'}):
                self.assertTrue(has_permission(self.user(), f'property_file.{suffix}'))

    def test_read_routes_require_their_checkbox_for_every_editable_role(self):
        routes = ((PropertyCrmViewSet, 'property.view'), (PropertyFileCrmViewSet, 'listing.view'),
            (PropertyViewSet, 'property.view'), (PropertyFileViewSet, 'listing.view'),
            (IntroductionViewSet, 'introduction.view'), (ViewingViewSet, 'viewing.view'),
            (DealViewSet, 'deal.view'), (ContractViewSet, 'contract.view'),
            (CommissionViewSet, 'finance.view'), (PaymentViewSet, 'finance.view'),
            (PropertyCaseViewSet, 'case.view'), (InquiryViewSet, 'inquiry.view'))
        for role in self.roles:
            for view, code in routes:
                for granted in (False, True):
                    with self.subTest(role=role, view=view.__name__, granted=granted), patch('apps.accounts.permissions.user_group_names', return_value={role}), patch('apps.accounts.permissions.permission_codes_for_user', return_value={code} if granted else set()):
                        request = APIRequestFactory().get('/test/')
                        force_authenticate(request, user=self.user())
                        # Use the real DRF initialization/permission path, and stop at the handler.
                        with patch.object(view, 'list', return_value=Response({'ok': True})) as handler:
                            response = view.as_view({'get': 'list'})(request)
                        self.assertEqual(response.status_code, 200 if granted else 403, response.data)
                        self.assertEqual(handler.called, granted)

    def test_range_manager_property_edit_does_not_require_personal_appraiser_identity(self):
        user = self.user()
        case = SimpleNamespace(pk=5, assigned_to_id=99, sales_range_id=3,
            status=models.CaseStatus.ACTIVE, lead_status=models.LeadStatus.ACCEPTED,
            acceptance_status=models.AcceptanceStatus.ACCEPTED,
            due_at=timezone.now() + timedelta(days=1), appraisal_cycle=1)
        prop = SimpleNamespace(registration_case=case)
        with patch('apps.accounts.permissions.permission_codes_for_user', return_value={'property.edit'}), patch('apps.accounts.permissions.user_group_names', return_value={'RANGE_MANAGER'}), patch('apps.crm.services.can_manage_sales_range', return_value=True), patch('apps.crm.services.supply_workflow.case_has_locked_contract', return_value=False), patch('apps.crm.services.supply_workflow.models.AppraisalCycle.objects.filter') as cycles:
            cycles.return_value.exists.return_value = False
            result = PropertySerializer(context={'request': SimpleNamespace(user=user)}).get_can_edit_appraisal(prop)
        self.assertTrue(result)

    def test_every_catalog_permission_is_grantable_and_revocable_for_editable_roles(self):
        from apps.accounts.permission_catalog import PERMISSION_CODES
        for role in self.roles:
            for code in PERMISSION_CODES:
                for granted in (False, True):
                    with self.subTest(role=role, code=code, granted=granted), patch('apps.accounts.permissions.user_group_names', return_value={role}), patch('apps.accounts.permissions.permission_codes_for_user', return_value={code} if granted else set()):
                        self.assertEqual(has_permission(self.user(), code), granted)

    def test_mutations_are_guarded_before_handlers_for_all_editable_roles(self):
        from apps.crm.views import ContactViewSet, PropertyReviewQueueViewSet
        routes = ((PropertyFileCrmViewSet, 'partial_update', 'listing.edit', 'patch'),
            (PropertyFileViewSet, 'partial_update', 'listing.edit', 'patch'),
            (PropertyFileViewSet, 'pause', 'listing.status', 'post'),
            (PropertyReviewQueueViewSet, 'decide', 'property.review_decide', 'post'),
            (ContactViewSet, 'create', 'contact.manage', 'post'),
            (ContractViewSet, 'cancel_draft', 'contract.manage', 'post'),
            (CommissionViewSet, 'approve', 'finance.manage', 'post'),
            (PaymentViewSet, 'reverse', 'finance.manage', 'post'),
            (PropertyCaseViewSet, 'reopen_for_correction', 'case.reopen', 'post'),
            (PropertyCaseViewSet, 'accept_lead', 'case.accept_lead', 'post'),
            (PropertyCaseViewSet, 'change_owner', 'case.assign_owner', 'post'))
        for role in self.roles:
            for view, action, code, method in routes:
                for granted in (False, True):
                    with self.subTest(role=role, action=action, granted=granted), patch('apps.accounts.permissions.user_group_names', return_value={role}), patch('apps.accounts.permissions.permission_codes_for_user', return_value={code} if granted else set()):
                        request = getattr(APIRequestFactory(), method)('/test/', {}, format='json')
                        force_authenticate(request, user=self.user())
                        with patch.object(view, action, return_value=Response({'ok': True})) as handler:
                            response = view.as_view({method: action})(request)
                        self.assertEqual(response.status_code, 200 if granted else 403, response.data)
                        self.assertEqual(handler.called, granted)

    def test_scope_alone_never_grants_case_operations(self):
        from apps.crm.services.supply_workflow import can_manage_case
        case = SimpleNamespace(sales_range_id=3)
        with patch('apps.accounts.permissions.user_group_names', return_value={'GENERAL_MANAGER'}), patch('apps.accounts.permissions.permission_codes_for_user', return_value=set()):
            self.assertFalse(can_manage_case(case, self.user(), 'case.reopen'))
        with patch('apps.accounts.permissions.user_group_names', return_value={'RANGE_MANAGER'}), patch('apps.accounts.permissions.permission_codes_for_user', return_value=set()), patch('apps.crm.services.can_manage_sales_range', return_value=True):
            self.assertFalse(can_manage_case(case, self.user(), 'case.reopen'))

    def test_property_edit_keeps_contract_deadline_and_scope_locks(self):
        from apps.crm.services.supply_workflow import ensure_property_edit_access
        from django.core.exceptions import ValidationError
        case = SimpleNamespace(pk=5, assigned_to_id=99, sales_range_id=3,
            case_owner_id=99, status=models.CaseStatus.ACTIVE, lead_status=models.LeadStatus.ACCEPTED,
            acceptance_status=models.AcceptanceStatus.ACCEPTED,
            due_at=timezone.now()-timedelta(days=1), appraisal_cycle=1)
        prop = SimpleNamespace(registration_case=case, consultant_id=99)
        with patch('apps.accounts.permissions.permission_codes_for_user', return_value={'property.edit'}), patch('apps.accounts.permissions.user_group_names', return_value={'RANGE_MANAGER'}), patch('apps.crm.services.can_manage_sales_range', return_value=True), patch('apps.crm.services.supply_workflow.case_has_locked_contract', return_value=False):
            with self.assertRaises(ValidationError):
                ensure_property_edit_access(prop, self.user())
            case.status=models.CaseStatus.COMPLETED
            ensure_property_edit_access(prop, self.user())
            with patch('apps.crm.services.supply_workflow.case_has_locked_contract', return_value=True):
                with self.assertRaises(ValidationError):
                    ensure_property_edit_access(prop, self.user())
        with patch('apps.common.access.can_manage_property', return_value=False), patch('apps.accounts.permissions.permission_codes_for_user', return_value={'property.edit'}), patch('apps.accounts.permissions.user_group_names', return_value={'RANGE_MANAGER'}):
            with self.assertRaises(PermissionDenied):
                ensure_property_edit_access(prop, self.user())

    def test_supply_assignment_needs_its_own_permission_and_scope(self):
        from apps.crm.services.supply_workflow import resolve_supply_assignee
        current = SimpleNamespace(pk=99)
        with patch('apps.accounts.permissions.permission_codes_for_user', return_value={'listing.edit'}), patch('apps.accounts.permissions.user_group_names', return_value={'RANGE_MANAGER'}):
            self.assertIs(resolve_supply_assignee(self.user(), {}, current), current)
            self.assertIs(resolve_supply_assignee(self.user(), {'assigned_to':99}, current), current)
            with self.assertRaises(PermissionDenied):
                resolve_supply_assignee(self.user(), {'assigned_to':100}, current)
        with patch('apps.accounts.permissions.permission_codes_for_user', return_value={'property_file.assign'}), patch('apps.accounts.permissions.user_group_names', return_value={'RANGE_MANAGER'}), patch('apps.accounts.scoping.user_in_scope', return_value=False):
            with self.assertRaises(PermissionDenied):
                resolve_supply_assignee(self.user(), {'assigned_to':100}, current)

    def test_ticket_read_create_and_download_follow_separate_grants(self):
        from apps.tickets.views import TicketViewSet, TicketAttachmentDownloadView, TicketUnreadCountView
        from apps.activity.views import ActivityLogListView
        for role in self.roles:
            for view, handler, method, code in ((TicketViewSet,'list','get','ticket.view'),
                (TicketViewSet,'create','post','ticket.create'),
                (TicketAttachmentDownloadView,'get','get','ticket.view'),
                (TicketUnreadCountView,'get','get','ticket.view'),
                (ActivityLogListView,'get','get','activity.view')):
                for granted in (False, True):
                    with self.subTest(role=role, view=view.__name__, granted=granted), patch('apps.accounts.permissions.user_group_names', return_value={role}), patch('apps.accounts.permissions.permission_codes_for_user', return_value={code} if granted else set()):
                        request = getattr(APIRequestFactory(), method)('/test/', {}, format='json')
                        force_authenticate(request, user=self.user())
                        with patch.object(view, handler, return_value=Response({'ok': True})) as target:
                            endpoint=view.as_view({method:handler}) if view is TicketViewSet else view.as_view()
                            response=endpoint(request)
                        self.assertEqual(response.status_code, 200 if granted else 403, response.data)
                        self.assertEqual(target.called, granted)

    def test_employee_directory_reads_follow_their_grants(self):
        from apps.accounts.views import ConsultantProfileViewSet
        for role in self.roles:
            for granted in (False, True):
                with self.subTest(role=role,granted=granted), patch('apps.accounts.permissions.user_group_names',return_value={role}), patch('apps.accounts.permissions.permission_codes_for_user',return_value={'staff.manage'} if granted else set()):
                    request=APIRequestFactory().get('/accounts/staff/')
                    force_authenticate(request,user=self.user())
                    with patch.object(ConsultantProfileViewSet,'list',return_value=Response({'ok':True})) as handler:
                        response=ConsultantProfileViewSet.as_view({'get':'list'})(request)
                    self.assertEqual(response.status_code,200 if granted else 403,response.data)
                    self.assertEqual(handler.called,granted)

    def test_both_employee_apis_separate_directory_and_write_grants(self):
        from apps.accounts.views import ConsultantProfileViewSet
        from apps.crm.foundation_api import StaffViewSet
        for role in self.roles:
            for view in (ConsultantProfileViewSet,StaffViewSet):
                for action,method,code in (('list','get','staff.manage'),('create','post','staff.create'),('partial_update','patch','consultant.manage')):
                    for granted in (False,True):
                        with self.subTest(role=role,view=view.__name__,action=action,granted=granted), patch('apps.accounts.permissions.user_group_names',return_value={role}), patch('apps.accounts.permissions.permission_codes_for_user',return_value={code} if granted else set()):
                            request=getattr(APIRequestFactory(),method)('/staff/',{},format='json')
                            force_authenticate(request,user=self.user())
                            with patch.object(view,action,return_value=Response({'ok':True})) as handler:
                                response=view.as_view({method:action})(request)
                            self.assertEqual(response.status_code,200 if granted else 403,response.data)
                            self.assertEqual(handler.called,granted)
