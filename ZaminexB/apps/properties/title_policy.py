"""Automatic titles with management-only overrides, shared by write APIs."""
from rest_framework.exceptions import PermissionDenied

from apps.accounts.permissions import user_is_general_manager
from apps.accounts.scoping import user_in_scope, user_is_range_manager


def can_override_title(user, prop=None, *, responsible_user_id=None):
    if not user or not getattr(user, "is_authenticated", False) or not getattr(user, "is_active", False):
        return False
    if user_is_general_manager(user):
        return True
    case = getattr(prop, "registration_case", None) if prop is not None else None
    if case is not None:
        from apps.crm.services import can_manage_sales_range
        return can_manage_sales_range(user, case.sales_range_id)
    if not user_is_range_manager(user):
        return False
    target = responsible_user_id or (prop.consultant_id if prop is not None else None)
    return target is None or user_in_scope(user, target)


def resolve_title(user, payload, *, current="", automatic, prop=None, responsible_user_id=None):
    fallback = current or automatic.strip()[:255]
    submitted = str(payload.get("title") or "").strip()
    if not submitted or submitted == fallback:
        return fallback
    if not can_override_title(user, prop, responsible_user_id=responsible_user_id):
        raise PermissionDenied("تغییر عنوان فقط برای مدیر رنج، مدیر داخلی و مدیرکل در محدوده دسترسی مجاز است.")
    return submitted[:255]


def resolve_property_title(user, payload, instance=None):
    from apps.crm.services.supply_workflow import _automatic_property_title
    from apps.properties.models import Property

    def value(key, default=None):
        return payload.get(key, getattr(instance, key, default))

    district = value("district")
    automatic = _automatic_property_title(
        value("property_type", Property.PropertyType.APARTMENT), value("property_type_ref"),
        value("area", 0), district.display_name if district else value("neighborhood", ""), None,
    )
    return resolve_title(user, payload, current=instance.title if instance else "", automatic=automatic,
                         prop=instance, responsible_user_id=getattr(value("consultant"), "pk", None))
