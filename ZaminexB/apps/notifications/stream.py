"""Authenticated, bounded SSE transport; REST remains the data/visibility owner."""
import asyncio
from importlib import import_module
import logging
import time
from urllib.parse import urlsplit

from asgiref.sync import sync_to_async
from django.conf import settings
from django.contrib.auth import get_user
from django.http import HttpRequest, JsonResponse, StreamingHttpResponse
from django.db import connections, transaction

from .realtime import broker

logger = logging.getLogger(__name__)
HEARTBEAT_SECONDS = 20
MAX_LIFETIME_SECONDS = 300


def frame(event):
    return f'event: {event}\ndata: {{}}\n\n'


def authenticated_user(session_key):
    """Reload session/account so logout, password changes and archive revoke streams."""
    from apps.accounts.crm_entry import has_entry
    from apps.accounts.models import CRMEntrySettings
    request = HttpRequest()
    request.session = import_module(settings.SESSION_ENGINE).SessionStore(session_key=session_key)
    if not has_entry(request, CRMEntrySettings.get_solo()):
        return None
    user = get_user(request)
    if not user.is_authenticated or not user.is_active:
        return None
    profile = getattr(user, 'consultant_profile', None)
    if user.role == 'AGENT' and profile is not None and not profile.is_active:
        return None
    return user.pk


def stream_user(session_key):
    try:
        return authenticated_user(session_key)
    finally:
        # A five-minute stream must not reserve an ORM connection between heartbeats.
        connection = connections['default']
        if not connection.in_atomic_block:
            connection.close()


class InboxStreamResponse(StreamingHttpResponse):
    def __init__(self, content, subscription):
        self.subscription = subscription
        super().__init__(content, content_type='text/event-stream')

    def close(self):
        broker.unsubscribe(self.subscription)
        super().close()


@transaction.non_atomic_requests
async def inbox_stream(request):
    if request.method != 'GET':
        return JsonResponse({'detail': 'Method not allowed'}, status=405)
    # Never let a WSGI adapter consume an infinite async iterator into memory.
    if not hasattr(request, 'scope'):
        return JsonResponse({'detail': 'SSE requires ASGI'}, status=503)
    origin = request.headers.get('Origin')
    if origin and (urlsplit(origin).netloc != request.get_host() or urlsplit(origin).scheme != request.scheme):
        return JsonResponse({'detail': 'Forbidden'}, status=403)
    session_key = request.session.session_key
    user_id = await sync_to_async(stream_user)(session_key) if session_key else None
    if user_id is None:
        return JsonResponse({'detail': 'Authentication required'}, status=401)
    try:
        sub = broker.subscribe(user_id)
    except RuntimeError:
        return JsonResponse({'detail': 'Too many streams'}, status=429)
    try:
        first = await asyncio.wait_for(sub.queue.get(), timeout=6)
        if first not in ('ready', 'changed') or not broker.ready.is_set():
            broker.unsubscribe(sub)
            return JsonResponse({'detail': 'Live transport unavailable'}, status=503)
    except (TimeoutError, asyncio.CancelledError):
        broker.unsubscribe(sub)
        if asyncio.current_task().cancelling():
            raise
        return JsonResponse({'detail': 'Live transport unavailable'}, status=503)

    async def events():
        started = time.monotonic()
        try:
            yield 'retry: 3000\n\n' + frame('ready')
            while time.monotonic() - started < MAX_LIFETIME_SECONDS:
                try:
                    event = await asyncio.wait_for(sub.queue.get(), timeout=HEARTBEAT_SECONDS)
                except TimeoutError:
                    event = 'heartbeat'
                # Check identity on every change/heartbeat, with fresh role data used by REST.
                if await sync_to_async(stream_user)(session_key) != user_id:
                    yield frame('auth-expired')
                    return
                if not broker.ready.is_set() or event == 'degraded':
                    yield frame('degraded')
                    return
                yield frame(event)
        except asyncio.CancelledError:
            raise
        finally:
            broker.unsubscribe(sub)
            logger.debug('inbox_stream_closed')

    response = InboxStreamResponse(events(), sub)
    response['Cache-Control'] = 'private, no-store, no-cache'
    response['X-Accel-Buffering'] = 'no'
    response['Vary'] = 'Cookie'
    return response
