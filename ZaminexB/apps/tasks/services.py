"""Transactional commands for task changes with required audit details."""
from zoneinfo import ZoneInfo

from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from .access import can_reschedule_task
from .models import Task


@transaction.atomic
def reschedule_task(task_id, user, data):
    task = Task.objects.select_for_update().get(pk=task_id)
    if not can_reschedule_task(user, task):
        raise PermissionDenied("فقط سازندهٔ وظیفه شخصی یا مدیر کل می‌تواند موعد را تغییر دهد.")
    expected = data.get("expected_updated_at")
    if expected:
        try:
            expected = parse_datetime(str(expected))
        except (ValueError, TypeError):
            expected = None
        if expected != task.updated_at:
            raise ValidationError({"expected_updated_at": "وظیفه تغییر کرده است؛ صفحه را تازه کنید."})
    from .deadlines import parse_deadline
    target = parse_deadline(data.get("due_at") or data.get("dueAt"))
    target_date = timezone.localtime(target, ZoneInfo("Asia/Tehran")).date()
    from .deadlines import exact_deadline
    previous = exact_deadline(task)
    reason = str(data.get("reason") or "").strip()
    if not reason:
        raise ValidationError({"reason": "دلیل تعویق الزامی است."})
    if target <= timezone.now() or (previous and target <= previous) or (not previous and task.due_date and target_date < task.due_date):
        raise ValidationError({"due_date": "موعد جدید باید در آینده و پس از موعد فعلی باشد."})
    history = list(task.reschedule_history or [])
    history.append({"from": previous.isoformat() if previous else task.due_date.isoformat(), "to": target.isoformat(),
                    "reason": reason[:2000], "by": user.pk, "at": timezone.now().isoformat()})
    task.reschedule_history = history
    task.due_date = target_date
    task.due_at = target
    task.save(update_fields=["due_date", "due_at", "reschedule_history", "updated_at"])
    return task


def notify_manual_assignment(task, actor):
    """Workflow tasks already deliver their own subject-specific notifications."""
    from apps.notifications.services import notify_users
    if task.source != Task.Source.MANUAL or not task.assigned_to_id or task.assigned_to_id == actor.pk:
        return
    if not task.assigned_to.is_active:
        return
    notify_users(
        [task.assigned_to], notification_type="task_assigned",
        title="وظیفه جدید", message=f"وظیفه «{task.title}» به شما واگذار شد.",
        metadata={"subject_type": "TASK", "subject_id": task.pk},
        event_key_prefix=f"task:{task.pk}:assignment:{task.updated_at.isoformat()}",
        actor=actor,
    )
