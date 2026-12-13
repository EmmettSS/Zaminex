import time
from django.core.management.base import BaseCommand
from django.db import close_old_connections
from apps.crm.services.sms_notifications import process_pending

class Command(BaseCommand):
    help = 'Process CRM SMS queue independently of web requests.'

    def add_arguments(self, parser):
        parser.add_argument('--watch', action='store_true')
        parser.add_argument('--limit', type=int, default=100)
        parser.add_argument('--interval', type=float, default=2)

    def handle(self, *args, **options):
        try:
            while True:
                close_old_connections()
                count = process_pending(max(1, options['limit']))
                if not options['watch']:
                    self.stdout.write(f'Processed: {count}')
                    return
                if not count:
                    time.sleep(max(1, options['interval']))
        except KeyboardInterrupt:
            return
