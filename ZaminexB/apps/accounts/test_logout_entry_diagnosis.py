"""Regression coverage for logout, private entrance and concurrent requests."""
from django.conf import settings
from django.http import HttpResponse
from django.test import Client, RequestFactory, TestCase

from .crm_entry import SESSION_KEY
from .models import CRMEntrySettings, User


class LogoutEntryDiagnosisTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='logout-diagnosis-test', password='test-only-pass')
        self.client.get('/' + CRMEntrySettings.get_solo().path + '/')
        self.client.login(username=self.user.username, password='test-only-pass')

    def test_real_logout_keeps_entry_but_clears_authentication(self):
        self.assertIn(SESSION_KEY, self.client.session)
        response = self.client.post('/accounts/logout/')
        self.assertEqual(response.status_code, 302)
        self.assertIn(SESSION_KEY, self.client.session)
        self.assertEqual(self.client.get('/accounts/login/').status_code, 200)
        self.client.get('/' + CRMEntrySettings.get_solo().path + '/')
        self.assertEqual(self.client.get('/accounts/login/').status_code, 200)
        self.assertNotIn('_auth_user_id', self.client.session)

    def test_unopened_browser_remains_hidden(self):
        other_browser = Client()
        self.assertEqual(other_browser.get('/accounts/login/').status_code, 404)
        self.assertNotEqual(self.client.get('/accounts/login/').status_code, 404)

    def test_loaded_dashboard_session_cannot_save_after_logout(self):
        request = RequestFactory().get('/crm/api/dashboard/actions/')
        request.COOKIES[settings.SESSION_COOKIE_NAME] = self.client.cookies[settings.SESSION_COOKIE_NAME].value
        from django.utils.module_loading import import_string
        middleware_class = import_string(settings.MIDDLEWARE[1])
        middleware = middleware_class(lambda request: HttpResponse())
        middleware.process_request(request)
        self.assertEqual(request.session['_auth_user_id'], str(self.user.pk))
        self.assertFalse(request.session.modified)
        self.assertTrue(settings.SESSION_SAVE_EVERY_REQUEST)
        self.assertEqual(self.client.post('/accounts/logout/').status_code, 302)
        response = middleware.process_response(request, HttpResponse('{}', content_type='application/json'))
        self.assertEqual(response.status_code, 401)
        self.assertNotIn(settings.SESSION_COOKIE_NAME, response.cookies)
        from django.contrib.sessions.models import Session
        self.assertFalse(Session.objects.filter(session_key=request.session.session_key).exists())
        self.assertNotIn('_auth_user_id', self.client.session)

    def test_repeated_login_logout_preserves_original_grant_and_removes_other_data(self):
        original = self.client.session[SESSION_KEY]
        for _ in range(3):
            session = self.client.session
            session['private_test_data'] = 'must disappear'
            session.save()
            old_key = session.session_key
            response = self.client.post('/accounts/logout/', follow=True)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(self.client.session[SESSION_KEY], original)
            self.assertNotIn('_auth_user_id', self.client.session)
            self.assertNotIn('private_test_data', self.client.session)
            self.assertNotEqual(self.client.session.session_key, old_key)
            self.assertEqual(self.client.get('/crm/api/dashboard/actions/').status_code, 403)
            self.assertTrue(self.client.login(username=self.user.username, password='test-only-pass'))

    def test_rotated_path_invalidates_preserved_grant_after_logout(self):
        from .crm_entry import change_entry_path
        self.client.post('/accounts/logout/')
        change_entry_path('rotated-logout-test')
        self.assertEqual(self.client.get('/accounts/login/').status_code, 404)

    def test_modified_document_request_cannot_restore_deleted_session(self):
        from django.utils.module_loading import import_string
        from django.contrib.sessions.models import Session
        request = RequestFactory().get('/app/staff/')
        request.COOKIES[settings.SESSION_COOKIE_NAME] = self.client.cookies[settings.SESSION_COOKIE_NAME].value
        middleware = import_string(settings.MIDDLEWARE[1])(lambda request: HttpResponse())
        middleware.process_request(request)
        request.session['changed'] = True
        old_key = request.session.session_key
        self.client.post('/accounts/logout/')
        response = middleware.process_response(request, HttpResponse('private content'))
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response['Location'], '/accounts/login/')
        self.assertNotIn(settings.SESSION_COOKIE_NAME, response.cookies)
        self.assertFalse(Session.objects.filter(session_key=old_key).exists())
        self.assertNotIn(b'private content', response.content)
