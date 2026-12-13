"""Validate the explicit private commission separately from a range referral."""
from django.db.models import Exists, F, OuterRef, Q
from apps.accounts.models import SalesRange, User
from apps.accounts.permissions import has_permission, user_is_general_manager
from apps.accounts.scope_memberships import active_memberships


def private_owner_ranges(owner):
    ranges = SalesRange.objects.filter(is_active=True)
    if not owner.is_active or not all(has_permission(owner, code) for code in ('listing.create', 'property_file.assign')):
        return ranges.none()
    if not user_is_general_manager(owner):
        ranges = ranges.filter(pk__in=active_memberships().filter(user=owner, membership_role='MANAGER').values('sales_range_id'))
    return ranges


def private_supply_instruction(route):
    from ..models import UnrangedAppraisalInstruction
    if not route or not route.listing_id:
        return None
    return UnrangedAppraisalInstruction.objects.select_related('owner').filter(
        case__resulting_property_id=route.listing.property_id, case__sales_range__isnull=True).first()


def private_owner_candidate(route, sales_range_id, instruction):
    from .range_routing import matching_ranges
    if not instruction:
        return None
    allowed = private_owner_ranges(instruction.owner)
    if matching_ranges(deal_type_id=route.deal_type_id, district_id=route.district_id).filter(
            pk=sales_range_id, pk__in=allowed).exists():
        return instruction.owner
    return None


def eligible_supply_assignments(routes):
    """No state check: also used while reconciling an existing REVIEW route."""
    owner_path = 'listing__property__registration_case__unranged_instruction__owner_id'
    private = Q(listing__property__registration_case__sales_range__isnull=True,
                **{owner_path: F('assigned_to_id'), owner_path + '__isnull': False})
    allowed_owner = Q(pk__in=[])
    owners = User.objects.filter(is_active=True, pk__in=routes.values(owner_path)).prefetch_related('groups__permissions')
    for owner in owners:
        allowed_owner |= Q(assigned_to_id=owner.pk, sales_range_id__in=private_owner_ranges(owner).values('pk'))
    member = active_memberships().filter(sales_range_id=OuterRef('sales_range_id'),
        user_id=OuterRef('assigned_to_id'), user__is_active=True)
    return routes.filter(listing__isnull=False).alias(_supply_member=Exists(member)).filter(
        (private & allowed_owner) | (~private & Q(_supply_member=True)))
