"""Consolidate legacy coverage rows without deleting tasks, followups or events."""
from django.db import migrations
from django.db.models import F
from django.utils import timezone


def forwards(apps, schema_editor):
    db = schema_editor.connection.alias
    Route = apps.get_model('crm', 'RangeRoute')
    Preference = apps.get_model('crm', 'InquiryPreference')
    Responsibility = apps.get_model('crm', 'InquiryResponsibility')
    Event = apps.get_model('crm', 'InquiryResponsibilityEvent')
    Task = apps.get_model('tasks', 'Task')
    FollowUp = apps.get_model('followups', 'FollowUp')
    now = timezone.now()
    for preference in Preference.objects.using(db).all().iterator():
        rows = Route.objects.using(db).filter(inquiry_id=preference.inquiry_id, deal_type_id=preference.deal_type_id)
        rows.update(preference_id=preference.pk)
        range_ids = rows.filter(criteria_active=True, sales_range_id__isnull=False).values_list('sales_range_id', flat=True).distinct()
        for range_id in list(range_ids):
            covered = list(rows.filter(criteria_active=True, sales_range_id=range_id).order_by('pk'))
            owners = {r.assigned_to_id for r in covered if r.assigned_to_id}
            conflict = len(owners) > 1 or any(r.state == 'REVIEW' for r in covered)
            owner = next(iter(owners)) if len(owners) == 1 else None
            state = 'REVIEW' if conflict else 'ASSIGNED' if owner else 'AWAITING_AGENT'
            task_ids = [r.task_id for r in covered if r.task_id]
            keeper = Task.objects.using(db).filter(pk__in=task_ids, source='workflow',
                workflow_purpose='INQUIRY_ROUTE', status__in=['PENDING', 'IN_PROGRESS']).order_by('pk').first() if not conflict else None
            if keeper is None and not conflict and len(task_ids) == len(covered):
                completed = Task.objects.using(db).filter(pk__in=task_ids, source='workflow',
                    workflow_purpose='INQUIRY_ROUTE', status='COMPLETED')
                if completed.count() == len(set(task_ids)):
                    keeper = completed.order_by('pk').first()
            responsibility = Responsibility.objects.using(db).create(inquiry_id=preference.inquiry_id,
                preference_id=preference.pk, preference_id_snapshot=preference.pk,
                sales_range_id=range_id, assigned_to_id=owner, state=state, task_id=keeper.pk if keeper else None)
            followups = FollowUp.objects.using(db).filter(range_route_id__in=[r.pk for r in covered], origin='automatic', purpose='range_route')
            keep_followup = followups.filter(linked_task_id=keeper.pk, status='scheduled').order_by('pk').first() if keeper else None
            for followup in followups.filter(status='scheduled'):
                if keep_followup and followup.pk == keep_followup.pk:
                    continue
                FollowUp.objects.using(db).filter(pk=followup.pk).update(status='cancelled', cancelled_at=now,
                    resolved_at=now, cancellation_reason='تجمیع مسئولیت نیاز و رنج؛ سابقه محفوظ است', version=F('version')+1)
            followups.update(responsibility_id=responsibility.pk)
            Task.objects.using(db).filter(pk__in=task_ids, source='workflow', workflow_purpose='INQUIRY_ROUTE',
                status__in=['PENDING','IN_PROGRESS']).exclude(pk=keeper.pk if keeper else None).update(
                    status='CANCELLED', resolved_at=now, resolution_reason='تجمیع مسئولیت نیاز و رنج؛ سابقه محفوظ است')
            rows.filter(pk__in=[r.pk for r in covered]).update(responsibility_id=responsibility.pk,
                assigned_to_id=owner, state=state, task_id=keeper.pk if keeper else None, version=F('version')+1)
            Event.objects.using(db).create(responsibility_id=responsibility.pk, before={'legacy_routes': [{'id':r.pk, 'assigned_to_id':r.assigned_to_id, 'state':r.state, 'task_id':r.task_id, 'version':r.version} for r in covered]},
                after={'state':state, 'assigned_to_id':owner, 'sales_range_id':range_id, 'active':True, 'version':1},
                reason='انتقال بدون حذف سابقه از ارجاع محله‌ای؛ تعارض‌ها نیازمند بازبینی‌اند')


class Migration(migrations.Migration):
    dependencies = [('crm', '0051_rangeroute_preference_alter_rangeroute_task_and_more'), ('followups', '0014_followup_responsibility_and_more')]
    operations = [migrations.RunPython(forwards)]
