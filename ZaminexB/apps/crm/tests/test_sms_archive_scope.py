from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from django.test import SimpleTestCase
from django.core.exceptions import PermissionDenied
from apps.crm.sms_api import SmsArchiveViewSet


class SmsArchiveScopeTests(SimpleTestCase):
    def user(self, role, codes=('sms.archive',)):
        groups = MagicMock()
        groups.all.return_value = [SimpleNamespace(name=role)]
        groups.values_list.return_value = codes
        return SimpleNamespace(is_authenticated=True, is_active=True, is_superuser=False, groups=groups, pk=1)

    def view(self, user):
        view = SmsArchiveViewSet()
        view.request = SimpleNamespace(user=user, query_params={})
        return view

    def test_internal_and_general_scope_match_shared_company_scope(self):
        for role in ('INTERNAL_MANAGER', 'GENERAL_MANAGER'):
            with self.subTest(role=role), patch('apps.crm.models.SmsNotification.objects.all') as all_rows, patch('apps.accounts.scope_memberships.active_memberships'):
                queryset = all_rows.return_value
                result = self.view(self.user(role)).get_queryset()
                self.assertIs(result, queryset)
                queryset.filter.assert_not_called()

    def test_internal_without_permission_cannot_read_any_rows(self):
        with patch('apps.crm.models.SmsNotification.objects.all') as all_rows:
            with self.assertRaises(PermissionDenied):
                self.view(self.user('INTERNAL_MANAGER', codes=())).get_queryset()
            all_rows.assert_not_called()

    def test_range_manager_remains_scoped_to_active_managed_ranges(self):
        with patch('apps.crm.models.SmsNotification.objects.all') as all_rows, patch('apps.accounts.scope_memberships.active_memberships') as memberships:
            ranges = memberships.return_value.filter.return_value.values_list.return_value
            user = self.user('RANGE_MANAGER')
            self.view(user).get_queryset()
            memberships.return_value.filter.assert_called_once_with(user=user, membership_role='MANAGER')
            all_rows.return_value.filter.assert_called_once_with(sales_range_id_snapshot__in=ranges)
