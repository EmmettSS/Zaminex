"""Read-only employee audit report; never expose arbitrary log metadata."""
from apps.accounts.names import staff_display_name
from datetime import date
from django.db.models import Q
from rest_framework.exceptions import ValidationError
from apps.activity.date_ranges import activity_date_bounds
from apps.activity.labels import translate_description
from apps.activity.models import ActivityLog
from apps.activity.views import ActivityLogPagination
from .permissions import user_is_internal_manager
from .profile_history import FIELDS

EVENT_LABELS = {'login': 'ورود به سیستم', 'logout': 'خروج از سیستم',
                'password_changed': 'تغییر رمز عبور', 'profile_updated': 'تغییر پروفایل'}


def employee_activity(request, profile):
    logs = ActivityLog.objects.select_related('user__consultant_profile').filter(
        Q(user_id=profile.user_id) | Q(target_type='consultant', target_id=profile.pk)
    ).order_by('-created_at', '-pk')
    if user_is_internal_manager(request.user):
        logs = logs.exclude(target_type__in=['contract', 'commission', 'payment', 'commission_policy'])
    action = request.query_params.get('action')
    if action:
        if action in EVENT_LABELS:
            logs = logs.filter(metadata__event=action)
        else:
            logs = logs.filter(action=action)
    try:
        start = date.fromisoformat(request.query_params['from']) if request.query_params.get('from') else None
        end = date.fromisoformat(request.query_params['to']) if request.query_params.get('to') else None
        if start and end and start > end:
            raise ValueError
        if start:
            logs = logs.filter(created_at__gte=activity_date_bounds(start, start)[0])
        if end:
            logs = logs.filter(created_at__lt=activity_date_bounds(end, end)[1])
    except (ValueError, OverflowError):
        raise ValidationError({'detail': 'بازه تاریخ معتبر نیست.'})
    paginator = ActivityLogPagination()
    page = paginator.paginate_queryset(logs, request)
    items = []
    for log in page:
        metadata = log.metadata if isinstance(log.metadata, dict) else {}
        changes = metadata.get('changes', []) if metadata.get('event') == 'profile_updated' else []
        items.append({
            'id': log.pk, 'createdAt': log.created_at.isoformat(),
            'actor': staff_display_name(log.user) if log.user else (metadata.get('actor_name') or 'سیستم'),
            'actionLabel': EVENT_LABELS.get(metadata.get('event'), log.get_action_display()),
            'targetLabel': log.get_target_type_display(),
            'description': translate_description(log.description, log.target_type),
            'changes': [{'label': FIELDS[c['field']], 'old': c.get('old'), 'new': c.get('new')}
                        for c in changes if isinstance(c, dict) and c.get('field') in FIELDS],
        })
    return paginator.get_paginated_response(items)
