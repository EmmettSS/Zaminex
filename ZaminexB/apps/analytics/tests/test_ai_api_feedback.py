from types import SimpleNamespace
from unittest.mock import patch, MagicMock
from django.test import SimpleTestCase
from apps.analytics import ai_service
from apps.analytics.views import AIInsightView, _consultant_ai_data


class AIFeedbackContractTests(SimpleTestCase):
    def request_with(self, result=None, error=None, configured=True):
        profile = SimpleNamespace(pk=7, user_id=1)
        profiles = MagicMock()
        profiles.filter.return_value.first.return_value = profile
        scoped = MagicMock()
        scoped.exists.return_value = True
        request = SimpleNamespace(user=SimpleNamespace(pk=1, is_authenticated=True, is_superuser=True))
        with patch.object(ai_service, 'is_ai_enabled', return_value=True), patch('apps.analytics.views._staff_analysis_profiles', return_value=profiles), patch('apps.analytics.views.staff_profiles_at_or_below', return_value=scoped), patch('apps.analytics.views._consultant_ai_data', return_value={}), patch.object(ai_service, 'get_cached_description', return_value=result, side_effect=error) as generation, patch.object(ai_service, 'is_ai_configured', return_value=configured), patch.object(ai_service, 'ai_provider_disclosure', return_value={'name': 'current', 'model': 'new'}):
            response = AIInsightView().post(request, 'staff', 7)
            self.assertEqual(generation.call_count, 1)
            return response

    def test_disabled_and_provider_failure_are_distinct(self):
        response = self.request_with(error=ai_service.AIError('disabled'), configured=False)
        self.assertEqual((response.status_code, response.data['code']), (503, 'ai_unavailable'))
        response = self.request_with(error=ai_service.AIError('provider failed'))
        self.assertEqual((response.status_code, response.data['code']), (503, 'ai_provider_error'))

    def test_busy_and_invalid_response_are_explicit_without_retry(self):
        for error, status, code in [(ai_service.AIBusyError('busy'), 409, 'ai_busy'), (ai_service.AIResponseError('empty'), 502, 'ai_response_invalid')]:
            response = self.request_with(error=error)
            self.assertEqual((response.status_code, response.data['code']), (status, code))

    def test_cached_provider_is_preserved(self):
        provider = {'name': 'stored', 'model': 'original'}
        response = self.request_with(result={'summary': 'آزمایشی', 'provider': provider})
        self.assertEqual(response.data['provider'], provider)

    def test_ai_uses_nullable_source_rates_instead_of_display_scores(self):
        profile = SimpleNamespace(pk=7, full_name='آزمایشی', branch='اصلی', user=SimpleNamespace(role='FINANCE'))
        kpis = {'completionRate': None, 'followupCompletionRate': None, 'openTasks': 0, 'completedTasks': 0}
        report = {'kpis': kpis, 'charts': {'performanceProfile': [{'metric': 'انجام به‌موقع', 'score': 100}], 'propertyLocations': [], 'monthlyActivity': []}}
        with patch('apps.analytics.views.consultant_detail_report', return_value=report):
            data = _consultant_ai_data(profile)
        self.assertNotIn('performanceProfile', data['charts'])
        self.assertIsNone(data['kpis']['completionRate'])
        self.assertIsNone(data['kpis']['followupCompletionRate'])
        self.assertIn('performanceProfile', report['charts'])

    def test_generation_throttle_is_not_applied_to_all_ai_reads(self):
        from apps.common.throttles import ResilientScopedRateThrottle, ResilientUserRateThrottle
        self.assertNotIn(ResilientScopedRateThrottle, AIInsightView.throttle_classes)
        self.assertIn(ResilientUserRateThrottle, AIInsightView.throttle_classes)

    def test_generation_quota_failure_remains_429_instead_of_provider_failure(self):
        from rest_framework.exceptions import Throttled
        with self.assertRaises(Throttled):
            self.request_with(error=Throttled(wait=1194))
