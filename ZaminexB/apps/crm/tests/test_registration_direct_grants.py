"""A management title supplies scope, never acceptance or assignment grants."""
from django.contrib.auth.models import Group, Permission
from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.accounts.models import SalesRange, User
from apps.basics.models import MarketingChannel
from apps.crm.models import Contact, PropertyRegistrationRequest, WorkflowSettings
from apps.crm.views import PropertyCaseViewSet


class RegistrationDirectGrantsTests(TestCase):
    def setUp(self):
        MarketingChannel.objects.get_or_create(kind='incoming', code='OWNER_REFERRAL', defaults={'label':'کانال آزمایشی'})
        self.policy = WorkflowSettings.load()
        self.policy.auto_accept_property_leads = False
        self.policy.default_assignment_due_days = 3
        self.policy.save()
        self.scope = SalesRange.objects.create(name='رنج آزمایشی مجوز ثبت')
        self.contact = Contact.objects.create(full_name='مالک آزمایشی مجوز ثبت')
        self.factory = APIRequestFactory()

    def actor(self, role, suffix, grants=()):
        actor = User.objects.create_user(username=f'آزمایشی-{role}-{suffix}', role=role)
        # Keep the actual role group for scope classification, with only explicit fixture grants.
        for group in actor.groups.all():
            group.permissions.clear()
        group = Group.objects.create(name=f'آزمایشی-مجوز-{role}-{suffix}')
        group.permissions.add(*Permission.objects.filter(codename__in={
            'case.create', 'case.view', 'case.appraise', 'contact.view', *grants,
        }))
        actor.groups.add(group)
        if role == 'RANGE_MANAGER':
            self.scope.managers.add(actor)
        else:
            self.scope.members.add(actor)
        return actor

    def create(self, actor, **extra):
        contact = Contact.objects.create(full_name='مالک آزمایشی همین ثبت‌کننده', created_by=actor)
        request = self.factory.post('/', {'contact':contact.pk, 'sales_range':self.scope.pk,
            'description':'پرونده آزمایشی مجوز ثبت', **extra}, format='json')
        force_authenticate(request, actor)
        return PropertyCaseViewSet.as_view({'post':'create'})(request)

    def test_role_does_not_skip_manual_acceptance_when_either_management_grant_is_missing(self):
        for role in ('INTERNAL_MANAGER', 'RANGE_MANAGER'):
            for index, grants in enumerate(((), ('case.accept_lead',), ('case.assign',))):
                with self.subTest(role=role, grants=grants):
                    actor = self.actor(role, f'manual-{index}', grants)
                    response = self.create(actor)
                    self.assertEqual(response.status_code, 201, response.data)
                    case = PropertyRegistrationRequest.objects.get(pk=response.data['id'])
                    self.assertEqual(case.lead_status, 'PENDING')
                    self.assertIsNone(case.assigned_to_id)
                    self.assertFalse(case.lead_auto_accepted)

    def test_configured_automatic_self_flow_is_independent_of_management_title(self):
        self.policy.auto_accept_property_leads = True
        self.policy.save()
        for role in ('AGENT', 'RANGE_MANAGER', 'INTERNAL_MANAGER'):
            with self.subTest(role=role):
                actor = self.actor(role, 'automatic')
                response = self.create(actor)
                self.assertEqual(response.status_code, 201, response.data)
                case = PropertyRegistrationRequest.objects.get(pk=response.data['id'])
                self.assertEqual(case.lead_status, 'ACCEPTED')
                self.assertEqual(case.assigned_to_id, actor.pk)
                self.assertEqual(case.case_owner_id, actor.pk)

    def test_effective_management_grants_allow_direct_self_registration_for_manager_appraisers(self):
        for role in ('INTERNAL_MANAGER', 'RANGE_MANAGER'):
            with self.subTest(role=role):
                actor = self.actor(role, 'direct', ('case.accept_lead', 'case.assign'))
                response = self.create(actor)
                self.assertEqual(response.status_code, 201, response.data)
                case = PropertyRegistrationRequest.objects.get(pk=response.data['id'])
                self.assertEqual(case.lead_status, 'ACCEPTED')
                self.assertEqual(case.assigned_to_id, actor.pk)
                self.assertEqual(case.case_owner_id, actor.pk)

    def test_company_director_can_select_internal_or_range_manager_as_appraiser(self):
        director = self.actor('GENERAL_MANAGER', 'director', ('case.accept_lead', 'case.assign'))
        # Assigning another qualified appraiser does not require the director to appraise personally.
        for group in director.groups.all():
            group.permissions.remove(*Permission.objects.filter(codename='case.appraise'))
        for role in ('INTERNAL_MANAGER', 'RANGE_MANAGER'):
            with self.subTest(role=role):
                appraiser = self.actor(role, 'selected')
                response = self.create(director, assigned_to=appraiser.pk)
                self.assertEqual(response.status_code, 201, response.data)
                case = PropertyRegistrationRequest.objects.get(pk=response.data['id'])
                self.assertEqual(case.created_by_id, director.pk)
                self.assertEqual(case.assigned_to_id, appraiser.pk)
                self.assertEqual(case.case_owner_id, appraiser.pk)

    def test_manager_title_without_appraisal_grant_is_not_a_qualified_assignee(self):
        director = self.actor('GENERAL_MANAGER', 'revoked-director', ('case.accept_lead', 'case.assign'))
        appraiser = self.actor('INTERNAL_MANAGER', 'revoked-assignee')
        for group in appraiser.groups.all():
            group.permissions.remove(*Permission.objects.filter(codename='case.appraise'))
        count = PropertyRegistrationRequest.objects.count()
        response = self.create(director, assigned_to=appraiser.pk)
        self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(PropertyRegistrationRequest.objects.count(), count)

    def test_retired_requested_deal_types_are_rejected_before_case_creation(self):
        actor = self.actor('AGENT', 'retired-deal-types')
        for value in (None, [], [9]):
            with self.subTest(value=value):
                before = PropertyRegistrationRequest.objects.count()
                response = self.create(actor, desired_deal_type_ids=value)
                self.assertEqual(response.status_code, 400, response.data)
                self.assertIn('desired_deal_type_ids', response.data)
                self.assertEqual(PropertyRegistrationRequest.objects.count(), before)

    def test_direct_django_grant_without_effective_group_grant_does_not_qualify_appraiser(self):
        from apps.accounts.permissions import has_permission
        from apps.crm.services import assignable_property_staff_users
        director = self.actor('GENERAL_MANAGER', 'direct-grant-director', ('case.accept_lead', 'case.assign'))
        target = self.actor('INTERNAL_MANAGER', 'direct-grant-target')
        permission = Permission.objects.get(codename='case.appraise')
        for group in target.groups.all():
            group.permissions.remove(permission)
        target.user_permissions.add(permission)
        self.assertFalse(has_permission(target, 'case.appraise'))
        self.assertFalse(assignable_property_staff_users(self.scope.pk, actor=director).filter(pk=target.pk).exists())
        before = PropertyRegistrationRequest.objects.count()
        response = self.create(director, assigned_to=target.pk)
        self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(PropertyRegistrationRequest.objects.count(), before)


from types import SimpleNamespace
from unittest.mock import patch
from django.core.exceptions import PermissionDenied
from django.test import SimpleTestCase
from apps.crm import services, workflow_policy


class AutomaticAssignmentGrantDecisionTests(SimpleTestCase):
    """Exercise the real decision with persistence boundaries mocked, without any DB."""
    def run_assignment(self, grants, *, automatic, direct):
        actor = User(pk=77, username='آزمایشی تصمیم پذیرش', is_active=True)
        case = PropertyRegistrationRequest(pk=19, created_by_id=actor.pk, sales_range_id=3,
            version=1, lead_status='PENDING', assigned_to_id=None)
        policy = SimpleNamespace(auto_accept_property_leads=automatic, default_assignment_due_days=3)
        with patch('apps.accounts.permissions.has_permission', side_effect=lambda user, code: code in grants), \
             patch('apps.accounts.permissions.user_is_general_manager', return_value=True), \
             patch.object(services, 'can_manage_sales_range', return_value=True), \
             patch.object(services, 'assignable_property_staff_users') as candidates, \
             patch.object(services, 'accept_lead') as accept, \
             patch.object(services, 'assign_case') as assign:
            candidates.return_value.filter.return_value.first.return_value = actor
            try:
                workflow_policy.automatic_assignment(case, actor, {}, policy, manager_created=direct)
            except PermissionDenied:
                return False, accept.call_count, assign.call_count
            return True, accept.call_count, assign.call_count

    def test_direct_creation_does_not_take_role_or_scope_as_management_grants(self):
        for grants in ({'case.create', 'case.appraise'},
                       {'case.create', 'case.appraise', 'case.accept_lead'},
                       {'case.create', 'case.appraise', 'case.assign'}):
            with self.subTest(grants=grants):
                self.assertEqual(self.run_assignment(grants, automatic=False, direct=True), (False, 0, 0))

    def test_configured_self_flow_does_not_require_managerial_grants_for_manager_title(self):
        self.assertEqual(self.run_assignment({'case.create', 'case.appraise'}, automatic=True, direct=False), (True, 1, 1))

    def test_direct_creation_with_both_effective_grants_remains_supported(self):
        self.assertEqual(self.run_assignment({'case.create', 'case.appraise', 'case.accept_lead', 'case.assign'},
            automatic=False, direct=True), (True, 1, 1))
