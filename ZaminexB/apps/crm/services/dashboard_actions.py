"""Read-only action feed. Resource querysets remain the authority for visibility."""
from collections import Counter
from datetime import datetime, time, timedelta
from types import SimpleNamespace
from zoneinfo import ZoneInfo

from django.db.models import CharField, Count, DateTimeField, DurationField, ExpressionWrapper, Exists, F, Func, OuterRef, Q, Subquery, Value
from django.db.models.functions import Cast, Coalesce, Concat
from django.utils import timezone

from apps.tasks.deadlines import with_deadline
from apps.tasks.models import Task
from apps.followups.models import FollowUp, FollowUpStatus
from .. import models

TEHRAN = ZoneInfo('Asia/Tehran')
LIMIT = 100
PER_GROUP_LIMIT = 12
GROUPS = ('overdue', 'today', 'interest', 'introduction', 'viewing', 'meeting', 'future')


def _queryset(view_class, user):
    # Do not let caller-supplied list filters change the dashboard's definition.
    from .read_access import resource_read_queryset
    qs = resource_read_queryset(view_class, user).prefetch_related(None).select_related(None)
    # The feed needs identifiers and short titles, not the complete detail graph.
    relations = {
        'IntroductionViewSet': ('inquiry',), 'ViewingViewSet': ('introduction__inquiry',),
        'DealViewSet': ('inquiry',), 'ContractViewSet': ('deal',),
    }.get(view_class.__name__, ())
    if relations:
        qs = qs.select_related(*relations)
    from apps.accounts.permissions import restricted_permission_codes
    if getattr(view_class, 'boundary_permission', None) in restricted_permission_codes(user):
        return qs.none()
    return qs


def _open_subjects(qs):
    return qs.filter(
        Q(inquiry__isnull=True) | Q(inquiry__status=models.CaseStatus.ACTIVE),
        Q(property_case__isnull=True) | Q(property_case__status=models.CaseStatus.ACTIVE),
    )


def dashboard_actions(user, params=None):
    from apps.accounts.permissions import permission_snapshot
    with permission_snapshot(user):
        return _dashboard_actions(user, params)


def _dashboard_actions(user, params=None):
    from apps.tasks.views import TaskViewSet
    from apps.followups.views import FollowUpViewSet
    from ..views import IntroductionViewSet, ViewingViewSet, DealViewSet, InquiryViewSet, PropertyCaseViewSet
    params = params or {}
    now = timezone.now()
    today = timezone.localtime(now, TEHRAN).date()
    tomorrow = datetime.combine(today + timedelta(days=1), time.min, tzinfo=TEHRAN)
    reminder_end = now + timedelta(minutes=30)
    audience = params.get('audience')
    if audience not in (None, 'mine', 'team'):
        from rest_framework.exceptions import ValidationError
        raise ValidationError({'audience': 'نمایش کارها معتبر نیست.'})
    mine_only = params.get('mine') == '1'
    reminders_only = params.get('reminders') == '1'
    timeline = params.get('timeline') == '1' and not reminders_only
    if timeline and audience:
        mine_only = False
    selected_group = params.get('group') if timeline else None
    offset, page_size = 0, PER_GROUP_LIMIT
    if timeline:
        from rest_framework.exceptions import ValidationError
        try:
            offset, page_size = int(params.get('offset', 0)), int(params.get('limit', PER_GROUP_LIMIT))
            if not 0 <= offset <= 2_147_483_647 or not 1 <= page_size <= 100 or selected_group not in (None, 'overdue', 'today', 'future'):
                raise ValueError
            if offset and not selected_group:
                raise ValueError
        except (ValueError, TypeError):
            raise ValidationError({'pagination': 'گروه، تعداد یا نقطه ادامه معتبر نیست.'})
    if timeline:
        from . import managed_sales_range_ids
        from apps.accounts.permissions import user_is_general_manager
        manager_ranges = managed_sales_range_ids(user)
        general_manager = user_is_general_manager(user)
    active_groups = ('overdue', 'today', 'future') if timeline else GROUPS
    counts = Counter({group: 0 for group in active_groups})
    items = []
    audience_counts = Counter({'mine': 0, 'team': 0})

    def append(qs, group, kind, due_field, reason, title, mine, *, action_label=None, action_key=None, personal=None):
        if timeline and audience:
            from .dashboard_action_responsibility import personal_filter, responsible_relations
            personal = personal if personal is not None else personal_filter(kind, user)
            if personal:
                totals = qs.aggregate(total=Count('pk'), own=Count('pk', filter=personal))
                total_count, own_count = totals['total'], totals['own']
            else:
                total_count = own_count = qs.count()
            audience_counts['mine'] += own_count
            audience_counts['team'] += total_count - own_count
            if audience == 'mine':
                qs = qs.filter(personal)
            else:
                # Empty Q means every row is the current decision-maker's work.
                qs = qs.exclude(personal) if personal else qs.none()
            relations = responsible_relations(kind)
            if relations:
                qs = qs.select_related(*(path+'__consultant_profile' for path in relations))
        if timeline:
            # Date-only legacy deadlines sort at the end of their Tehran day.
            if kind == 'TASK':
                local_end = Func(F('due_date'), template="((%(expressions)s)::timestamp AT TIME ZONE 'Asia/Tehran')", output_field=DateTimeField())
                qs = qs.annotate(_sort_due=Coalesce('_effective_due_at', ExpressionWrapper(
                    local_end + Value(timedelta(days=1, microseconds=-1), output_field=DurationField()), output_field=DateTimeField())))
                sort_field = '_sort_due'
            else:
                sort_field = due_field
            bucket_conditions = (
                ('overdue', Q(**{f'{sort_field}__lt': now})),
                ('today', Q(**{f'{sort_field}__gte': now, f'{sort_field}__lt': tomorrow}) | Q(**{f'{sort_field}__isnull': True})),
                ('future', Q(**{f'{sort_field}__gte': tomorrow})),
            ) if sort_field else (('today', Q()),)
            bucket_counts = qs.aggregate(**{g: Count('pk', filter=condition) for g, condition in bucket_conditions})
            buckets = [(g, qs.filter(condition)) for g, condition in bucket_conditions]
        else:
            sort_field = due_field
            buckets = [(group, qs)]
        for bucket, source in buckets:
            bucket_count = bucket_counts[bucket] if timeline else source.count()
            counts[bucket] += bucket_count
            if not bucket_count:
                continue
            if selected_group and bucket != selected_group:
                continue
            order = [sort_field, 'pk'] if sort_field else ['pk']
            if kind == 'TASK' and not timeline:
                order = [due_field, 'due_date', 'pk']
            take = offset + page_size if timeline else (50 if reminders_only else PER_GROUP_LIMIT)
            for obj in source.order_by(*order)[:take]:
                due = getattr(obj, due_field) if due_field else None
                date_only = kind == 'TASK' and due is None
                if date_only:
                    due = datetime.combine(obj.due_date, time.max, tzinfo=TEHRAN)
                case_id = None
                case_type = 'INQUIRY'
                if kind in ('TASK', 'FOLLOWUP'):
                    case_id = obj.property_case_id or obj.inquiry_id
                    case_type = 'PROPERTY_CASE' if obj.property_case_id else 'INQUIRY'
                elif kind in ('INQUIRY', 'PROPERTY_CASE'):
                    case_id, case_type = obj.pk, kind
                elif kind in ('INTRODUCTION', 'DEAL'):
                    case_id = obj.inquiry_id
                elif kind == 'VIEWING':
                    case_id = obj.introduction.inquiry_id
                elif kind == 'CONTRACT':
                    case_id = obj.deal.inquiry_id
                row_reason = reason(obj) if callable(reason) else reason
                row_label = action_label(obj) if callable(action_label) else action_label
                row_title = title(obj)
                from .inquiry_workflow import can_manage_inquiry
                if timeline and kind == 'DEAL' and bucket == 'overdue' and not (can_manage_inquiry(user, obj.inquiry)):
                    row_title = f'بررسی جلسه {obj.inquiry.code}'
                    row_reason = 'زمان جلسه گذشته است؛ زمان‌بندی جلسه را بررسی کنید'
                    row_label = 'بررسی زمان جلسه'
                item = {'id': f'{kind.lower()}-{obj.pk}' + (f'-{action_key}' if action_key else ''), 'title': row_title,
                        'reason': row_reason, 'group': bucket, 'dueAt': timezone.localtime(due, TEHRAN).isoformat() if due else None,
                        'subject_type': kind, 'subject_id': obj.pk, 'mine': audience == 'mine' if timeline and audience else mine(obj),
                        'case_target': {'subject_type': case_type, 'subject_id': case_id} if case_id else None}
                if timeline and audience:
                    from .dashboard_action_responsibility import responsible_names
                    item['responsible_names'] = responsible_names(obj, kind, user) if audience == 'team' else []
                if timeline:
                    item.update(date_only=date_only, action_label=row_label or {
                        'TASK': 'انجام کار', 'FOLLOWUP': 'ثبت نتیجه پیگیری', 'VIEWING': 'مشاهده بازدید',
                        'INTRODUCTION': 'تعیین قدم بعدی', 'INQUIRY': 'معرفی فایل', 'DEAL': 'پیگیری مذاکره',
                    }.get(kind, 'مشاهده و اقدام'))
                items.append(item)

    followups = _open_subjects(_queryset(FollowUpViewSet, user)).filter(
        status=FollowUpStatus.SCHEDULED, is_archived=False, completed_at__isnull=True)
    if mine_only:
        followups = followups.filter(consultant=user)
    if timeline:
        from apps.accounts.permissions import has_permission
        if not has_permission(user, 'followup.manage'):
            followups = followups.none()
    if not reminders_only:
        # An automatic followup may still be two days away when interest arrives.
        # Promote the introduction now and hide its generic followup preview.
        pending_visit = models.Viewing.objects.filter(introduction_id=OuterRef('pk'), result='PENDING', completed_at__isnull=True, cancelled_at__isnull=True)
        intros = _queryset(IntroductionViewSet, user).filter(
            status='OPEN', customer_interest='INTERESTED', inquiry__status=models.CaseStatus.ACTIVE,
            property_file__status='ACTIVE', property_file__property__review_status='APPROVED',
            property_file__property__status__in=['AVAILABLE', 'RESERVED'],
            _superseded=False, _own_contract=False, _own_negotiation=False,
        ).annotate(_has_viewing=Exists(pending_visit)).filter(_has_viewing=False)
        if timeline and not has_permission(user, 'introduction.manage'):
            intros = intros.none()
        if not timeline:
            intros = intros.filter(_other_progress=False)
        if mine_only:
            intros = intros.filter(Q(introduced_by=user) | Q(buyer_consultant=user) | Q(seller_consultant=user))
        automatic_followups = FollowUp.objects.filter(
            status=FollowUpStatus.SCHEDULED, is_archived=False, completed_at__isnull=True,
            inquiry_id=OuterRef('inquiry_id'), property_id=OuterRef('property_file__property_id'),
            created_by_id=OuterRef('introduced_by_id'),
            notes__startswith=Concat(Value('معرفی '), Cast(OuterRef('pk'), CharField()), Value(' · ')),
        ).filter(Q(linked_task__source=Task.Source.WORKFLOW) | Q(linked_task__isnull=True)).order_by('pk')
        if timeline:
            automatic_followups = followups.filter(introduction_id=OuterRef('pk'), origin='automatic', purpose='introduction_response')
            intros = intros.annotate(_automatic_followup_id=Subquery(automatic_followups.values('pk')[:1]))
            followups = followups.exclude(pk__in=intros.filter(_automatic_followup_id__isnull=False).values('_automatic_followup_id'))
        else:
            intros = intros.annotate(_automatic_followup_id=Subquery(automatic_followups.values('pk')[:1]),
                                     _action_due=Subquery(automatic_followups.values('scheduled_at')[:1]))
            followups = followups.exclude(pk__in=intros.filter(_automatic_followup_id__isnull=False).values('_automatic_followup_id'))
        tasks = _open_subjects(with_deadline(_queryset(TaskViewSet, user))).filter(
            status__in=[Task.Status.PENDING, Task.Status.IN_PROGRESS], completed_at__isnull=True,
            linked_followup__isnull=True, viewings__isnull=True)
        if timeline:
            # Main inquiry work is represented by its current stage, not a second generic row.
            from .dashboard_action_stages import stage_task_exclusions
            tasks = stage_task_exclusions(tasks, user, _queryset)
            if not has_permission(user, 'task.manage'):
                tasks = tasks.none()
        if mine_only:
            tasks = tasks.filter(assigned_to=user)
        if timeline:
            append(tasks, 'today', 'TASK', '_effective_due_at', 'وظیفه باز نیازمند انجام است', lambda o: o.title, lambda o: o.assigned_to_id == user.pk)
            append(followups, 'today', 'FOLLOWUP', 'scheduled_at', 'پیگیری باز نیازمند ثبت نتیجه است', lambda o: o.title, lambda o: o.consultant_id == user.pk)
        else:
            for group, condition in (
                ('overdue', Q(_effective_due_at__lt=now) | Q(_effective_due_at__isnull=True, due_date__lt=today)),
                ('today', Q(_effective_due_at__gte=now, _effective_due_at__lt=tomorrow) | Q(_effective_due_at__isnull=True, due_date=today)),
                ('future', Q(_effective_due_at__gte=tomorrow) | Q(_effective_due_at__isnull=True, due_date__gt=today)),
            ):
                append(tasks.filter(condition), group, 'TASK', '_effective_due_at', 'وظیفه باز نیازمند انجام است', lambda o: o.title, lambda o: o.assigned_to_id == user.pk)
            for group, condition in (
                ('overdue', Q(scheduled_at__lt=now)),
                ('today', Q(scheduled_at__gte=now, scheduled_at__lt=tomorrow)),
                ('future', Q(scheduled_at__gte=tomorrow)),
            ):
                append(followups.filter(condition), group, 'FOLLOWUP', 'scheduled_at', 'پیگیری باز نیازمند ثبت نتیجه است', lambda o: o.title, lambda o: o.consultant_id == user.pk)


        append(intros, 'interest', 'INTRODUCTION', None if timeline else '_action_due', 'علاقه‌مندی ثبت شده است؛ اقدام بعدی این معرفی را تعیین کنید' if timeline else 'مشتری علاقه‌مند است؛ پیگیری یا بازدید تنظیم کنید', lambda o: f'پیگیری علاقه‌مندی {o.inquiry.code}', lambda o: user.pk in (o.introduced_by_id, o.buyer_consultant_id, o.seller_consultant_id))

        inquiries = _queryset(InquiryViewSet, user).filter(status=models.CaseStatus.ACTIVE,
            lead_status='ACCEPTED', needs_confirmed_at__isnull=False,
        )
        if timeline:
            active_intro = _queryset(IntroductionViewSet, user).filter(inquiry_id=OuterRef('pk'), status='OPEN',
                _superseded=False, _own_contract=False, _own_negotiation=False).exclude(customer_interest='NOT_INTERESTED')
            inquiries = inquiries.annotate(_has_active_intro=Exists(active_intro)).filter(_has_active_intro=False)
        else:
            inquiries = inquiries.exclude(introductions__status='OPEN')
        inquiries = inquiries.exclude(deals__stage__in=['NEGOTIATION', 'AGREED', 'CONTRACT'] if timeline else ['NEGOTIATION', 'AGREED', 'CONTRACT', 'FINALIZED'])
        from .dashboard_action_stages import inquiry_responsibility, inquiry_is_mine
        inquiries = inquiries.filter(inquiry_responsibility(user)).distinct()
        if mine_only:
            inquiries = inquiries.filter(inquiry_responsibility(user, mine_only=True)).distinct()
        if timeline:
            from .dashboard_action_stages import actionable_inquiries
            inquiries = actionable_inquiries(inquiries, user)
        append(inquiries, 'introduction', 'INQUIRY', 'due_at', 'نیاز ثبت شده است؛ فایل مناسب معرفی کنید', lambda o: f'معرفی فایل برای {o.code}', lambda o: inquiry_is_mine(o, user))

    participation = Q(assigned_to=user) | Q(introduction__buyer_consultant=user) | Q(introduction__seller_consultant=user)
    viewings = _queryset(ViewingViewSet, user).filter(result='PENDING', completed_at__isnull=True,
        cancelled_at__isnull=True, introduction__status='OPEN', introduction__inquiry__status=models.CaseStatus.ACTIVE)
    if timeline and not has_permission(user, 'viewing.manage'):
        viewings = viewings.none()
    if mine_only:
        viewings = viewings.filter(participation)
    if not reminders_only:
        append(viewings.filter(scheduled_at__lt=now), 'overdue', 'VIEWING', 'scheduled_at', 'زمان بازدید گذشته است؛ نتیجه را ثبت کنید', lambda o: f'نتیجه بازدید {o.introduction.inquiry.code}', lambda o: user.pk in (o.assigned_to_id, o.introduction.buyer_consultant_id, o.introduction.seller_consultant_id))
    upcoming_viewings = viewings.filter(scheduled_at__gte=now)
    upcoming_viewings = upcoming_viewings.filter(scheduled_at__lte=reminder_end) if reminders_only else (upcoming_viewings if timeline else upcoming_viewings.filter(scheduled_at__lt=tomorrow))
    append(upcoming_viewings, 'viewing', 'VIEWING', 'scheduled_at', 'بازدید در پیش است', lambda o: f'بازدید {o.introduction.inquiry.code}', lambda o: user.pk in (o.assigned_to_id, o.introduction.buyer_consultant_id, o.introduction.seller_consultant_id))
    meetings = _queryset(DealViewSet, user).filter(stage__in=['NEGOTIATION', 'AGREED'], closed_at__isnull=True,
        inquiry__status=models.CaseStatus.ACTIVE, meeting_at__isnull=False)
    if timeline and not has_permission(user, 'deal.manage'):
        meetings = meetings.none()
    if timeline:
        meetings = meetings.annotate(_active_contract=Exists(models.Contract.objects.filter(deal_id=OuterRef('pk')).exclude(status='CANCELLED'))).filter(_active_contract=False)
    if mine_only:
        meetings = meetings.filter(participation)
    if not reminders_only:
        append(meetings.filter(stage='NEGOTIATION', meeting_at__lt=now), 'overdue', 'DEAL', 'meeting_at', 'زمان جلسه گذشته است؛ نتیجه مذاکره را ثبت کنید', lambda o: f'نتیجه جلسه {o.inquiry.code}', lambda o: user.pk in (o.assigned_to_id, o.introduction.buyer_consultant_id, o.introduction.seller_consultant_id))
    upcoming_meetings = meetings.filter(meeting_at__gte=now).filter(Q(meeting_ends_at__isnull=True) | Q(meeting_ends_at__gt=now))
    upcoming_meetings = upcoming_meetings.filter(meeting_at__lte=reminder_end) if reminders_only else (upcoming_meetings if timeline else upcoming_meetings.filter(meeting_at__lt=tomorrow))
    append(upcoming_meetings, 'meeting', 'DEAL', 'meeting_at', 'جلسه مذاکره در پیش است', lambda o: f'جلسه مذاکره {o.inquiry.code}', lambda o: user.pk in (o.assigned_to_id, o.introduction.buyer_consultant_id, o.introduction.seller_consultant_id))
    if timeline:
        from .dashboard_action_stages import append_stage_actions
        append_stage_actions(user, append, _queryset, mine_only=mine_only)
    rank = {group: index for index, group in enumerate(active_groups)}
    if timeline:
        items.sort(key=lambda item: (rank[item['group']], item['dueAt'] or '9999', item['subject_type'], item['subject_id'], item['id']))
    else:
        items.sort(key=lambda item: (rank[item['group']], item['dueAt'] or '9999', item['id']))
    visible = []
    seen = Counter()
    for item in items:
        index = seen[item['group']]
        seen[item['group']] += 1
        in_window = offset <= index < offset + page_size if timeline else index < (50 if reminders_only else PER_GROUP_LIMIT)
        if in_window:
            visible.append(item)
    if not timeline:
        visible = visible[:LIMIT]
    # A visible task is not itself permission to open its linked case.
    for case_type, view_class in (('INQUIRY', InquiryViewSet), ('PROPERTY_CASE', PropertyCaseViewSet)):
        candidate_ids = {item['case_target']['subject_id'] for item in visible
                         if item['case_target'] and item['case_target']['subject_type'] == case_type}
        allowed = set(_queryset(view_class, user).filter(pk__in=candidate_ids).values_list('pk', flat=True)) if candidate_ids else set()
        for item in visible:
            target = item['case_target']
            if target and target['subject_type'] == case_type and target['subject_id'] not in allowed:
                item['case_target'] = None
    result = {'items': visible, 'counts': dict(counts), 'total': sum(counts.values())}
    if timeline and audience:
        result['audience_counts'] = dict(audience_counts)
    return result
