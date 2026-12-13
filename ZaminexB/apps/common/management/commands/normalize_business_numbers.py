"""Normalize existing public numbers without touching IDs, links or document data."""
import json
import os
from pathlib import Path

from django.apps import apps
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.common.models import BusinessNumber
from apps.common.numbering import NUMBERED_MODELS, locked_rule, next_number


class Command(BaseCommand):
    help = "Unify business numbers. Dry-run by default; --apply requires a private --backup file."

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true')
        parser.add_argument('--backup', help='New JSON backup path, outside the repository.')
        parser.add_argument('--database', default='default')

    def handle(self, *args, **options):
        using = options['database']
        apply = options['apply']
        if apply and not options['backup']:
            raise CommandError('--apply requires --backup; no changes made.')
        with transaction.atomic(using=using):
            rule = locked_rule(using) if apply else None
            registered = {(entry.target_model, entry.target_id): entry.number
                          for entry in BusinessNumber.objects.using(using).all()}
            pending = []
            for label, field in NUMBERED_MODELS:
                model = apps.get_model(label)
                rows = model._base_manager.using(using).order_by('pk')
                if apply:
                    rows = rows.select_for_update()
                for row in rows.values('pk', field, 'created_at'):
                    current = row[field] or ''
                    known = registered.get((model._meta.label_lower, row['pk']))
                    if known:
                        if known != current:
                            raise CommandError(f'Number registry mismatch: {label} / {row["pk"]}; stopped.')
                        continue
                    pending.append((row['created_at'], model, field, row['pk'], current))
            pending.sort(key=lambda item: (item[0], item[1]._meta.label_lower, item[3]))
            counts = {}
            for _, model, _, _, _ in pending:
                counts[model._meta.label_lower] = counts.get(model._meta.label_lower, 0) + 1
            if not apply:
                self.stdout.write(json.dumps({'dry_run': True, 'pending': counts, 'total': len(pending)}))
                return
            changes = []
            for _, model, field, pk, previous in pending:
                number = next_number(rule, using)
                changes.append({'target_model': model._meta.label_lower, 'target_id': pk,
                                'field': field, 'previous_number': previous, 'number': number,
                                'sequence_value': rule.last_value})
            if not changes:
                self.stdout.write('Already normalized: 0 changes.')
                return
            backup = Path(options['backup']).expanduser().resolve()
            repo = Path(__file__).resolve().parents[5]
            if backup == repo or repo in backup.parents:
                raise CommandError('Backup must be outside the repository.')
            payload = {'created_at': timezone.now().isoformat(), 'database': using,
                       'changes': changes}
            try:
                fd = os.open(backup, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
                with os.fdopen(fd, 'w') as stream:
                    json.dump(payload, stream, ensure_ascii=False, indent=2)
                    stream.flush()
                    os.fsync(stream.fileno())
            except OSError as exc:
                raise CommandError('Cannot create private backup; database transaction rolled back.') from exc
            for change in changes:
                model = apps.get_model(change['target_model'])
                model._base_manager.using(using).filter(pk=change['target_id']).update(
                    **{change['field']: change['number']})
                BusinessNumber.objects.using(using).create(
                    **{key: value for key, value in change.items() if key != 'field'})
            self.stdout.write(self.style.SUCCESS(f'Normalized {len(changes)} records. Backup: {backup}'))
