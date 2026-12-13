from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.db import close_old_connections
from django.test import TestCase, TransactionTestCase
from django.urls import reverse
from rest_framework.test import APIRequestFactory

from apps.activity.models import NavigationDailyVisit
from apps.activity.navigation_usage import allowed_pages, ranked_pages, record_visit
from apps.activity.navigation_views import NavigationUsageView

User = get_user_model()
TODAY = date(2026, 11, 21)


class NavigationUsageTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='آزمایشی-navigation', role='AGENT')
        self.other = User.objects.create_user(username='آزمایشی-other', role='AGENT')
        # Independent group: do not mutate shared role defaults.
        self.grants = Group.objects.create(name='آزمایشی-navigation-grants')
        self.user.groups.clear()
        self.user.groups.add(self.grants)
        self.grants.permissions.set(Permission.objects.filter(codename__in=['inquiry.view', 'listing.view', 'deal.view']))
        self.factory = APIRequestFactory()

    def request(self, method='get', data=None, user=None):
        from rest_framework.test import force_authenticate
        request = getattr(self.factory, method)('/common/api/navigation-usage/', data=data, format='json')
        force_authenticate(request, user=user or self.user)
        return NavigationUsageView.as_view()(request)

    def test_route_and_account_isolation(self):
        self.assertEqual(reverse('navigation-usage'), '/common/api/navigation-usage/')
        with patch('apps.activity.navigation_usage.timezone.localdate', return_value=TODAY):
            self.assertEqual(self.request('post', {'page': 'crm-inquiries'}).status_code, 204)
            self.assertEqual(self.request('post', {'page': 'crm-inquiries'}).status_code, 204)
            self.assertEqual(NavigationDailyVisit.objects.get(user=self.user).count, 2)
            self.assertEqual(self.request().data['pages'][0], 'crm-inquiries')
            self.assertEqual(self.request(user=self.other).data['pages'], [])
        self.assertFalse(NavigationDailyVisit.objects.filter(user=self.other).exists())

    def test_payload_cannot_supply_identity_or_private_data(self):
        for payload in ({'page': 'crm-inquiries', 'user_id': self.other.pk},
                        {'page': 'crm-inquiries', 'url': '/private/123'},
                        {'page': []}, {'page': 2}, {}, ['crm-inquiries']):
            with self.subTest(payload=payload):
                self.assertEqual(self.request('post', payload).status_code, 400)
        self.assertFalse(NavigationDailyVisit.objects.exists())

    def test_unknown_forms_details_and_denied_pages_are_rejected(self):
        for page in ['unknown', 'admin-dashboard', 'crm-property-register', 'property-detail', 'settings-permissions', 'crm-finance']:
            with self.subTest(page=page):
                self.assertIn(self.request('post', {'page': page}).status_code, [400, 403])
        self.assertFalse(NavigationDailyVisit.objects.exists())

    def test_revocation_filters_old_history(self):
        with patch('apps.activity.navigation_usage.timezone.localdate', return_value=TODAY):
            record_visit(self.user, 'crm-inquiries')
            self.grants.permissions.clear()
            self.assertNotIn('crm-inquiries', self.request().data['pages'])
            self.assertEqual(self.request('post', {'page': 'crm-inquiries'}).status_code, 403)

    def test_window_and_stable_ties_and_cap(self):
        for page, days, count in [('crm-inquiries', 29, 3), ('crm-deals', 0, 3), ('property-files-explore', 30, 100)]:
            NavigationDailyVisit.objects.create(user=self.user, page=page, day=TODAY-timedelta(days=days), count=count)
        with patch('apps.activity.navigation_usage.timezone.localdate', return_value=TODAY):
            pages = ranked_pages(self.user)
            self.assertEqual(pages[:2], ['crm-inquiries', 'crm-deals'])
            self.assertNotIn('property-files-explore', pages)
            self.assertLessEqual(len(pages), 6)

    def test_roles_never_grant_missing_permissions(self):
        for role in ['GENERAL_MANAGER', 'INTERNAL_MANAGER', 'RANGE_MANAGER', 'AGENT', 'FINANCE']:
            user = User.objects.create_user(username='آزمایشی-role-'+role, role=role)
            user.groups.clear()
            self.assertNotIn('crm-finance', allowed_pages(user))
            self.assertNotIn('crm-inquiries', allowed_pages(user))

    def test_anonymous_is_rejected(self):
        response = NavigationUsageView.as_view()(self.factory.get('/common/api/navigation-usage/'))
        self.assertIn(response.status_code, [401, 403])

    def test_bounded_cleanup_and_account_cascade(self):
        NavigationDailyVisit.objects.create(user=self.user, page='crm-inquiries', day=TODAY-timedelta(days=30), count=1)
        NavigationDailyVisit.objects.create(user=self.other, page='crm-inquiries', day=TODAY-timedelta(days=30), count=1)
        with patch('apps.activity.navigation_usage.timezone.localdate', return_value=TODAY):
            record_visit(self.user, 'crm-inquiries')
        self.assertFalse(NavigationDailyVisit.objects.filter(user=self.user, day__lt=TODAY).exists())
        self.assertTrue(NavigationDailyVisit.objects.filter(user=self.other).exists())
        old_user_id = self.user.pk
        self.user.delete()
        self.assertFalse(NavigationDailyVisit.objects.filter(user_id=old_user_id).exists())

    def test_session_authentication_enforces_csrf_for_post(self):
        request = APIRequestFactory(enforce_csrf_checks=True).post('/common/api/navigation-usage/', {'page': 'crm-inquiries'}, format='json')
        request.user = self.user
        response = NavigationUsageView.as_view()(request)
        self.assertEqual(response.status_code, 403)
        self.assertFalse(NavigationDailyVisit.objects.exists())

    def test_authenticated_user_throttle_applies(self):
        from apps.common.throttles import ResilientUserRateThrottle
        from django.core.cache import cache
        class OneVisitThrottle(ResilientUserRateThrottle):
            rate = '1/min'
        cache.clear()
        with patch.object(NavigationUsageView, 'throttle_classes', [OneVisitThrottle]):
            self.assertEqual(self.request('post', {'page': 'crm-inquiries'}).status_code, 204)
            self.assertEqual(self.request('post', {'page': 'crm-inquiries'}).status_code, 429)
        cache.clear()

    def test_global_cleanup_command_is_bounded_and_keeps_current_window(self):
        from django.core.management import call_command
        from io import StringIO
        for user in [self.user, self.other]:
            NavigationDailyVisit.objects.create(user=user, page='crm-inquiries', day=TODAY-timedelta(days=30), count=1)
        NavigationDailyVisit.objects.create(user=self.user, page='crm-inquiries', day=TODAY-timedelta(days=29), count=1)
        with patch('apps.activity.navigation_usage.timezone.localdate', return_value=TODAY):
            call_command('prune_navigation_usage', batch_size=1, stdout=StringIO())
        self.assertEqual(NavigationDailyVisit.objects.filter(day__lt=TODAY-timedelta(days=29)).count(), 1)
        self.assertTrue(NavigationDailyVisit.objects.filter(day=TODAY-timedelta(days=29)).exists())

    def test_system_role_history_cap_and_private_cache_header(self):
        user = User.objects.create_user(username='آزمایشی-system', is_superuser=True)
        for page in allowed_pages(user):
            NavigationDailyVisit.objects.create(user=user, page=page, day=TODAY, count=1)
        with patch('apps.activity.navigation_usage.timezone.localdate', return_value=TODAY):
            response = self.request(user=user)
        self.assertEqual(len(response.data['pages']), 6)
        self.assertEqual(response['Cache-Control'], 'no-store, private')
        self.assertEqual(set(response.data), {'pages'})


class NavigationConcurrencyTests(TransactionTestCase):
    def test_two_sessions_first_visit_increment_without_loss(self):
        user = User.objects.create_user(username='آزمایشی-concurrent', is_superuser=True)
        def visit(_):
            close_old_connections()
            try:
                record_visit(User.objects.get(pk=user.pk), 'crm-inquiries')
            finally:
                close_old_connections()
        with patch('apps.activity.navigation_usage.timezone.localdate', return_value=TODAY):
            with ThreadPoolExecutor(max_workers=2) as pool:
                list(pool.map(visit, range(8)))
        self.assertEqual(NavigationDailyVisit.objects.filter(user=user).count(), 1)
        self.assertEqual(NavigationDailyVisit.objects.get(user=user).count, 8)
