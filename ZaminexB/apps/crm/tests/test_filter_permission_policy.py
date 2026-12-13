from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.core.exceptions import PermissionDenied
from django.test import SimpleTestCase

from apps.crm.services.access import scoped_case_queryset
from apps.crm.views import InquiryViewSet


class FilterPermissionPolicyTests(SimpleTestCase):
    def test_manager_scope_cannot_bypass_missing_case_permission(self):
        for code in ("case.view", "inquiry.view"):
            with self.subTest(code=code), patch("apps.crm.services.access.has_permission", return_value=False), patch("apps.crm.services.access.user_is_general_manager", return_value=True) as manager:
                queryset = Mock()
                self.assertIs(scoped_case_queryset(Mock(), queryset, code), queryset.none.return_value)
                manager.assert_not_called()

    def test_manager_with_permission_keeps_company_scope(self):
        with patch("apps.crm.services.access.has_permission", return_value=True), patch("apps.crm.services.access.user_is_general_manager", return_value=True):
            queryset = Mock()
            self.assertIs(scoped_case_queryset(Mock(), queryset, "inquiry.view"), queryset)

    def test_filter_options_deny_before_reading_memberships(self):
        with patch("apps.crm.views.require_permission", side_effect=PermissionDenied), patch("apps.accounts.scope_memberships.active_memberships") as memberships:
            with self.assertRaises(PermissionDenied):
                InquiryViewSet().filter_options(SimpleNamespace(user=Mock()))
            memberships.assert_not_called()

    def test_scope_permission_is_required_for_company_staff_options(self):
        with patch("apps.crm.views.require_permission"), patch("apps.crm.views.has_permission", return_value=False), patch("apps.accounts.scope_memberships.active_memberships") as memberships, patch("apps.crm.views.SalesRange") as ranges:
            memberships.return_value.none.return_value.select_related.return_value.filter.return_value = []
            ranges.objects.filter.return_value.order_by.return_value.values.return_value = []
            response = InquiryViewSet().filter_options(SimpleNamespace(user=Mock()))
            self.assertFalse(response.data["can_filter_assignee"])
            self.assertEqual(response.data["memberships"], [])
