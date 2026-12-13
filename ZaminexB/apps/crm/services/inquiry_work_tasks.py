"""Structured automatic inquiry work. Call while holding the inquiry lock."""
from django.utils import timezone
from apps.tasks.models import Task
from .. import models

OPEN = (Task.Status.PENDING, Task.Status.IN_PROGRESS)


def _resolve(queryset, status, actor, reason):
    now = timezone.now()
    return queryset.filter(status__in=OPEN).update(status=status,
        completed_at=now if status == Task.Status.COMPLETED else None,
        resolved_at=now, resolved_by=actor, resolution_reason=reason, updated_at=now)


def sync_main_inquiry_task(inquiry, actor, *, _settings=None, reopen_cancelled=False):
    # The route tasks replace the former single-owner task, including after
    # routes are introduced on an existing draft.
    _resolve(Task.objects.filter(inquiry=inquiry, source=Task.Source.WORKFLOW,
        workflow_purpose=Task.WorkflowPurpose.MAIN_INQUIRY), Task.Status.CANCELLED,
        actor, 'جایگزینی با کار مستقل ارجاع محله')
    from .inquiry_responsibilities import sync_responsibility_work
    responsibilities = inquiry.responsibilities.filter(active=True).order_by('pk')
    if reopen_cancelled:
        responsibilities = responsibilities.select_for_update()
    for responsibility in responsibilities:
        # A real reopen starts fresh search work; never revive the resolved row
        # or completed work. Routine synchronization must not renew cancellations.
        if reopen_cancelled and Task.objects.filter(pk=responsibility.task_id,
                inquiry=inquiry, source=Task.Source.WORKFLOW,
                workflow_purpose=Task.WorkflowPurpose.INQUIRY_ROUTE,
                status=Task.Status.CANCELLED).exists():
            responsibility.task = None
            responsibility.save(update_fields=['task'])
        sync_responsibility_work(responsibility, actor)
    return None


def tag_deal_task(task, deal, purpose):
    if task:
        task.workflow_purpose = purpose
        task.workflow_deal = deal
        task.save(update_fields=['workflow_purpose', 'workflow_deal', 'updated_at'])
    return task



def complete_negotiation_work(deal, actor):
    from apps.followups.models import FollowUp, FollowUpStatus
    from .range_work import settle_work_pair
    reason = 'نتیجه توافق مذاکره ثبت شد.'
    tasks = Task.objects.filter(inquiry_id=deal.inquiry_id, workflow_deal=deal,
        source=Task.Source.WORKFLOW, workflow_purpose=Task.WorkflowPurpose.NEGOTIATION)
    for followup in FollowUp.objects.select_for_update().filter(inquiry_id=deal.inquiry_id,
            linked_task__in=tasks, origin=FollowUp.Origin.AUTOMATIC, status=FollowUpStatus.SCHEDULED):
        settle_work_pair(followup, None, actor, success=True, reason=reason)
        followup.outcome = reason
        followup.result_source = 'agreement'
        followup.save(update_fields=['outcome', 'result_source', 'updated_at'])
    resolve_deal_tasks(deal, [Task.WorkflowPurpose.NEGOTIATION], actor=actor, reason=reason)


def resolve_deal_tasks(deal, purposes, *, status=Task.Status.COMPLETED, actor=None, reason='تعیین تکلیف مسیر مذاکره'):
    return _resolve(Task.objects.filter(source=Task.Source.WORKFLOW, workflow_deal=deal,
        inquiry_id=deal.inquiry_id, workflow_purpose__in=purposes), status, actor, reason)


def settle_inquiry_work(inquiry, actor, *, success=False, reason='پایان درخواست'):
    from .introduction_followups import cancel_automatic_followups
    from .range_work import settle_route_followups
    settle_route_followups(inquiry, actor, success=success, reason=reason)
    cancel_automatic_followups(inquiry, actor=actor, reason=reason)
    structured = Task.objects.filter(inquiry=inquiry, source=Task.Source.WORKFLOW).exclude(workflow_purpose='')
    if success:
        _resolve(structured.filter(workflow_purpose__in=[Task.WorkflowPurpose.MAIN_INQUIRY, Task.WorkflowPurpose.INQUIRY_ROUTE]), Task.Status.COMPLETED, actor, reason)
    _resolve(structured, Task.Status.CANCELLED, actor, reason)
    # Viewing tasks have a real FK even when they predate workflow task purposes.
    viewing_ids = models.Viewing.objects.filter(introduction__inquiry=inquiry, completed_at__isnull=True).values_list('task_id', flat=True)
    _resolve(Task.objects.filter(pk__in=viewing_ids, source=Task.Source.WORKFLOW), Task.Status.CANCELLED, actor, reason)
    models.Viewing.objects.filter(introduction__inquiry=inquiry, completed_at__isnull=True,
        cancelled_at__isnull=True).update(result=models.Viewing.Result.CANCELLED, cancelled_at=timezone.now(), cancellation_reason=reason)


def finish_deal_work(deal, actor, *, complete_inquiry):
    from .introduction_followups import settle_introduction_work
    settle_introduction_work(deal.introduction, actor=actor, reason='پایان مسیر معامله')
    viewings = models.Viewing.objects.filter(introduction_id=deal.introduction_id, completed_at__isnull=True, cancelled_at__isnull=True)
    _resolve(Task.objects.filter(pk__in=viewings.values_list('task_id', flat=True), source=Task.Source.WORKFLOW), Task.Status.CANCELLED, actor, 'پایان مسیر معامله')
    viewings.update(result=models.Viewing.Result.CANCELLED, cancelled_at=timezone.now(), cancellation_reason='پایان مسیر معامله')
    resolve_deal_tasks(deal, [Task.WorkflowPurpose.NEGOTIATION, Task.WorkflowPurpose.CONTRACT_PREP], actor=actor)
    if complete_inquiry:
        deal.inquiry.status = models.CaseStatus.COMPLETED
        deal.inquiry.version += 1
        deal.inquiry.save(update_fields=['status', 'version', 'updated_at'])
        settle_inquiry_work(deal.inquiry, actor, success=True, reason='نتیجه موفق درخواست')
    else:
        sync_main_inquiry_task(deal.inquiry, actor)


def sync_deal_result_task(deal, actor):
    """Consultant records the result; authorized general managers share contract prep."""
    from django.core.exceptions import PermissionDenied
    from apps.accounts.models import User
    from apps.accounts.permissions import has_permission, user_is_system_manager
    from .access import require_contract_management, scoped_deal_queryset
    from .contract_configuration import deal_result_only
    from . import make_task
    purposes = [Task.WorkflowPurpose.NEGOTIATION, Task.WorkflowPurpose.CONTRACT_PREP]
    current = list(Task.objects.select_for_update().filter(source=Task.Source.WORKFLOW,
        inquiry_id=deal.inquiry_id, workflow_deal=deal,
        workflow_purpose__in=purposes, status__in=OPEN).order_by('pk'))
    eligible, purpose, due = [], None, None
    if deal.inquiry.status == 'ACTIVE':
        if deal.stage == models.Deal.Stage.NEGOTIATION and deal.meeting_at and deal.meeting_ends_at:
            owner = deal.assigned_to or deal.introduction.buyer_consultant
            if owner and owner.is_active and all(has_permission(owner, code) for code in ('deal.view', 'deal.manage')) and scoped_deal_queryset(owner).filter(pk=deal.pk).exists():
                eligible = [owner]
                purpose, due = Task.WorkflowPurpose.NEGOTIATION, deal.meeting_ends_at
        elif deal.stage == models.Deal.Stage.AGREED and not deal_result_only(deal):
            for candidate in User.objects.filter(is_active=True, groups__name='GENERAL_MANAGER').distinct().order_by('pk'):
                if user_is_system_manager(candidate) or not all(has_permission(candidate, code) for code in ('deal.view', 'contract.view', 'contract.manage')):
                    continue
                try:
                    require_contract_management(candidate, deal)
                except PermissionDenied:
                    continue
                eligible.append(candidate)
            purpose = Task.WorkflowPurpose.CONTRACT_PREP
            prior = next((t for t in current if t.workflow_purpose == purpose and t.due_at), None)
            due = prior.due_at if prior else timezone.now() + timezone.timedelta(days=models.WorkflowSettings.load().default_assignment_due_days)
    eligible_ids = {u.pk for u in eligible}
    by_owner = {}
    for task in current:
        if task.workflow_purpose == purpose and task.assigned_to_id in eligible_ids and task.assigned_to_id not in by_owner:
            by_owner[task.assigned_to_id] = task
        else:
            _resolve(Task.objects.filter(pk=task.pk), Task.Status.CANCELLED, actor, 'مرحله یا مسئول مجاز کار تغییر کرد.')
    need = deal.introduction.preference_id_snapshot
    needs = list(deal.inquiry.preferences.order_by('pk').values_list('pk', flat=True))
    label = f' · نیاز {needs.index(need) + 1}' if need in needs else ''
    result = []
    for owner in eligible:
        task = by_owner.get(owner.pk)
        if task:
            from zoneinfo import ZoneInfo
            task.due_at, task.due_date = due, timezone.localtime(due, ZoneInfo('Asia/Tehran')).date()
            task.save(update_fields=['due_at', 'due_date', 'updated_at'])
        else:
            contract_prep = purpose == Task.WorkflowPurpose.CONTRACT_PREP
            title = 'ساخت پیش‌نویس قرارداد' if contract_prep else 'ثبت نتیجه مذاکره'
            task = make_task(f'{title} {deal.inquiry.code}{label} · فایل {deal.property_file_id}'[:255],
                owner, actor, due, inquiry=deal.inquiry, property_obj=deal.property_file.property,
                task_type=Task.TaskType.CONTRACT if contract_prep else Task.TaskType.NEGOTIATION,
                description='کار مشترک مدیران کل؛ با ساخت پیش‌نویس توسط یکی، برای همه بسته می‌شود.' if contract_prep else 'نتیجه جلسه را ثبت کنید؛ در صورت توافق، ساخت قرارداد به مدیران کل ارجاع می‌شود.')
            task = tag_deal_task(task, deal, purpose)
        if task:
            result.append(task)
    return result[0] if result else None
