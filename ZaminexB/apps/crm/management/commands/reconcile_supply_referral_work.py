"""Inspect or idempotently synchronize work for existing supply referrals."""
from django.core.management.base import BaseCommand, CommandError
from apps.crm.models import RangeRoute
from apps.crm.services.range_routing import sync_route_task


class Command(BaseCommand):
    help = 'Inspect supply referral work; use --apply to synchronize tasks/followups.'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true')
        parser.add_argument('--route-id', type=int)

    def handle(self, *args, **options):
        route_id = options.get('route_id')
        if route_id is not None and route_id < 1:
            raise CommandError('route-id must be positive')
        routes = RangeRoute.objects.filter(listing__isnull=False, criteria_active=True,
            state__in=['AWAITING_AGENT', 'ASSIGNED']).order_by('pk')
        if route_id is not None:
            routes = routes.filter(pk=route_id)
        count = routes.count()
        if not options['apply']:
            self.stdout.write(f'dry-run: {count} eligible route(s); no changes made')
            return
        processed = 0
        for route in routes.iterator():
            sync_route_task(route)
            processed += 1
        self.stdout.write(f'applied: {processed} route(s) synchronized; assignment data unchanged')
