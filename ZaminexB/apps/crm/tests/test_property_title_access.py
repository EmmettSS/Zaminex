from types import SimpleNamespace
from unittest.mock import patch
from django.core.exceptions import PermissionDenied, ValidationError
from django.test import SimpleTestCase
from apps.crm.services import supply_workflow as workflow


class PropertyTitleAccessTests(SimpleTestCase):
    def setUp(self):
        self.user = SimpleNamespace(is_active=True)
        self.case = SimpleNamespace(status="COMPLETED", sales_range_id=1)
        self.grants = {"case.view", "property.view", "property.edit"}
        def require(user, code):
            if code not in self.grants:
                raise PermissionDenied(code)
        self.permission = patch.object(workflow, "require_permission", side_effect=require)
        self.scope = patch("apps.crm.services.can_manage_sales_range", return_value=True)
        self.lock = patch.object(workflow, "case_has_locked_contract", return_value=False)
        self.permission.start(); self.scope.start(); self.lock.start()
        self.addCleanup(patch.stopall)

    def test_active_and_completed_cases_allow_title_without_reopening(self):
        for status in ("ACTIVE", "COMPLETED"):
            self.case.status = status
            workflow.ensure_property_title_access(self.case, self.user)
            self.assertEqual(self.case.status, status)

    def test_revoking_any_required_grant_denies_manager(self):
        for code in tuple(self.grants):
            self.grants.remove(code)
            with self.assertRaises(PermissionDenied):
                workflow.ensure_property_title_access(self.case, self.user)
            self.grants.add(code)

    def test_out_of_scope_and_nonmanager_are_denied(self):
        with patch("apps.crm.services.can_manage_sales_range", return_value=False):
            with self.assertRaises(PermissionDenied):
                workflow.ensure_property_title_access(self.case, self.user)

    def test_locked_contract_is_denied(self):
        with patch.object(workflow, "case_has_locked_contract", return_value=True):
            with self.assertRaises(ValidationError):
                workflow.ensure_property_title_access(self.case, self.user)

    def test_cancelled_closed_and_duplicate_are_denied(self):
        for status in ("CANCELLED", "CLOSED", "DUPLICATE"):
            self.case.status = status
            with self.assertRaises(ValidationError):
                workflow.ensure_property_title_access(self.case, self.user)

    def test_inactive_manager_is_denied(self):
        self.user.is_active = False
        with self.assertRaises(PermissionDenied):
            workflow.ensure_property_title_access(self.case, self.user)
