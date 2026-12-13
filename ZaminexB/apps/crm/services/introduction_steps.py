"""Actual next-action work; all mutations serialize on the parent inquiry."""
from zoneinfo import ZoneInfo
from django.db import transaction
from django.utils import timezone
from apps.accounts.permissions import has_permission
from apps.followups.models import FollowUp
from apps.tasks.models import Task
from .. import models

STEPS = {'viewing_schedule': ('ثبت بازدید', 'VIEWING_SCHEDULE', 'viewing.manage'),
         'viewing_result': ('ثبت نتیجه بازدید', 'VIEWING_RESULT', 'viewing.manage'),
         'negotiation_start': ('شروع مذاکره', 'NEGOTIATION_START', 'deal.manage')}
OPEN = ('PENDING', 'IN_PROGRESS')


def stage_followup(followup):
    return followup.origin == 'automatic' and followup.purpose in STEPS


def _owner(intro, operation):
    from .range_routing import assigned_inquiry_routes
    from apps.accounts.scope_memberships import active_memberships
    from apps.accounts.models import User
    route = assigned_inquiry_routes(intro.inquiry).select_related('assigned_to').filter(
        preference_id=intro.preference_id_snapshot, deal_type_id=intro.property_file.deal_type_id, district_id=intro.property_file.property.district_id).first()
    if route:
        managers = User.objects.filter(is_active=True, pk__in=active_memberships().filter(
            sales_range_id=route.sales_range_id, membership_role='MANAGER').values('user_id')).order_by('pk')
        for user in [route.assigned_to, *managers]:
            if user and user.is_active and has_permission(user, 'inquiry.view') and has_permission(user, operation):
                return user
    return None


def _finish(followup, task, success, actor, reason):
    now = timezone.now()
    archived = bool(followup and followup.archived_task_status)
    if followup and followup.status == 'scheduled':
        followup.status = 'completed' if success else 'cancelled'
        followup.completed_at = now if success else None
        followup.cancelled_at = None if success else now
        followup.cancellation_reason = '' if success else reason
        followup.outcome = reason if success else ''
        followup.resolved_at, followup.resolved_by = now, actor
        followup.result_source, followup.archived_task_status = 'workflow', ''
        followup.version += 1
        followup.save()
    if task and (task.status in OPEN or archived and task.status == 'CANCELLED'):
        task.status = 'COMPLETED' if success else 'CANCELLED'
        task.completed_at = now if success else None
        task.resolved_at, task.resolved_by, task.resolution_reason = now, actor, reason
        task.save()


def _sync_coordination(intro, desired, owner, due, actor):
    # Seller coordination is a viewing-stage action, never an introduction action.
    seller = intro.seller_consultant
    target = seller if (desired == 'viewing_schedule' and owner and seller and seller.is_active
        and seller.pk != owner.pk and has_permission(seller, 'inquiry.view')
        and has_permission(seller, 'viewing.manage')) else None
    current = None
    for task in Task.objects.select_for_update().filter(source='workflow',
            workflow_introduction=intro, workflow_purpose='INTRO_COORDINATION', status__in=OPEN).order_by('pk'):
        if target and task.assigned_to_id == target.pk and current is None:
            current = task
        else:
            _finish(None, task, False, actor, 'مرحله یا مسئول هماهنگی بازدید تغییر کرد.')
    if current or target is None or due is None:
        return current
    from . import make_task
    task = make_task('', target, actor or intro.introduced_by or intro.inquiry.created_by, due,
        property_obj=intro.property_file.property, task_type=Task.TaskType.VIEWING,
        inquiry=intro.inquiry, automation_key='intro_coordination', automation_context={
            'code': intro.inquiry.code, 'listing': intro.property_file.title,
            'deal_type': str(intro.property_file.deal_type)})
    if task:
        task.workflow_purpose, task.workflow_introduction = 'INTRO_COORDINATION', intro
        task.save(update_fields=['workflow_purpose', 'workflow_introduction'])
    return task


@transaction.atomic
def sync_introduction_steps(introduction, actor=None):
    models.Inquiry.objects.select_for_update().get(pk=introduction.inquiry_id)
    intro = models.Introduction.objects.select_related('inquiry__contact', 'property_file__property').get(pk=introduction.pk)
    viewings = list(intro.viewings.order_by('-pk'))
    pending = next((v for v in viewings if not v.completed_at and v.result != 'CANCELLED'), None)
    latest = next((v for v in viewings if v.completed_at), None)
    deal = intro.deals.exclude(stage='LOST').exists()
    desired, viewing = None, None
    if intro.inquiry.status == 'ACTIVE' and intro.status == 'OPEN' and not deal:
        if pending:
            desired, viewing = 'viewing_result', pending
        elif intro.customer_interest == 'INTERESTED' and intro.inquiry.needs_confirmed_at:
            from .introduction_availability import introduction_state
            from .range_routing import inquiry_routing_ready
            if inquiry_routing_ready(intro.inquiry) and introduction_state(intro) == 'AVAILABLE':
                if latest and latest.result == 'INTERESTED':
                    desired = 'negotiation_start'
                elif latest is None:
                    desired = 'viewing_schedule'
    owner = _owner(intro, STEPS[desired][2]) if desired else None
    if owner is None:
        desired = None
    def succeeded(purpose, created_at, prior_viewing=None):
        if purpose == 'viewing_schedule':
            return any(v.created_at >= created_at for v in viewings)
        if purpose == 'viewing_result':
            return bool(prior_viewing and prior_viewing.completed_at)
        return deal
    current = None
    for followup in FollowUp.objects.select_for_update().filter(introduction=intro, origin='automatic', purpose__in=STEPS, status='scheduled').order_by('pk'):
        if followup.purpose == desired and followup.viewing_id == (viewing.pk if viewing else None) and followup.consultant_id == owner.pk:
            current = followup
            continue
        task = Task.objects.select_for_update().filter(pk=followup.linked_task_id).first()
        previous = next((v for v in viewings if v.pk == followup.viewing_id), None)
        success = succeeded(followup.purpose, followup.created_at, previous)
        reason = f'{STEPS[followup.purpose][0]} انجام شد.' if success else 'مرحله یا مسئول معتبر پیگیری تغییر کرد.'
        _finish(followup, task, success, actor, reason)
    for task in Task.objects.select_for_update().filter(inquiry=intro.inquiry, workflow_introduction=intro,
            source='workflow', workflow_purpose__in=[v[1] for v in STEPS.values()], status__in=OPEN):
        purpose = next(k for k, v in STEPS.items() if v[1] == task.workflow_purpose)
        if purpose != desired or task.assigned_to_id != (owner.pk if owner else None):
            previous = next((v for v in viewings if v.task_id == task.pk or v.completed_at and v.completed_at >= task.created_at), None)
            success = succeeded(purpose, task.created_at, previous)
            _finish(None, task, success, actor, 'اقدام مرحله انجام شد.' if success else 'مرحله یا مسئول معتبر تغییر کرد.')
    if desired is None:
        _sync_coordination(intro, desired, owner, None, actor)
        return current
    if current and current.is_archived:
        return current
    from . import make_task, workflow_settings
    policy = workflow_settings()
    task = Task.objects.filter(source='workflow', workflow_introduction=intro, workflow_purpose=STEPS[desired][1], status__in=OPEN, assigned_to=owner).order_by('pk').first()
    due = viewing.scheduled_at if viewing else current.scheduled_at if current else task.due_at if task and task.due_at else timezone.now() + timezone.timedelta(days=policy.default_assignment_due_days)
    title = f'{STEPS[desired][0]} · {intro.inquiry.code} · {intro.property_file.title}'[:255]
    from ..automation import work_spec
    context = {'code': intro.inquiry.code, 'listing': intro.property_file.title,
               'deal_type': str(intro.property_file.deal_type), 'district': str(intro.property_file.property.district or '')}
    followup_copy = work_spec(desired, 'followup', context, policy)
    task_copy = work_spec(desired, 'task', context, policy)
    if task is None and viewing and viewing.task_id:
        if task_copy['enabled']:
            task = Task.objects.filter(pk=viewing.task_id, status__in=OPEN, assigned_to=owner).first()
    creator = actor or intro.introduced_by or intro.inquiry.created_by
    if task is None:
        task = make_task(title, owner, creator, due, property_obj=intro.property_file.property, inquiry=intro.inquiry, _settings=policy, automation_key=desired, automation_context=context)
    if task:
        task.workflow_introduction, task.workflow_purpose = intro, STEPS[desired][1]
        task.due_at, task.due_date = due, timezone.localtime(due, ZoneInfo('Asia/Tehran')).date()
        task.save()
    if current is None and followup_copy['enabled']:
        current = FollowUp.objects.create(title=followup_copy['title'], notes=followup_copy['description'], inquiry=intro.inquiry, introduction=intro, viewing=viewing,
            origin='automatic', purpose=desired, contact=intro.inquiry.contact, contact_name=str(intro.inquiry.contact or ''),
            consultant=owner, created_by=creator, property=intro.property_file.property, scheduled_at=due, linked_task=task)
    elif current and (current.scheduled_at != due or current.linked_task_id != (task.pk if task else None)):
        current.scheduled_at, current.linked_task = due, task
        current.version += 1
        current.save(update_fields=['scheduled_at', 'linked_task', 'version', 'updated_at'])
    _sync_coordination(intro, desired, owner, due, actor)
    return current
