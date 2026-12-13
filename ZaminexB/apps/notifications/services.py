from __future__ import annotations

from apps.accounts.names import staff_display_name

import uuid

from .models import Notification


def notification_poll_cache_key(user_id):
    from apps.common import cache_utils

    return cache_utils.make_key("poll", "notifications", user_id)


def invalidate_notification_cache(user_ids) -> None:
    from apps.common import cache_utils

    targets = {user_id for user_id in user_ids if user_id}
    for user_id in targets:
        cache_utils.cache_delete(notification_poll_cache_key(user_id))
        cache_utils.cache_delete(cache_utils.make_key("poll", "notifications", user_id, "internal"))
    from .realtime import inbox_changed
    inbox_changed(targets)


def notify_users(
    users,
    *,
    notification_type,
    title,
    message,
    metadata=None,
    event_key_prefix: str | None = None,
    event_kind: str | None = None,
    actor=None,
):
    from .policy import enabled
    if not enabled(notification_type, event_kind=event_kind):
        return []
    recipients = []
    seen = set()
    for user in users:
        user_id = getattr(user, "pk", None)
        if not user_id or user_id in seen:
            continue
        seen.add(user_id)
        recipients.append(user)

    if not recipients:
        return []

    metadata = dict(metadata or {})
    # Actor identity comes from the authenticated caller, never notification payloads.
    metadata.pop("actor_id", None)
    actor_id = getattr(actor, "pk", None)
    if actor_id is not None:
        metadata["actor_id"] = actor_id
    if event_kind:
        metadata["event_kind"] = event_kind
    created = Notification.objects.bulk_create(
        [
            Notification(
                event_key=f"{event_key_prefix}:{user.pk}" if event_key_prefix else str(uuid.uuid4()),
                user=user,
                type=notification_type,
                title=title,
                message=message,
                metadata=metadata or {},
            )
            for user in recipients
        ],
        ignore_conflicts=True,
    )
    invalidate_notification_cache([user.pk for user in recipients])
    return created


def admin_recipients(actor=None):
    from apps.accounts.models import User, UserRole

    queryset = User.objects.filter(groups__name__in=["SYSTEM_MANAGER", "GENERAL_MANAGER"], is_active=True).distinct()
    actor_id = getattr(actor, "pk", None)
    if actor_id and getattr(actor, "role", "") == UserRole.ADMIN:
        queryset = queryset.exclude(pk=actor_id)
    return list(queryset)


def permission_recipients(permission_code, actor=None):
    from django.db.models import Q
    from apps.accounts.models import User, GROUP_SYSTEM_MANAGER
    from apps.accounts.scoping import user_in_scope, user_is_admin
    from apps.accounts.permissions import has_permission
    from apps.accounts.permission_catalog import SUPPLY_PERMISSION_ALIASES

    permission_code = SUPPLY_PERMISSION_ALIASES.get(permission_code, permission_code)
    users = User.objects.filter(
        Q(groups__permissions__codename=permission_code)
        | Q(groups__name=GROUP_SYSTEM_MANAGER)
        | Q(is_superuser=True),
        is_active=True,
    ).distinct()
    actor_id = getattr(actor, "pk", None)
    recipients = []
    for user in users:
        if not has_permission(user, permission_code):
            continue
        if actor_id and user.pk == actor_id:
            continue
        if not user_is_admin(user) and actor_id and not user_in_scope(user, actor_id):
            continue
        recipients.append(user)
    return recipients


def notify_admins_pending_review(
    *,
    notification_type,
    title,
    message,
    metadata=None,
    actor=None,
    permission_code=None,
    event_key_prefix: str | None = None,
):
    recipients = (
        permission_recipients(permission_code, actor)
        if permission_code
        else admin_recipients(actor)
    )
    return notify_users(
        recipients,
        notification_type=notification_type,
        title=title,
        message=message,
        metadata=metadata,
        event_key_prefix=event_key_prefix,
        actor=actor,
    )


def actor_display_name(user) -> str:
    return staff_display_name(user) if user is not None else "کاربر نامشخص"


def create_notification(*, user, type, title, message, metadata=None, event_kind=None, actor=None):
    """Single-recipient delivery using the same policy and cache invalidation."""
    return notify_users([user], notification_type=type, title=title, message=message, metadata=metadata, event_kind=event_kind, actor=actor)
