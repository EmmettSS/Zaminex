"""Install an explicitly selected reference document into one explicit version."""
import json
import os
from pathlib import Path
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from apps.basics.models import DealTypeVersion
from apps.crm.models import ContractVersionConfiguration
from apps.crm.services.company_contracts import company_contract_layout, SUPPORTED_TEMPLATE_KEYS


class Command(BaseCommand):
    help = 'نصب قالب مرجع انتخابی روی نسخه صریح؛ رفتار یا قرارداد موجود را تغییر نمی‌دهد.'

    def add_arguments(self, parser):
        parser.add_argument('--version', type=int, required=True)
        parser.add_argument('--template', choices=SUPPORTED_TEMPLATE_KEYS, required=True)
        parser.add_argument('--apply', action='store_true')
        parser.add_argument('--backup')

    @transaction.atomic
    def handle(self, *args, **options):
        version = DealTypeVersion.objects.select_for_update().filter(pk=options['version']).first()
        if not version:
            raise CommandError('نسخه انتخاب‌شده وجود ندارد.')
        layout = company_contract_layout(options['template'])
        config = ContractVersionConfiguration.objects.select_for_update().filter(deal_type_version=version).first()
        if options['apply']:
            if not options['backup']:
                raise CommandError('--backup برای اعمال الزامی است.')
            path = Path(options['backup']).expanduser()
            path.parent.mkdir(parents=True, exist_ok=True)
            backup = {'version': version.pk, 'configuration': {'layout': config.layout, 'general_terms': config.general_terms, 'revision': config.revision} if config else None}
            with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w', encoding='utf-8') as handle:
                json.dump(backup, handle, ensure_ascii=False)
            if config:
                config.layout = layout
                config.revision += 1
                config.save(update_fields=['layout', 'revision', 'updated_at'])
            else:
                ContractVersionConfiguration.objects.create(deal_type_version=version, layout=layout, general_terms={})
        self.stdout.write(f"{'Applied' if options['apply'] else 'Dry run'}: version {version.pk}; existing contracts unchanged")
