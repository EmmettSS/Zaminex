from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase
from .permission_catalog import DEFAULT_ROLE_PERMISSIONS, PERMISSION_CODES, ROLE_DEFINITIONS
from .permissions import has_permission


class ManagementRolePolicyTests(SimpleTestCase):
    def test_three_independent_roles_and_labels(self):
        names = {code: name for code, name, *_ in ROLE_DEFINITIONS}
        self.assertEqual(names['ADMIN'], 'مدیر سیستم')
        self.assertEqual(names.get('GENERAL_MANAGER'), 'مدیر کل')
        self.assertEqual(names.get('INTERNAL_MANAGER'), 'مدیر داخلی')

    def test_defaults_match_manager_boundaries(self):
        general = DEFAULT_ROLE_PERMISSIONS.get('GENERAL_MANAGER', set())
        internal = DEFAULT_ROLE_PERMISSIONS.get('INTERNAL_MANAGER', set())
        for code in ['case.view', 'case.assign', 'staff.manage', 'workflow.manage', 'notification.manage']:
            self.assertIn(code, general)
            self.assertIn(code, internal)
        for code in ['basics.manage', 'dealtype.manage', 'contract_template.manage', 'role.manage']:
            self.assertNotIn(code, general)
            self.assertNotIn(code, internal)
        for code in ['contract.view', 'contract.manage', 'finance.view', 'finance.manage', 'finance.policy']:
            self.assertIn(code, general)
            self.assertNotIn(code, internal)

    def test_general_manager_has_no_unconditional_permission_bypass(self):
        user = SimpleNamespace(is_authenticated=True)
        with patch('apps.accounts.permissions.user_group_names', return_value={'GENERAL_MANAGER'}), patch('apps.accounts.permissions.permission_codes_for_user', return_value=set()):
            self.assertFalse(has_permission(user, 'basics.manage'))
            self.assertFalse(has_permission(user, 'unknown.permission'))

    def test_new_permissions_exist(self):
        self.assertTrue({'role.manage', 'workflow.manage', 'contract_template.manage', 'notification.manage'} <= set(PERMISSION_CODES))

from django.test import TestCase
from django.contrib.auth.models import Group, Permission
from apps.common.testing import CRMAPIClient as APIClient
from .models import User, StaffProfile


class ManagementRoleAccessTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.system = User.objects.create_user(username='system آزمایشی', role='ADMIN')
        cls.general = User.objects.create_user(username='general آزمایشی', role='GENERAL_MANAGER')
        cls.internal = User.objects.create_user(username='internal آزمایشی', role='INTERNAL_MANAGER')
        cls.agent = User.objects.create_user(username='agent آزمایشی', role='AGENT')
        for user in [cls.system, cls.general, cls.internal, cls.agent]:
            StaffProfile.objects.create(user=user, full_name=user.username)

    def api(self, user):
        client = APIClient()
        client.force_authenticate(user)
        return client

    def test_effective_permissions_follow_explicit_extra_grants(self):
        extra = Group.objects.create(name='extra آزمایشی')
        extra.permissions.set(Permission.objects.filter(codename__in=PERMISSION_CODES))
        self.general.groups.add(extra)
        self.internal.groups.add(extra)
        for user in [self.general, self.internal]:
            self.assertTrue(has_permission(user, 'basics.manage'))
            self.assertTrue(has_permission(user, 'role.manage'))
        self.assertTrue(has_permission(self.internal, 'contract.manage'))
        self.assertTrue(has_permission(self.internal, 'finance.view'))
        self.assertTrue(has_permission(self.general, 'contract.manage'))
        self.assertTrue(has_permission(self.system, 'basics.manage'))

    def test_roles_matrix_writable_only_by_system(self):
        for user in [self.general, self.internal]:
            response = self.api(user).get('/accounts/role-permissions/')
            self.assertEqual(response.status_code, 403)
            self.assertEqual(self.api(user).post('/accounts/role-permissions/', {'code':'NEW','name':'آزمایشی'}).status_code, 403)
        self.assertTrue(self.api(self.system).get('/accounts/role-permissions/').data['canEdit'])

    def test_internal_cannot_read_contract_or_financial_endpoints(self):
        for path in ['contracts', 'commissions', 'commission-policies', 'payments', 'finance/overview', 'contract-templates']:
            response = self.api(self.internal).get('/crm/api/' + path + '/')
            self.assertEqual(response.status_code, 403, (path, response.data))

    def test_both_managers_have_global_operational_scope(self):
        from .scoping import team_user_ids
        from .presentation import frontend_role_for
        for user, role in [(self.general,'general_manager'), (self.internal,'internal_manager')]:
            self.assertIsNone(team_user_ids(user))
            self.assertEqual(frontend_role_for(user), role)
            self.assertEqual(self.api(user).get('/crm/api/inquiries/').status_code, 200)

    def test_internal_mixed_reports_do_not_contain_contract_or_commission_data(self):
        for path in ['reports', 'dashboard/summary']:
            response = self.api(self.internal).get('/crm/api/'+path+'/', {'from':'2026-11-01','to':'2026-11-15'})
            self.assertEqual(response.status_code, 200, response.data)
            self.assertFalse(response.data.get('finance'))
            self.assertNotIn('contracts', response.data)
            self.assertNotIn('commissions', response.data)
            self.assertNotIn('contract_queue', response.data)
            self.assertNotIn('contracts', response.data.get('funnel', {}))
            self.assertFalse(any(x.get('key') == 'new_contracts' for x in response.data.get('metrics', [])))

    def test_managers_cannot_assign_roles_or_edit_privileged_accounts(self):
        for actor in [self.general, self.internal]:
            client = self.api(actor)
            response = client.patch(f'/accounts/consultants/{self.agent.staff_profile.pk}/', {'role':'RANGE_MANAGER'}, format='json')
            self.assertEqual(response.status_code, 403, response.data)
            response = client.patch(f'/crm/api/staff/{self.system.staff_profile.pk}/', {'version':1,'full_name':'changed آزمایشی'}, format='json')
            self.assertEqual(response.status_code, 404, response.data)

    def test_system_can_assign_new_management_base_role(self):
        response = self.api(self.system).patch(f'/accounts/consultants/{self.agent.staff_profile.pk}/', {'role':'INTERNAL_MANAGER'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.agent.refresh_from_db()
        self.assertEqual(self.agent.role, 'INTERNAL_MANAGER')

    def test_new_settings_permissions_are_enforced_after_revocation(self):
        group = Group.objects.get(name='GENERAL_MANAGER')
        group.permissions.remove(*Permission.objects.filter(codename__in=['workflow.manage','notification.manage']))
        for path in ['workflow-settings/current','sms-settings/current']:
            response = self.api(self.general).get('/crm/api/'+path+'/')
            self.assertEqual(response.status_code, 403, (path, response.data))

    def test_password_reset_cannot_take_over_a_system_manager(self):
        for actor in [self.general, self.internal]:
            response = self.api(actor).post(f'/common/api/admin-password-change/{self.system.pk}/', {'new_password':'new-test-password','confirm_password':'new-test-password'}, format='json')
            self.assertEqual(response.status_code, 403, response.data)

    def test_catalog_is_not_regranted_after_explicit_revocation(self):
        from django.apps import apps
        from .signals import ensure_permission_catalog
        group = Group.objects.get(name='GENERAL_MANAGER')
        permission = Permission.objects.get(codename='workflow.manage')
        group.permissions.remove(permission)
        ensure_permission_catalog(apps.get_app_config('accounts'))
        self.assertFalse(group.permissions.filter(pk=permission.pk).exists())

    def test_migration_preserves_legacy_group_memberships_and_custom_permissions(self):
        import importlib
        from django.apps import apps
        from django.db import connection
        from .models import Role
        seed = importlib.import_module('apps.accounts.migrations.0036_management_roles').seed
        # Recreate the precise pre-migration identity using test-only records.
        self.general.groups.clear()
        self.internal.groups.clear()
        Group.objects.filter(name__in=['GENERAL_MANAGER','INTERNAL_MANAGER']).delete()
        Role.objects.filter(code__in=['GENERAL_MANAGER','INTERNAL_MANAGER']).delete()
        group = Group.objects.get(name='SYSTEM_MANAGER')
        original_id = group.pk
        group.name = 'GENERAL_MANAGER'
        group.save(update_fields=['name'])
        custom = Group.objects.create(name='custom آزمایشی')
        custom.permissions.add(Permission.objects.get(codename='case.view'))
        self.agent.groups.add(custom)
        from django.db.models.signals import m2m_changed
        from .signals import synchronize_role_group_permissions
        m2m_changed.disconnect(synchronize_role_group_permissions, sender=Role.permissions.through)
        try:
            seed(apps, SimpleNamespace(connection=connection))
        finally:
            m2m_changed.connect(synchronize_role_group_permissions, sender=Role.permissions.through)
        self.assertEqual(Group.objects.get(name='SYSTEM_MANAGER').pk, original_id)
        self.assertEqual(self.system.role, 'ADMIN')
        self.assertTrue(self.agent.groups.filter(pk=custom.pk).exists())
        self.assertTrue(custom.permissions.filter(codename='case.view').exists())

    def test_ticket_recipients_include_both_new_manager_roles(self):
        from apps.tickets.access import is_active_recipient
        self.assertTrue(is_active_recipient(self.general))
        self.assertTrue(is_active_recipient(self.internal))

    def test_internal_cannot_delete_financial_activity_records(self):
        from apps.activity.models import ActivityLog
        operational = ActivityLog.objects.create(user=self.agent, action='create', target_type='property', target_id=1, description='آزمایشی')
        financial = ActivityLog.objects.create(user=self.agent, action='create', target_type='commission', target_id=1, description='آزمایشی')
        response = self.api(self.internal).delete('/common/api/activity-log/')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(ActivityLog.objects.filter(pk=operational.pk).exists())
        self.assertTrue(ActivityLog.objects.filter(pk=financial.pk).exists())

    def test_legacy_review_cannot_modify_system_manager_profile(self):
        profile = self.system.staff_profile
        profile.legacy_metadata = {'review_required':True, 'conflicting_fields':['mobile'], 'admin_profile':{'mobile':'09120000000'}}
        profile.save(update_fields=['legacy_metadata'])
        response = self.api(self.general).post(f'/crm/api/staff/{profile.pk}/review_legacy/', {'decision':'APPLY_ARCHIVE'}, format='json')
        self.assertEqual(response.status_code, 404, response.data)
        profile.refresh_from_db()
        self.assertTrue(profile.legacy_metadata['review_required'])

    def test_internal_notifications_hide_historical_financial_information(self):
        from apps.notifications.models import Notification
        from django.core.cache import cache
        cache.clear()
        visible = Notification.objects.create(user=self.internal, type='task_assigned', title='آزمایشی', message='عملیاتی')
        hidden = Notification.objects.create(user=self.internal, type='commission_pending', title='آزمایشی مالی', message='مبلغ محرمانه', metadata={'contract_id':12})
        response = self.api(self.internal).get('/common/api/notifications/')
        self.assertEqual(response.status_code, 200, response.data)
        text = str(response.data)
        self.assertNotIn('مبلغ محرمانه', text)
        self.assertNotIn('آزمایشی مالی', text)
        self.assertIn('عملیاتی', text)
        self.assertEqual(response.data['unreadCount'], 1)

    def test_notification_recipients_resolve_system_and_operational_roles(self):
        from apps.notifications.services import admin_recipients, permission_recipients
        self.assertIn(self.system, admin_recipients())
        self.assertIn(self.general, admin_recipients())
        self.assertNotIn(self.internal, admin_recipients())
        recipients = permission_recipients('finance.manage')
        self.assertIn(self.system, recipients)
        self.assertIn(self.general, recipients)
        self.assertNotIn(self.internal, recipients)
        self.assertIn(self.internal, permission_recipients('case.view'))

    def test_internal_notification_cache_is_invalidated_for_new_operational_events(self):
        from apps.notifications.services import invalidate_notification_cache
        from apps.notifications.models import Notification
        from django.core.cache import cache
        cache.clear()
        client = self.api(self.internal)
        self.assertEqual(client.get('/common/api/notifications/').data['unreadCount'], 0)
        Notification.objects.create(user=self.internal, type='task_assigned', title='آزمایشی', message='تازه')
        invalidate_notification_cache([self.internal.pk])
        self.assertEqual(client.get('/common/api/notifications/').data['unreadCount'], 1)
