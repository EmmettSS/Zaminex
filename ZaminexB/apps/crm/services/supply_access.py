"""Commercial authority requires grants and an explicit, currently valid range scope."""
from django.core.exceptions import PermissionDenied
from django.db.models import Q, F
from apps.accounts.permissions import has_permission, user_is_general_manager
from apps.accounts.scope_memberships import active_memberships
from apps.accounts.models import SalesRange
from apps.properties.models import Property


def active_actor(user):
    return bool(user and getattr(user, 'is_authenticated', False) and getattr(user, 'is_active', False))


def responsibility_ranges(user):
    memberships = active_memberships().filter(user=user, user__is_active=True)
    if not has_permission(user, 'property_file.assign'):
        memberships = memberships.filter(membership_role='MANAGER')
    return memberships.values('sales_range_id')


def independent_supply_scope(user):
    """Range membership does not release a manager-owned private commission.

    A later explicit assignment to another responsible person is an independent
    commercial referral; the ordinary range/grant rules still apply to it.
    """
    owner = 'property__registration_case__unranged_instruction__owner'
    return (Q(property__registration_case__unranged_instruction__isnull=True)
        | Q(**{owner: user})
        | (Q(assigned_to__isnull=False) & ~Q(assigned_to_id=F(owner + '_id'))))


def private_property_scope_allows(user, prop):
    case = getattr(prop, 'registration_case', None)
    if not case:
        return True
    from .unranged_appraisal import instruction_for
    instruction = instruction_for(case)
    if not instruction or instruction.owner_id == user.pk or user_is_general_manager(user):
        return True
    return supply_scope_queryset(user).filter(property_id=prop.pk).exists()


def managed_property_ranges(user, prop, deal_type_id=None):
    from .range_routing import matching_ranges
    if not active_actor(user) or not prop.district_id or not private_property_scope_allows(user, prop):
        return SalesRange.objects.none()
    if deal_type_id:
        ranges = matching_ranges(deal_type_id=deal_type_id, district_id=prop.district_id)
    else:
        ranges = SalesRange.objects.filter(is_active=True).filter(
            Q(districts__pk=prop.district_id) | Q(cities__pk=prop.district.city_id,
                cities__is_active=True, cities__deleted_at__isnull=True)).distinct()
    if user_is_general_manager(user):
        return ranges
    managed = responsibility_ranges(user)
    return ranges.filter(pk__in=managed)


def appraiser_supply_properties(user):
    """Only an explicitly ranged, completed appraisal can provide commercial scope."""
    if not active_actor(user) or not has_permission(user, 'listing.create') or not has_permission(user, 'property_file.assign'):
        return Property.objects.none()
    memberships = active_memberships().filter(user=user, user__is_active=True).values('sales_range_id')
    return Property.objects.filter(registration_case__status='COMPLETED',
        registration_case__assigned_to=user, registration_case__sales_range_id__in=memberships)


def supply_creation_ranges(user, prop, deal_type_id=None):
    from .range_routing import matching_ranges
    if not active_actor(user) or not prop.district_id or not private_property_scope_allows(user, prop):
        return SalesRange.objects.none()
    if deal_type_id:
        ranges = matching_ranges(deal_type_id=deal_type_id, district_id=prop.district_id)
    else:
        ranges = managed_property_ranges(user, prop)
    if user_is_general_manager(user):
        return ranges
    managed = active_memberships().filter(user=user, membership_role='MANAGER').values('sales_range_id')
    case = getattr(prop, 'registration_case', None)
    own_range = None
    if case and case.status == 'COMPLETED' and case.assigned_to_id == user.pk and case.sales_range_id:
        if active_memberships().filter(user=user, sales_range_id=case.sales_range_id).exists():
            own_range = case.sales_range_id
    return ranges.filter(Q(pk__in=managed) | Q(pk=own_range))


def supply_deal_type_ids(user, prop):
    from apps.basics.models import DealType
    if not active_actor(user) or not has_permission(user, 'listing.create') or not has_permission(user, 'property_file.assign'):
        return []
    if delegated_appraiser_locked(user, prop):
        return []
    if user_is_general_manager(user):
        return list(DealType.objects.filter(is_active=True).values_list('pk', flat=True))
    return list(supply_creation_ranges(user, prop).filter(deal_types__is_active=True,
        deal_types__deleted_at__isnull=True).values_list('deal_types__pk', flat=True).distinct())


def property_allows_supply(prop):
    case = getattr(prop, 'registration_case', None)
    return bool(prop.review_status == Property.ReviewStatus.APPROVED
        and prop.status not in ('DRAFT', 'SOLD', 'INACTIVE')
        and (not case or case.status not in ('CANCELLED', 'DUPLICATE')))


def delegated_appraiser_locked(user, prop):
    case = getattr(prop, 'registration_case', None)
    if not case:
        return False
    from .unranged_appraisal import instruction_for
    instruction = instruction_for(case)
    return bool(instruction and instruction.owner_id != user.pk
        and user.pk in (case.assigned_to_id, instruction.submitted_by_id))


def can_create_supply(user, prop, deal_type_id=None):
    if not active_actor(user) or not has_permission(user, 'listing.create') or not has_permission(user, 'property_file.assign') or not property_allows_supply(prop):
        return False
    if delegated_appraiser_locked(user, prop):
        return False
    return user_is_general_manager(user) or supply_creation_ranges(user, prop, deal_type_id).exists()


def supply_scope_queryset(user):
    """Scope only: callers must check the grant for their own operation."""
    from apps.listings.models import PropertyFile
    from ..models import RangeRoute
    from .range_routing import eligible_assigned_routes, current_coverage_filter
    qs = PropertyFile.objects.all()
    if not active_actor(user):
        return qs.none()
    if user_is_general_manager(user):
        return qs
    managed = responsibility_ranges(user)
    # A selected route, its listing and its current criteria must agree. A stale
    # assigned_to field or another range's overlapping geography is not authority.
    current = RangeRoute.objects.filter(listing__isnull=False, criteria_active=True,
        deal_type_id=F('listing__deal_type_id'), district_id=F('listing__property__district_id'))
    manager_listing_ids = current.filter(sales_range_id__in=managed).filter(current_coverage_filter()).values('listing_id')
    own_listing_ids = eligible_assigned_routes(current.filter(assigned_to=user,
        assigned_to_id=F('listing__assigned_to_id'))).values('listing_id')
    # Legacy records without routes are visible to a matching range manager for
    # controlled adoption, never to the historical appraiser or old assignee.
    legacy_ranges = SalesRange.objects.filter(pk__in=managed)
    # Use correlated Exists so transaction and geography come from the SAME range.
    from django.db.models import Exists, OuterRef
    matching = legacy_ranges.filter(deal_types__pk=OuterRef('deal_type_id')).filter(
        Q(districts__pk=OuterRef('property__district_id')) |
        Q(cities__pk=OuterRef('property__district__city_id'), cities__is_active=True))
    return qs.annotate(_managed_legacy_supply=Exists(matching)).filter(
        Q(pk__in=manager_listing_ids) | Q(pk__in=own_listing_ids) |
        (Q(range_routes__isnull=True) | Q(range_routes__criteria_active=True, range_routes__sales_range__isnull=True)) & Q(_managed_legacy_supply=True)).filter(independent_supply_scope(user)).distinct()


def supply_in_scope(user, listing):
    return supply_scope_queryset(user).filter(pk=listing.pk).exists()


def can_operate_supply(user, listing, permission='listing.edit'):
    if not active_actor(user) or not has_permission(user, permission):
        return False
    if not property_allows_supply(listing.property):
        return False
    if delegated_appraiser_locked(user, listing.property):
        return False
    return supply_in_scope(user, listing)


def require_supply_operation(user, listing, permission='listing.edit'):
    if not can_operate_supply(user, listing, permission):
        raise PermissionDenied('این عرضه به شما واگذار نشده یا در محدوده و مجوز عملیات شما نیست.')


def managed_property_scope(user):
    """Approved company properties in a manager's geography, independent of appraiser."""
    from django.db.models import Exists, OuterRef
    managed = responsibility_ranges(user)
    ranges = SalesRange.objects.filter(is_active=True, pk__in=managed).filter(
        Q(districts__pk=OuterRef('district_id')) |
        Q(cities__pk=OuterRef('district__city_id'), cities__is_active=True, cities__deleted_at__isnull=True))
    return Property.objects.annotate(_managed_property=Exists(ranges)).filter(
        _managed_property=True, review_status=Property.ReviewStatus.APPROVED, district__is_active=True, district__deleted_at__isnull=True).filter(Q(district__city__isnull=True) | Q(district__city__is_active=True, district__city__province__is_active=True)).exclude(registration_case__isnull=False, registration_case__sales_range__isnull=True)


def own_property_scope(user):
    """Active appraisal, eligible ranged creation, or current assigned supply."""
    from ..models import RangeRoute
    from .range_routing import eligible_assigned_routes
    routes = eligible_assigned_routes(RangeRoute.objects.filter(listing__isnull=False,
        assigned_to=user, assigned_to_id=F('listing__assigned_to_id'),
        deal_type_id=F('listing__deal_type_id'), district_id=F('listing__property__district_id')))
    return Q(pk__in=routes.values('listing__property_id')) | Q(pk__in=appraiser_supply_properties(user).values('pk')) | (
        Q(registration_case__status='ACTIVE') & (Q(registration_case__assigned_to=user) | Q(registration_case__case_owner=user)))
