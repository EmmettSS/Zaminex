"""Private daily aggregates for the account's dashboard shortcuts."""
from datetime import timedelta

from django.db.models import F, Sum
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.permissions import permission_codes_for_user
from .models import NavigationDailyVisit

# Stable destinations only; keep the contract with frontend frequentLinks.ts tested.
PAGE_PERMISSIONS = {
    'document-search': (),
    'my-tasks': (),
    'crm-inbox': ('case.view', 'inquiry.view'),
    'activity': ('activity.view',),
    'crm-inquiries': ('inquiry.view',),
    'crm-property-cases': ('case.view',),
    'crm-contacts': ('contact.view',),
    'properties': ('property.view',),
    'property-files': ('listing.view',),
    'property-files-explore': ('listing.view',),
    'crm-introductions': ('introduction.view',),
    'crm-viewings': ('viewing.view',),
    'follow-ups': (),
    'crm-deals': ('deal.view',),
    'crm-contracts': ('contract.view',),
    'crm-finance': ('finance.view',),
    'crm-reports': ('analytics.view', 'finance.view'),
    'crm-pipelines': ('pipeline.view',),
    'consultants': ('staff.manage',),
    'tickets-received': ('ticket.view',),
}
DEFAULT_PAGES = {
    'ADMIN': ('crm-inbox', 'crm-pipelines', 'crm-reports', 'consultants', 'crm-inquiries', 'crm-property-cases'),
    'GENERAL_MANAGER': ('crm-pipelines', 'crm-reports', 'crm-inbox', 'crm-deals', 'crm-contracts', 'consultants'),
    'INTERNAL_MANAGER': ('crm-inbox', 'crm-property-cases', 'crm-inquiries', 'crm-pipelines', 'my-tasks', 'tickets-received'),
    'RANGE_MANAGER': ('crm-inbox', 'crm-pipelines', 'crm-inquiries', 'crm-property-cases', 'consultants', 'my-tasks'),
    'AGENT': ('my-tasks', 'crm-inquiries', 'property-files-explore', 'crm-introductions', 'crm-viewings', 'crm-deals'),
    'FINANCE': ('crm-finance', 'crm-contracts', 'crm-reports', 'my-tasks', 'tickets-received', 'activity'),
}


def allowed_pages(user):
    if not user or not user.is_authenticated or not user.is_active:
        return set()
    grants = permission_codes_for_user(user)
    return {page for page, codes in PAGE_PERMISSIONS.items() if not codes or grants.intersection(codes)}


def window_start():
    return timezone.localdate() - timedelta(days=29)


def record_visit(user, page):
    if not isinstance(page, str) or page not in PAGE_PERMISSIONS:
        raise ValidationError({'page': 'مقصد معتبر نیست.'})
    if page not in allowed_pages(user):
        raise PermissionDenied('این مقصد در دسترس شما نیست.')
    row, created = NavigationDailyVisit.objects.get_or_create(user=user, page=page, day=timezone.localdate())
    if not created:
        NavigationDailyVisit.objects.filter(pk=row.pk).update(count=F('count') + 1)
    # Bounded cleanup for active accounts; management command handles inactive ones.
    stale = list(NavigationDailyVisit.objects.filter(user=user, day__lt=window_start()).values_list('pk', flat=True)[:1000])
    if stale:
        NavigationDailyVisit.objects.filter(pk__in=stale).delete()


def ranked_pages(user):
    allowed = allowed_pages(user)
    defaults = DEFAULT_PAGES.get(user.role, DEFAULT_PAGES['AGENT'])
    order = list(dict.fromkeys([*defaults, *PAGE_PERMISSIONS]))
    rows = NavigationDailyVisit.objects.filter(user=user, page__in=allowed, day__gte=window_start(), day__lte=timezone.localdate()).values('page').annotate(total=Sum('count'))
    return [row['page'] for row in sorted(rows, key=lambda row: (-row['total'], order.index(row['page'])))][:6]
