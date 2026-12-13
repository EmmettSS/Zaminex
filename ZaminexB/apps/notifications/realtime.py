"""Cross-worker change hints. Durable inbox state stays in PostgreSQL tables."""
from __future__ import annotations

import asyncio
from dataclasses import dataclass
import json
import logging
import select
import threading

from django.db import connections, transaction

logger = logging.getLogger(__name__)
CHANNEL = 'zaminex_inbox_changed'


def _publish(user_ids, using):
    try:
        with connections[using].cursor() as cursor:
            # Small batches stay below PostgreSQL's NOTIFY payload limit.
            for start in range(0, len(user_ids), 200):
                cursor.execute('SELECT pg_notify(%s, %s)', [CHANNEL, json.dumps(user_ids[start:start + 200])])
    except Exception as exc:
        # Notification storage must not fail because the live transport failed.
        logger.warning('inbox_publish_failed', extra={'error_type': type(exc).__name__})


def inbox_changed(user_ids, using='default'):
    targets = tuple(sorted({int(pk) for pk in user_ids if pk}))
    if targets:
        transaction.on_commit(lambda: _publish(targets, using), using=using)


@dataclass(eq=False)
class Subscription:
    user_id: int
    loop: asyncio.AbstractEventLoop
    queue: asyncio.Queue


class InboxBroker:
    """One LISTEN connection/thread per worker, never one per browser tab."""
    def __init__(self):
        self._lock = threading.Lock()
        self._subscribers = set()
        self._thread = None
        self._stop = threading.Event()
        self.ready = threading.Event()

    @property
    def subscriber_count(self):
        with self._lock:
            return len(self._subscribers)

    def subscribe(self, user_id):
        sub = Subscription(user_id, asyncio.get_running_loop(), asyncio.Queue(maxsize=1))
        with self._lock:
            if len(self._subscribers) >= 1000 or sum(s.user_id == user_id for s in self._subscribers) >= 6:
                raise RuntimeError('inbox_connection_limit')
            self._subscribers.add(sub)
        self._ensure_started()
        if self.ready.is_set():
            self._enqueue(sub, 'ready')
        return sub

    def unsubscribe(self, sub):
        with self._lock:
            self._subscribers.discard(sub)

    @staticmethod
    def _enqueue(sub, event):
        if sub.queue.full():
            sub.queue.get_nowait()
        sub.queue.put_nowait(event)

    def dispatch(self, user_ids=None, event='changed'):
        targets = set(user_ids) if user_ids is not None else None
        with self._lock:
            subscribers = tuple(self._subscribers)
        for sub in subscribers:
            if targets is None or sub.user_id in targets:
                try:
                    sub.loop.call_soon_threadsafe(self._enqueue, sub, event)
                except RuntimeError:  # The request's event loop has already closed.
                    self.unsubscribe(sub)

    def _ensure_started(self):
        with self._lock:
            if self._thread is None or not self._thread.is_alive():
                self._thread = threading.Thread(target=self._listen, name='inbox-listener', daemon=True)
                self._thread.start()

    def _listen(self):
        import psycopg2
        delay = 1
        while not self._stop.is_set():
            connection = None
            try:
                params = connections['default'].get_connection_params()
                params.pop('cursor_factory', None)
                params['connect_timeout'] = 5
                # Dedicated session: LISTEN cannot use a transaction-mode pool.
                connection = psycopg2.connect(**params)
                connection.autocommit = True
                with connection.cursor() as cursor:
                    cursor.execute(f'LISTEN {CHANNEL}')  # Constant identifier, no user input.
                self.ready.set()
                self.dispatch(event='ready')
                logger.info('inbox_listener_connected')
                delay = 1
                while not self._stop.is_set():
                    if not select.select([connection], [], [], 5)[0]:
                        continue
                    connection.poll()
                    recipients = set()
                    while connection.notifies:
                        message = connection.notifies.pop(0)
                        try:
                            ids = json.loads(message.payload)
                            if isinstance(ids, list):
                                recipients.update(pk for pk in ids if type(pk) is int and pk > 0)
                        except (ValueError, TypeError):
                            continue
                    if recipients:
                        self.dispatch(recipients)
            except Exception as exc:
                self.ready.clear()
                self.dispatch(event='degraded')
                logger.warning('inbox_listener_disconnected', extra={'error_type': type(exc).__name__})
                self._stop.wait(delay)
                delay = min(delay * 2, 30)
            finally:
                self.ready.clear()
                if connection is not None:
                    connection.close()

    def stop(self):
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=6)


broker = InboxBroker()
