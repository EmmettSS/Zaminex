import secrets
from django.test import TestCase
from django.urls import resolve
from rest_framework.test import APIRequestFactory, force_authenticate
from .models import User, ConsultantProfile


class StaffSecurityTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.people = {}
        for role in ('ADMIN', 'GENERAL_MANAGER', 'INTERNAL_MANAGER', 'RANGE_MANAGER', 'AGENT', 'FINANCE'):
            user = User.objects.create_user(username='test-staff-' + role, role=role)
            profile, _ = ConsultantProfile.objects.get_or_create(user=user, defaults={'full_name': 'آزمایشی'})
            cls.people[role] = (user, profile)

    def call(self, actor, path, method='get', data=None):
        request = getattr(APIRequestFactory(), method)(path, data=data or {}, format='json')
        force_authenticate(request, user=self.people[actor][0])
        match = resolve(path)
        return match.func(request, **match.kwargs)

    def test_internal_manager_cannot_retrieve_or_edit_general_manager(self):
        profile = self.people['GENERAL_MANAGER'][1]
        for prefix in ('staff', 'consultants'):
            for method in ('get', 'patch', 'delete'):
                response = self.call('INTERNAL_MANAGER', f'/accounts/{prefix}/{profile.pk}/', method)
                self.assertEqual(response.status_code, 404)

    def test_internal_manager_list_excludes_higher_roles_even_with_secondary_agent_group(self):
        from django.contrib.auth.models import Group
        self.people['GENERAL_MANAGER'][0].groups.add(Group.objects.get_or_create(name='AGENT')[0])
        response = self.call('INTERNAL_MANAGER', '/accounts/staff/')
        rows = response.data.get('results', []) if isinstance(response.data, dict) else response.data
        self.assertNotIn(self.people['GENERAL_MANAGER'][1].pk, [row['id'] for row in rows])

    def test_admin_can_reset_password_without_current_password(self):
        user, profile = self.people['AGENT']
        password = secrets.token_urlsafe(24)
        response = self.call('ADMIN', f'/accounts/staff/{profile.pk}/set-password/', 'post', {'new_password': password, 'confirm_password': password})
        self.assertEqual(response.status_code, 200, response.data)
        user.refresh_from_db()
        self.assertTrue(user.check_password(password))
        self.assertNotIn(password, str(response.data))

    def test_non_admin_cannot_reset_and_invalid_password_does_not_change_hash(self):
        user, profile = self.people['AGENT']
        original = user.password
        for actor, payload, expected in [('INTERNAL_MANAGER', {}, 403), ('ADMIN', {'new_password': 'x', 'confirm_password': 'y'}, 400)]:
            response = self.call(actor, f'/accounts/staff/{profile.pk}/set-password/', 'post', payload)
            self.assertEqual(response.status_code, expected)
            user.refresh_from_db()
            self.assertEqual(user.password, original)

    def test_profile_update_keeps_password_and_never_returns_it(self):
        user, profile = self.people['AGENT']
        original = user.password
        response = self.call('ADMIN', f'/accounts/staff/{profile.pk}/', 'patch', {'notes': 'آزمایشی'})
        self.assertEqual(response.status_code, 200)
        user.refresh_from_db()
        self.assertEqual(user.password, original)
        self.assertNotIn('password', response.data)

    def test_grant_and_revoke_password_permission_with_hierarchy_enforced(self):
        from django.contrib.auth.models import Group, Permission
        group = Group.objects.get(name='INTERNAL_MANAGER')
        permission = Permission.objects.get(codename='consultant.password_reset')
        group.permissions.add(permission)
        password = secrets.token_urlsafe(24)
        payload = {'new_password': password, 'confirm_password': password}
        target = self.people['AGENT'][1]
        response = self.call('INTERNAL_MANAGER', f'/accounts/staff/{target.pk}/set-password/', 'post', payload)
        self.assertEqual(response.status_code, 200, response.data)
        higher = self.people['GENERAL_MANAGER'][1]
        response = self.call('INTERNAL_MANAGER', f'/accounts/staff/{higher.pk}/set-password/', 'post', payload)
        self.assertEqual(response.status_code, 404)
        group.permissions.remove(permission)
        response = self.call('INTERNAL_MANAGER', f'/accounts/staff/{target.pk}/set-password/', 'post', payload)
        self.assertEqual(response.status_code, 403)

    def test_analytics_cannot_bypass_hidden_higher_employee(self):
        profile = self.people['GENERAL_MANAGER'][1]
        response = self.call('INTERNAL_MANAGER', f'/common/api/analytics/staff/{profile.pk}/')
        self.assertEqual(response.status_code, 404)

    def test_range_membership_does_not_expose_a_higher_role(self):
        from .models import SalesRange
        from django.contrib.auth.models import Group, Permission
        # This test isolates hierarchy/scope; directory authorization is explicit.
        Group.objects.get(name='RANGE_MANAGER').permissions.add(Permission.objects.get(codename='staff.manage'))
        sales_range = SalesRange.objects.create(name='آزمایشی')
        sales_range.managers.add(self.people['RANGE_MANAGER'][0])
        sales_range.members.add(self.people['INTERNAL_MANAGER'][0], self.people['AGENT'][0])
        profile = self.people['INTERNAL_MANAGER'][1]
        response = self.call('RANGE_MANAGER', f'/accounts/staff/{profile.pk}/')
        self.assertEqual(response.status_code, 404)
        response = self.call('RANGE_MANAGER', f'/accounts/staff/{self.people["AGENT"][1].pk}/')
        self.assertEqual(response.status_code, 200)

    def test_permission_is_visible_in_roles_and_not_granted_by_default(self):
        from .permissions import has_permission
        response = self.call('ADMIN', '/accounts/role-permissions/')
        self.assertEqual(response.status_code, 200)
        self.assertIn('consultant.password_reset', [item['code'] for item in response.data['permissions']])
        self.assertFalse(has_permission(self.people['INTERNAL_MANAGER'][0], 'consultant.password_reset'))

    def test_password_reset_invalidates_target_sessions_only(self):
        from django.contrib.sessions.backends.db import SessionStore
        from django.contrib.sessions.models import Session
        user, profile = self.people['AGENT']
        target_session = SessionStore()
        target_session['_auth_user_id'] = str(user.pk)
        target_session.save()
        other_session = SessionStore()
        other_session['_auth_user_id'] = str(self.people['ADMIN'][0].pk)
        other_session.save()
        password = secrets.token_urlsafe(24)
        response = self.call('ADMIN', f'/accounts/staff/{profile.pk}/set-password/', 'post', {'new_password': password, 'confirm_password': password})
        self.assertEqual(response.status_code, 200)
        self.assertFalse(Session.objects.filter(session_key=target_session.session_key).exists())
        self.assertTrue(Session.objects.filter(session_key=other_session.session_key).exists())
