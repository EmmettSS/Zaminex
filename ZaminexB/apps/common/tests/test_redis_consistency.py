"""No database/network required: shared-cache failure and lease regressions."""
from unittest import mock

from django.test import SimpleTestCase, override_settings

from apps.common import cache_utils
from apps.common.pagination import StandardResultsSetPagination


@override_settings(CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache', 'LOCATION': 'redis-consistency-tests'}})
class RedisConsistencyTests(SimpleTestCase):
    def setUp(self):
        cache_utils.reset_backend_availability()
        cache_utils._cache().clear()

    def tearDown(self):
        cache_utils._cache().clear()
        cache_utils.reset_backend_availability()

    def test_compute_exception_releases_local_lock(self):
        with self.assertRaisesRegex(ValueError, 'compute failed'):
            cache_utils.cache_or_compute('failure', lambda: (_ for _ in ()).throw(ValueError('compute failed')), 60)
        self.assertIsNone(cache_utils._cache().get('failure:lock'))
        self.assertEqual(cache_utils.cache_or_compute('failure', lambda: 5, 60), 5)

    def test_acquisition_race_rechecks_result(self):
        compute = mock.Mock()
        with mock.patch.object(cache_utils, 'cache_get', side_effect=[None, {'winner': True}]), mock.patch.object(cache_utils, 'cache_add', return_value=True):
            self.assertEqual(cache_utils.cache_or_compute('race', compute, 60), {'winner': True})
        compute.assert_not_called()

    def test_sensitive_counts_always_use_current_queryset(self):
        queryset = mock.Mock()
        queryset.count.side_effect = [8, 2]
        paginator = StandardResultsSetPagination()
        self.assertEqual(paginator._served_count(queryset, mock.Mock()), (8, True))
        self.assertEqual(paginator._served_count(queryset, mock.Mock()), (2, True))

    def test_redis_lease_released_when_compute_fails(self):
        lease = mock.Mock()
        lease.acquire.return_value = True
        backend = mock.Mock()
        backend.lock.return_value = lease
        with mock.patch.object(cache_utils, '_cache', return_value=backend), mock.patch.object(cache_utils, 'cache_get', return_value=None):
            with self.assertRaisesRegex(ValueError, 'failed'):
                cache_utils._redis_or_compute('x', mock.Mock(side_effect=ValueError('failed')), 60)
        lease.release.assert_called_once()

    def test_expired_redis_owner_does_not_publish_or_mask_result(self):
        lease = mock.Mock()
        lease.acquire.return_value = True
        lease.owned.return_value = False
        lease.release.side_effect = RuntimeError('lease expired')
        backend = mock.Mock()
        backend.lock.return_value = lease
        with mock.patch.object(cache_utils, '_cache', return_value=backend), mock.patch.object(cache_utils, 'cache_get', return_value=None), mock.patch.object(cache_utils, 'cache_set') as write:
            self.assertEqual(cache_utils._redis_or_compute('x', lambda: 7, 60), 7)
        write.assert_not_called()

    def test_redis_timeout_does_not_overwrite_winner(self):
        backend = mock.Mock()
        backend.lock.return_value.acquire.return_value = False
        with mock.patch.object(cache_utils, '_cache', return_value=backend), mock.patch.object(cache_utils, '_LOCK_MAX_WAIT', 0), mock.patch.object(cache_utils, 'cache_set') as write:
            self.assertEqual(cache_utils._redis_or_compute('x', lambda: 9, 60), 9)
        write.assert_not_called()
        backend.lock.return_value.release.assert_not_called()

    def test_redis_down_falls_back_to_compute(self):
        backend = mock.Mock()
        backend.lock.side_effect = ConnectionError('offline')
        with mock.patch.object(cache_utils, '_cache', return_value=backend):
            self.assertEqual(cache_utils._redis_or_compute('x', lambda: 11, 60), 11)

    def test_failed_redis_delivery_is_reported_as_false(self):
        backend = mock.Mock()
        backend.set.return_value = None
        with mock.patch.object(cache_utils, '_cache', return_value=backend), mock.patch.object(cache_utils, 'backend_reports_delivery', return_value=True):
            self.assertFalse(cache_utils.cache_set('x', 1, 60))

    def test_backend_location_change_resets_circuit_breaker(self):
        with override_settings(CACHES={'default': {'BACKEND': 'django_redis.cache.RedisCache', 'LOCATION': 'redis://first/0'}}):
            cache_utils.note_cache_delivered(False)
            self.assertFalse(cache_utils.cache_backend_available())
        with override_settings(CACHES={'default': {'BACKEND': 'django_redis.cache.RedisCache', 'LOCATION': 'redis://second/0'}}):
            self.assertTrue(cache_utils.cache_backend_available())

    def test_health_command_refuses_local_memory_fallback(self):
        from django.core.management import call_command, CommandError
        with self.assertRaisesRegex(CommandError, 'Redis فعال نیست'):
            call_command('check_redis')

    def test_health_command_verifies_delivery_without_exposing_connection(self):
        from django.core.management import call_command, CommandError
        from io import StringIO
        backend = mock.Mock()
        backend.set.return_value = True
        backend.get.side_effect = lambda key: backend.set.call_args.args[1]
        with override_settings(CACHES={'default': {'BACKEND': 'django_redis.cache.RedisCache'}}), mock.patch.object(cache_utils, '_cache', return_value=backend):
            output = StringIO()
            call_command('check_redis', stdout=output)
            self.assertIn('تأیید شد', output.getvalue())
            backend.delete.assert_called_once()
            backend.get.return_value = None
            backend.get.side_effect = None
            with self.assertRaises(CommandError):
                call_command('check_redis', stdout=output)

    def test_concurrent_redis_misses_share_one_computation(self):
        import threading
        from concurrent.futures import ThreadPoolExecutor
        mutex = threading.Lock()
        contender_arrived = threading.Event()
        data = {}

        class Lease:
            def __init__(self):
                self.is_owner = False
            def acquire(self, blocking=False):
                self.is_owner = mutex.acquire(blocking=blocking)
                if not self.is_owner:
                    contender_arrived.set()
                return self.is_owner
            def owned(self):
                return self.is_owner
            def release(self):
                if self.is_owner:
                    self.is_owner = False
                    mutex.release()

        backend = mock.Mock()
        backend.lock.side_effect = lambda *a, **k: Lease()
        backend.get.side_effect = lambda key: data.get(key)
        backend.set.side_effect = lambda key, value, timeout: data.update({key: value}) or True
        compute = mock.Mock(side_effect=lambda: contender_arrived.wait(2) and {'value': 23})
        with mock.patch.object(cache_utils, '_cache', return_value=backend):
            with ThreadPoolExecutor(max_workers=2) as pool:
                futures = [pool.submit(cache_utils._redis_or_compute, 'concurrent', compute, 60) for _ in range(2)]
                self.assertEqual([future.result(timeout=3) for future in futures], [{'value': 23}] * 2)
        self.assertEqual(compute.call_count, 1)
