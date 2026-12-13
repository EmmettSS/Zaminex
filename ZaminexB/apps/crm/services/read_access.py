"""Reuse an entity's actual read scope in composite responses.

Calling get_queryset bypasses DRF initial(), so composites must also check the
view grant. Mutation paths must keep using their own operation permissions.
"""
from types import SimpleNamespace
from apps.accounts.permissions import has_permission


def resource_read_queryset(view_class, user):
    view = view_class()
    view.request = SimpleNamespace(user=user, method="GET", query_params={})
    view.action = "list"
    view.kwargs = {}
    queryset = view.get_queryset()
    code = {"TaskViewSet": "task.view", "FollowUpViewSet": "followup.view"}.get(view_class.__name__)
    codes = (code,) if code else getattr(view, "read_permissions", ())
    if codes and not any(has_permission(user, value) for value in codes):
        return queryset.none()
    return queryset
