"""Exercise the dispatched endpoint without a database or an external AI call."""
from contextlib import ExitStack, contextmanager
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from django.test import SimpleTestCase
from rest_framework.test import APIRequestFactory, force_authenticate
from apps.analytics import ai_service as service
from apps.analytics.views import AIInsightView
from apps.common.throttles import ResilientScopedRateThrottle, ResilientUserRateThrottle


@contextmanager
def owned(*args, **kwargs):
    yield True


class AIGenerationQuotaTests(SimpleTestCase):
    def call(self, cached, permission=True, in_scope=True):
        self.request = APIRequestFactory().post('/', {}, format='json')
        user = SimpleNamespace(pk=1, is_authenticated=True)
        force_authenticate(self.request, user=user)
        profile = SimpleNamespace(pk=7, user_id=2)
        profiles = MagicMock()
        profiles.filter.return_value.first.return_value = profile
        scoped = MagicMock()
        scoped.exists.return_value = True
        with ExitStack() as stack:
            for target, value in [
                ('apps.analytics.views._full_staff_analysis_allowed', permission),
                ('apps.analytics.views.has_permission', True),
                ('apps.analytics.views.user_in_scope', in_scope),
                ('apps.analytics.views._staff_analysis_profiles', profiles),
                ('apps.analytics.views.staff_profiles_at_or_below', scoped),
                ('apps.analytics.views._consultant_ai_data', {}),
            ]:
                stack.enter_context(patch(target, return_value=value))
            stack.enter_context(patch.object(ResilientUserRateThrottle, 'allow_request', return_value=True))
            quota = stack.enter_context(patch.object(ResilientScopedRateThrottle, 'allow_request', return_value=False))
            stack.enter_context(patch.object(ResilientScopedRateThrottle, 'wait', return_value=1194))
            stack.enter_context(patch.object(service, 'is_ai_configured', return_value=True))
            stack.enter_context(patch.object(service, 'is_ai_enabled', return_value=True))
            stack.enter_context(patch.object(service, 'data_fingerprint', return_value='test'))
            stack.enter_context(patch.object(service, '_staff_refresh_hours', return_value=1))
            read = stack.enter_context(patch.object(service, '_read_staff_cooldown', return_value=cached))
            stack.enter_context(patch.object(service.cache_utils, 'with_lock', side_effect=owned))
            stack.enter_context(patch.object(service, '_ai_generation_lock', side_effect=owned))
            provider = stack.enter_context(patch.object(service, 'generate_description'))
            stack.enter_context(patch.object(service, 'ai_provider_disclosure', return_value={'name':'test','model':'test'}))
            response = AIInsightView.as_view()(self.request, entity='staff', pk=7)
            return response, quota.call_count, provider.call_count, read.call_count

    def test_cached_analysis_is_available_after_generation_quota_is_exhausted(self):
        response, quota, provider, read = self.call({'summary':'تحلیل ذخیره‌شده', 'positives':[], 'negatives':[]})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['summary'], 'تحلیل ذخیره‌شده')
        self.assertEqual((quota, provider, read), (0, 0, 1))

    def test_uncached_analysis_returns_429_and_never_calls_provider(self):
        response, quota, provider, _ = self.call(None)
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response['Retry-After'], '1194')
        self.assertEqual((quota, provider), (1, 0))

    def test_permissions_and_scope_are_checked_before_cache_or_generation_quota(self):
        for permission, in_scope in [(False, True), (True, False)]:
            response, quota, provider, read = self.call({'summary':'must not leak'}, permission, in_scope)
            self.assertEqual(response.status_code, 403)
            self.assertEqual((quota, provider, read), (0, 0, 0))
