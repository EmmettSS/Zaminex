from contextlib import contextmanager
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth.models import Group, Permission
from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.accounts.models import User
from apps.accounts.permission_catalog import DEFAULT_ROLE_PERMISSIONS
from apps.analytics import ai_service
from apps.common.ai_settings import AIAvailabilityView, AISettingsView
from apps.common.models import CompanySettings
from apps.crm.models import WorkflowSettings
from apps.crm.views import WorkflowSettingsViewSet


class AIControlsTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='ai-controls-test')
        self.group = Group.objects.create(name='AI_CONTROLS_TEST')
        self.user.groups.set([self.group])
        self.config = CompanySettings.get_solo()
        self.config.ai_enabled = True
        self.config.ai_api_base_url = 'https://mock.example/v1'
        self.config.ai_model = 'test-model'
        self.config.save()

    def grant(self, *codes):
        self.group.permissions.set(Permission.objects.filter(codename__in=codes))

    def call(self, view=AISettingsView, method='get', data=None):
        request = getattr(APIRequestFactory(), method)('/', data or {}, format='json')
        force_authenticate(request, self.user)
        return view.as_view()(request)

    def test_denies_ungranted_manager_before_read_or_write(self):
        self.user.groups.add(Group.objects.get_or_create(name='GENERAL_MANAGER')[0])
        self.grant()
        for method in ('get', 'patch'):
            with patch('apps.common.ai_settings.CompanySettings.get_solo') as load:
                self.assertEqual(self.call(method=method).status_code, 403)
                load.assert_not_called()

    def test_explicit_permission_and_revocation(self):
        self.grant('ai.manage')
        self.assertEqual(self.call().status_code, 200)
        self.grant()
        self.assertEqual(self.call().status_code, 403)
        self.assertEqual(self.call(method='patch', data={'ai_property_enabled': False}).status_code, 403)

    def test_default_system_permission_without_staff_auto_grants(self):
        self.assertIn('ai.manage', DEFAULT_ROLE_PERMISSIONS['ADMIN'])
        for role, codes in DEFAULT_ROLE_PERMISSIONS.items():
            if role != 'ADMIN':
                self.assertNotIn('ai.manage', codes)
        self.user.groups.add(Group.objects.get_or_create(name='SYSTEM_MANAGER')[0])
        self.assertEqual(self.call().status_code, 200)

    def test_payload_is_safe_and_defaults_preserve_existing_behavior(self):
        self.grant('ai.manage')
        response = self.call()
        self.assertEqual(set(response.data), {'ai_property_enabled', 'ai_staff_enabled', 'staff_ai_refresh_hours', 'service_enabled', 'service_configured'})
        self.assertTrue(response.data['ai_property_enabled'])
        self.assertTrue(response.data['ai_staff_enabled'])
        self.assertEqual(response.data['staff_ai_refresh_hours'], 1)

    def test_switches_are_independent_and_interval_is_persisted(self):
        self.grant('ai.manage')
        response = self.call(method='patch', data={'ai_property_enabled': False, 'staff_ai_refresh_hours': 24})
        self.assertEqual(response.status_code, 200)
        self.config.refresh_from_db()
        self.assertFalse(self.config.ai_property_enabled)
        self.assertTrue(self.config.ai_staff_enabled)
        self.assertEqual(WorkflowSettings.load().staff_ai_refresh_hours, 24)
        self.assertTrue(ai_service.is_ai_enabled('consultant'))
        self.assertTrue(ai_service.is_ai_enabled('staff'))
        self.assertFalse(ai_service.is_ai_enabled('property'))

    def test_invalid_or_unrelated_changes_are_rejected_atomically(self):
        self.grant('ai.manage')
        for invalid in ({}, {'ai_api_key': 'never-store'}, {'ai_enabled': False}, {'ai_property_enabled': None}, {'ai_property_enabled': 'false'}, {'staff_ai_refresh_hours': 0}, {'staff_ai_refresh_hours': 721}, {'staff_ai_refresh_hours': 1.5}):
            response = self.call(method='patch', data={'ai_staff_enabled': False, **invalid} if invalid else invalid)
            self.assertEqual(response.status_code, 400, invalid)
            self.config.refresh_from_db()
            self.assertTrue(self.config.ai_staff_enabled)

    def test_availability_does_not_require_management_or_expose_other_sections(self):
        self.assertEqual(self.call(AIAvailabilityView).status_code, 403)
        self.grant('property.view')
        self.assertEqual(self.call(AIAvailabilityView).data, {'property': True, 'staff': False})
        self.grant('consultant.analytics', 'property.view', 'listing.view', 'task.view', 'followup.view', 'deal.view')
        self.assertEqual(self.call(AIAvailabilityView).data, {'property': True, 'staff': True})
        self.config.ai_enabled = False
        self.config.save(update_fields=['ai_enabled'])
        self.assertEqual(self.call(AIAvailabilityView).data, {'property': False, 'staff': False})

    def test_disabled_entity_skips_cached_data_and_provider(self):
        self.config.ai_property_enabled = False
        self.config.ai_staff_enabled = False
        self.config.save()
        for entity in ('property', 'consultant', 'staff'):
            with patch.object(ai_service, '_read_cached') as cached, patch.object(ai_service, '_read_staff_cooldown') as cooldown, patch.object(ai_service, '_chat_completion') as provider:
                self.assertIsNone(ai_service.peek_cached_description({}, entity=entity, entity_id=1))
                with self.assertRaises(ai_service.AIDisabledError):
                    ai_service.get_cached_description({}, entity=entity, entity_id=1)
                with self.assertRaises(ai_service.AIDisabledError):
                    ai_service.generate_description({}, entity=entity)
                cached.assert_not_called()
                cooldown.assert_not_called()
                provider.assert_not_called()

    def test_direct_analysis_endpoint_rejects_disabled_before_report_data(self):
        from apps.analytics.views import AIInsightView
        self.config.ai_staff_enabled = False
        self.config.save()
        self.user.is_superuser = True
        request = APIRequestFactory().post('/')
        force_authenticate(request, self.user)
        with patch('apps.analytics.views._consultant_ai_data') as report:
            response = AIInsightView.as_view()(request, entity='staff', pk=1)
        self.assertEqual((response.status_code, response.data['code']), (503, 'ai_disabled'))
        report.assert_not_called()

    def test_staff_permission_requirements_precede_policy_or_report_reads(self):
        from apps.analytics.views import AIInsightView
        self.grant('consultant.analytics')
        request = APIRequestFactory().post('/')
        force_authenticate(request, self.user)
        with patch.object(ai_service, 'is_ai_enabled') as policy:
            response = AIInsightView.as_view()(request, entity='staff', pk=1)
        self.assertEqual(response.status_code, 403)
        policy.assert_not_called()

    def test_workflow_permission_cannot_bypass_ai_management(self):
        self.grant('workflow.manage')
        request = APIRequestFactory().patch('/', {'staff_ai_refresh_hours': 24}, format='json')
        force_authenticate(request, self.user)
        response = WorkflowSettingsViewSet.as_view({'patch': 'current'})(request)
        self.assertEqual(response.status_code, 403)

    def test_workflow_read_hides_interval_without_ai_permission(self):
        self.grant('workflow.manage')
        request = APIRequestFactory().get('/')
        force_authenticate(request, self.user)
        response = WorkflowSettingsViewSet.as_view({'get': 'current'})(request)
        self.assertEqual(response.status_code, 200)
        self.assertNotIn('staff_ai_refresh_hours', response.data)

    def test_disabling_staff_preserves_property_and_global_off_dominates(self):
        self.config.ai_staff_enabled = False
        self.config.save()
        self.assertTrue(ai_service.is_ai_enabled('property'))
        self.assertFalse(ai_service.is_ai_enabled('staff'))
        self.assertFalse(ai_service.is_ai_enabled('consultant'))
        self.assertFalse(ai_service.is_ai_enabled('unknown'))
        self.config.ai_enabled = False
        self.config.save()
        self.assertFalse(ai_service.is_ai_enabled('property'))

    def test_disabled_while_waiting_for_lock_does_not_read_or_generate(self):
        @contextmanager
        def lock(*args, **kwargs):
            self.config.ai_property_enabled = False
            self.config.save(update_fields=['ai_property_enabled'])
            yield True

        with patch.object(ai_service, '_read_cached', return_value=None) as cached, patch.object(ai_service.cache_utils, 'with_lock', side_effect=lock), patch.object(ai_service, 'generate_description') as generate:
            with self.assertRaises(ai_service.AIDisabledError):
                ai_service.get_cached_description({}, entity='property', entity_id=1)
            self.assertEqual(cached.call_count, 1)
            generate.assert_not_called()

    def test_stale_company_edit_cannot_reenable_ai_policy(self):
        from apps.common.serializers import CompanySettingsSerializer
        stale = CompanySettings.get_solo()
        CompanySettings.objects.filter(pk=1).update(ai_property_enabled=False, ai_staff_enabled=False)
        serializer = CompanySettingsSerializer(stale, data={'companyName': 'شرکت آزمایشی'}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        serializer.save()
        self.config.refresh_from_db()
        self.assertFalse(self.config.ai_property_enabled)
        self.assertFalse(self.config.ai_staff_enabled)
        self.assertEqual(self.config.company_name, 'شرکت آزمایشی')

    def test_stale_admin_forms_preserve_new_policy_switches(self):
        from django.contrib import admin
        from apps.common.admin import CompanySettingsAdmin, AIConfigurationAdmin
        from apps.common.models import AIConfiguration
        for model, admin_class, field, value in (
            (CompanySettings, CompanySettingsAdmin, 'company_name', 'شرکت آزمایشی'),
            (AIConfiguration, AIConfigurationAdmin, 'ai_model', 'test-new'),
        ):
            CompanySettings.objects.filter(pk=1).update(ai_staff_enabled=True)
            stale = model.get_solo()
            CompanySettings.objects.filter(pk=1).update(ai_staff_enabled=False)
            setattr(stale, field, value)
            admin_class(model, admin.site).save_model(None, stale, SimpleNamespace(changed_data=[field]), change=True)
            self.config.refresh_from_db()
            self.assertFalse(self.config.ai_staff_enabled)
            self.assertEqual(getattr(self.config, field), value)
