from types import SimpleNamespace
from unittest.mock import MagicMock
from django.test import SimpleTestCase
from apps.accounts import permissions


class PermissionSnapshotTests(SimpleTestCase):
    def test_one_call_reads_permissions_once_and_next_call_sees_revocation(self):
        groups = MagicMock()
        groups.all.return_value = [SimpleNamespace(name='INTERNAL_MANAGER')]
        groups.values_list.return_value = ['task.view', 'task.manage']
        user = SimpleNamespace(is_authenticated=True, is_superuser=False, groups=groups)
        with permissions.permission_snapshot(user):
            for _ in range(10):
                self.assertTrue(permissions.has_permission(user, 'task.view'))
                self.assertTrue(permissions.user_is_general_manager(user))
        groups.all.assert_called_once()
        groups.values_list.assert_called_once()
        groups.values_list.return_value = []
        with permissions.permission_snapshot(user):
            self.assertFalse(permissions.has_permission(user, 'task.view'))
        self.assertEqual(groups.values_list.call_count, 2)

    def test_snapshot_never_applies_another_users_grants(self):
        def user(codes):
            groups = MagicMock()
            groups.all.return_value = [SimpleNamespace(name='AGENT')]
            groups.values_list.return_value = codes
            return SimpleNamespace(is_authenticated=True, is_superuser=False, groups=groups)
        allowed, denied = user(['task.view']), user([])
        with permissions.permission_snapshot(allowed):
            self.assertTrue(permissions.has_permission(allowed, 'task.view'))
            self.assertFalse(permissions.has_permission(denied, 'task.view'))
        self.assertFalse(permissions.has_permission(denied, 'task.view'))

    def test_exception_resets_snapshot(self):
        groups = MagicMock()
        groups.all.return_value = [SimpleNamespace(name='AGENT')]
        groups.values_list.return_value = ['task.view']
        user = SimpleNamespace(is_authenticated=True, is_superuser=False, groups=groups)
        with self.assertRaises(RuntimeError):
            with permissions.permission_snapshot(user):
                self.assertTrue(permissions.has_permission(user, 'task.view'))
                raise RuntimeError('آزمایشی')
        groups.values_list.return_value = []
        self.assertFalse(permissions.has_permission(user, 'task.view'))
