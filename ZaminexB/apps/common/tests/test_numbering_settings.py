from contextlib import nullcontext
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from django.test import SimpleTestCase
from rest_framework.test import APIRequestFactory, force_authenticate
from apps.common.models import NumberingRule
from apps.common.views import NumberingSettingsView
from apps.accounts.permission_catalog import DEFAULT_ROLE_PERMISSIONS


class NumberingSettingsTests(SimpleTestCase):
    def call(self, codes=(), method='get', data=None, system=False):
        groups = MagicMock()
        groups.all.return_value = [SimpleNamespace(name='SYSTEM_MANAGER' if system else 'GENERAL_MANAGER')]
        groups.values_list.return_value = codes
        user = SimpleNamespace(is_authenticated=True, is_active=True, is_superuser=False, groups=groups)
        request = getattr(APIRequestFactory(), method)('/', data or {}, format='json')
        force_authenticate(request, user=user)
        return NumberingSettingsView.as_view()(request)

    def test_ungranted_read_and_write_denied_before_data_access(self):
        for method in ('get', 'patch'):
            with patch('apps.common.views.locked_rule') as load:
                self.assertEqual(self.call(method=method).status_code, 403)
                load.assert_not_called()

    def test_granted_role_and_system_can_read(self):
        for system in (False, True):
            with patch('apps.common.views.transaction.atomic', return_value=nullcontext()), patch('apps.common.views.locked_rule', return_value=NumberingRule(last_value=3333)):
                response = self.call(['numbering.manage'], system=system)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data['nextNumber'], 'ZF-3334')

    def test_updates_prefix_only_and_preserves_counter(self):
        rule = NumberingRule(last_value=3333)
        with patch('apps.common.views.transaction.atomic', return_value=nullcontext()), patch('apps.common.views.locked_rule', return_value=rule), patch.object(rule, 'save') as save:
            response = self.call(['numbering.manage'], 'patch', {'prefix': 'AB'})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data['nextNumber'], 'AB-3334')
            self.assertEqual(rule.last_value, 3333)
            save.assert_called_once_with(update_fields=['prefix'])

    def test_invalid_prefix_and_counter_changes_rejected(self):
        for data in ({'prefix': ''}, {'prefix': 'ab'}, {'prefix': 'ZF\n'}, {'prefix': None}, {'prefix': 'A-B'}, {'prefix': '1AB'}, {'prefix': 'A'*13}, {'prefix': 'AB', 'last_value': 1}, {'prefix': 'AB', 'width': 1}, {}):
            with patch('apps.common.views.transaction.atomic', return_value=nullcontext()), patch('apps.common.views.locked_rule', return_value=NumberingRule(last_value=3333)):
                self.assertEqual(self.call(['numbering.manage'], 'patch', data).status_code, 400, data)

    def test_other_roles_do_not_receive_permission_by_default(self):
        self.assertIn('numbering.manage', DEFAULT_ROLE_PERMISSIONS['ADMIN'])
        for role, codes in DEFAULT_ROLE_PERMISSIONS.items():
            if role != 'ADMIN':
                self.assertNotIn('numbering.manage', codes, role)
