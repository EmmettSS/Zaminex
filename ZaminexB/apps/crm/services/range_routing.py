from apps.crm.staff_names import staff_display_name
from django.db import transaction
from django.db.models import F, Q

from apps.accounts.models import SalesRange, User
from apps.basics.models import District
from apps.accounts.scope_memberships import active_memberships


def inquiry_referral_permitted_users():
    from apps.accounts.models import GROUP_SYSTEM_MANAGER

    operators = User.objects.filter(groups__permissions__codename="inquiry.manage")
    readers = User.objects.filter(groups__permissions__codename="inquiry.view")
    return User.objects.filter(is_active=True).filter(
        Q(is_superuser=True) | Q(groups__name=GROUP_SYSTEM_MANAGER)
        | (Q(pk__in=operators.values("pk")) & Q(pk__in=readers.values("pk")))
    ).distinct()


def inquiry_referral_candidates(sales_range_id):
    """Range managers may do consultant work when they hold its effective grants."""
    members = active_memberships().filter(
        sales_range_id=sales_range_id, membership_role__in=("MEMBER", "MANAGER"),
    ).values("user_id")
    return inquiry_referral_permitted_users().filter(pk__in=members).order_by("pk")


def inquiry_referral_agent_options(sales_range_id, viewer):
    managers = set(active_memberships().filter(
        sales_range_id=sales_range_id, membership_role='MANAGER',
    ).values_list('user_id', flat=True))
    options = []
    for candidate in inquiry_referral_candidates(sales_range_id):
        is_manager = candidate.pk in managers
        is_self = is_manager and candidate.pk == viewer.pk
        name = staff_display_name(candidate)
        if is_self:
            name = 'خودم'
        elif is_manager:
            name = f'{name} - مدیر رنج'
        options.append((not is_self, not is_manager, candidate.pk, {'id': candidate.pk, 'name': name}))
    options.sort(key=lambda option: option[:3])
    return [option[3] for option in options]


def supply_referral_candidates(sales_range_id, route=None):
    from apps.accounts.models import GROUP_INTERNAL_MANAGER
    members = User.objects.filter(is_active=True, pk__in=active_memberships().filter(
        sales_range_id=sales_range_id).values('user_id')).exclude(groups__name=GROUP_INTERNAL_MANAGER)
    from .supply_assignment import private_owner_candidate, private_supply_instruction
    instruction = private_supply_instruction(route)
    if instruction:
        members = members.exclude(pk=instruction.owner_id)
    owner = private_owner_candidate(route, sales_range_id, instruction) if instruction else None
    return User.objects.filter(Q(pk__in=members.values('pk')) | Q(pk=owner.pk if owner else None)).order_by('pk')


def supply_referral_agent_options(sales_range_id, viewer, route=None):
    """Format eligible candidates without changing scope or assignment authority."""
    from apps.accounts.models import GROUP_RANGE_MANAGER
    memberships = active_memberships()
    managers = set(memberships.filter(membership_role='MANAGER').values_list('user_id', flat=True))
    users = supply_referral_candidates(sales_range_id, route).prefetch_related('groups')
    options = []
    for candidate in users:
        is_manager = candidate.pk in managers or any(group.name == GROUP_RANGE_MANAGER for group in candidate.groups.all())
        senior_title = {'ADMIN': 'مدیر سیستم', 'GENERAL_MANAGER': 'مدیر کل', 'INTERNAL_MANAGER': 'مدیر داخلی'}.get(candidate.role)
        if candidate.is_superuser:
            senior_title = 'مدیر سیستم'
        manager_title = senior_title or 'مدیر رنج'
        is_self = is_manager and not senior_title and candidate.pk == viewer.pk
        name = staff_display_name(candidate)
        if route and candidate.pk == route.assigned_to_id:
            name = 'خودم — مسئول عرضه' if candidate.pk == viewer.pk else f'{name} — مسئول عرضه'
        elif is_manager:
            name = 'خودم' if is_self else f'{name} - {manager_title}'
        options.append((not is_manager, not is_self, candidate.pk, {'id': candidate.pk, 'name': name}))
    return [item[3] for item in sorted(options, key=lambda item: item[:3])]


def matching_ranges(*, deal_type_id, district_id):
    """Return active ranges covering both criteria in the same range."""
    if not deal_type_id or not district_id:
        return SalesRange.objects.none()

    district = District.objects.filter(pk=district_id, is_active=True).first()
    if district is None or (district.city_id and (not district.city.is_active or not district.city.province.is_active)):
        return SalesRange.objects.none()

    coverage = Q(districts=district)
    if district.city_id is not None:
        coverage |= Q(cities__pk=district.city_id, cities__is_active=True, cities__deleted_at__isnull=True)

    return (
        SalesRange.objects.filter(
            is_active=True,
            deal_types__pk=deal_type_id,
            deal_types__is_active=True,
            deal_types__deleted_at__isnull=True,
        )
        .filter(coverage)
        .distinct()
    )


def matching_ranges_by_criteria(criteria):
    """The same coverage policy, loaded once for a composite routing read.

    All data belongs to this call. No coverage or permission snapshot is reused
    by a later request, including after a membership/definition revocation.
    """
    criteria = set(criteria)
    result = {key: [] for key in criteria}
    deal_ids = {deal for deal, district in criteria if deal and district}
    district_ids = {district for deal, district in criteria if deal and district}
    if not deal_ids or not district_ids:
        return result
    districts = {
        district.pk: district
        for district in District.objects.filter(pk__in=district_ids, is_active=True).select_related('city__province')
        if not district.city_id or (district.city.is_active and district.city.province.is_active)
    }
    scopes = SalesRange.objects.filter(
        is_active=True, deal_types__pk__in=deal_ids,
        deal_types__is_active=True, deal_types__deleted_at__isnull=True,
    ).distinct().order_by('pk').prefetch_related('deal_types', 'districts', 'cities')
    coverage = []
    for scope in scopes:
        deals = {deal.pk for deal in scope.deal_types.all() if deal.is_active and deal.deleted_at is None}
        explicit = {district.pk for district in scope.districts.all()}
        cities = {city.pk for city in scope.cities.all() if city.is_active and city.deleted_at is None}
        coverage.append((scope, deals, explicit, cities))
    for key in criteria:
        deal_id, district_id = key
        district = districts.get(district_id)
        if district is None:
            continue
        result[key] = [scope for scope, deals, explicit, cities in coverage
                       if deal_id in deals and (district_id in explicit or district.city_id in cities)]
    return result


def _snapshot(route):
    return {key: getattr(route, key) for key in ('state', 'sales_range_id', 'assigned_to_id', 'criteria_active', 'version')}


def _record(route, before, actor, reason, *, defer_work=False):
    from ..models import RangeRouteEvent
    defer_work = defer_work or bool(route.inquiry_id)
    after = _snapshot(route)
    if before == after:
        return
    if before:
        route.version += 1
    route.save()
    RangeRouteEvent.objects.create(route=route, actor=actor, before=before, after=_snapshot(route), reason=reason)
    if defer_work:
        return
    from .range_work import sync_route_work
    from .range_notifications import notify_route_change
    sync_route_work(route, actor, before=before)
    notify_route_change(route, before, actor)


def _reconcile(route, actor=None, *, active=True, created=False, defer_work=False, defer_unassigned=False):
    from ..models import RangeRoute
    before = {} if created else _snapshot(route)
    route.criteria_active = active
    candidates = list(matching_ranges(deal_type_id=route.deal_type_id, district_id=route.district_id).values_list('pk', flat=True)) if active else []
    if not active or (route.sales_range_id and route.sales_range_id not in candidates):
        # Keep the previous responsibility as history, but make it ineligible for work.
        route.state = RangeRoute.State.REVIEW
    elif route.sales_range_id:
        eligible = True
        if route.assigned_to_id:
            if route.inquiry_id:
                eligible = inquiry_referral_candidates(route.sales_range_id).filter(pk=route.assigned_to_id).exists()
            else:
                from .supply_assignment import eligible_supply_assignments
                eligible = eligible_supply_assignments(RangeRoute.objects.filter(pk=route.pk)).exists()
        route.state = (RangeRoute.State.ASSIGNED if route.assigned_to_id else RangeRoute.State.AWAITING_AGENT) if eligible else RangeRoute.State.REVIEW
    elif len(candidates) == 1:
        route.sales_range_id = candidates[0]
        route.state = RangeRoute.State.AWAITING_AGENT
    else:
        route.state = RangeRoute.State.AWAITING_RANGE if candidates else RangeRoute.State.NO_MATCH
    _record(route, before, actor, 'بازبینی تطبیق', defer_work=defer_work or (defer_unassigned and inquiry_route_needs_setup(route)))


def inquiry_route_needs_setup(route):
    return bool(route.inquiry_id and route.state in ('AWAITING_RANGE', 'AWAITING_AGENT', 'NO_MATCH'))


def _sync(subject, criteria, actor=None, *, defer_work=False, defer_unassigned=False):
    from ..models import RangeRoute
    inquiry = subject._meta.model_name == 'inquiry'
    field = 'inquiry' if inquiry else 'listing'
    rows = list(RangeRoute.objects.select_for_update().filter(**{field: subject}).order_by('pk'))
    existing = {(r.preference_id, r.district_id) if inquiry else (r.deal_type_id, r.district_id): r for r in rows}
    seen = set()
    for criterion in sorted(set(criteria), key=lambda item: tuple(value or 0 for value in item)):
        preference_id, deal_type_id, district_id = criterion if inquiry else (None, *criterion)
        key = (preference_id, district_id) if inquiry else (deal_type_id, district_id)
        route = existing.get(key)
        created = route is None
        if created:
            route = RangeRoute.objects.create(**{field: subject}, preference_id=preference_id,
                deal_type_id=deal_type_id, district_id=district_id)
        _reconcile(route, actor, created=created, defer_work=defer_work or inquiry, defer_unassigned=defer_unassigned)
        seen.add(route.pk)
        if not inquiry and not defer_work:
            sync_route_task(route, actor)
    for route in rows:
        if route.pk not in seen:
            _reconcile(route, actor, active=False)
    if inquiry:
        from .inquiry_responsibilities import reconcile_responsibilities
        reconcile_responsibilities(subject, actor, defer_work=defer_work)
    return subject.range_routes.all()


@transaction.atomic
def sync_inquiry_routes(inquiry_id, actor=None, *, defer_work=False, defer_unassigned=False):
    from ..models import Inquiry
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    inquiry = Inquiry.objects.select_for_update().get(pk=inquiry_id)
    criteria = []
    for pref in inquiry.preferences.prefetch_related('districts'):
        criteria.extend((pref.pk, pref.deal_type_id, district.pk) for district in pref.districts.all())
        if not pref.districts.exists():
            criteria.append((pref.pk, pref.deal_type_id, None))
    return _sync(inquiry, criteria, actor, defer_work=defer_work, defer_unassigned=defer_unassigned)


@transaction.atomic
def sync_listing_routes(listing_id, actor=None):
    from apps.listings.models import PropertyFile
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    listing = PropertyFile.objects.select_for_update().get(pk=listing_id)
    return _sync(listing, [(listing.deal_type_id, listing.property.district_id)], actor)


def _require_actor(actor, permission="case.assign"):
    from django.core.exceptions import PermissionDenied
    from apps.accounts.permissions import require_permission
    if not actor or not actor.is_authenticated or not actor.is_active:
        raise PermissionDenied('حساب فعال لازم است.')
    require_permission(actor, permission)


@transaction.atomic
def decide_route(route_id, actor, *, version, sales_range_id=None, assigned_to_id=None, responsibility_version=None):
    from django.core.exceptions import PermissionDenied, ValidationError
    from apps.accounts.permissions import user_is_general_manager
    from ..models import RangeRoute, CaseStatus
    from .supply_workflow import CaseVersionConflict
    from apps.accounts.permissions import require_permission
    _require_actor(actor, 'property_file.assign' if RangeRoute.objects.filter(pk=route_id, listing__isnull=False).exists() else 'case.assign')
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    # Parent first, then route: same locking order as synchronization.
    visible = RangeRoute.objects.get(pk=route_id)
    subject = visible.inquiry or visible.listing
    subject = type(subject).objects.select_for_update().get(pk=subject.pk)
    route = RangeRoute.objects.select_for_update().get(pk=route_id)
    if isinstance(version, bool) or not str(version).isdigit() or int(version) != route.version:
        raise CaseVersionConflict()
    if route.inquiry_id:
        from .inquiry_responsibilities import decide_responsibility
        return decide_responsibility(route, actor, sales_range_id=sales_range_id,
            assigned_to_id=assigned_to_id, responsibility_version=responsibility_version)
    from .supply_access import require_supply_operation
    require_supply_operation(actor, subject, 'property_file.assign')
    if not subject_allows_routing(subject):
        raise ValidationError('پرونده فعال نیست.')
    if not route.criteria_active:
        raise ValidationError('این معیار دیگر در پرونده وجود ندارد.')
    candidates = matching_ranges(deal_type_id=route.deal_type_id, district_id=route.district_id)
    before = _snapshot(route)
    was_pending_reception = bool(route.inquiry_id and subject.lead_status != 'ACCEPTED')
    if sales_range_id is not None:
        if route.listing_id:
            if not user_is_general_manager(actor):
                candidates = candidates.filter(pk__in=active_memberships().filter(user=actor).values('sales_range_id'))
        elif not user_is_general_manager(actor):
            managed = active_memberships().filter(user=actor, membership_role='MANAGER').values('sales_range_id')
            if not route.sales_range_id or not active_memberships().filter(user=actor, membership_role='MANAGER',sales_range_id=route.sales_range_id).exists():
                raise PermissionDenied('تغییر رنج فقط در محدوده مدیریت مجاز است.')
            candidates = candidates.filter(pk__in=managed)
        selected = candidates.filter(pk=sales_range_id).first()
        if selected is None:
            raise ValidationError({'sales_range': 'رنج باید فعال و با نوع معامله و محله منطبق باشد.'})
        if assigned_to_id is None and route.sales_range_id == selected.pk and route.state in ('ASSIGNED', 'AWAITING_AGENT'):
            return route
        route.sales_range = selected
        route.assigned_to = None
        route.state = RangeRoute.State.AWAITING_AGENT
        if assigned_to_id is not None:
            candidates_for_agent = supply_referral_candidates(selected.pk, route) if route.listing_id else inquiry_referral_candidates(selected.pk)
            member = candidates_for_agent.filter(pk=assigned_to_id).first()
            if member is None:
                raise ValidationError({'assigned_to': 'کارشناس باید عضو فعال رنج جدید باشد.'})
            route.assigned_to = member
            route.state = RangeRoute.State.ASSIGNED
    elif assigned_to_id is not None:
        if not route.sales_range_id or not candidates.filter(pk=route.sales_range_id).exists():
            raise ValidationError('ابتدا رنج منطبق انتخاب شود.')
        if not (user_is_general_manager(actor) or active_memberships().filter(sales_range_id=route.sales_range_id, user=actor, user__is_active=True, **({} if route.listing_id else {'membership_role': 'MANAGER'})).exists()):
            raise PermissionDenied('تخصیص نیازمند مجوز عملیات و عضویت معتبر در رنج منتخب است.')
        eligible = supply_referral_candidates(route.sales_range_id, route) if route.listing_id else inquiry_referral_candidates(route.sales_range_id)
        assignee = eligible.filter(pk=assigned_to_id).first()
        if assignee is None:
            raise ValidationError({'assigned_to': 'کارشناس باید عضو فعال رنج منتخب باشد.'})
        route.assigned_to = assignee
        route.state = RangeRoute.State.ASSIGNED
    else:
        raise ValidationError('رنج یا کارشناس را انتخاب کنید.')
    if route.listing_id and subject.status == 'ACTIVE' and not route.assigned_to_id:
        require_permission(actor, 'listing.status')
        subject.status = 'PAUSED'
    if route.listing_id:
        route_changed = before != _snapshot(route)
        _record(route, before, actor, 'انتخاب رنج' if sales_range_id is not None else 'انتخاب کارشناس', defer_work=True)
        subject.assigned_to_id = route.assigned_to_id
        subject.version += 1
        subject.save(update_fields=['assigned_to', 'status', 'version', 'updated_at'])
        route.listing = subject
        from .range_work import complete_supply_registration, sync_route_work
        if route_changed:
            # Recipient scope must see the same persisted owner as the route.
            from .range_notifications import notify_route_change
            sync_route_work(route, actor, before=before)
            notify_route_change(route, before, actor)
        complete_supply_registration(subject, actor)
    if route.inquiry_id and assigned_to_id is not None:
        from django.utils import timezone
        subject.lead_status = 'ACCEPTED'
        subject.acceptance_status = 'ACCEPTED'
        subject.lead_accepted_by = actor
        subject.lead_accepted_at = subject.lead_accepted_at or timezone.now()
        subject.version += 1
        subject.save(update_fields=['lead_status', 'acceptance_status', 'lead_accepted_by', 'lead_accepted_at', 'version', 'updated_at'])
        route.inquiry = subject
    if route.inquiry_id:
        _record(route, before, actor, 'انتخاب رنج' if sales_range_id is not None else 'انتخاب کارشناس')
        sync_route_task(route, actor)
        if was_pending_reception and assigned_to_id is not None and before == _snapshot(route):
            from .range_notifications import notify_route_change
            notify_route_change(route, {**before, 'state': 'AWAITING_AGENT'}, actor)
    return route


def visible_routes(user):
    from ..models import RangeRoute
    from apps.accounts.permissions import has_permission, user_is_general_manager
    routes = RangeRoute.objects.select_related('inquiry', 'listing', 'deal_type', 'district', 'sales_range', 'assigned_to')
    if not user or not user.is_authenticated or not user.is_active:
        return routes.none()
    readable = Q()
    if has_permission(user, 'inquiry.view'):
        readable |= Q(inquiry__isnull=False)
    if has_permission(user, 'listing.view'):
        readable |= Q(listing__isnull=False)
    if not readable:
        return routes.none()
    routes = routes.filter(readable)
    if user_is_general_manager(user):
        return routes
    managed = active_memberships().filter(user=user, membership_role='MANAGER').values('sales_range_id')
    member = active_memberships().filter(user=user, membership_role='MEMBER').values('sales_range_id')
    scope = (Q(sales_range_id__in=managed) & (Q(inquiry__isnull=False) | current_coverage_filter())) | (Q(state='ASSIGNED', assigned_to=user, criteria_active=True, sales_range_id__in=member) & current_coverage_filter())
    if has_permission(user, 'property_file.assign'):
        delegated = active_memberships().filter(user=user).values('sales_range_id')
        scope |= Q(listing__isnull=False, criteria_active=True, sales_range_id__in=delegated) & current_coverage_filter()
    from .supply_access import supply_scope_queryset
    scope |= Q(listing_id__in=supply_scope_queryset(user).values('pk'))
    # Supply routes must obey the same independent authority as their listing.
    return routes.filter(scope).filter(Q(listing__isnull=True) | Q(listing_id__in=supply_scope_queryset(user).values('pk'))).distinct()


def has_supply_data(listing):
    return bool((listing.description or '').strip() or any(
        value is not None and (bool(value.strip()) if isinstance(value, str) else value != [] and value != {})
        for value in (listing.terms or {}).values()
    ))


def route_payload(route, user):
    from .supply_access import can_operate_supply
    from apps.accounts.permissions import has_permission, user_is_general_manager
    subject = route.inquiry or route.listing
    actionable = route.criteria_active and subject_allows_routing(subject)
    permission = 'property_file.assign' if route.listing_id else 'case.assign'
    choices = matching_ranges(deal_type_id=route.deal_type_id, district_id=route.district_id)
    if route.listing_id and not user_is_general_manager(user):
        choices = choices.filter(pk__in=active_memberships().filter(user=user).values('sales_range_id'))
    covered = []
    if route.inquiry_id and route.responsibility_id:
        covered = list(route.responsibility.routes.filter(criteria_active=True).select_related('district'))
        for member in covered:
            choices = choices.filter(pk__in=matching_ranges(deal_type_id=member.deal_type_id,
                district_id=member.district_id).values('pk'))
    manages_current = bool(route.sales_range_id and active_memberships().filter(user=user,sales_range_id=route.sales_range_id,membership_role='MANAGER').exists())
    if route.inquiry_id and not user_is_general_manager(user):
        choices = choices.filter(pk__in=active_memberships().filter(user=user,membership_role='MANAGER').values('sales_range_id'))
    can_choose = bool(has_permission(user, permission) and actionable and (route.listing_id or user_is_general_manager(user) or manages_current) and choices.exists())
    can_assign = bool(has_permission(user, permission) and actionable and route.sales_range_id and choices.filter(pk=route.sales_range_id).exists() and (user_is_general_manager(user) or active_memberships().filter(user=user, sales_range_id=route.sales_range_id, **({} if route.listing_id else {'membership_role': 'MANAGER'})).exists()))
    if route.listing_id and not can_operate_supply(user, route.listing, permission):
        can_choose = False
        can_assign = False
    from .range_work import supply_assignment_managers
    assignment_managers = supply_assignment_managers(route) if route.listing_id and route.state == 'AWAITING_AGENT' else []
    transfer_ranges = [{'id': item.pk, 'name': item.name, 'agents': supply_referral_agent_options(item.pk, user, route)} for item in choices.exclude(pk=route.sales_range_id)] if route.listing_id and can_choose else []
    if route.inquiry_id and can_choose:
        transfer_ranges = [{'id':scope.pk,'name':scope.name,'agents':inquiry_referral_agent_options(scope.pk, user)} for scope in choices]
    return {
        'responsibility': route.responsibility_id,
        'preference': route.preference_id,
        'responsibility_version': route.responsibility.version if route.responsibility_id else None,
        'responsibility_districts': [{'id': member.district_id, 'name': str(member.district) if member.district_id else 'محله تعیین نشده'} for member in covered],
        'transfer_ranges': transfer_ranges,
        'listing_status': route.listing.status if route.listing_id else None,
        'listing_version': route.listing.version if route.listing_id else None,
        'can_pause_supply': bool(route.listing_id and route.listing.status == 'ACTIVE' and can_operate_supply(user, route.listing, 'listing.status')),
        'assignment_manager_name': (staff_display_name(assignment_managers[0])) if assignment_managers else None,
        'id': route.pk, 'inquiry': route.inquiry_id, 'listing': route.listing_id,
        'listing_title': route.listing.title if route.listing_id else None,
        'has_supply_data': bool(route.listing_id and has_permission(user, 'listing.view') and has_supply_data(route.listing)),
        'subject_code': getattr(subject, 'code', str(subject.pk)),
        'deal_type_name': route.deal_type.display_name or route.deal_type.name,
        'district_name': (route.district.display_name or route.district.name) if route.district_id else 'محله تعیین نشده',
        'sales_range': route.sales_range_id, 'sales_range_name': route.sales_range.name if route.sales_range_id else None,
        'assigned_to': route.assigned_to_id, 'assigned_to_name': (staff_display_name(route.assigned_to)) if route.assigned_to_id else None,
        'state': route.state, 'state_label': route.get_state_display(), 'version': route.version, 'criteria_active': route.criteria_active,
        'can_choose_range': can_choose, 'can_assign_agent': can_assign,
        'can_edit_supply': bool(route.listing_id and actionable and route.listing.status in ('DRAFT', 'ACTIVE', 'PAUSED') and can_operate_supply(user, route.listing, 'listing.edit')),
        'ranges': list(choices.values('id', 'name')) if can_choose else [],
        'agents': (supply_referral_agent_options(route.sales_range_id, user, route) if route.listing_id else inquiry_referral_agent_options(route.sales_range_id, user)) if can_assign else [],
    }


@transaction.atomic
def revalidate_existing_routes(actor=None, *, inquiry_assignees=None):
    from ..models import RangeRoute
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    routes = RangeRoute.objects.select_for_update()
    if inquiry_assignees is not None:
        routes = routes.filter(inquiry__isnull=False, assigned_to_id__in=inquiry_assignees)
    parent_ids = set()
    for route in routes.order_by('pk'):
        _reconcile(route, actor, active=route.criteria_active)
        if route.inquiry_id:
            parent_ids.add(route.inquiry_id)
    from ..models import Inquiry
    from .inquiry_responsibilities import reconcile_responsibilities
    for parent in Inquiry.objects.select_for_update().filter(pk__in=parent_ids).order_by('pk'):
        reconcile_responsibilities(parent, actor)


def visible_inquiry_preferences(user, queryset=None):
    """Read authority for each saved need, independent of parent inquiry access."""
    from ..models import InquiryPreference
    from apps.accounts.permissions import has_permission, user_is_general_manager
    preferences = InquiryPreference.objects.all() if queryset is None else queryset
    if not user or not user.is_authenticated or not user.is_active or not has_permission(user, 'inquiry.view'):
        return preferences.none()
    if user_is_general_manager(user):
        return preferences
    routes = visible_routes(user).filter(inquiry__isnull=False, criteria_active=True,
                                        preference__isnull=False)
    return preferences.filter(
        Q(inquiry__created_by=user, inquiry__lead_status='PENDING')
        | Q(pk__in=routes.values('preference_id'))
    )


def inquiry_route_scope(user):
    """Parent access follows an active independent responsibility, never another range's agent."""
    from apps.accounts.scope_memberships import active_memberships
    managed = active_memberships().filter(user=user, membership_role='MANAGER').values('sales_range_id')
    member = active_memberships().filter(user=user, membership_role='MEMBER').values('sales_range_id')
    from ..models import RangeRoute
    eligible = RangeRoute.objects.filter(criteria_active=True).filter(Q(sales_range_id__in=managed) | (Q(state='ASSIGNED', assigned_to=user, sales_range_id__in=member) & current_coverage_filter())).values('pk')
    return Q(range_routes__pk__in=eligible)


def consultant_for_listing(inquiry, listing, actor, *, preference_id=None):
    from django.core.exceptions import PermissionDenied, ValidationError
    from apps.accounts.permissions import user_is_general_manager
    from apps.accounts.scope_memberships import active_memberships
    if listing.range_routes.exists() and not assigned_inquiry_routes(listing).filter(assigned_to_id=listing.assigned_to_id).exists():
        raise ValidationError({'listing_id': 'ارجاع رنج این عرضه باید پیش از معرفی تکمیل یا بازبینی شود.'})
    if not inquiry.range_routes.exists():
        raise ValidationError({'listing_id': 'ابتدا مسئول نیاز این درخواست را تعیین کنید.'})
    routes = inquiry.range_routes.select_for_update().filter(pk__in=assigned_inquiry_routes(inquiry).values('pk'), deal_type_id=listing.deal_type_id, district_id=listing.property.district_id)
    if preference_id is not None:
        routes = routes.filter(preference_id=preference_id)
    candidates = list(routes[:2])
    if len(candidates) > 1:
        raise ValidationError({'preference': 'نیاز مستقل مربوط به این معرفی را انتخاب کنید.'})
    route = candidates[0] if candidates else None
    if not route or not route.assigned_to_id or not route.assigned_to.is_active or not matching_ranges(deal_type_id=route.deal_type_id, district_id=route.district_id).filter(pk=route.sales_range_id).exists():
        raise ValidationError({'listing_id':'ابتدا کارشناس رنج این نوع معامله و محله تعیین شود.'})
    if not inquiry_referral_candidates(route.sales_range_id).filter(pk=route.assigned_to_id).exists():
        raise ValidationError({'listing_id':'عضویت کارشناس این محله فعال نیست.'})
    if not (user_is_general_manager(actor) or route.assigned_to_id == actor.pk or active_memberships().filter(sales_range_id=route.sales_range_id, user=actor, membership_role='MANAGER').exists()):
        raise PermissionDenied('این فایل در محدوده مسئولیت شما برای این نیاز نیست.')
    return route.assigned_to


def subject_allows_routing(subject):
    from ..models import Inquiry, PropertyRegistrationRequest, CaseStatus
    if isinstance(subject, (Inquiry, PropertyRegistrationRequest)):
        return subject.status == CaseStatus.ACTIVE
    return subject.status in ('DRAFT', 'ACTIVE', 'PAUSED') and subject.property.status not in ('SOLD', 'INACTIVE')


def current_coverage_filter():
    from django.db.models import Exists, OuterRef
    deals = SalesRange.deal_types.through.objects.filter(
        salesrange_id=OuterRef('sales_range_id'), dealtype_id=OuterRef('deal_type_id'))
    districts = SalesRange.districts.through.objects.filter(
        salesrange_id=OuterRef('sales_range_id'), district_id=OuterRef('district_id'))
    cities = SalesRange.cities.through.objects.filter(
        salesrange_id=OuterRef('sales_range_id'), city_id=OuterRef('district__city_id'))
    return (Q(sales_range__is_active=True, deal_type__is_active=True, deal_type__deleted_at__isnull=True,
              district__is_active=True, district__deleted_at__isnull=True)
        & Q(Exists(deals))
        & (Q(district__city__isnull=True) | Q(district__city__is_active=True, district__city__deleted_at__isnull=True,
            district__city__province__is_active=True, district__city__province__deleted_at__isnull=True))
        & (Q(Exists(districts)) | Q(Exists(cities))))


def assigned_inquiry_routes(inquiry):
    return eligible_assigned_routes(inquiry.range_routes.all())


def eligible_assigned_routes(routes):
    from django.db.models import Exists, OuterRef
    from ..models import InquiryPreference, RangeRoute
    membership = active_memberships().filter(sales_range_id=OuterRef('sales_range_id'), user_id=OuterRef('assigned_to_id'), user__is_active=True)
    need_district = InquiryPreference.districts.through.objects.filter(
        inquirypreference_id=OuterRef('preference_id'), district_id=OuterRef('district_id'))
    from .supply_assignment import eligible_supply_assignments
    # Caller filters can contain OuterRef to an introduction/deal. Do not copy
    # them into another subquery (or evaluate them while loading private owners).
    supply_ids = eligible_supply_assignments(RangeRoute.objects.filter(listing__isnull=False)).values('pk')
    return (routes.filter(state='ASSIGNED', criteria_active=True).filter(Q(inquiry__isnull=True) | (Q(responsibility__active=True, responsibility__state='ASSIGNED', responsibility__assigned_to_id=F('assigned_to_id'), responsibility__sales_range_id=F('sales_range_id'), responsibility__preference_id=F('preference_id')) & Q(Exists(need_district)))).filter(current_coverage_filter())
        .alias(active_agent=Exists(membership), active_member=Exists(membership.filter(membership_role__in=('MEMBER','MANAGER'))))
        .filter(Q(listing__isnull=False, pk__in=supply_ids) | Q(inquiry__isnull=False, active_member=True, assigned_to_id__in=inquiry_referral_permitted_users().values('pk'))).distinct())


def inquiry_read_routes(inquiry, user=None):
    """Actor-scoped route graph for read-only progress; no user keeps global writes."""
    routes = inquiry.range_routes.all()
    if user is None:
        return routes
    from apps.accounts.permissions import has_permission, user_is_general_manager
    if not user.is_authenticated or not user.is_active or not has_permission(user, 'inquiry.view'):
        return routes.none()
    if user_is_general_manager(user) or (inquiry.created_by_id == user.pk and inquiry.lead_status == 'PENDING'):
        return routes
    return routes.filter(
        Q(pk__in=visible_routes(user).values('pk'))
        | Q(sales_range__isnull=True, preference_id__in=visible_inquiry_preferences(user).values('pk')))


def inquiry_routing_counts(inquiry, user=None):
    from .read_snapshot import inquiry_read_value

    def calculate():
        active = inquiry_read_routes(inquiry, user).filter(criteria_active=True)
        total = active.count()
        assigned = eligible_assigned_routes(active).values('pk').count() if total else 0
        return total, assigned

    return inquiry_read_value(('routing_counts', id(inquiry), id(user)), calculate)


def inquiry_routing_ready(inquiry, user=None):
    if inquiry.lead_status != 'ACCEPTED':
        return False
    total, assigned = inquiry_routing_counts(inquiry, user)
    return bool(total and assigned == total)


def routed_listing_filter(inquiry, user):
    from apps.accounts.permissions import user_is_general_manager
    routes = assigned_inquiry_routes(inquiry)
    if user is not None and not user_is_general_manager(user):
        managed = active_memberships().filter(user=user, membership_role='MANAGER').values('sales_range_id')
        routes = routes.filter(Q(assigned_to=user) | Q(sales_range_id__in=managed))
    criteria = Q(pk__in=[])
    for deal_type, district in routes.values_list('deal_type_id', 'district_id'):
        criteria |= Q(deal_type_id=deal_type, property__district_id=district)
    return criteria


def available_routed_supply(queryset):
    from ..models import RangeRoute
    ready = eligible_assigned_routes(RangeRoute.objects.filter(listing__isnull=False)).values('listing_id')
    return queryset.filter(Q(range_routes__isnull=True) | Q(pk__in=ready)).distinct()


def assert_supply_routing_ready(listing):
    from django.core.exceptions import ValidationError
    if not listing.pk or not assigned_inquiry_routes(listing).filter(deal_type_id=listing.deal_type_id, district_id=listing.property.district_id, assigned_to_id=listing.assigned_to_id).exists():
        raise ValidationError({'status':'پیش از انتشار، ارجاع رنج و کارشناس این عرضه را تکمیل یا بازبینی کنید.'})


@transaction.atomic
def sync_route_task(route, actor=None):
    if route.inquiry_id:
        from ..models import Inquiry
        Inquiry.objects.select_for_update().get(pk=route.inquiry_id)
    from .range_work import sync_route_work
    task = sync_route_work(route, actor)
    if route.inquiry_id:
        from .introduction_steps import sync_introduction_steps
        for intro in route.inquiry.introductions.filter(property_file__deal_type_id=route.deal_type_id,
                property_file__property__district_id=route.district_id, preference_id_snapshot=route.preference_id):
            sync_introduction_steps(intro, actor)
    return task
