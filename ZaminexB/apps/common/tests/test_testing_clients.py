from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase

from apps.accounts.crm_entry import SESSION_KEY
from apps.common.testing import CRMAPIClient, CRMClient, enter_private_crm


class PrivateCRMClientFixtureTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.first = get_user_model().objects.create_user(username='fixture-first', password='fixture-pass', role='ADMIN')
        cls.second = get_user_model().objects.create_user(username='fixture-second', password='fixture-pass', role='ADMIN')

    def test_new_clients_stay_outside_the_gate(self):
        for client_type in [CRMClient, CRMAPIClient]:
            with self.subTest(client=client_type.__name__):
                client = client_type()
                self.assertEqual(client.get('/accounts/login/').status_code, 404)
                self.assertNotIn(SESSION_KEY, client.session)

    def test_failed_login_does_not_open_the_gate(self):
        for client_type in [CRMClient, CRMAPIClient]:
            with self.subTest(client=client_type.__name__):
                client = client_type()
                self.assertFalse(client.login(username=self.first.username, password='wrong'))
                self.assertEqual(client.get('/accounts/login/').status_code, 404)
                self.assertNotIn(SESSION_KEY, client.session)

    def test_successful_login_opens_the_real_gate_once(self):
        for client_type in [CRMClient, CRMAPIClient]:
            with self.subTest(client=client_type.__name__):
                client = client_type()
                with patch('apps.common.testing.enter_private_crm', wraps=enter_private_crm) as entrance:
                    self.assertTrue(client.login(username=self.first.username, password='fixture-pass'))
                    self.assertEqual(client.get('/basics/api/catalog/').status_code, 200)
                    self.assertEqual(entrance.call_count, 1)
                self.assertIn(SESSION_KEY, client.session)

    def test_force_login_identity_switch_opens_a_new_gate(self):
        for client_type in [CRMClient, CRMAPIClient]:
            with self.subTest(client=client_type.__name__):
                client = client_type()
                for user in [self.first, self.second, self.first]:
                    client.force_login(user)
                    self.assertEqual(client.session['_auth_user_id'], str(user.pk))
                    self.assertIn(SESSION_KEY, client.session)
                    self.assertEqual(client.get('/basics/api/catalog/').status_code, 200)

    def test_logout_stays_closed_until_explicit_new_authentication(self):
        for client_type in [CRMClient, CRMAPIClient]:
            with self.subTest(client=client_type.__name__):
                client = client_type()
                client.force_login(self.first)
                with patch('apps.common.testing.enter_private_crm', wraps=enter_private_crm) as entrance:
                    client.logout()
                    self.assertEqual(client.get('/basics/api/catalog/').status_code, 404)
                    self.assertNotIn(SESSION_KEY, client.session)
                    entrance.assert_not_called()
                client.force_login(self.second)
                self.assertEqual(client.get('/basics/api/catalog/').status_code, 200)

    def test_force_authenticate_none_flushes_the_gate(self):
        client = CRMAPIClient()
        client.force_authenticate(user=self.first)
        self.assertEqual(client.get('/basics/api/catalog/').status_code, 200)
        client.force_authenticate(user=None)
        self.assertEqual(client.get('/basics/api/catalog/').status_code, 404)
        self.assertNotIn(SESSION_KEY, client.session)

    def test_api_user_switches_enter_only_on_explicit_authentication(self):
        client = CRMAPIClient()
        with patch('apps.common.testing.enter_private_crm', wraps=enter_private_crm) as entrance:
            for index, user in enumerate([self.first, self.second, self.first], start=1):
                client.force_authenticate(user=user)
                self.assertEqual(client.get('/basics/api/catalog/').status_code, 200)
                self.assertEqual(entrance.call_count, index)
