from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase, TestCase
from apps.crm.models import PropertyRegistrationRequest
from apps.crm.services import supply_workflow as workflow
from apps.crm.tests import test_supply_lifecycle as baseline
from apps.accounts.models import User
from apps.tasks.models import Task
from django.contrib.auth.models import Group, Permission


class CloseUnappraisedPolicyTests(SimpleTestCase):
    def test_company_managers_can_close_without_property_or_completed_appraisal(self):
        case = PropertyRegistrationRequest(status='ACTIVE')
        user = SimpleNamespace(is_active=True)
        with patch.object(workflow, 'user_is_general_manager', return_value=True), patch.object(workflow, 'has_permission', return_value=True), patch('apps.crm.services.can_view_case', return_value=True), patch.object(workflow, 'case_has_locked_contract', return_value=False):
            self.assertTrue(workflow.can_close_property_case(case, user))

    def test_denies_missing_grant_scope_closed_and_contract_lock(self):
        user = SimpleNamespace(is_active=True)
        for grant, scope, state, locked in [(False,True,'ACTIVE',False),(True,False,'ACTIVE',False),(True,True,'CLOSED',False),(True,True,'ACTIVE',True)]:
            with self.subTest(grant=grant,scope=scope,state=state,locked=locked), patch.object(workflow,'user_is_general_manager',return_value=True),patch.object(workflow,'has_permission',return_value=grant),patch('apps.crm.services.can_view_case',return_value=scope),patch.object(workflow,'case_has_locked_contract',return_value=locked):
                self.assertFalse(workflow.can_close_property_case(PropertyRegistrationRequest(status=state),user))

    def test_range_title_does_not_receive_company_close_capability(self):
        with patch.object(workflow,'user_is_general_manager',return_value=False):
            self.assertFalse(workflow.can_close_property_case(PropertyRegistrationRequest(status='ACTIVE'),SimpleNamespace(is_active=True)))

    def test_closed_case_is_read_only_even_for_company_manager(self):
        from django.core.exceptions import ValidationError
        case = PropertyRegistrationRequest(status='CLOSED')
        with patch.object(workflow, 'require_permission'), patch.object(workflow, 'user_is_general_manager', return_value=True):
            with self.assertRaises(ValidationError):
                workflow.ensure_workspace_edit_access(case, SimpleNamespace(is_active=True))

    def test_closed_property_api_edit_is_denied_before_manager_bypass(self):
        from django.core.exceptions import ValidationError
        prop = SimpleNamespace(registration_case=PropertyRegistrationRequest(status='CLOSED'))
        with patch.object(workflow, 'require_permission'), patch.object(workflow, 'user_is_general_manager', return_value=True):
            with self.assertRaises(ValidationError):
                workflow.ensure_property_edit_access(prop, SimpleNamespace(is_active=True))


class CloseUnappraisedDatabaseTests(TestCase):
    setUp = baseline.SupplyLifecycleIntegrationTests.setUp

    def test_each_company_manager_closes_without_appraisal_and_cancels_attached_work(self):
        from django.db import transaction
        from apps.common.testing import CRMAPIClient
        for role in ['ADMIN','GENERAL_MANAGER','INTERNAL_MANAGER']:
            with self.subTest(role=role), transaction.atomic():
                actor=User.objects.create_user(username='close-test-'+role,role=role)
                grants=Group.objects.create(name='close-test-grants-'+role)
                grants.permissions.add(*Permission.objects.filter(codename__in=['case.view','case.assign']))
                actor.groups.add(grants)
                self.case.refresh_from_db()
                self.case.resulting_property=None
                self.case.lead_status='PENDING'
                self.case.save(update_fields=['resulting_property','lead_status'])
                manual=Task.objects.create(title='آزمایشی کار پرونده',assigned_to=self.agent,created_by=actor,property_case=self.case,source=Task.Source.MANUAL,status=Task.Status.PENDING,due_date=self.case.due_at.date())
                unrelated=Task.objects.create(title='آزمایشی کار مستقل',assigned_to=self.agent,created_by=actor,status=Task.Status.PENDING,due_date=self.case.due_at.date())
                workflow.change_case_status(self.case,actor,'CLOSED','آزمایشی انصراف',payload={'version':self.case.version})
                self.case.refresh_from_db();manual.refresh_from_db();self.task.refresh_from_db();unrelated.refresh_from_db()
                self.assertEqual(self.case.status,'CLOSED')
                self.assertEqual(manual.status,Task.Status.CANCELLED)
                self.assertEqual(self.task.status,Task.Status.CANCELLED)
                self.assertEqual(unrelated.status,Task.Status.PENDING)
                client=CRMAPIClient();client.force_authenticate(actor)
                response=client.get('/crm/api/property-cases/')
                rows=response.data.get('results',[]) if isinstance(response.data,dict) else response.data
                self.assertNotIn(self.case.pk,[row['id'] for row in rows])
                transaction.set_rollback(True)

    def test_in_progress_physical_property_becomes_inactive(self):
        previous = self.prop.status
        workflow.change_case_status(self.case,self.admin,'CLOSED','آزمایشی توقف کارشناسی',payload={'version':self.case.version})
        self.prop.refresh_from_db();self.case.refresh_from_db()
        self.assertEqual(self.prop.status,'INACTIVE')
        self.assertEqual(self.case.status_snapshot['property_status'],previous)
