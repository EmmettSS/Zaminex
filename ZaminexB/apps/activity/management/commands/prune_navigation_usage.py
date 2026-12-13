from django.core.management.base import BaseCommand, CommandError
from apps.activity.models import NavigationDailyVisit
from apps.activity.navigation_usage import window_start


class Command(BaseCommand):
    help = 'Delete at most one batch of navigation aggregates older than 30 calendar days; safe to run daily.'

    def add_arguments(self, parser):
        parser.add_argument('--batch-size', type=int, default=10000)

    def handle(self, *args, **options):
        size = options['batch_size']
        if not 1 <= size <= 10000:
            raise CommandError('batch-size must be between 1 and 10000')
        ids = list(NavigationDailyVisit.objects.filter(day__lt=window_start()).order_by('pk').values_list('pk', flat=True)[:size])
        deleted, _ = NavigationDailyVisit.objects.filter(pk__in=ids).delete()
        self.stdout.write(str(deleted))
