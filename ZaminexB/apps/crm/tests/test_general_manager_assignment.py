from unittest.mock import patch
from django.test import SimpleTestCase
from django.core.exceptions import ValidationError
from apps.crm import models, services
from apps.accounts.models import User


class GeneralManagerAssignmentTests(SimpleTestCase):
    def test_general_manager_candidates_do_not_require_a_range(self):
        with patch.object(services, 'user_is_general_manager', return_value=True):
            sql = str(services.assignable_property_staff_users(None, actor=User(pk=1)).query)
        self.assertIn('AGENT', sql)
        self.assertIn('RANGE_MANAGER', sql)
        self.assertIn('is_active', sql)
        self.assertNotIn('salesrange', sql.lower())

    def test_non_manager_without_range_still_has_no_candidates(self):
        with patch.object(services, 'user_is_general_manager', return_value=False):
            self.assertEqual(list(services.assignable_property_staff_users(None, actor=User(pk=2))), [])

    def test_general_manager_can_assign_unranged_inquiry_and_property(self):
        for model in (models.Inquiry, models.PropertyRegistrationRequest):
            subject = model(pk=10, lead_status=models.LeadStatus.ACCEPTED, status=models.CaseStatus.ACTIVE)
            with self.subTest(model=model.__name__), patch.object(services, 'ensure_case_version'), patch.object(services, 'user_is_general_manager', side_effect=lambda user: user.pk == 1), patch.object(services, 'assignable_property_staff_users') as candidates:
                candidates.return_value.filter.return_value.exists.return_value = True
                # Reaching deadline validation proves range membership no longer blocks assignment.
                with self.assertRaises(ValidationError) as caught:
                    services.assign_case(subject, User(pk=1), User(pk=2, is_active=True), None, require_explicit_due=True)
                self.assertIn('due_at', caught.exception.message_dict)

    def test_range_manager_candidates_remain_range_scoped(self):
        with patch.object(services, 'user_is_general_manager', return_value=False), patch.object(services, 'assignable_staff_users', side_effect=AssertionError('Legacy fallback must not be used')):
            sql = str(services.assignable_property_staff_users(7, actor=User(pk=2)).query)
        self.assertIn('accounts_scopemembership', sql)
        self.assertIn('sales_range_id', sql)
        self.assertIn('ended_at', sql)
        self.assertIn('AGENT', sql)

    def test_general_manager_cannot_assign_an_ineligible_person(self):
        for model in (models.Inquiry, models.PropertyRegistrationRequest):
            subject = model(pk=10, lead_status=models.LeadStatus.ACCEPTED, status=models.CaseStatus.ACTIVE)
            with self.subTest(model=model.__name__), patch.object(services, 'ensure_case_version'), patch.object(services, 'user_is_general_manager', side_effect=lambda user: user.pk == 1), patch.object(services, 'assignable_property_staff_users') as candidates:
                candidates.return_value.filter.return_value.exists.return_value = False
                with self.assertRaises(ValidationError) as caught:
                    services.assign_case(subject, User(pk=1), User(pk=2, is_active=True), None, require_explicit_due=True)
                self.assertIn('assigned_to', caught.exception.message_dict)

    def test_candidates_include_general_managers_and_custom_appraisers(self):
        with patch.object(services, 'user_is_general_manager', return_value=True):
            sql = str(services.assignable_property_staff_users(None, actor=User(pk=1)).query)
        self.assertIn('GENERAL_MANAGER', sql)
        self.assertIn('case.appraise', sql)
        self.assertNotIn('NOT', sql)

    def test_manager_creation_skips_reception_without_enabling_global_policy(self):
        from types import SimpleNamespace
        from apps.crm.workflow_policy import automatic_assignment
        admin = User(pk=1, is_active=True)
        subject = models.PropertyRegistrationRequest(pk=8, created_by=admin, version=1)
        settings = SimpleNamespace(auto_accept_property_leads=False, default_assignment_due_days=3)
        with patch('apps.accounts.permissions.user_is_general_manager', return_value=True), patch('apps.accounts.permissions.require_permission'), patch.object(services, 'assignable_property_staff_users') as candidates, patch.object(services, 'accept_lead') as accept, patch.object(services, 'assign_case') as assign:
            candidates.return_value.filter.return_value.first.return_value = admin
            automatic_assignment(subject, admin, {}, settings, manager_created=True)
            accept.assert_called_once_with(subject, admin, _automatic=True)
            self.assertEqual(assign.call_args.args[2], admin)
            self.assertTrue(assign.call_args.kwargs['_automatic'])

    def test_non_manager_cannot_opt_into_manager_creation(self):
        from types import SimpleNamespace
        from django.core.exceptions import PermissionDenied
        from apps.crm.workflow_policy import automatic_assignment
        actor = User(pk=2)
        subject = models.PropertyRegistrationRequest(pk=8, created_by=actor, version=1, sales_range_id=3)
        with patch('apps.accounts.permissions.user_is_general_manager', return_value=False), patch('apps.accounts.permissions.has_permission', return_value=False), patch.object(services, 'can_manage_sales_range', return_value=False):
            with self.assertRaises(PermissionDenied):
                automatic_assignment(subject, actor, {}, SimpleNamespace(auto_accept_property_leads=False), manager_created=True)
