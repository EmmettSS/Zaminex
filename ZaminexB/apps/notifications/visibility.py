"""Recheck linked workflow reads at delivery time, without rewriting inbox history."""
from types import SimpleNamespace

from apps.accounts.permissions import has_permission

# These are the canonical metadata names produced by workflow notification senders.
SUBJECT_READS = {
    'PROPERTY_CASE': ('case.view', 'PropertyCaseViewSet'),
    'INQUIRY': ('inquiry.view', 'InquiryViewSet'),
    'PROPERTY_FILE': ('listing.view', 'PropertyFileCrmViewSet'),
    'PROPERTY': ('property.view', 'PropertyCrmViewSet'),
    'INTRODUCTION': ('introduction.view', 'IntroductionViewSet'),
    'VIEWING': ('viewing.view', 'ViewingViewSet'),
    'DEAL': ('deal.view', 'DealViewSet'),
    'CONTRACT': ('contract.view', 'ContractViewSet'),
    'COMMISSION': ('finance.view', 'CommissionViewSet'),
    'PAYMENT': ('finance.view', 'PaymentViewSet'),
    'TASK': ('task.view', 'TaskViewSet'),
    'FOLLOWUP': ('followup.view', 'FollowUpViewSet'),
}


def _identifier(value):
    # Reject booleans, malformed metadata and oversized IDs before ORM conversion.
    if isinstance(value, bool):
        return None
    try:
        identifier = int(str(value))
    except (TypeError, ValueError):
        return None
    return identifier if 0 < identifier <= 9223372036854775807 else None


def readable_subject_ids(user, subject_type, identifiers):
    permission, view_name = SUBJECT_READS[subject_type]
    # Check before the canonical queryset: some querysets intentionally treat
    # general managers as company scope, but the read permission is still required.
    if not has_permission(user, permission):
        return set()
    if subject_type == 'TASK':
        from apps.tasks.views import TaskViewSet as view_class
    elif subject_type == 'FOLLOWUP':
        from apps.followups.views import FollowUpViewSet as view_class
    else:
        from apps.crm import views
        view_class = getattr(views, view_name)
    view = view_class()
    view.request = SimpleNamespace(user=user, method='GET', query_params={})
    view.action = 'retrieve'
    view.kwargs = {}
    return set(view.get_queryset().filter(pk__in=identifiers).values_list('pk', flat=True))


def current_scope_notifications(user, queryset):
    """Known workflow links require current access; unprovable finance links deny.

    Group identifiers by subject to avoid a query for each individual notification.
    Return a queryset so list, counts and both read actions share the same boundary.
    """
    rows = list(queryset.values_list('pk', 'metadata', 'type'))
    grouped = {}
    normalized = {}
    route_ids = set()
    responsibility_ids = set()
    denied = set()
    for pk, metadata, notification_type in rows:
        kind = metadata.get('subject_type') if isinstance(metadata, dict) else None
        if isinstance(metadata, dict) and 'inquiry_responsibility_id' in metadata and kind != 'INQUIRY':
            denied.add(pk)
        if not isinstance(kind, str) or kind not in SUBJECT_READS:
            # A historical financial payload without a resolvable canonical
            # target cannot establish current data scope, regardless of role.
            if notification_type.startswith(('commission_', 'payment_')) or (
                isinstance(metadata, dict) and 'contract_id' in metadata
            ):
                denied.add(pk)
            continue
        identifier = _identifier(metadata.get('subject_id'))
        if identifier is None:
            denied.add(pk)
            continue
        grouped.setdefault(kind, set()).add(identifier)
        normalized[pk] = (kind, identifier, metadata)
        if 'inquiry_responsibility_id' in metadata:
            responsibility_id = _identifier(metadata['inquiry_responsibility_id'])
            if responsibility_id is None or kind != 'INQUIRY':
                denied.add(pk)
            else:
                responsibility_ids.add(responsibility_id)
        if 'range_route_id' in metadata:
            route_id = _identifier(metadata['range_route_id'])
            if route_id is None:
                denied.add(pk)
            else:
                route_ids.add(route_id)
    readable = {kind: readable_subject_ids(user, kind, ids) for kind, ids in grouped.items()}
    routes = {}
    if route_ids:
        from apps.crm.services.range_routing import visible_routes
        routes = {row['pk']: row for row in visible_routes(user).filter(
            pk__in=route_ids, criteria_active=True).values('pk', 'inquiry_id', 'listing_id')}
    responsibilities = {}
    if responsibility_ids and has_permission(user, 'inquiry.view'):
        from django.db.models import F, Q
        from apps.crm.services.range_routing import visible_routes, current_coverage_filter
        # A readable inquiry alone cannot establish access to a different range.
        coherent_assignee = (Q(assigned_to_id=F('responsibility__assigned_to_id'))
                             | Q(assigned_to__isnull=True, responsibility__assigned_to__isnull=True))
        scoped = visible_routes(user).filter(
            responsibility_id__in=responsibility_ids, criteria_active=True,
            responsibility__active=True, responsibility__preference__isnull=False,
            inquiry_id=F('responsibility__inquiry_id'),
            preference_id=F('responsibility__preference_id'),
            preference__inquiry_id=F('inquiry_id'),
            preference__deal_type_id=F('deal_type_id'),
            preference__districts__pk=F('district_id'),
            sales_range_id=F('responsibility__sales_range_id'),
            state=F('responsibility__state'),
        ).filter(coherent_assignee).filter(current_coverage_filter())
        for row in scoped.values('responsibility_id', 'inquiry_id', 'preference_id'):
            responsibilities[row['responsibility_id']] = row
    for pk, (kind, identifier, metadata) in normalized.items():
        if identifier not in readable[kind]:
            denied.add(pk)
        if 'inquiry_responsibility_id' in metadata:
            responsibility = responsibilities.get(_identifier(metadata['inquiry_responsibility_id']))
            if (not responsibility or kind != 'INQUIRY' or responsibility['inquiry_id'] != identifier
                    or _identifier(metadata.get('preference_id')) != responsibility['preference_id']):
                denied.add(pk)
        if 'range_route_id' in metadata:
            route = routes.get(_identifier(metadata['range_route_id']))
            field = {'INQUIRY': 'inquiry_id', 'PROPERTY_FILE': 'listing_id'}.get(kind)
            if not route or not field or route[field] != identifier:
                denied.add(pk)
    return queryset.exclude(pk__in=denied)
