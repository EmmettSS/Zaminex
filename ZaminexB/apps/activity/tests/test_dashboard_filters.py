"""Compile dashboard queries without connecting to any database."""
from datetime import date, datetime, timezone as utc_timezone
from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase, TestCase
from apps.accounts.models import User
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory
from rest_framework.request import Request
from apps.activity.views import ActivityLogListView
from apps.crm.models import Deal
from apps.crm.views import CrmBase, DealViewSet

class DashboardActivityFilterTests(SimpleTestCase):
    def query(self, params, team=None):
        request = Request(APIRequestFactory().get('/activity/', params))
        request._user = User(pk=7, role='ADMIN', is_superuser=True)
        with patch('apps.activity.views.user_is_general_manager', return_value=True), patch('apps.activity.views.team_user_ids', return_value=team), patch('django.db.models.query.QuerySet.count', return_value=0), patch('apps.activity.views.ActivityLogPagination') as paginator:
            paginator.return_value.paginate_queryset.return_value = []
            paginator.return_value.get_paginated_response.return_value = Response({'results': []})
            response = ActivityLogListView().get(request)
            call = paginator.return_value.paginate_queryset.call_args
            return response, call.args[0].query.sql_with_params() if call else None

    def test_inclusive_tehran_dates_override_days(self):
        response, (sql, params) = self.query({'from': '2026-11-01', 'to': '2026-11-02', 'days': '1'})
        self.assertEqual(response.status_code, 200)
        dates = [value for value in params if isinstance(value, datetime)]
        self.assertEqual(dates, [datetime(2026, 10, 31, 20, 30, tzinfo=utc_timezone.utc), datetime(2026, 11, 2, 20, 30, tzinfo=utc_timezone.utc)])
        self.assertIn('>=', sql)
        self.assertIn('<', sql)

    def test_invalid_ranges_are_explicit_400(self):
        for params in ({'from': 'bad', 'to': '2026-11-02'}, {'from': '2026-11-03', 'to': '2026-11-02'}, {'from': '2026-02-30'}, {'to': 'not-a-date'}, {'from': '', 'to': ''}, {'from': '20261101', 'to': '2026-11-02'}, {'from': '9999-12-31', 'to': '9999-12-31'}):
            with self.subTest(params=params):
                response, query = self.query(params)
                self.assertEqual(response.status_code, 400)
                self.assertTrue(response.data['detail'])
                self.assertIsNone(query)

    def test_one_sided_ranges_use_only_the_requested_bound(self):
        for key, date_text, expected, operator in (
            ('from', '2026-11-01', datetime(2026, 10, 31, 20, 30, tzinfo=utc_timezone.utc), '>='),
            ('to', '2026-11-02', datetime(2026, 11, 2, 20, 30, tzinfo=utc_timezone.utc), '<'),
        ):
            with self.subTest(key=key):
                response, (sql, params) = self.query({key: date_text, 'days': '1'})
                self.assertEqual(response.status_code, 200)
                self.assertEqual([value for value in params if isinstance(value, datetime)], [expected])
                self.assertIn(operator, sql)

    def test_mine_intersects_team_and_explicit_user_filter(self):
        _, (sql, params) = self.query({'mine': '1', 'user_id': '9'}, team=[7, 9])
        self.assertIn('AND', sql)
        self.assertIn(9, params)
        self.assertEqual(params[-1], 7)

    def test_days_fallback_still_applies_without_range(self):
        _, (_, params) = self.query({'days': '3'})
        self.assertEqual(len([value for value in params if isinstance(value, datetime)]), 1)

    def test_personal_daily_report_and_kpi_have_identical_boundaries(self):
        from apps.crm.services.timeline import activity_count
        from apps.accounts.models import User
        user = User(pk=7)
        queries = []
        def count(queryset):
            queries.append(queryset.query.sql_with_params())
            return 0
        with patch('django.db.models.query.QuerySet.count', autospec=True, side_effect=count):
            activity_count(user, date(2026, 11, 1))
        _, (report_sql, report_params) = self.query({'from': '2026-11-01', 'to': '2026-11-01', 'mine': '1'})
        kpi_sql, kpi_params = queries[0]
        report_dates = [value for value in report_params if isinstance(value, datetime)]
        kpi_dates = [value for value in kpi_params if isinstance(value, datetime)]
        self.assertEqual(kpi_dates, report_dates)
        self.assertEqual(kpi_dates, [datetime(2026, 10, 31, 20, 30, tzinfo=utc_timezone.utc), datetime(2026, 11, 1, 20, 30, tzinfo=utc_timezone.utc)])
        self.assertIn(7, kpi_params)
        self.assertIn(7, report_params)
        self.assertIn('>=', kpi_sql)
        self.assertIn('<', kpi_sql)
        self.assertIn('>=', report_sql)
        self.assertIn('<', report_sql)

class DashboardDealFilterTests(SimpleTestCase):
    def query(self, params, manager=True, team=None):
        view = DealViewSet()
        view.request = SimpleNamespace(user=SimpleNamespace(pk=7, id=7), query_params=params, method="GET")
        with patch.object(CrmBase, 'get_queryset', return_value=Deal.objects.all()), patch('apps.crm.views.user_is_general_manager', return_value=manager), patch('apps.crm.views.has_permission', return_value=True), patch('apps.crm.views.services.scope_team_ids', return_value=team):
            return view.get_queryset().query.sql_with_params()

    def test_active_means_only_negotiation_and_agreed_for_manager(self):
        _, params = self.query({'active': '1'})
        self.assertEqual(params, ('NEGOTIATION', 'AGREED'))

    def test_mine_intersects_existing_consultant_scope(self):
        sql, params = self.query({'mine': '1', 'active': '1'}, manager=False, team=[8])
        self.assertIn('DISTINCT', sql)
        for value in (7, 8, 'NEGOTIATION', 'AGREED'):
            self.assertIn(value, params)

    def test_unrequested_filters_do_not_change_manager_queryset(self):
        _, params = self.query({})
        self.assertEqual(params, ())


class DashboardUnassignedMetricTests(TestCase):
    def test_metrics_count_the_exact_scoped_board_queries(self):
        from contextlib import ExitStack
        from apps.accounts.models import User
        from apps.crm import models
        from apps.crm.services import pipeline_board as board
        from apps.listings.models import PropertyFile
        from apps.tasks.models import Task
        user = User.objects.create_user(username='dashboard-metric-test', role='ADMIN')
        counted = []
        def count(queryset):
            sql, params = queryset.query.sql_with_params()
            if queryset.model in (models.PropertyRegistrationRequest, models.Inquiry) and '"assigned_to_id" IS NULL' in sql:
                counted.append((queryset.model, sql, params))
                return 3 if queryset.model is models.PropertyRegistrationRequest else 5
            return 0
        with ExitStack() as stack:
            stack.enter_context(patch('django.db.models.query.QuerySet.count', autospec=True, side_effect=count))
            stack.enter_context(patch('django.db.models.query.QuerySet.exists', return_value=False))
            stack.enter_context(patch.object(board, 'scoped_case_queryset', side_effect=lambda user, qs: qs.filter(sales_range_id=42)))
            for name, qs in (
                ('scoped_property_file_queryset', PropertyFile.objects.all()),
                ('scoped_deal_queryset', models.Deal.objects.all()),
                ('scoped_contract_queryset', models.Contract.objects.all()),
                ('scoped_task_queryset', Task.objects.all()),
            ):
                stack.enter_context(patch.object(board, name, return_value=qs))
            for name, value in (('user_is_general_manager', True), ('_managed_ranges', []), ('user_has_company_finance', False), ('has_permission', False), ('_team_status', [])):
                stack.enter_context(patch.object(board, name, return_value=value))
            stack.enter_context(patch.object(board.history_service, 'activity_count', return_value=0))
            filtered = stack.enter_context(patch.object(board, '_filtered_queryset', wraps=board._filtered_queryset))
            response = board.dashboard_summary(user, {'from': '2026-11-01', 'to': '2026-11-02'})
        metrics = {metric['key']: metric for metric in response['metrics']}
        self.assertEqual(metrics['unassigned_leads']['value'], 3)
        self.assertEqual(metrics['unassigned_leads']['label'], 'پرونده‌های ملک بدون مسئول')
        self.assertEqual(metrics['unassigned_inquiries']['value'], 5)
        self.assertEqual(metrics['unassigned_inquiries']['label'], 'درخواست‌های متقاضی بدون مسئول')
        self.assertEqual(filtered.call_args_list[0].args, ('leads', user, {'unassigned': '1'}))
        self.assertEqual(filtered.call_args_list[1].args, ('inquiries', user, {'unassigned': '1'}))
        self.assertEqual(len(counted), 2)
        for model, sql, params in counted:
            self.assertIn(42, params)
            self.assertIn('"assigned_to_id" IS NULL', sql)
            if model is models.PropertyRegistrationRequest:
                self.assertIn('NOT', sql)
                self.assertIn('is_legacy', sql)
        self.assertEqual(response['counters']['open_deals'], response['metrics'][6]['value'])
