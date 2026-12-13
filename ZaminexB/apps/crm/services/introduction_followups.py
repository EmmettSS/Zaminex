"""Settle only structurally linked automatic work; never infer targets from notes.

Callers hold the inquiry lock. Follow-ups are locked before their linked tasks.
"""
from django.db import transaction
from django.utils import timezone
from apps.followups.models import FollowUp, FollowUpStatus
from apps.tasks.models import Task


def _settle(rows, *, actor, source, interest=None, reason=''):
    now = timezone.now()
    for followup in rows.order_by('pk').select_for_update():
        answered = interest in ('INTERESTED', 'NOT_INTERESTED')
        archived_pending = bool(followup.archived_task_status)
        followup.status = FollowUpStatus.COMPLETED if answered else FollowUpStatus.CANCELLED
        followup.completed_at = now if answered else None
        followup.cancelled_at = None if answered else now
        followup.cancellation_reason = '' if answered else reason
        followup.outcome = (('علاقه‌مند' if interest == 'INTERESTED' else 'عدم علاقه') if answered else '')
        followup.result_source = source
        followup.resolved_by = actor
        followup.resolved_at = now
        followup.archived_task_status = ''
        followup.version += 1
        followup.save(update_fields=['status', 'completed_at', 'cancelled_at', 'cancellation_reason',
            'outcome', 'result_source', 'resolved_by', 'resolved_at', 'archived_task_status', 'version', 'updated_at'])
        if followup.linked_task_id:
            task = Task.objects.select_for_update().get(pk=followup.linked_task_id)
            # A task cancelled solely for archiving is still the exact pending work.
            if task.status in (Task.Status.PENDING, Task.Status.IN_PROGRESS) or (archived_pending and task.status == Task.Status.CANCELLED):
                task.status = Task.Status.COMPLETED if answered else Task.Status.CANCELLED
                task.completed_at = now if answered else None
                task.resolved_at = now
                task.resolved_by = actor
                task.resolution_reason = followup.outcome if answered else reason
                task.save(update_fields=['status', 'completed_at', 'resolved_at', 'resolved_by', 'resolution_reason', 'updated_at'])


def _settle_response_tasks(queryset, actor, interest=None, reason=''):
    answered = interest in ('INTERESTED', 'NOT_INTERESTED')
    for task in queryset.select_for_update().filter(source=Task.Source.WORKFLOW,
            workflow_purpose='INTRO_RESPONSE', status__in=[Task.Status.PENDING, Task.Status.IN_PROGRESS]).order_by('pk'):
        task.status = Task.Status.COMPLETED if answered else Task.Status.CANCELLED
        task.completed_at = timezone.now() if answered else None
        task.resolved_at, task.resolved_by = timezone.now(), actor
        task.resolution_reason = ('نظر متقاضی ثبت شد.' if answered else reason)
        task.save(update_fields=['status', 'completed_at', 'resolved_at', 'resolved_by', 'resolution_reason', 'updated_at'])


@transaction.atomic
def settle_introduction_response(introduction, *, actor=None, source='crm', interest=None, reason=''):
    if interest == 'UNKNOWN':
        return
    _settle(FollowUp.objects.filter(introduction=introduction, origin=FollowUp.Origin.AUTOMATIC,
        purpose=FollowUp.Purpose.INTRODUCTION_RESPONSE, status=FollowUpStatus.SCHEDULED),
        actor=actor, source=source, interest=interest, reason=reason)
    _settle_response_tasks(Task.objects.filter(workflow_introduction=introduction), actor, interest, reason)
    if interest == 'NOT_INTERESTED' and introduction.inquiry.range_routes.exists():
        from .inquiry_work_tasks import sync_main_inquiry_task
        sync_main_inquiry_task(introduction.inquiry, actor)


@transaction.atomic
def cancel_automatic_followups(inquiry, actor=None, reason='', introduction_ids=None):
    rows = FollowUp.objects.filter(inquiry=inquiry, origin=FollowUp.Origin.AUTOMATIC,
        status=FollowUpStatus.SCHEDULED)
    if introduction_ids is not None:
        rows = rows.filter(introduction_id__in=introduction_ids)
    _settle(rows, actor=actor, source='workflow', reason=reason)
    tasks = Task.objects.filter(inquiry=inquiry)
    if introduction_ids is not None:
        tasks = tasks.filter(workflow_introduction_id__in=introduction_ids)
    _settle_response_tasks(tasks, actor, reason=reason)


@transaction.atomic
def settle_introduction_work(introduction, *, actor, reason, coordination_completed=False):
    settle_introduction_response(introduction, actor=actor, source='workflow', reason=reason)
    for task in Task.objects.select_for_update().filter(source=Task.Source.WORKFLOW,
        workflow_introduction=introduction, workflow_purpose='INTRO_COORDINATION',
        status__in=[Task.Status.PENDING, Task.Status.IN_PROGRESS]).order_by('pk'):
        task.status = Task.Status.COMPLETED if coordination_completed else Task.Status.CANCELLED
        task.completed_at = timezone.now() if coordination_completed else None
        task.resolved_at = timezone.now()
        task.resolved_by = actor
        task.resolution_reason = reason
        task.save(update_fields=['status', 'completed_at', 'resolved_at', 'resolved_by', 'resolution_reason', 'updated_at'])
