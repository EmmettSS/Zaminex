from django.db.models import Q

from apps.accounts.permissions import has_permission, user_is_general_manager
from apps.accounts.scoping import team_user_ids, user_in_scope, user_is_admin

__all__ = [
    "accessible_properties_q",
    "can_access_property",
    "can_manage_property",
    "property_in_scope",
    "user_is_admin",
]


def can_access_property(user, prop) -> bool:
    return has_permission(user, "property.view") and property_in_scope(user, prop)


def property_in_scope(user, prop) -> bool:
    """Record scope only; callers must enforce their own read or mutation grant."""
    if prop is None or not user or not getattr(user, "is_authenticated", False):
        return False
    from apps.crm.services.access import scoped_property_queryset
    return scoped_property_queryset(user).filter(pk=prop.pk).exists()


def can_manage_property(user, prop) -> bool:
    if prop is None or not user or not getattr(user, "is_authenticated", False):
        return False
    if not has_permission(user, "property.edit"):
        return False
    if user_is_general_manager(user):
        return True
    case = getattr(prop, "registration_case", None)
    if case and case.sales_range_id is None:
        return property_in_scope(user, prop)
    if case:
        from apps.crm.services import can_manage_sales_range
        if can_manage_sales_range(user, case.sales_range_id):
            return True
        if user.pk in (case.assigned_to_id, case.case_owner_id):
            return True
    return user_in_scope(user, prop.consultant_id)


def accessible_properties_q(user):
    from apps.crm.services.access import scoped_property_queryset
    return Q(pk__in=scoped_property_queryset(user).values('pk'))
