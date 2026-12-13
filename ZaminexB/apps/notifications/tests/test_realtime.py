import asyncio
from unittest.mock import patch

from django.test import SimpleTestCase, TestCase
from django.db import transaction

from apps.notifications import realtime


class BrokerTests(SimpleTestCase):
    async def test_recipient_isolation_and_bounded_coalescing(self):
        broker = realtime.InboxBroker()
        with patch.object(broker, '_ensure_started'):
            first = broker.subscribe(1)
            second = broker.subscribe(2)
        broker.dispatch([1], 'changed')
        broker.dispatch([1], 'changed')
        await asyncio.sleep(0)
        self.assertEqual(first.queue.qsize(), 1)
        self.assertTrue(second.queue.empty())
        self.assertEqual(await first.queue.get(), 'changed')
        broker.unsubscribe(first)
        broker.unsubscribe(second)
        self.assertEqual(broker.subscriber_count, 0)

    def test_sse_format_has_no_user_content(self):
        from apps.notifications.stream import frame
        self.assertEqual(frame('changed'), 'event: changed\ndata: {}\n\n')


class PublishTests(TestCase):
    def test_publish_runs_after_commit_only_and_deduplicates(self):
        with patch.object(realtime, '_publish') as send:
            with self.captureOnCommitCallbacks(execute=True):
                realtime.inbox_changed([7, 7, None])
                send.assert_not_called()
            send.assert_called_once_with((7,), 'default')

    def test_rollback_does_not_publish(self):
        with patch.object(realtime, '_publish') as send:
            with self.captureOnCommitCallbacks(execute=True):
                try:
                    with transaction.atomic():
                        realtime.inbox_changed([7])
                        raise ValueError('rollback')
                except ValueError:
                    pass
            send.assert_not_called()


class StreamSecurityTests(SimpleTestCase):
    async def test_wsgi_is_rejected_before_streaming(self):
        from django.test import RequestFactory
        from apps.notifications.stream import inbox_stream
        response = await inbox_stream(RequestFactory().get('/common/api/notifications/stream/'))
        self.assertEqual(response.status_code, 503)
        self.assertFalse(response.streaming)

    async def test_cross_origin_is_rejected(self):
        from django.test import AsyncRequestFactory, override_settings
        from apps.notifications.stream import inbox_stream
        with override_settings(ALLOWED_HOSTS=['testserver']):
            request = AsyncRequestFactory().get('/common/api/notifications/stream/', headers={'Origin':'https://other.example'})
            self.assertEqual((await inbox_stream(request)).status_code, 403)

    async def test_anonymous_stream_is_rejected(self):
        from types import SimpleNamespace
        from django.test import AsyncRequestFactory
        from apps.notifications.stream import inbox_stream
        request = AsyncRequestFactory().get('/common/api/notifications/stream/')
        request.session = SimpleNamespace(session_key=None)
        self.assertEqual((await inbox_stream(request)).status_code, 401)

    async def test_ready_change_disconnect_cleanup_and_auth_revocation(self):
        from types import SimpleNamespace
        from django.test import AsyncRequestFactory
        from apps.notifications import stream
        local = realtime.InboxBroker()
        local.ready.set()
        request = AsyncRequestFactory().get('/common/api/notifications/stream/')
        request.session = SimpleNamespace(session_key='test-only-session')
        with patch.object(local, '_ensure_started'), patch.object(stream, 'broker', local), patch.object(stream, 'authenticated_user', return_value=7):
            response = await stream.inbox_stream(request)
            self.assertEqual(response.status_code, 200)
            self.assertTrue(response.is_async)
            self.assertEqual(response['X-Accel-Buffering'], 'no')
            iterator = response.streaming_content.__aiter__()
            self.assertIn(b'event: ready', await anext(iterator))
            local.dispatch([7])
            self.assertIn(b'event: changed', await asyncio.wait_for(anext(iterator), 1))
            with patch.object(stream, 'authenticated_user', return_value=None):
                local.dispatch([7])
                self.assertIn(b'event: auth-expired', await asyncio.wait_for(anext(iterator), 1))
                with self.assertRaises(StopAsyncIteration):
                    await anext(iterator)
            self.assertEqual(local.subscriber_count, 0)
            response.close()

    async def test_close_before_consumption_releases_subscription(self):
        from types import SimpleNamespace
        from django.test import AsyncRequestFactory
        from apps.notifications import stream
        local = realtime.InboxBroker()
        local.ready.set()
        request = AsyncRequestFactory().get('/common/api/notifications/stream/')
        request.session = SimpleNamespace(session_key='test-only-session')
        with patch.object(local, '_ensure_started'), patch.object(stream, 'broker', local), patch.object(stream, 'authenticated_user', return_value=7):
            response = await stream.inbox_stream(request)
            self.assertEqual(local.subscriber_count, 1)
            response.close()
            self.assertEqual(local.subscriber_count, 0)


from django.test import TransactionTestCase
from asgiref.sync import sync_to_async


class PostgresLiveTests(TransactionTestCase):
    async def test_two_independent_listeners_receive_only_after_commit(self):
        import psycopg2
        from django.db import connection
        first, second = realtime.InboxBroker(), realtime.InboxBroker()
        sub1, sub2 = first.subscribe(91), second.subscribe(91)
        outsider = second.subscribe(92)
        try:
            self.assertEqual(await asyncio.wait_for(sub1.queue.get(), 8), 'ready')
            self.assertEqual(await asyncio.wait_for(sub2.queue.get(), 8), 'ready')
            await asyncio.wait_for(outsider.queue.get(), 8)
            def change(commit):
                params = connection.get_connection_params()
                params.pop('cursor_factory', None)
                with psycopg2.connect(**params) as writer:
                    with writer.cursor() as cursor:
                        cursor.execute('SELECT pg_notify(%s, %s)', [realtime.CHANNEL, '[91]'])
                    if not commit:
                        writer.rollback()
            await sync_to_async(change)(False)
            with self.assertRaises(TimeoutError):
                await asyncio.wait_for(sub1.queue.get(), .1)
            await sync_to_async(change)(True)
            self.assertEqual(await asyncio.wait_for(sub1.queue.get(), 2), 'changed')
            self.assertEqual(await asyncio.wait_for(sub2.queue.get(), 2), 'changed')
            self.assertTrue(outsider.queue.empty())
        finally:
            first.unsubscribe(sub1)
            second.unsubscribe(sub2)
            second.unsubscribe(outsider)
            await asyncio.to_thread(first.stop)
            await asyncio.to_thread(second.stop)


class DeliveryHookTests(TestCase):
    def setUp(self):
        from apps.accounts.models import User
        self.user = User.objects.create_user(username='sse-test-agent', role='AGENT')

    def test_direct_notification_save_and_read_publish_after_commit(self):
        from apps.notifications.models import Notification
        with patch.object(realtime, '_publish') as send:
            with self.captureOnCommitCallbacks(execute=True):
                note = Notification.objects.create(user=self.user, type='task_assigned', title='آزمایشی', message='')
                send.assert_not_called()
            send.assert_called_once_with((self.user.pk,), 'default')
            send.reset_mock()
            with self.captureOnCommitCallbacks(execute=True):
                note.is_read = True
                note.save(update_fields=['is_read'])
            send.assert_called_once()

    def test_bulk_notification_service_publishes_and_rollback_is_silent(self):
        from apps.notifications.services import notify_users
        with patch.object(realtime, '_publish') as send:
            with self.captureOnCommitCallbacks(execute=True):
                notify_users([self.user], notification_type='task_assigned', title='آزمایشی', message='')
            send.assert_called_once()
            send.reset_mock()
            with self.captureOnCommitCallbacks(execute=True):
                try:
                    with transaction.atomic():
                        notify_users([self.user], notification_type='task_assigned', title='آزمایشی rollback', message='')
                        raise ValueError('rollback')
                except ValueError:
                    pass
            send.assert_not_called()

    def test_authenticated_fresh_read_bypasses_old_poll_cache(self):
        from apps.common.testing import CRMAPIClient
        from apps.notifications.models import Notification
        from apps.common import cache_utils
        from apps.notifications.views import _notifications_poll_key
        client = CRMAPIClient()
        client.force_authenticate(self.user)
        cache_utils.cache_set(_notifications_poll_key(self.user), {'notifications':[], 'unreadCount':0}, 60)
        Notification.objects.bulk_create([Notification(user=self.user, type='task_assigned', title='آزمایشی worker', message='')])
        response = client.get('/common/api/notifications/?fresh=1')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['unreadCount'], 1)

    def test_live_auth_uses_real_session_and_rejects_deactivated_user(self):
        from apps.common.testing import CRMClient
        from apps.notifications.stream import authenticated_user
        client = CRMClient()
        client.force_login(self.user)
        self.assertEqual(authenticated_user(client.session.session_key), self.user.pk)
        self.user.is_active = False
        self.user.save(update_fields=['is_active'])
        self.assertIsNone(authenticated_user(client.session.session_key))

    def test_read_all_emits_a_change_after_commit(self):
        from apps.common.testing import CRMAPIClient
        from apps.notifications.models import Notification
        client = CRMAPIClient()
        client.force_authenticate(self.user)
        Notification.objects.create(user=self.user, type='task_assigned', title='آزمایشی', message='')
        with patch.object(realtime, '_publish') as send:
            with self.captureOnCommitCallbacks(execute=True):
                response = client.post('/common/api/notifications/read-all/')
            self.assertEqual(response.status_code, 200)
            send.assert_called_once_with((self.user.pk,), 'default')


class StreamConnectionTests(SimpleTestCase):
    def test_stream_auth_closes_its_orm_connection(self):
        from apps.notifications import stream
        with patch.object(stream, 'authenticated_user', return_value=7), patch.object(stream, 'connections') as db:
            db.__getitem__.return_value.in_atomic_block = False
            self.assertEqual(stream.stream_user('test-session'), 7)
            db.__getitem__.return_value.close.assert_called_once()
