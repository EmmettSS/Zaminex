from django.test import TestCase


class CRMEntryGateTests(TestCase):
    def test_login_and_private_routes_are_hidden_without_gate_session(self):
        for path in ['/accounts/login/', '/app/crm/finance/', '/crm/api/inquiries/', '/property-files/explore/', '/property-files/api/explore/', '/admin/', '/favicon.ico', '/static/missing-private-test.js']:
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 404)
                self.assertIn('noindex', response.headers['X-Robots-Tag'])
                self.assertNotIn('Location', response.headers)

    def enter(self, client=None):
        from .models import CRMEntrySettings
        return (client or self.client).get('/' + CRMEntrySettings.get_solo().path + '/')

    def test_entry_grants_gate_but_not_authentication(self):
        from .crm_entry import SESSION_KEY
        self.assertEqual(self.enter().status_code, 302)
        self.assertIn(SESSION_KEY, self.client.session)
        response = self.client.get('/property-files/explore/')
        self.assertEqual(response.status_code, 302)
        self.assertIn('/accounts/login/', response.url)
        self.assertEqual(self.client.get('/property-files/api/explore/').status_code, 403)

    def test_expired_and_rotated_grants_are_rejected(self):
        from .crm_entry import SESSION_KEY, change_entry_path
        self.enter()
        session = self.client.session
        session[SESSION_KEY] = {**session[SESSION_KEY], 'until': 1}
        session.save()
        self.assertEqual(self.client.get('/accounts/login/').status_code, 404)
        self.enter()
        change_entry_path('new-test-entry')
        self.assertEqual(self.client.get('/accounts/login/').status_code, 404)

    def test_gate_is_get_only_and_robots_never_lists_secret(self):
        from .models import CRMEntrySettings
        path = '/' + CRMEntrySettings.get_solo().path + '/'
        self.assertEqual(self.client.post(path).status_code, 404)
        response = self.client.get('/robots.txt')
        self.assertEqual(response.status_code, 200)
        self.assertNotIn(path, response.content.decode())
        self.assertIn('noindex', response['X-Robots-Tag'])

    def test_only_general_manager_can_read_or_rotate_path(self):
        from rest_framework.test import APIClient
        from .models import User
        client = APIClient()
        self.enter(client)
        ordinary = User.objects.create_user(username='entry-ordinary', password='test-pass')
        client.force_authenticate(user=ordinary)
        self.assertEqual(client.get('/accounts/crm-entry-settings/').status_code, 403)
        manager = User.objects.create_superuser(username='entry-manager', password='test-pass')
        client.force_authenticate(user=manager)
        response = client.patch('/accounts/crm-entry-settings/', {'path': '/new-manager-entry'}, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(client.get('/accounts/crm-entry-settings/').status_code, 200)
        self.assertEqual(self.client.get('/accounts/login/').status_code, 404)
        for path in ['/admin', '/app', '../bad', 'abc', 'with space']:
            self.assertEqual(client.patch('/accounts/crm-entry-settings/', {'path': path}, format='json').status_code, 400)

    def test_password_auth_keeps_gate_and_logout_removes_it(self):
        from .models import User
        from .crm_entry import SESSION_KEY
        user = User.objects.create_user(username='entry-password', password='test-pass')
        self.enter()
        self.assertTrue(self.client.login(username=user.username, password='test-pass'))
        self.assertIn(SESSION_KEY, self.client.session)
        self.assertNotEqual(self.client.get('/accounts/login/').status_code, 404)
        self.client.logout()
        self.assertEqual(self.client.get('/accounts/login/').status_code, 404)

    def test_private_urls_are_redacted_from_django_logs(self):
        import logging
        from .private_logging import PrivateURLFilter, register_entry_path
        register_entry_path('test-only-secret')
        record = logging.LogRecord('django.server', logging.INFO, '', 0, 'GET %s HTTP/1.1', ('/test-only-secret/?next=/offers/test-token/',), None)
        PrivateURLFilter().filter(record)
        self.assertNotIn('test-only-secret', record.getMessage())
        self.assertNotIn('test-token', record.getMessage())
