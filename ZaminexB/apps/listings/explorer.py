"""Shared staff explorer pool, independent of inquiry ownership."""
from django.db.models import Q
from apps.accounts.scoping import team_user_ids
from apps.properties.models import Property
from apps.tickets.access import active_recipient_queryset
from .models import PropertyFile


def active_property_file_queryset(user=None, params=None):
    queryset = PropertyFile.objects.filter(
        status=PropertyFile.Status.ACTIVE,
        property__status__in=(Property.Status.AVAILABLE, Property.Status.RESERVED),
        property__review_status=Property.ReviewStatus.APPROVED,
    )
    from .supply import available_supply
    queryset = available_supply(queryset)
    active_owners = active_recipient_queryset().order_by().values("pk")
    queryset = queryset.filter(
        Q(assigned_to_id__in=active_owners)
        | Q(assigned_to__isnull=True, property__consultant_id__in=active_owners)
    )
    scope = ((params or {}).get("scope") or "").strip().lower()
    if user is not None and scope == "mine":
        queryset = queryset.filter(assigned_to_id__in=team_user_ids(user) or {user.pk})
    return queryset.select_related(
        "deal_type",
        "deal_type_version",
        "property",
        "property__property_type_ref",
        "property__district__city",
        "property__consultant",
        "property__consultant__consultant_profile",
        "assigned_to",
        "assigned_to__consultant_profile",
    ).prefetch_related("property__images", "property__consultant__groups", "assigned_to__groups")

