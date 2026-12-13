from getpass import getpass
from django.core.management.base import BaseCommand, CommandError
from django.core.exceptions import ValidationError
from apps.accounts.models import CRMEntrySettings
from apps.accounts.crm_entry import change_entry_path


class Command(BaseCommand):
    help = 'Recover or update the private CRM entrance locally. Do not paste its output in logs.'

    def add_arguments(self, parser):
        parser.add_argument('--show', action='store_true')
        parser.add_argument('--change', action='store_true')

    def handle(self, *args, **options):
        if options['change']:
            try:
                change_entry_path(getpass('مسیر ورود جدید: '))
            except ValidationError as exc:
                raise CommandError('مسیر معتبر نیست.') from exc
            self.stdout.write('مسیر ورودی تغییر کرد؛ نشست‌های قبلی باید دوباره از مسیر جدید وارد شوند.')
        if options['show']:
            self.stdout.write('/' + CRMEntrySettings.get_solo().path)
        elif not options['change']:
            self.stdout.write('برای مشاهده مسیر فقط در ترمینال امن از --show و برای تغییر تعاملی از --change استفاده کنید.')
