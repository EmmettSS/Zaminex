from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate
from .models import ConsultantProfile
from .views import ConsultantProfileViewSet
from .permission_catalog import DEFAULT_ROLE_PERMISSIONS, PERMISSION_DEFINITIONS


class ProfileCorePermissionTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username='profile-core آزمایشی', role='AGENT')
        self.profile = ConsultantProfile.objects.create(user=self.user, full_name='نام آزمایشی', branch='شعبه آزمایشی', mobile='09111111111')
        self.group = Group.objects.get(name='AGENT')
        self.permission = Permission.objects.get(codename='profile.edit')
        self.group.permissions.remove(self.permission)

    def call(self, data, detail=False):
        request = APIRequestFactory().patch('/', data, format='json')
        force_authenticate(request, self.user)
        if detail:
            return ConsultantProfileViewSet.as_view({'patch': 'partial_update'})(request, pk=self.profile.pk)
        return ConsultantProfileViewSet.as_view({'patch': 'me'})(request)

    def test_biography_is_read_only_without_core_permission(self):
        self.assertEqual(self.call({'notes': 'بیوگرافی آزمایشی'}).status_code, 403)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.notes, '')

    def test_core_fields_rejected_atomically_on_both_self_routes(self):
        for detail in [False, True]:
            for field, value in [('mobile', '09222222222'), ('email', 'test@example.test'), ('branch', 'شعبه دیگر'), ('first_name', 'نام دیگر'), ('full_name', 'نام دیگر')]:
                self.assertEqual(self.call({field: value, 'notes': 'نباید ذخیره شود'}, detail).status_code, 403)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.mobile, '09111111111')
        self.assertEqual(self.profile.notes, '')

    def test_detail_route_rejects_biography_without_grant(self):
        self.assertEqual(self.call({'notes': 'بیو آزمایشی'}, True).status_code, 403)

    def test_agent_and_range_manager_read_only_even_with_grant(self):
        for code in ['AGENT', 'RANGE_MANAGER']:
            self.user.groups.set([Group.objects.get(name=code)])
            Group.objects.get(name=code).permissions.add(self.permission)
            for detail in [False, True]:
                self.assertEqual(self.call({'notes': 'نباید ذخیره شود'}, detail).status_code, 403)
                self.assertEqual(self.call({'first_name': 'نباید ذخیره شود'}, detail).status_code, 403)
            request = APIRequestFactory().get('/')
            force_authenticate(request, self.user)
            self.assertEqual(ConsultantProfileViewSet.as_view({'get': 'me'})(request).status_code, 200)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.notes, '')

    def test_managers_history_contains_before_after_and_actor_without_noop(self):
        from apps.activity.models import ActivityLog
        for code in ['GENERAL_MANAGER', 'INTERNAL_MANAGER']:
            self.user.groups.set([Group.objects.get(name=code)])
            Group.objects.get(name=code).permissions.add(self.permission)
            self.user.refresh_from_db()
            self.profile.user = self.user
            before = self.user.first_name
            response = self.call({'first_name': code, 'last_name': 'آزمایشی', 'notes': 'یادداشت'})
            self.assertEqual(response.status_code, 200)
            logs = ActivityLog.objects.filter(target_id=self.profile.pk, metadata__event='profile_updated')
            log = logs.first()
            self.assertEqual(log.user_id, self.user.pk)
            self.assertIn({'field': 'first_name', 'label': 'نام', 'old': before, 'new': code}, log.metadata['changes'])
            self.assertEqual(response.data['profile_history'][0]['id'], log.pk)
            count = logs.count()
            self.assertEqual(self.call({'first_name': code}).status_code, 200)
            self.assertEqual(logs.count(), count)

    def test_second_change_keeps_previous_entry_and_failed_audit_rolls_back(self):
        from unittest.mock import patch
        from apps.activity.models import ActivityLog
        self.user.groups.set([Group.objects.get(name='GENERAL_MANAGER')])
        Group.objects.get(name='GENERAL_MANAGER').permissions.add(self.permission)
        self.assertEqual(self.call({'first_name': 'اول آزمایشی'}).status_code, 200)
        first = ActivityLog.objects.get(target_id=self.profile.pk, metadata__event='profile_updated')
        original_metadata = first.metadata
        self.assertEqual(self.call({'first_name': 'دوم آزمایشی'}).status_code, 200)
        first.refresh_from_db()
        self.assertEqual(first.metadata, original_metadata)
        self.assertEqual(ActivityLog.objects.filter(target_id=self.profile.pk, metadata__event='profile_updated').count(), 2)
        with patch('apps.accounts.serializers.record_changes', side_effect=RuntimeError('audit unavailable')):
            with self.assertRaises(RuntimeError):
                self.call({'first_name': 'نباید ذخیره شود'})
        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, 'دوم آزمایشی')

    def test_personal_route_cannot_write_staff_administration_fields(self):
        self.group.permissions.add(self.permission)
        for field, value in [('is_active', False), ('role', 'GENERAL_MANAGER'), ('hired_at', '2026-01-01'), ('username', 'other')]:
            self.assertEqual(self.call({field: value}).status_code, 403)

    def test_defaults_and_label(self):
        for role in ['AGENT', 'RANGE_MANAGER', 'FINANCE']:
            self.assertNotIn('profile.edit', DEFAULT_ROLE_PERMISSIONS[role])
        for role in ['ADMIN', 'GENERAL_MANAGER', 'INTERNAL_MANAGER']:
            self.assertIn('profile.edit', DEFAULT_ROLE_PERMISSIONS[role])
        self.assertEqual(next(row[1] for row in PERMISSION_DEFINITIONS if row[0] == 'profile.edit'), 'ویرایش اطلاعات اصلی پروفایل')

    def test_manager_defaults_can_edit_core_and_revoke(self):
        for code in ['GENERAL_MANAGER', 'INTERNAL_MANAGER']:
            user = get_user_model().objects.create_user(username=f'profile-{code} آزمایشی', role=code)
            ConsultantProfile.objects.create(user=user, full_name='مدیر آزمایشی', branch='شعبه مدیر')
            factory = APIRequestFactory()
            view = ConsultantProfileViewSet.as_view({'patch': 'me'})
            for granted in [True, False]:
                group = Group.objects.get(name=code)
                if granted:
                    group.permissions.add(self.permission)
                else:
                    group.permissions.remove(self.permission)
                request = factory.patch('/', {'email': 'manager@example.test'}, format='json')
                force_authenticate(request, user)
                self.assertEqual(view(request).status_code, 200 if granted else 403)

    def test_migration_defaults_are_applied_to_groups(self):
        for code in ['AGENT', 'RANGE_MANAGER', 'FINANCE']:
            self.assertFalse(Group.objects.get(name=code).permissions.filter(codename='profile.edit').exists())
        for code in ['SYSTEM_MANAGER', 'GENERAL_MANAGER', 'INTERNAL_MANAGER']:
            self.assertTrue(Group.objects.get(name=code).permissions.filter(codename='profile.edit').exists())
