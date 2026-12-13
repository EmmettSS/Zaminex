"""Run periodically (e.g. hourly); persistent event keys deduplicate each cycle/deadline."""
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from apps.crm import models
from apps.crm.services.supply_workflow import notify_workflow_event, range_manager_recipients

class Command(BaseCommand):
    help = 'Send at-most-once overdue appraisal notifications per case cycle and precise deadline.'

    @transaction.atomic
    def handle(self, *args, **options):
        count = 0
        for case in models.PropertyRegistrationRequest.objects.select_for_update(of=('self',)).select_related('assigned_to', 'case_owner', 'sales_range').filter(status='ACTIVE', lead_status='ACCEPTED', due_at__lte=timezone.now(), assigned_to__isnull=False):
            recipients = [case.assigned_to, case.case_owner] + range_manager_recipients(case.sales_range)
            notify_workflow_event(recipients, title='مهلت کارشناسی گذشته است', message=f'ثبت و تکمیل کارشناسی پرونده {case.code} قفل است؛ تمدید مدیریتی لازم است.', metadata={'subject_type': 'PROPERTY_CASE', 'subject_id': case.pk, 'code': case.code, 'appraisal_cycle': case.appraisal_cycle}, event_kind='appraisal_overdue', event_key_prefix=f'appraisal-overdue:{case.pk}:cycle{case.appraisal_cycle}:{case.due_at.isoformat()}')
            count += 1
        self.stdout.write(f'processed={count}')
