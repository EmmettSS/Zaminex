"""Personal responsibility within an already authorized action queryset."""
from django.db.models import Q
from apps.crm.staff_names import staff_display_name


def personal_filter(kind, user):
    if kind == 'INQUIRY':
        from .dashboard_action_stages import inquiry_responsibility
        return inquiry_responsibility(user, mine_only=True)
    if kind == 'FOLLOWUP':
        return Q(consultant=user)
    if kind == 'INTRODUCTION':
        return Q(buyer_consultant=user) | Q(seller_consultant=user)
    if kind in ('VIEWING', 'DEAL'):
        # The assigned operator owns the action; participants are the fallback
        # only for legacy rows without a designated operator.
        return Q(assigned_to=user) | (Q(assigned_to__isnull=True) & (
            Q(introduction__buyer_consultant=user) | Q(introduction__seller_consultant=user)))
    if kind == 'CONTRACT':
        return Q(created_by=user)
    if kind == 'COMMISSION':
        # Finance commands were already checked by their source; they are the
        # authorized finance operator's work, not the sales agent's work.
        return Q()
    return Q(assigned_to=user)


def responsible_relations(kind):
    return {
        'TASK': ('assigned_to',), 'FOLLOWUP': ('consultant',),
        'PROPERTY_CASE': ('assigned_to',), 'CONTRACT': ('created_by',),
        'INTRODUCTION': ('buyer_consultant', 'seller_consultant'),
        'VIEWING': ('assigned_to', 'introduction__buyer_consultant', 'introduction__seller_consultant'),
        'DEAL': ('assigned_to', 'introduction__buyer_consultant', 'introduction__seller_consultant'),
    }.get(kind, ())


def responsible_names(obj, kind, viewer):
    if kind == 'INQUIRY':
        from .range_routing import assigned_inquiry_routes
        from apps.accounts.permissions import user_is_general_manager
        from . import managed_sales_range_ids
        routes = assigned_inquiry_routes(obj)
        if not user_is_general_manager(viewer):
            routes = routes.filter(Q(assigned_to=viewer) | Q(sales_range_id__in=managed_sales_range_ids(viewer)))
        users = [route.assigned_to for route in routes.select_related('assigned_to__consultant_profile')]
    else:
        users = []
        for path in responsible_relations(kind):
            value = obj
            for field in path.split('__'):
                value = getattr(value, field, None)
            if value is not None:
                users.append(value)
        if kind in ('VIEWING', 'DEAL') and obj.assigned_to_id:
            users = [obj.assigned_to]
    return list(dict.fromkeys(staff_display_name(user) for user in users))
