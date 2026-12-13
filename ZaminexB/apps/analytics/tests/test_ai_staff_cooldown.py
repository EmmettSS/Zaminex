"""AI cooldown/ownership regressions; no database or external provider required."""
import datetime
import json
from contextlib import ExitStack, contextmanager
from types import SimpleNamespace
from unittest.mock import patch, MagicMock

from django.test import SimpleTestCase, TransactionTestCase
from django.db import connection
from django.utils import timezone

from apps.analytics import ai_service as service


@contextmanager
def owned_lock(*args, **kwargs):
    yield True


class StaffAICooldownTests(SimpleTestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.now = timezone.now()
        self.hours = 1
        self.rows = {}
        self.description = {'summary': 'تحلیل آزمایشی', 'positives': [], 'negatives': []}
        self.stack.enter_context(patch.object(service, 'is_ai_configured', return_value=True))
        self.stack.enter_context(patch.object(service, 'is_ai_enabled', return_value=True))
        self.stack.enter_context(patch.object(service, 'ai_provider_disclosure', return_value={'name': 'آزمایشی', 'model': 'test'}))
        self.stack.enter_context(patch.object(service.timezone, 'now', side_effect=lambda: self.now))
        self.stack.enter_context(patch('apps.crm.models.WorkflowSettings.load', side_effect=lambda: SimpleNamespace(staff_ai_refresh_hours=self.hours)))
        self.stack.enter_context(patch.object(service.cache_utils, 'with_lock', side_effect=owned_lock))
        self.stack.enter_context(patch.object(service, '_ai_generation_lock', side_effect=owned_lock, create=True))
        self.stack.enter_context(patch.object(service.cache_utils, 'cache_add', return_value=True))
        self.stack.enter_context(patch.object(service.cache_utils, 'cache_delete'))
        self.stack.enter_context(patch.object(service, '_read_cached', return_value=None))
        self.provider = self.stack.enter_context(patch.object(service, 'generate_description', return_value=self.description))
        self.stack.enter_context(patch.object(service.AIInsightCache.objects, 'filter', side_effect=self.filter_rows))
        self.stack.enter_context(patch.object(service, '_store_description', side_effect=self.store))

    def filter_rows(self, *, entity, entity_id):
        return SimpleNamespace(first=lambda: self.rows.get((entity, int(entity_id))))

    def store(self, entity, entity_id, fingerprint, description):
        row = SimpleNamespace(payload=description, updated_at=self.now, fingerprint=fingerprint)
        self.rows[(entity, int(entity_id))] = row
        return row

    def get(self, ident=1, **data):
        return service.get_cached_description(data, entity='consultant', entity_id=ident)

    def test_changed_input_reuses_database_cooldown_with_metadata(self):
        first = self.get(count=1)
        self.now += datetime.timedelta(minutes=30)
        second = self.get(count=99)
        self.assertEqual(self.provider.call_count, 1)
        self.assertEqual(first, second)
        self.assertEqual(first['next_refresh_at'], (self.now + datetime.timedelta(minutes=30)).isoformat())

    def test_exact_expiry_generates_once(self):
        self.get()
        self.now += datetime.timedelta(hours=1)
        self.get()
        self.assertEqual(self.provider.call_count, 2)

    def test_staff_are_independent(self):
        self.get(1)
        self.get(2)
        self.get(1)
        self.assertEqual(self.provider.call_count, 2)

    def test_setting_change_recomputes_deadline_from_original_generation(self):
        self.get()
        self.now += datetime.timedelta(hours=1)
        self.hours = 2
        result = self.get()
        self.assertEqual(self.provider.call_count, 1)
        self.assertEqual(result['next_refresh_at'], (self.now + datetime.timedelta(hours=1)).isoformat())
        self.hours = 1
        self.get()
        self.assertEqual(self.provider.call_count, 2)

    def test_no_owned_lock_or_available_backend_never_generates(self):
        @contextmanager
        def not_owned(*args, **kwargs):
            yield False
        for acquired in (False, None):
            with self.subTest(acquired=acquired), patch.object(service.cache_utils, 'with_lock', side_effect=not_owned), patch.object(service.cache_utils, 'cache_add', return_value=acquired):
                with self.assertRaises(service.AIBusyError):
                    self.get()
        self.provider.assert_not_called()

    def test_failed_generation_is_not_cached(self):
        self.provider.side_effect = service.AIResponseError('آزمایشی')
        with self.assertRaises(service.AIResponseError):
            self.get()
        self.assertEqual(self.rows, {})
        self.assertEqual(self.provider.call_count, 1)

    def test_failed_store_does_not_report_success(self):
        with patch.object(service, '_store_description', side_effect=RuntimeError('write failed')):
            with self.assertRaisesRegex(RuntimeError, 'write failed'):
                self.get()
        self.assertEqual(self.rows, {})

    def test_provider_disclosure_is_preserved_until_cooldown_expires(self):
        first = self.get()
        with patch.object(service, 'ai_provider_disclosure', return_value={'name': 'new', 'model': 'new'}):
            second = self.get()
        self.assertEqual(first['provider'], second['provider'])
        self.assertEqual(self.provider.call_count, 1)

    def test_rechecks_database_after_waiting(self):
        @contextmanager
        def other_request_finishes(*args, **kwargs):
            self.store('consultant', 1, 'other-fingerprint', self.description)
            yield False
        with patch.object(service.cache_utils, 'with_lock', side_effect=other_request_finishes):
            self.assertEqual(self.get()['summary'], self.description['summary'])
        self.provider.assert_not_called()

    def test_property_cache_remains_fingerprint_based_without_staff_metadata(self):
        with patch.object(service, '_read_cached', return_value=self.description):
            result = service.get_cached_description({'area': 20}, entity='property', entity_id=1)
        self.assertEqual(result, self.description)
        self.assertNotIn('generated_at', result)
        self.provider.assert_not_called()

    def test_property_cannot_generate_without_lock(self):
        @contextmanager
        def not_owned(*args, **kwargs):
            yield False
        with patch.object(service.cache_utils, 'with_lock', side_effect=not_owned), patch.object(service.cache_utils, 'cache_add', return_value=False):
            with self.assertRaises(service.AIBusyError):
                service.get_cached_description({}, entity='property', entity_id=1)
        self.provider.assert_not_called()

    def test_waiter_reacquires_then_generates_once(self):
        @contextmanager
        def not_owned(*args, **kwargs):
            yield False
        with patch.object(service.cache_utils, 'with_lock', side_effect=not_owned), patch.object(service.cache_utils, 'cache_add', return_value=True) as acquire, patch.object(service.cache_utils, 'cache_delete') as release:
            self.get()
        acquire.assert_called_once()
        release.assert_called_once()
        self.provider.assert_called_once()

    def test_peek_obeys_staff_interval_even_with_changed_input(self):
        self.get(count=1)
        result = service.peek_cached_description({'count': 2}, entity='consultant', entity_id=1)
        self.assertEqual(result['summary'], self.description['summary'])
        self.now += datetime.timedelta(hours=1)
        self.assertIsNone(service.peek_cached_description({}, entity='consultant', entity_id=1))
        self.assertEqual(self.provider.call_count, 1)

    def test_invalid_cached_empty_payload_is_not_served(self):
        self.store('consultant', 1, 'old', {'summary': '', 'positives': [None]})
        self.get()
        self.provider.assert_called_once()


    def test_generation_guard_runs_only_on_real_generation(self):
        guard = MagicMock()
        service.get_cached_description({}, entity='consultant', entity_id=1, before_generate=guard)
        service.get_cached_description({}, entity='consultant', entity_id=1, before_generate=guard)
        guard.assert_called_once_with()
        self.provider.assert_called_once()

    def test_cached_property_never_consumes_generation_quota(self):
        guard = MagicMock(side_effect=AssertionError('quota must not be checked'))
        with patch.object(service, '_read_cached', return_value=self.description):
            result = service.get_cached_description({}, entity='property', entity_id=1, before_generate=guard)
        self.assertEqual(result, self.description)
        guard.assert_not_called()

    def test_waiter_getting_finished_cache_never_consumes_generation_quota(self):
        @contextmanager
        def other_finishes(*args, **kwargs):
            self.store('consultant', 1, 'other', self.description)
            yield False
        guard = MagicMock()
        with patch.object(service.cache_utils, 'with_lock', side_effect=other_finishes):
            service.get_cached_description({}, entity='consultant', entity_id=1, before_generate=guard)
        guard.assert_not_called()
        self.provider.assert_not_called()

    def test_exhausted_generation_quota_stops_provider_and_cache_write(self):
        from rest_framework.exceptions import Throttled
        guard = MagicMock(side_effect=Throttled(wait=1194))
        with self.assertRaises(Throttled):
            service.get_cached_description({}, entity='consultant', entity_id=1, before_generate=guard)
        self.provider.assert_not_called()
        self.assertEqual(self.rows, {})


class AIResponseValidationTests(SimpleTestCase):
    def test_generation_lock_fails_closed_without_supported_connection(self):
        for db in (
            SimpleNamespace(vendor='sqlite'),
            SimpleNamespace(vendor='postgresql', ensure_connection=MagicMock(side_effect=RuntimeError('connection failed'))),
        ):
            with self.subTest(vendor=db.vendor), self.assertRaises(service.AIBusyError):
                with service._ai_generation_lock('consultant', 1, db_connection=db):
                    self.fail('Generation cannot enter without a database lock')

    def test_non_text_description_values_never_become_python_text(self):
        for payload in ({'summary': {}, 'positives': [None]}, {'summary': {'internalField': 'opaque'}}, {'positives': [None, 42, {}]}):
            with self.subTest(payload=payload), self.assertRaises(service.AIResponseError):
                service._parse_description(json.dumps(payload))

    def test_only_string_list_items_are_kept(self):
        self.assertEqual(service._parse_description('{"summary":"متن", "positives":[null,42,"نکته"]}')['positives'], ['نکته'])

    def test_bad_provider_envelopes_have_safe_typed_errors(self):
        for payload in ([], {'choices': 'bad'}, {'choices': [{'message': 'bad'}]}):
            response = MagicMock()
            response.__enter__.return_value.read.return_value = json.dumps(payload).encode()
            config = SimpleNamespace(ai_api_base_url='https://api.openai.com/v1', ai_model='test', ai_api_key_plain='')
            with self.subTest(payload=payload), patch.object(service, 'ai_config', return_value=config), patch.object(service, '_urlopen', return_value=response) as provider, self.assertRaises(service.AIResponseError):
                service._chat_completion('system', 'user')
            self.assertEqual(provider.call_count, 1)


class AIPostgresGenerationLockTests(TransactionTestCase):
    def test_separate_session_cannot_generate_and_exception_releases_lock(self):
        other = connection.copy(alias='ai_lock_contender')
        self.addCleanup(other.close)
        provider = MagicMock()
        with self.assertRaisesRegex(RuntimeError, 'provider failure'):
            with service._ai_generation_lock('consultant', 987654):
                with self.assertRaises(service.AIBusyError):
                    with service._ai_generation_lock('consultant', 987654, db_connection=other):
                        provider()
                provider.assert_not_called()
                # Different entities remain independently generatable.
                with service._ai_generation_lock('consultant', 987655, db_connection=other):
                    pass
                raise RuntimeError('provider failure')
        # No Redis lease controls this: the PG session lock has been released.
        with service._ai_generation_lock('consultant', 987654, db_connection=other):
            provider()
        provider.assert_called_once()
