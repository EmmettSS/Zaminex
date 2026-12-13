from unittest.mock import patch

from django.db import DatabaseError
from django.http import HttpResponse, JsonResponse
from django.test import RequestFactory, SimpleTestCase, override_settings

from config.error_pages import ErrorPageMiddleware, error_response


class ErrorPageTests(SimpleTestCase):
    def setUp(self):
        self.factory = RequestFactory()

    def test_pages_render_without_database_or_request_context(self):
        for status in (400, 403, 404, 500, 502, 503, 504):
            with self.subTest(status=status):
                response = error_response(status)
                self.assertEqual(response.status_code, status)
                self.assertContains(response, 'dir="rtl"', status_code=status)
                self.assertContains(response, 'بازگشت به خانه', status_code=status)
                self.assertNotContains(response, 'exception', status_code=status)

    @override_settings(DEBUG=False)
    def test_html_errors_keep_status_and_privacy_headers(self):
        original = HttpResponse('Not Found', status=404)
        original['X-Robots-Tag'] = 'noindex, nofollow'
        original['Referrer-Policy'] = 'no-referrer'
        result = ErrorPageMiddleware(lambda request: original)(self.factory.get('/hidden/'))
        self.assertEqual(result.status_code, 404)
        self.assertContains(result, 'صفحه پیدا نشد', status_code=404)
        self.assertEqual(result['Referrer-Policy'], 'no-referrer')
        self.assertIn('noindex', result['X-Robots-Tag'])
        self.assertIn('no-store', result['Cache-Control'])
        self.assertNotIn('Location', result)

    def test_api_static_and_offer_responses_are_preserved(self):
        for path, response in (
            ('/crm/api/missing/', HttpResponse('Not Found', status=404)),
            ('/static/missing.js', HttpResponse('Not Found', status=404)),
            ('/offers/expired/', HttpResponse('لینک نامعتبر یا منقضی شده است.', status=404)),
            ('/data/', JsonResponse({'detail': 'forbidden'}, status=403)),
        ):
            with self.subTest(path=path):
                self.assertIs(ErrorPageMiddleware(lambda request: response)(self.factory.get(path)), response)

    def test_private_gate_remains_closed_without_a_grant(self):
        from apps.accounts.crm_entry_middleware import CRMEntryMiddleware
        from types import SimpleNamespace
        with patch('apps.accounts.crm_entry_middleware.CRMEntrySettings.get_solo', return_value=SimpleNamespace(path='private-test-entry')), patch('apps.accounts.crm_entry_middleware.has_entry', return_value=False):
            downstream = lambda request: self.fail('Private gate was bypassed')
            response = ErrorPageMiddleware(CRMEntryMiddleware(downstream))(self.factory.get('/accounts/login/'))
        self.assertContains(response, 'صفحه پیدا نشد', status_code=404)
        self.assertNotContains(response, 'private-test-entry', status_code=404)
        self.assertEqual(response['Referrer-Policy'], 'no-referrer')
        self.assertNotIn('Location', response)

    def test_database_outage_at_private_gate_stays_503(self):
        from apps.accounts.crm_entry_middleware import CRMEntryMiddleware
        with patch('apps.accounts.crm_entry_middleware.CRMEntrySettings.get_solo', side_effect=DatabaseError):
            middleware = ErrorPageMiddleware(CRMEntryMiddleware(lambda request: HttpResponse('unreachable')))
            response = middleware(self.factory.get('/app/'))
        self.assertContains(response, 'سرویس موقتاً در دسترس نیست', status_code=503)
        self.assertEqual(response['Referrer-Policy'], 'no-referrer')

    @override_settings(DEBUG=False, ROOT_URLCONF=__name__, MIDDLEWARE=['config.error_pages.ErrorPageMiddleware'])
    def test_real_error_dispatch_keeps_http_status(self):
        from django.test import Client
        client = Client(raise_request_exception=False)
        for path, status in (('/missing/', 404), ('/forbidden/', 403), ('/broken/', 500), ('/unavailable/', 503)):
            with self.subTest(path=path):
                response = client.get(path)
                self.assertContains(response, 'بازگشت به خانه', status_code=status)
                self.assertNotContains(response, 'private exception details', status_code=status)
                self.assertNotContains(response, 'onclick=', status_code=status)


from django.core.exceptions import PermissionDenied
from django.urls import path
from config.error_pages import permission_denied as handler403, not_found as handler404, server_error as handler500


def forbidden(request):
    raise PermissionDenied('private exception details')


def broken(request):
    raise RuntimeError('private exception details')


urlpatterns = [
    path('forbidden/', forbidden),
    path('broken/', broken),
    path('unavailable/', lambda request: HttpResponse('Service unavailable', status=503)),
]
