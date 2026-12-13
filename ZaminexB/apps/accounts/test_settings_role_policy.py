from contextlib import nullcontext
from types import SimpleNamespace
from unittest.mock import patch, MagicMock
from django.test import SimpleTestCase
from rest_framework.test import APIRequestFactory, force_authenticate
from .permissions import has_permission
from .permission_catalog import PERMISSION_CODES
from .views import LoginOptionsView, RolePermissionMatrixView, change_password_for_user
from apps.common.views import CompanySettingsView
from apps.crm.sms_api import SmsSettingsViewSet, SmsArchiveViewSet
from apps.crm.views import WorkflowSettingsViewSet


class SettingsRolePolicyTests(SimpleTestCase):
    def user(self, *roles, codes=PERMISSION_CODES):
        groups = MagicMock()
        groups.all.return_value = [SimpleNamespace(name=role) for role in roles]
        groups.values_list.return_value = codes
        return SimpleNamespace(is_authenticated=True, is_active=True, is_superuser=False, groups=groups, pk=1)

    def call(self, view, user, method='get', data=None):
        request = getattr(APIRequestFactory(), method)('/', data=data or {}, format='json')
        force_authenticate(request, user=user)
        return view(request)

    def test_technical_permissions_are_explicitly_grantable_and_revocable(self):
        for role in ['AGENT', 'RANGE_MANAGER', 'INTERNAL_MANAGER', 'GENERAL_MANAGER']:
            for code in ['sms.manage', 'login.settings', 'role.manage']:
                self.assertTrue(has_permission(self.user(role), code), (role, code))
                self.assertFalse(has_permission(self.user(role, codes=[]), code), (role, code))
        self.assertTrue(has_permission(self.user('SYSTEM_MANAGER'), 'sms.manage'))

    def test_business_settings_follow_explicit_grants(self):
        for code in ['company.edit', 'workflow.manage', 'notification.manage']:
            self.assertTrue(has_permission(self.user('RANGE_MANAGER'), code))
            self.assertTrue(has_permission(self.user('AGENT'), code))
            self.assertTrue(has_permission(self.user('GENERAL_MANAGER', 'RANGE_MANAGER'), code))
            self.assertFalse(has_permission(self.user('INTERNAL_MANAGER', codes=[]), code))

    def test_status_and_archive_do_not_grant_technical_configuration(self):
        general = self.user('GENERAL_MANAGER', codes=['system.status', 'sms.archive'])
        with patch('apps.accounts.views.active_login_method', return_value='password'), patch('apps.accounts.views.is_sms_configured', return_value=False):
            self.assertEqual(self.call(LoginOptionsView.as_view(), general).status_code, 200)
        self.assertEqual(self.call(LoginOptionsView.as_view(), general, 'patch', {'method':'sms'}).status_code, 403)
        for action in ['current', 'reveal_key']:
            self.assertEqual(self.call(SmsSettingsViewSet.as_view({'get': action}), general).status_code, 403)
        self.assertEqual(self.call(SmsSettingsViewSet.as_view({'patch':'current'}), general, 'patch').status_code, 403)

    def test_personal_password_without_profile_permission(self):
        user = self.user('AGENT', codes=[])
        user.check_password = MagicMock(return_value=True)
        user.set_password = MagicMock()
        user.save = MagicMock()
        request = SimpleNamespace(user=user, session=SimpleNamespace(session_key='test-only'), data={'current_password':'test-only', 'new_password':'test-new-only'})
        with patch('apps.accounts.views.update_session_auth_hash'), patch('apps.common.session_security.flush_user_sessions'):
            response = change_password_for_user(request)
        self.assertEqual(response.status_code, 200)
        user.set_password.assert_called_once_with('test-new-only')

    def test_wrong_current_password_still_rejected(self):
        user = self.user('AGENT', codes=[])
        user.check_password = MagicMock(return_value=False)
        response = change_password_for_user(SimpleNamespace(user=user, data={'current_password':'wrong-test', 'new_password':'new-test-only'}))
        self.assertEqual(response.status_code, 400)

    def test_direct_company_write_denied_for_range_manager(self):
        self.assertEqual(self.call(CompanySettingsView.as_view(), self.user('RANGE_MANAGER', codes=[]), 'patch', {'companyName':'آزمایشی'}).status_code, 403)

    def test_archive_permission_is_independent_and_revocable(self):
        for role in ['RANGE_MANAGER', 'INTERNAL_MANAGER', 'GENERAL_MANAGER']:
            self.assertEqual(self.call(SmsArchiveViewSet.as_view({'get':'list'}), self.user(role, codes=['notification.manage'])).status_code, 403)
        self.assertTrue(has_permission(self.user('AGENT', codes=['sms.archive']), 'sms.archive'))

    def test_role_matrix_get_denied_without_permission(self):
        for role in ['AGENT', 'RANGE_MANAGER', 'GENERAL_MANAGER', 'INTERNAL_MANAGER']:
            self.assertEqual(self.call(RolePermissionMatrixView.as_view(), self.user(role, codes=[])).status_code, 403)

    def test_sms_queue_records_event_scope(self):
        from apps.crm.services.sms_notifications import _queue
        for subject_type, subject in [
            ('inquiry', SimpleNamespace(pk=3, sales_range_id=42)),
            ('property', SimpleNamespace(pk=3, sales_range_id=42)),
            ('share', SimpleNamespace(pk=3, inquiry=SimpleNamespace(sales_range_id=42))),
        ]:
            with patch('apps.crm.services.sms_notifications.SmsProviderSettings.get_solo', return_value=SimpleNamespace(notification_enabled=True)), patch('apps.notifications.policy.enabled', return_value=True), patch('apps.crm.services.sms_notifications.encrypt_secret', return_value='test-only'), patch('apps.crm.services.sms_notifications.models.SmsNotification.objects.get_or_create') as create:
                _queue('expert', subject_type, subject, 'test-only', {}, 'test-only')
            self.assertEqual(create.call_args.kwargs['defaults']['sales_range_id_snapshot'], 42)

    def test_matrix_patch_accepts_and_revokes_previously_denied_grants(self):
        for role_code in ['GENERAL_MANAGER', 'INTERNAL_MANAGER', 'RANGE_MANAGER', 'AGENT', 'FINANCE']:
            role = MagicMock(code=role_code, is_locked=False)
            for codes in [['company.edit', 'login.settings', 'sms.manage', 'role.manage', 'basics.manage', 'finance.manage'], []]:
                with patch('apps.accounts.views.Role.objects.filter') as roles, patch('apps.accounts.views.RolePermission.objects.filter', return_value=codes), patch.object(RolePermissionMatrixView, '_payload', return_value={}):
                    roles.return_value.first.return_value = role
                    response = self.call(RolePermissionMatrixView.as_view(), self.user('SYSTEM_MANAGER'), 'patch', {'role': role_code, 'permissions': codes})
                self.assertEqual(response.status_code, 200)
                role.permissions.set.assert_called_with(codes)

    def test_missing_permission_database_record_is_not_silently_discarded(self):
        role = MagicMock(code='RANGE_MANAGER', is_locked=False)
        with patch('apps.accounts.views.Role.objects.filter') as roles, patch('apps.accounts.views.RolePermission.objects.filter', return_value=[]):
            roles.return_value.first.return_value = role
            response = self.call(RolePermissionMatrixView.as_view(), self.user('SYSTEM_MANAGER'), 'patch', {'role': 'RANGE_MANAGER', 'permissions': ['sms.archive']})
        self.assertEqual(response.status_code, 400)
        role.permissions.set.assert_not_called()

    def test_system_role_remains_locked(self):
        role = SimpleNamespace(code='ADMIN', is_locked=True)
        with patch('apps.accounts.views.Role.objects.filter') as roles:
            roles.return_value.first.return_value = role
            response = self.call(RolePermissionMatrixView.as_view(), self.user('SYSTEM_MANAGER'), 'patch', {'role': 'ADMIN', 'permissions': []})
        self.assertEqual(response.status_code, 400)

    def test_internal_financial_scopes_follow_grants_without_database(self):
        from apps.crm.services.access import scoped_contract_queryset, scoped_commission_queryset
        for function, model, code in [(scoped_contract_queryset, 'Contract', 'contract.view'), (scoped_commission_queryset, 'Commission', 'finance.view')]:
            with patch(f'apps.crm.services.access.models.{model}.objects.all') as query:
                function(self.user('INTERNAL_MANAGER', codes=[]))
                query.return_value.none.assert_called_once()
            with patch(f'apps.crm.services.access.models.{model}.objects.all') as query:
                self.assertIs(function(self.user('INTERNAL_MANAGER', codes=[code])), query.return_value)
                query.return_value.none.assert_not_called()

    def test_notification_page_uses_its_own_permission(self):
        for role in ['AGENT', 'RANGE_MANAGER', 'INTERNAL_MANAGER', 'GENERAL_MANAGER']:
            with patch('apps.crm.views.models.WorkflowSettings.load'), patch('apps.crm.views.serializers.WorkflowNotificationsSerializer') as serializer:
                serializer.return_value.data = {'notification_catalog': []}
                response = self.call(WorkflowSettingsViewSet.as_view({'get': 'notifications'}), self.user(role, codes=['notification.manage']))
                self.assertEqual(response.status_code, 200)
            response = self.call(WorkflowSettingsViewSet.as_view({'get': 'notifications'}), self.user(role, codes=['workflow.manage']))
            self.assertEqual(response.status_code, 403)

    def test_workflow_permission_cannot_change_notification_settings(self):
        response = self.call(WorkflowSettingsViewSet.as_view({'patch':'current'}), self.user('RANGE_MANAGER', codes=['workflow.manage']), 'patch', {'automatic_tasks_enabled': False})
        self.assertEqual(response.status_code, 403)

    def test_notification_permission_cannot_change_other_workflow_fields(self):
        response = self.call(WorkflowSettingsViewSet.as_view({'patch':'notifications'}), self.user('RANGE_MANAGER', codes=['notification.manage']), 'patch', {'default_assignment_due_days': 1})
        self.assertEqual(response.status_code, 400)

    def test_notification_page_patch_with_only_its_permission(self):
        actor = self.user('AGENT', codes=['automation.manage'])
        with patch('apps.crm.views.transaction.atomic', side_effect=nullcontext), patch('apps.crm.workflow_policy.locked_settings'), patch('apps.crm.views.serializers.WorkflowNotificationsSerializer') as serializer:
            serializer.return_value.data = {'automatic_tasks_enabled': False}
            response = self.call(WorkflowSettingsViewSet.as_view({'patch':'notifications'}), actor, 'patch', {'automatic_tasks_enabled': False})
        self.assertEqual(response.status_code, 200)
        serializer.return_value.save.assert_called_once_with(updated_by=actor)

    def test_automation_texts_require_automation_permission(self):
        response = self.call(WorkflowSettingsViewSet.as_view({'patch':'current'}), self.user('RANGE_MANAGER', codes=['workflow.manage']), 'patch', {'automation_preferences': {}})
        self.assertEqual(response.status_code, 403)
        actor = self.user('AGENT', codes=['automation.manage'])
        with patch('apps.crm.views.transaction.atomic', side_effect=nullcontext), patch('apps.crm.workflow_policy.locked_settings'), patch('apps.crm.views.serializers.WorkflowNotificationsSerializer') as serializer:
            serializer.return_value.data = {'automation_preferences': {}}
            response = self.call(WorkflowSettingsViewSet.as_view({'patch':'notifications'}), actor, 'patch', {'automation_preferences': {}})
        self.assertEqual(response.status_code, 200)
        serializer.return_value.save.assert_called_once_with(updated_by=actor)

    def test_automation_is_a_separate_grantable_permission(self):
        self.assertIn('automation.manage', PERMISSION_CODES)
        for role in ['GENERAL_MANAGER','INTERNAL_MANAGER','RANGE_MANAGER','AGENT']:
            self.assertFalse(has_permission(self.user(role,codes=['notification.manage']), 'automation.manage'))
            denied=self.call(WorkflowSettingsViewSet.as_view({'patch':'notifications'}),self.user(role,codes=['notification.manage']),'patch',{'automatic_tasks_enabled':False})
            self.assertEqual(denied.status_code,403)
            actor=self.user(role,codes=['automation.manage'])
            with patch('apps.crm.views.transaction.atomic',side_effect=nullcontext),patch('apps.crm.workflow_policy.locked_settings'),patch('apps.crm.views.serializers.WorkflowNotificationsSerializer') as serializer:
                serializer.return_value.data={'automation_preferences':{}}
                response=self.call(WorkflowSettingsViewSet.as_view({'patch':'notifications'}),actor,'patch',{'automation_preferences':{}})
            self.assertEqual(response.status_code,200)
            self.assertFalse(has_permission(self.user(role,codes=[]),'automation.manage'))
        self.assertTrue(has_permission(self.user('SYSTEM_MANAGER',codes=[]),'automation.manage'))

    def test_delegated_company_and_sms_permissions_reach_their_views(self):
        actor=self.user('AGENT', codes=['company.edit', 'sms.manage'])
        with patch('apps.common.views.CompanySettings.get_solo'), patch('apps.common.views.CompanySettingsSerializer') as serializer:
            serializer.return_value.data = {'companyName':'آزمایشی'}
            response=self.call(CompanySettingsView.as_view(),actor,'patch',{'companyName':'آزمایشی'})
        self.assertEqual(response.status_code,200)
        serializer.return_value.save.assert_called_once()
        obj=SimpleNamespace(smsir_api_key='',kavenegar_api_key='')
        with patch('apps.crm.sms_api.SmsProviderSettings.get_solo',return_value=obj), patch('apps.crm.sms_api.NotificationSettingsSerializer') as serializer:
            serializer.return_value.data={}
            response=self.call(SmsSettingsViewSet.as_view({'get':'current'}),actor)
        self.assertEqual(response.status_code,200)

    def test_notification_endpoint_is_registered_with_the_router(self):
        from django.urls import resolve
        callback=resolve('/crm/api/workflow-settings/notifications/').func
        self.assertIs(callback.cls, WorkflowSettingsViewSet)
        self.assertEqual(callback.actions['get'], 'notifications')
        self.assertEqual(callback.actions['patch'], 'notifications')

    def test_status_response_is_allowlisted(self):
        obj = SimpleNamespace(notification_enabled=True, smsir_api_key='test-only', kavenegar_api_key='')
        with patch('apps.crm.sms_api.SmsProviderSettings.get_solo', return_value=obj):
            response = self.call(SmsSettingsViewSet.as_view({'get':'status'}), self.user('GENERAL_MANAGER', codes=['system.status']))
        self.assertEqual(set(response.data), {'notification_enabled', 'smsir_configured', 'kavenegar_configured'})


from django.test import TestCase
from django.contrib.auth.models import Group, Permission
from apps.common.testing import CRMAPIClient
from .models import User, SalesRange
from apps.crm.models import SmsNotification


class SettingsRoleDatabaseTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.manager = User.objects.create_user(username='settings-range آزمایشی', role='RANGE_MANAGER')
        cls.internal = User.objects.create_user(username='settings-internal آزمایشی', role='INTERNAL_MANAGER')
        cls.general = User.objects.create_user(username='settings-general آزمایشی', role='GENERAL_MANAGER')
        cls.own = SalesRange.objects.create(name='تنظیمات رنج آزمایشی')
        cls.other = SalesRange.objects.create(name='تنظیمات رنج دیگر آزمایشی')
        cls.own.managers.add(cls.manager, cls.internal)
        Group.objects.get(name='RANGE_MANAGER').permissions.add(Permission.objects.get(codename='sms.archive'))
        cls.rows = [SmsNotification.objects.create(event_key=f'settings-test-{i}', kind='expert', subject_type='inquiry', subject_id=987654, sales_range_id_snapshot=range_id) for i, range_id in enumerate([cls.own.pk, cls.other.pk, None])]

    def api(self, user):
        client = CRMAPIClient()
        client.force_authenticate(user)
        return client

    def test_scoped_archive_list_and_detail_for_range(self):
        for user in [self.manager]:
            client = self.api(user)
            response = client.get('/crm/api/sms-archive/')
            self.assertEqual(response.status_code, 200)
            self.assertEqual([row['id'] for row in response.data['results']], [self.rows[0].pk])
            for row in self.rows[1:]:
                self.assertEqual(client.get(f'/crm/api/sms-archive/{row.pk}/').status_code, 404)

    def test_internal_archive_matches_company_scope_and_requires_archive_grant(self):
        client = self.api(self.internal)
        self.assertEqual(client.get('/crm/api/sms-archive/').data['count'], 3)
        self.assertEqual(client.get(f'/crm/api/sms-archive/{self.rows[1].pk}/').status_code, 200)
        self.assertEqual(client.get('/crm/api/sms-settings/current/').status_code, 403)
        Group.objects.get(name='INTERNAL_MANAGER').permissions.remove(Permission.objects.get(codename='sms.archive'))
        client = self.api(User.objects.get(pk=self.internal.pk))
        self.assertEqual(client.get('/crm/api/sms-archive/').status_code, 403)
        self.assertEqual(client.get(f'/crm/api/sms-archive/{self.rows[1].pk}/').status_code, 403)

    def test_general_archive_is_global_but_configuration_is_denied(self):
        client = self.api(self.general)
        self.assertEqual(client.get('/crm/api/sms-archive/').data['count'], 3)
        self.assertEqual(client.get('/crm/api/sms-settings/current/').status_code, 403)

    def test_membership_revocation_removes_archive_scope(self):
        self.own.managers.remove(self.manager)
        self.assertEqual(self.api(self.manager).get('/crm/api/sms-archive/').data['count'], 0)

    def test_internal_range_access_has_global_scope_but_requires_explicit_grant(self):
        client = self.api(self.internal)
        self.assertCountEqual([row['id'] for row in client.get('/accounts/ranges/').data], [self.own.pk,self.other.pk])
        group=Group.objects.get(name='INTERNAL_MANAGER')
        group.permissions.remove(Permission.objects.get(codename='scope.edit'))
        self.assertEqual(client.patch(f'/accounts/ranges/{self.other.pk}/', {'name':'نباید تغییر کند آزمایشی'}, format='json').status_code, 403)
        group.permissions.remove(Permission.objects.get(codename='scope.view'))
        self.assertEqual(client.get('/accounts/ranges/').status_code,403)

    def test_notification_page_grant_and_revoke_reaches_database(self):
        group = Group.objects.get(name='RANGE_MANAGER')
        permission = Permission.objects.get(codename='notification.manage')
        group.permissions.remove(permission)
        client = self.api(self.manager)
        url = '/crm/api/workflow-settings/notifications/'
        self.assertEqual(client.get(url).status_code, 403)
        group.permissions.add(permission)
        response = client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertNotIn('default_assignment_due_days', response.data)
        self.assertEqual(client.patch(url, {'automatic_tasks_enabled': False}, format='json').status_code, 403)
        self.assertEqual(client.patch(url, {'notification_preferences': {}}, format='json').status_code, 200)
        self.assertEqual(client.patch(url, {'default_assignment_due_days': 1}, format='json').status_code, 400)
        group.permissions.remove(permission)
        self.assertEqual(client.get(url).status_code, 403)

    def test_automation_default_matrix_grant_and_revoke(self):
        permission=Permission.objects.get(codename='automation.manage')
        self.assertFalse(Group.objects.filter(permissions=permission).exclude(name='SYSTEM_MANAGER').exists())
        payload=RolePermissionMatrixView()._payload(self.general)
        self.assertTrue(any(row['code']=='automation.manage' for row in payload['permissions']))
        for row in payload['roles']:
            self.assertEqual('automation.manage' in row['permissions'],row['isLocked'])
        group=Group.objects.get(name='RANGE_MANAGER')
        group.permissions.remove(Permission.objects.get(codename='notification.manage'))
        client=self.api(self.manager);url='/crm/api/workflow-settings/notifications/'
        self.assertEqual(client.get(url).status_code,403)
        group.permissions.add(permission)
        response=client.get(url)
        self.assertEqual(response.status_code,200)
        self.assertIn('automation_catalog',response.data)
        self.assertNotIn('notification_catalog',response.data)
        self.assertEqual(client.patch(url,{'automatic_tasks_enabled':False},format='json').status_code,200)
        self.assertEqual(client.patch(url,{'notification_preferences':{}},format='json').status_code,403)
        group.permissions.remove(permission)
        self.assertEqual(client.get(url).status_code,403)
        self.assertEqual(client.patch(url,{'automatic_tasks_enabled':True},format='json').status_code,403)
