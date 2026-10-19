from functools import wraps

from django.core.exceptions import PermissionDenied
from django.contrib.auth.decorators import login_required
from rest_framework.permissions import BasePermission

from .models import RolePermission, UserRole
from .permission_catalog import PERMISSION_CODES


def permission_codes_for_user(user) -> set[str]:
    if not user or not getattr(user, "is_authenticated", False):
        return set()

    if getattr(user, "role", "") == UserRole.ADMIN:
        return set(PERMISSION_CODES)

    cached = getattr(user, "_zaminex_permission_codes", None)
    if cached is not None:
        return cached

    codes = set(
        RolePermission.objects.filter(roles__code=getattr(user, "role", "")).values_list(
            "code", flat=True
        )
    )
    user._zaminex_permission_codes = codes
    return codes


def has_permission(user, code: str) -> bool:
    if getattr(user, "role", "") == UserRole.ADMIN:
        return True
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
