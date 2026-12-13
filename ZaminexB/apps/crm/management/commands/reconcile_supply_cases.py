"""Conservative, explicit reconciliation. Default is read-only; never approves pending reviews."""
import json
from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models import Count
from apps.crm.models import PropertyRegistrationRequest, AssignmentHistory

class Command(BaseCommand):
    help = 'Report legacy supply state; --apply copies only eligible shared assignees to empty case owners.'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true')

    @transaction.atomic
    def handle(self, *args, **options):
        from apps.crm.services.supply_workflow import validate_case_person
        rows = PropertyRegistrationRequest.objects.select_for_update(of=("self",)).select_related('assigned_to') if options['apply'] else PropertyRegistrationRequest.objects.select_related('assigned_to')
        report = {'apply': options['apply'], 'status_counts': list(PropertyRegistrationRequest.objects.values('status').annotate(count=Count('id'))), 'eligible_owner': [], 'exceptions': [], 'updated': []}
        from apps.tasks.models import Task
        from apps.listings.models import PropertyFile
        from apps.properties.models import Property
        report['inventory'] = {
            'with_resulting_property': PropertyRegistrationRequest.objects.filter(resulting_property__isnull=False).count(),
            'pending_review': PropertyRegistrationRequest.objects.filter(resulting_property__review_status='PENDING').count(),
            'assigned': PropertyRegistrationRequest.objects.filter(assigned_to__isnull=False).count(),
            'open_generated_tasks': Task.objects.filter(property_case__isnull=False, source='WORKFLOW', status__in=['PENDING', 'IN_PROGRESS']).count(),
            'active_listings': PropertyFile.objects.filter(property__registration_case__isnull=False, status='ACTIVE').count(),
            'duplicate_cases': PropertyRegistrationRequest.objects.filter(status='DUPLICATE').count(),
        }
        report['completed_invalid'] = list(PropertyRegistrationRequest.objects.filter(status='COMPLETED').exclude(resulting_property__review_status=Property.ReviewStatus.APPROVED).values_list('id', flat=True))
        report['pending_review_manual_resolution'] = list(PropertyRegistrationRequest.objects.filter(resulting_property__review_status='PENDING').values_list('id', flat=True))
        for case in rows.filter(case_owner__isnull=True):
            try:
                validate_case_person(case, case.assigned_to)
            except Exception:
                report['exceptions'].append({'id': case.pk, 'reason': 'missing_or_inactive_or_out_of_scope_assignee'})
                continue
            report['eligible_owner'].append(case.pk)
            if options['apply']:
                case.case_owner = case.assigned_to
                case.save(update_fields=['case_owner'])
                AssignmentHistory.objects.create(subject_type='PROPERTY_CASE', property_case=case, responsibility='CASE_OWNER', action='ASSIGNED', to_user=case.assigned_to, reason='مهاجرت از مسئول مشترک؛ انتساب تاریخی قطعی نیست')
                report['updated'].append(case.pk)
        self.stdout.write(json.dumps(report, ensure_ascii=False, default=str))
