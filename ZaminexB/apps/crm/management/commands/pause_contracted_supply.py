from django.core.management.base import BaseCommand
from apps.crm.models import Contract
from apps.listings.models import PropertyFile
from apps.listings.supply import pause_property_supply


class Command(BaseCommand):
    help = 'Pause active supply of all transaction types for properties with finalized contracts.'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true', help='Apply changes; otherwise only report counts.')

    def handle(self, *args, **options):
        property_ids = Contract.objects.filter(status='FINALIZED').values_list('deal__property_file__property_id', flat=True).distinct()
        count = PropertyFile.objects.filter(property_id__in=property_ids, status='ACTIVE').count()
        if options['apply']:
            count = sum(pause_property_supply(pk) for pk in property_ids)
        self.stdout.write(f"{'Paused' if options['apply'] else 'Would pause'} {count} active supply files.")
