from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase
from rest_framework.test import APIRequestFactory, force_authenticate
from apps.common.document_search import can_view_document
from apps.common.views import DocumentSearchView
from apps.accounts.models import SmsProviderSettings
from apps.crm.sms_api import NotificationSettingsSerializer


class DocumentAccessTests(SimpleTestCase):
    def setUp(self):
        self.user = SimpleNamespace(is_authenticated=True, pk=55, role='AGENT')
        self.obj = SimpleNamespace(pk=7)
        self.gm = patch('apps.accounts.permissions.user_is_general_manager', return_value=False)
        self.gm.start()
        self.addCleanup(self.gm.stop)
        grant = patch("apps.accounts.permissions.permission_codes_for_user", return_value={"property.view", "inquiry.view", "case.view", "contract.view", "ticket.view"})
        grant.start()
        self.addCleanup(grant.stop)

    def test_each_document_uses_its_existing_visibility_policy(self):
        policies = [
            ('properties.property', 'apps.common.access.can_access_property'),
            ('crm.inquiry', 'apps.crm.services.can_view_case'),
            ('crm.propertyregistrationrequest', 'apps.crm.services.can_view_case'),
            ('tickets.ticket', 'apps.tickets.access.can_view_ticket'),
        ]
        for kind, target in policies:
            for allowed in [False, True]:
                with self.subTest(kind=kind, allowed=allowed), patch(target, return_value=allowed) as policy:
                    self.assertEqual(can_view_document(self.user, kind, self.obj), allowed)
                    policy.assert_called_once_with(self.user, self.obj)
        self.assertFalse(can_view_document(self.user, 'crm.inquiry', None))
        self.assertFalse(can_view_document(self.user, 'unknown', self.obj))

    def test_contract_uses_existing_retrieve_scope(self):
        with patch('apps.crm.views.ContractViewSet.get_queryset') as scope:
            scope.return_value.filter.return_value.exists.return_value = False
            self.assertFalse(can_view_document(self.user, 'crm.contract', self.obj))
            scope.return_value.filter.assert_called_once_with(pk=7)

    def test_authenticated_roles_reach_scoped_search(self):
        for role in ['AGENT', 'RANGE_MANAGER', 'FINANCE']:
            self.user.role = role
            request = APIRequestFactory().get('/', {'q':'ZF-1111'})
            force_authenticate(request, user=self.user)
            with patch('apps.common.document_search.find_documents', return_value={'results':[]}) as lookup:
                response = DocumentSearchView.as_view()(request)
                self.assertEqual(response.status_code, 200)
                lookup.assert_called_once_with('ZF-1111', user=self.user)


class LoginSmsSettingsTests(SimpleTestCase):
    def test_existing_login_fields_round_trip_without_exposing_keys(self):
        obj = SmsProviderSettings(smsir_template_id='111', smsir_api_key='secret')
        serializer = NotificationSettingsSerializer(obj)
        self.assertEqual(serializer.data['smsir_template_id'], '111')
        self.assertNotIn('smsir_api_key', serializer.data)
        serializer = NotificationSettingsSerializer(obj, data={'smsir_template_id':'222', 'kavenegar_template_name':'login'}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertEqual(serializer.validated_data['smsir_template_id'], '222')

    def test_invalid_login_template_is_rejected(self):
        serializer = NotificationSettingsSerializer(SmsProviderSettings(), data={'smsir_template_id':'invalid'}, partial=True)
        self.assertFalse(serializer.is_valid())
        self.assertIn('smsir_template_id', serializer.errors)

    def test_blank_keys_preserve_existing_secrets_and_new_keys_are_write_only(self):
        obj = SmsProviderSettings(smsir_api_key='existing')
        serializer = NotificationSettingsSerializer(obj, data={'smsir_api_key':'', 'kavenegar_api_key':'new-secret'}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertNotIn('smsir_api_key', serializer.validated_data)
        self.assertEqual(serializer.validated_data['kavenegar_api_key'], 'new-secret')
        self.assertNotIn('kavenegar_api_key', serializer.data)


class SmsKeyRevealTests(SimpleTestCase):
    def test_manager_can_explicitly_reveal_saved_key_without_response_caching(self):
        from apps.crm.sms_api import SmsSettingsViewSet
        from apps.common.crypto import encrypt_secret
        obj = SmsProviderSettings(smsir_api_key=encrypt_secret('synthetic-test-key'))
        request = APIRequestFactory().get('/', {'provider':'smsir'})
        user = SimpleNamespace(is_authenticated=True, pk=55)
        force_authenticate(request, user=user)
        with patch('apps.accounts.permissions.user_is_system_manager', return_value=True), patch.object(SmsProviderSettings, 'get_solo', return_value=obj):
            response = SmsSettingsViewSet.as_view({'get':'reveal_key'})(request)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {'key':'synthetic-test-key'})
        self.assertEqual(response['Cache-Control'], 'private, no-store')

    def test_other_roles_cannot_read_saved_keys(self):
        from apps.crm.sms_api import SmsSettingsViewSet
        request = APIRequestFactory().get('/', {'provider':'smsir'})
        force_authenticate(request, user=SimpleNamespace(is_authenticated=True, pk=55))
        with patch('apps.accounts.permissions.permission_codes_for_user', return_value=set()), patch.object(SmsProviderSettings, 'get_solo') as load:
            response = SmsSettingsViewSet.as_view({'get':'reveal_key'})(request)
        self.assertEqual(response.status_code, 403)
        load.assert_not_called()
