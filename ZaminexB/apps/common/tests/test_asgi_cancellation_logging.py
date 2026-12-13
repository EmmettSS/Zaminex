"""Exercise real sync/async cancellation without a database or browser."""
import asyncio
import logging
import os
import inspect
import unittest
from contextlib import contextmanager
from unittest.mock import patch

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
import django
django.setup()
from asgiref.sync import async_to_sync, sync_to_async


@contextmanager
def records():
    seen = []
    handler = logging.Handler()
    handler.emit = seen.append
    logger = logging.getLogger('asyncio')
    logger.addHandler(handler)
    try:
        yield seen
    finally:
        logger.removeHandler(handler)


class CancellationLoggingTests(unittest.IsolatedAsyncioTestCase):
    async def cancel_request(self):
        entered = asyncio.Event()
        async def view():
            entered.set()
            await asyncio.Event().wait()
        def middleware():
            return async_to_sync(view)()
        request = asyncio.create_task(sync_to_async(middleware, thread_sensitive=False)())
        await entered.wait()
        request.cancel()
        with self.assertRaises(asyncio.CancelledError):
            await request
        await asyncio.sleep(0)
        await asyncio.sleep(0)

    async def test_real_request_cancellation_propagates_without_error_log(self):
        with records() as seen:
            await self.cancel_request()
        self.assertEqual([r for r in seen if r.levelno >= logging.ERROR], [])

    async def test_runtime_error_is_not_filtered(self):
        with records() as seen:
            try:
                raise RuntimeError('synthetic real error')
            except RuntimeError:
                logging.getLogger('asyncio').exception('CancelledError exception in shielded future')
        self.assertEqual(len(seen), 1)

    async def test_unrelated_cancellation_log_is_not_filtered(self):
        with records() as seen:
            try:
                raise asyncio.CancelledError()
            except asyncio.CancelledError:
                logging.getLogger('asyncio').exception('Unrelated cancellation')
        self.assertEqual(len(seen), 1)

    async def test_lookalike_message_without_asgiref_trace_is_not_filtered(self):
        with records() as seen:
            try:
                raise asyncio.CancelledError()
            except asyncio.CancelledError:
                logging.getLogger('asyncio').exception('CancelledError exception in shielded future')
        self.assertEqual(len(seen), 1)

    async def test_unfiltered_runtime_reproduces_diagnostic(self):
        logger = logging.getLogger('asyncio')
        with patch.object(logger, 'filters', []), records() as seen:
            await self.cancel_request()
        if 'exception in shielded future' in inspect.getsource(asyncio.shield):
            self.assertTrue(any(r.getMessage().startswith('CancelledError exception in shielded future') for r in seen))

    async def test_message_without_exception_is_not_filtered(self):
        with records() as seen:
            logging.getLogger('asyncio').error('CancelledError exception in shielded future')
        self.assertEqual(len(seen), 1)

    async def test_normal_sync_work_keeps_its_result(self):
        self.assertEqual(await sync_to_async(lambda: 42, thread_sensitive=False)(), 42)
