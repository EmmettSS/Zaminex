from types import SimpleNamespace
from unittest.mock import patch
from django.http import HttpResponse
from django.test import SimpleTestCase, TestCase, RequestFactory
from django.urls import resolve, reverse
from config.views import dashboard
from rest_framework.test import APIRequestFactory, force_authenticate
from apps.accounts.models import User, ConsultantProfile


class StaffRoutesTests(SimpleTestCase):
    def test_staff_crud_and_analytics_share_legacy_handlers(self):
        for new, old in [('/accounts/staff/', '/accounts/consultants/'), ('/accounts/staff/17/', '/accounts/consultants/17/'), ('/common/api/analytics/staff/', '/common/api/analytics/consultants/'), ('/common/api/analytics/staff/17/', '/common/api/analytics/consultants/17/')]:
            with self.subTest(new=new):
                new_match, old_match = resolve(new), resolve(old)
                self.assertEqual(new_match.func.cls, old_match.func.cls)
                self.assertEqual(new_match.kwargs, old_match.kwargs)
        self.assertEqual(reverse('accounts:staff-list'), '/accounts/staff/')

    def test_old_page_links_redirect_to_staff_preserving_path_and_query(self):
        for suffix in ('', 'new', '17', '17/edit'):
            path = 'consultants' + ('/' + suffix if suffix else '')
            request = RequestFactory().get('/app/' + path + '/', {'focus': '17'})
            request.user = SimpleNamespace(is_authenticated=True)
            with patch('config.views.render', return_value=HttpResponse('shell')), patch('config.views.build_initial_data', return_value={}):
                response = dashboard(request, app_path=path)
            self.assertEqual(response.status_code, 302)
            self.assertEqual(response.url, '/app/staff' + ('/' + suffix if suffix else '') + '/?focus=17')



class StaffAPICompatibilityTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user(username='staff-route-admin', role='ADMIN', is_superuser=True)
        cls.worker = User.objects.create_user(username='staff-route-finance', role='FINANCE')
        cls.profile, _ = ConsultantProfile.objects.get_or_create(user=cls.worker, defaults={'full_name': 'آزمایشی'})

    def request(self, path, method='get', data=None):
        request = getattr(APIRequestFactory(), method)(path, data=data or {}, format='json')
        force_authenticate(request, user=self.admin)
        match = resolve(path)
        return match.func(request, **match.kwargs)

    def test_staff_list_and_update_keep_legacy_api_working(self):
        for prefix in ('staff', 'consultants'):
            response = self.request(f'/accounts/{prefix}/')
            self.assertEqual(response.status_code, 200, response.data)
        response = self.request(f'/accounts/staff/{self.profile.pk}/', 'patch', {'branch': 'شعبه اصلی'})
        self.assertEqual(response.status_code, 200, response.data)
        old = self.request(f'/accounts/consultants/{self.profile.pk}/')
        self.assertEqual(old.status_code, 200)
        self.assertEqual(old.data['branch'], 'شعبه اصلی')

    def test_new_staff_ai_url_keeps_shared_cache_identity(self):
        for prefix in ('staff', 'consultant'):
            with patch('apps.analytics.ai_service.get_cached_description', return_value={'summary': 'آزمایشی'}) as provider:
                response = self.request(f'/common/api/ai/{prefix}/{self.profile.pk}/', 'post')
                self.assertEqual(response.status_code, 200, response.data)
                self.assertEqual(provider.call_args.kwargs['entity'], 'consultant')
                self.assertEqual(provider.call_args.kwargs['entity_id'], self.profile.pk)
