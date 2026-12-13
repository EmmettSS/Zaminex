from types import SimpleNamespace
from unittest.mock import patch

from django.http import HttpResponse
from django.middleware.csrf import CsrfViewMiddleware, get_token
from django.test import RequestFactory, SimpleTestCase

from .crm_entry_middleware import CRMEntryMiddleware


class EntryFormCsrfTests(SimpleTestCase):
    def response(self, path, allowed=True, method='get'):
        request = getattr(RequestFactory(), method)(path)
        with patch('apps.accounts.crm_entry_middleware.CRMEntrySettings.get_solo', return_value=SimpleNamespace(path='test-only-entry')), patch('apps.accounts.crm_entry_middleware.has_entry', return_value=allowed):
            return CRMEntryMiddleware(lambda request: HttpResponse('form'))(request)

    def test_internal_forms_keep_origin_and_accept_valid_csrf(self):
        for path in ['/admin/login/', '/admin/common/aiconfiguration/1/change/', '/accounts/login/']:
            with self.subTest(path=path):
                response = self.response(path)
                self.assertEqual(response['Referrer-Policy'], 'same-origin')
                request = RequestFactory().get(path)
                token = get_token(request)
                post = RequestFactory().post(path, {'csrfmiddlewaretoken': token}, HTTP_ORIGIN='http://testserver')
                post.COOKIES['csrftoken'] = request.META['CSRF_COOKIE']
                csrf = CsrfViewMiddleware(lambda request: HttpResponse())
                csrf.process_request(post)
                self.assertIsNone(csrf.process_view(post, lambda request: HttpResponse(), (), {}))
                post = RequestFactory().post(path, {'csrfmiddlewaretoken': token}, HTTP_ORIGIN='https://untrusted.example')
                post.COOKIES['csrftoken'] = request.META['CSRF_COOKIE']
                csrf.process_request(post)
                self.assertEqual(csrf.process_view(post, lambda request: HttpResponse(), (), {}).status_code, 403)

    def test_gate_still_hides_internal_routes(self):
        for path in ['/admin/login/', '/accounts/login/', '/app/crm/']:
            with self.subTest(path=path):
                response = self.response(path, allowed=False)
                self.assertEqual(response.status_code, 404)
                self.assertEqual(response['Referrer-Policy'], 'no-referrer')
                self.assertIn('noindex', response['X-Robots-Tag'])

    def test_shared_links_keep_no_referrer(self):
        self.assertEqual(self.response('/offers/test-only-token/')['Referrer-Policy'], 'no-referrer')

    def test_entry_stays_get_only(self):
        self.assertEqual(self.response('/test-only-entry/', method='post').status_code, 404)

    def test_entry_get_still_grants_access_and_redirects(self):
        with patch('apps.accounts.crm_entry_middleware.grant_entry') as grant:
            response = self.response('/test-only-entry/', allowed=False)
        grant.assert_called_once()
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response['Location'], '/accounts/login/')
        self.assertEqual(response['Referrer-Policy'], 'no-referrer')
