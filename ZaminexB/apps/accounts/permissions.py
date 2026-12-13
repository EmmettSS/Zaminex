from contextlib import contextmanager
from contextvars import ContextVar
from functools import wraps

from django.core.exceptions import PermissionDenied
from django.contrib.auth.decorators import login_required
from rest_framework.permissions import BasePermission

from .models import GROUP_GENERAL_MANAGER, GROUP_INTERNAL_MANAGER, GROUP_SYSTEM_MANAGER, GROUP_ROLE_MAP, Role, UserRole
from .permission_catalog import PERMISSION_CODES, SUPPLY_PERMISSION_ALIASES



# One composite read gets one effective snapshot. It never survives the call,
# and cannot supply permissions for a different user object.
_permission_snapshot = ContextVar("effective_permission_snapshot", default=None)


@contextmanager
def permission_snapshot(user):
    current = _permission_snapshot.get()
    if current is not None and current[0] is user:
        yield
        return
    token = _permission_snapshot.set((user, {}))
    try:
        yield
    finally:
        _permission_snapshot.reset(token)


def _snapshot_for(user):
    current = _permission_snapshot.get()
    return current[1] if current is not None and current[0] is user else None


def user_group_names(user) -> set[str]:
    if not user or not getattr(user, "is_authenticated", False):
        return set()
    snapshot = _snapshot_for(user)
    if snapshot is not None and "groups" in snapshot:
        return set(snapshot["groups"])
    groups = getattr(user, "groups", None)
    names = {group.name for group in groups.all()} if groups is not None else set()
    if snapshot is not None:
        snapshot["groups"] = frozenset(names)
    return names


def user_role_codes(user) -> set[str]:
    codes = set()
    for name in user_group_names(user):
        role_code = GROUP_ROLE_MAP.get(name)
        if role_code:
            codes.add(role_code)
    return codes


def user_is_system_manager(user) -> bool:
    return bool(user and getattr(user, "is_authenticated", False) and (
        getattr(user, "is_superuser", False) or GROUP_SYSTEM_MANAGER in user_group_names(user)
    ))


def user_is_general_manager(user) -> bool:
    """Company-wide operational scope; this does not grant unrestricted permissions."""
    return user_is_system_manager(user) or bool(
        {GROUP_GENERAL_MANAGER, GROUP_INTERNAL_MANAGER} & user_group_names(user)
    )


def restricted_permission_codes(user) -> set[str]:
    # Editable role grants are controlled by the permission matrix, not a role ceiling.
    return set()


def user_is_internal_manager(user) -> bool:
    return not user_is_system_manager(user) and GROUP_INTERNAL_MANAGER in user_group_names(user)


def permission_codes_for_user(user) -> set[str]:
    if not user or not getattr(user, "is_authenticated", False):
        return set()

    if user_is_system_manager(user):
        return set(PERMISSION_CODES)

    snapshot = _snapshot_for(user)
    if snapshot is not None and "codes" in snapshot:
        return set(snapshot["codes"])
    codes = (set(user.groups.values_list("permissions__codename", flat=True)) & set(PERMISSION_CODES)) - restricted_permission_codes(user)
    if snapshot is not None:
        snapshot["codes"] = frozenset(codes)
    return codes



def has_permission(user, code: str) -> bool:
    if user_is_system_manager(user):
        return True
    if code in restricted_permission_codes(user):
        return False
    code = SUPPLY_PERMISSION_ALIASES.get(code, code)
    return code in permission_codes_for_user(user)


def require_permission(user, code: str, message: str = "شما به این بخش دسترسی ندارید."):
    if not has_permission(user, code):
        raise PermissionDenied(message)


class HasPermission(BasePermission):
    permission_code = ""

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and has_permission(request.user, self.permission_code)
        )


def permission_required(code: str, message: str = "شما به این بخش دسترسی ندارید."):
    def decorator(view_func):
        @wraps(view_func)
        @login_required
        def _wrapped_view(request, *args, **kwargs):
            if not has_permission(request.user, code):
                raise PermissionDenied(message)
            return view_func(request, *args, **kwargs)

        return _wrapped_view

    return decorator


def role_required(*allowed_roles):
    def decorator(view_func):
        @wraps(view_func)
        @login_required
        def _wrapped_view(request, *args, **kwargs):
            if request.user.role not in allowed_roles:
                raise PermissionDenied("شما اجازه دسترسی به این صفحه را ندارید.")
            return view_func(request, *args, **kwargs)

        return _wrapped_view

    return decorator


def admin_required(view_func):
    @wraps(view_func)
    def _wrapped_view(request, *args, **kwargs):
        if request.user.is_authenticated and request.user.role == UserRole.ADMIN:
            return view_func(request, *args, **kwargs)
        raise PermissionDenied("شما اجازه دسترسی به این صفحه را ندارید.")

    return _wrapped_view


def agent_required(view_func):
    return role_required(UserRole.AGENT)(view_func)


def staff_operation_permission(action, payload):
    """An account's status and creation are separate from editing its details."""
    if action in {"list", "retrieve"}:
        return "staff.manage"
    if action == "create":
        return "staff.create"
    if action == "destroy":
        return "staff.delete"
    if action in {"update", "partial_update"} and "is_active" in payload and set(payload) <= {"is_active", "version"}:
        return "staff.status"
    return "consultant.manage"
