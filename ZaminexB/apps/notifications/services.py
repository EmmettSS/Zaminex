from __future__ import annotations

from .models import Notification


def notification_poll_cache_key(user_id):
    from apps.common import cache_utils

    return cache_utils.make_key("poll", "notifications", user_id)


def invalidate_notification_cache(user_ids) -> None:
    from apps.common import cache_utils

    targets = {user_id for user_id in user_ids if user_id}
    for user_id in targets:
        cache_utils.cache_delete(notification_poll_cache_key(user_id))


def notify_users(users, *, notification_type, title, message, metadata=None):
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

    created = Notification.objects.bulk_create(
        [
            Notification(
                user=user,
                type=notification_type,
                title=title,
                message=message,
                metadata=metadata or {},
            )
            for user in recipients
        ]
    )
    invalidate_notification_cache([user.pk for user in recipients])
    return created


def admin_recipients(actor=None):
    from apps.accounts.models import User, UserRole

    queryset = User.objects.filter(role=UserRole.ADMIN, is_active=True)
    actor_id = getattr(actor, "pk", None)
    if actor_id and getattr(actor, "role", "") == UserRole.ADMIN:
        queryset = queryset.exclude(pk=actor_id)
    return list(queryset)


def notify_admins_pending_review(
    *, notification_type, title, message, metadata=None, actor=None
):
    return notify_users(
        admin_recipients(actor),
        notification_type=notification_type,
        title=title,
        message=message,
        metadata=metadata,
    )


def actor_display_name(user) -> str:
    if user is None:
        return "کاربر نامشخص"
    full_name = ""
    get_full_name = getattr(user, "get_full_name", None)
    if callable(get_full_name):
        full_name = (get_full_name() or "").strip()
    return full_name or (getattr(user, "username", "") or "کاربر نامشخص")
