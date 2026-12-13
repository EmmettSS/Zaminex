"""Exact task deadlines, with explicit date-only fallback for legacy records."""
from zoneinfo import ZoneInfo
from django.db.models import Q, OuterRef, Subquery, DateTimeField
from django.db.models.functions import Coalesce
from django.utils import timezone


def with_deadline(queryset):
    from apps.crm.models import Viewing
    viewing_time = Viewing.objects.filter(task_id=OuterRef('pk'), result='PENDING').order_by('scheduled_at').values('scheduled_at')[:1]
    return queryset.annotate(_effective_due_at=Coalesce('linked_followup__scheduled_at', Subquery(viewing_time), 'due_at', output_field=DateTimeField()))


def exact_deadline(task):
    if hasattr(task, '_effective_due_at'):
        return task._effective_due_at
    if task.due_at:
        return task.due_at
    if not task.pk:
        return None
    followup = getattr(task, 'linked_followup', None)
    if followup:
        return followup.scheduled_at
    visits = [item.scheduled_at for item in task.viewings.all() if item.result == 'PENDING']
    return min(visits) if visits else None


def overdue_condition(now=None):
    now = now or timezone.now()
    today = timezone.localtime(now, ZoneInfo('Asia/Tehran')).date()
    return Q(status__in=['PENDING', 'IN_PROGRESS']) & (Q(_effective_due_at__lt=now) | Q(_effective_due_at__isnull=True, due_date__lt=today))


def parse_deadline(value):
    import re
    from rest_framework import serializers
    if isinstance(value, str) and not re.search(r'[T ]\d{2}:\d{2}', value):
        raise serializers.ValidationError({'due_at': 'ساعت سررسید را نیز وارد کنید.'})
    return serializers.DateTimeField(default_timezone=ZoneInfo('Asia/Tehran')).run_validation(value)
