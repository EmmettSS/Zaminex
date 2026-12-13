"""Bind the legacy source company in stored contract prose; dry-run by default."""
import json
import os
from pathlib import Path
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from apps.basics.models import DealTypeVersion
from apps.crm.models import Contract, ContractTermsTemplate, ContractVersionConfiguration
from apps.crm.services.company_contract_text import bind_company_name


class Command(BaseCommand):
    help = 'Replace the legacy company name by the dynamic company_name reference in contract prose.'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true')
        parser.add_argument('--backup')

    def handle(self, *args, **options):
        if options['apply'] and not options['backup']:
            raise CommandError('--backup is required with --apply')
        targets = [
            (Contract, ('details_schema_snapshot', 'general_terms_snapshot', 'specific_terms', 'subject_text', 'contract_details', 'content_documents', 'content_history')),
            (ContractVersionConfiguration, ('layout', 'general_terms')),
            (ContractTermsTemplate, ('body', 'body_document', 'section_templates')),
            (DealTypeVersion, ('rules',)),
        ]
        changes = []
        with transaction.atomic():
            for model, fields in targets:
                queryset = model.objects.all().order_by('pk')
                if options['apply']:
                    queryset = queryset.select_for_update()
                for obj in queryset.iterator():
                    old = {field: getattr(obj, field) for field in fields}
                    updates = {field: bind_company_name(value) for field, value in old.items() if bind_company_name(value) != value}
                    if updates:
                        changes.append({'model': model._meta.label, 'pk': obj.pk, 'before': {field: old[field] for field in updates}, 'after': updates})
            if options['apply']:
                path = Path(options['backup']).expanduser()
                path.parent.mkdir(parents=True, exist_ok=True)
                fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
                with os.fdopen(fd, 'w') as stream:
                    json.dump(changes, stream, ensure_ascii=False)
                lookup = {model._meta.label: model for model, _ in targets}
                for row in changes:
                    lookup[row['model']].objects.filter(pk=row['pk']).update(**row['after'])
        self.stdout.write(f"{'Applied' if options['apply'] else 'Dry run'}: {len(changes)} records")
