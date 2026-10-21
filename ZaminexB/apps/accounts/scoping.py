from django.db.models import Q

from .models import ManagementScope, SalesRange, ScopeMembership, User, UserRole
from .permissions import user_group_names, user_is_general_manager

_UNSET = object()


def user_is_admin(user) -> bool:
    return bool(
        user
        and getattr(user, "is_authenticated", False)
        and user_is_general_manager(user)
    )


def user_is_range_manager(user) -> bool:
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if "RANGE_MANAGER" in user_group_names(user):
        return True
    if getattr(user, "role", "") == UserRole.RANGE_MANAGER:
        return True
    return ScopeMembership.objects.filter(user=user, membership_role=ScopeMembership.MembershipRole.MANAGER, ended_at__isnull=True, scope__is_active=True).exists()


def team_user_ids(user):
    if user_is_admin(user):
        return None

    cached = getattr(user, "_zaminex_team_user_ids", _UNSET)
    if cached is not _UNSET:
        return cached

    if user_is_range_manager(user):
        ids = set(
            SalesRange.objects.filter(managers=user, is_active=True).values_list(
                "members__id", flat=True
            )
        )
        scope_ids = set(
            ScopeMembership.objects.filter(user=user, membership_role=ScopeMembership.MembershipRole.MANAGER, ended_at__isnull=True, scope__is_active=True).values_list(
                "scope__memberships__user_id", flat=True
            )
        )
        ids |= scope_ids
        ids.discard(None)
        ids.add(user.pk)
    else:
        ids = {user.pk}

    user._zaminex_team_user_ids = ids
    return ids


def user_in_scope(user, other_user_id) -> bool:
    if user_is_admin(user):
        return True
    if other_user_id is None:
        return False
    if str(other_user_id) == str(getattr(user, "pk", "")):
        return True
    ids = team_user_ids(user)
    return other_user_id in (ids or set())


def scope_filter(user, field: str) -> Q:
    ids = team_user_ids(user)
    if ids is None:
        return Q()
    return Q(**{f"{field}__in": ids})


def range_names_for_user(user) -> list[str]:
    if user_is_admin(user):
        return list(
            SalesRange.objects.filter(is_active=True)
            .order_by("name")
            .values_list("name", flat=True)
        )
    if user_is_range_manager(user):
        names = SalesRange.objects.filter(
            managers=user, is_active=True
        ).order_by("name").values_list("name", flat=True)
    else:
        names = SalesRange.objects.filter(
            members=user, is_active=True
        ).order_by("name").values_list("name", flat=True)
    return list(dict.fromkeys(names))


def can_manage_team_member(actor, target_user) -> bool:
    if user_is_admin(actor):
        return True
    if not user_is_range_manager(actor):
        return target_user is not None and target_user.pk == actor.pk
    if target_user is None:
        return False
    if target_user.pk == actor.pk:
        return True
    return target_user.pk in (team_user_ids(actor) or set())
