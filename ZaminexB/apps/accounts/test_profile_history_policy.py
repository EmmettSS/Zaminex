from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase
from .profile_history import snapshot, record_changes, ensure_profile_writable
from .views import personal_profile_write_denial


class ProfileHistoryPolicyTests(SimpleTestCase):
    def test_read_only_roles_cannot_write_any_payload_even_when_granted(self):
        for role in ['AGENT', 'RANGE_MANAGER']:
            for data in [{}, {'notes': 'آزمایشی'}, {'first_name': 'آزمایشی'}]:
                request = SimpleNamespace(user=SimpleNamespace(role=role), data=data)
                with patch('apps.accounts.views.has_permission', return_value=True):
                    self.assertEqual(personal_profile_write_denial(request).status_code, 403)

    def test_managers_still_follow_grants_and_cannot_change_security_fields(self):
        for role in ['GENERAL_MANAGER', 'INTERNAL_MANAGER']:
            user = SimpleNamespace(role=role)
            with patch('apps.accounts.views.has_permission', return_value=True):
                self.assertIsNone(personal_profile_write_denial(SimpleNamespace(user=user, data={'first_name': 'آزمایشی'})))
                self.assertEqual(personal_profile_write_denial(SimpleNamespace(user=user, data={'password': 'excluded'})).status_code, 403)
            with patch('apps.accounts.views.has_permission', return_value=False):
                self.assertEqual(personal_profile_write_denial(SimpleNamespace(user=user, data={'first_name': 'آزمایشی'})).status_code, 403)

    def test_only_real_allowlisted_changes_are_recorded_with_actor(self):
        user = SimpleNamespace(first_name='قبل', last_name='آزمایشی', email='', username='actor',
                               get_full_name=lambda: 'مدیر آزمایشی')
        profile = SimpleNamespace(user=user, pk=7, user_id=8, full_name='قبل آزمایشی', mobile=None, branch='', notes='')
        before = snapshot(profile)
        request = SimpleNamespace(user=user)
        with patch('apps.accounts.profile_history.ActivityLog.objects.create') as create:
            record_changes(profile, before, request)
            create.assert_not_called()
            user.first_name = 'بعد'
            user.password = 'must never be included'
            record_changes(profile, before, request)
            payload = create.call_args.kwargs
            self.assertEqual(payload['user'], user)
            self.assertEqual(payload['metadata']['actor_name'], 'مدیر آزمایشی')
            self.assertEqual(payload['metadata']['changes'], [{'field':'first_name', 'label':'نام', 'old':'قبل', 'new':'بعد'}])
            self.assertNotIn('password', str(payload['metadata']))
            self.assertEqual(before['first_name'], 'قبل')

    def test_shared_staff_path_enforces_self_policy_without_blocking_manager_edits(self):
        from rest_framework.exceptions import PermissionDenied
        profile = SimpleNamespace(user_id=7)
        for role in ['AGENT', 'RANGE_MANAGER']:
            with self.assertRaises(PermissionDenied):
                ensure_profile_writable(profile, SimpleNamespace(user=SimpleNamespace(pk=7, role=role)))
        for role in ['GENERAL_MANAGER', 'INTERNAL_MANAGER']:
            ensure_profile_writable(profile, SimpleNamespace(user=SimpleNamespace(pk=7, role=role)))
        ensure_profile_writable(profile, SimpleNamespace(user=SimpleNamespace(pk=8, role='GENERAL_MANAGER')))
