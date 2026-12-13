"""Initial responsibility decisions reuse existing preferences and RangeRoute records."""
from django.core.exceptions import PermissionDenied, ValidationError
from django.utils import timezone
from django.db import transaction

from apps.accounts.models import User
from apps.accounts.permissions import has_permission, require_permission, user_is_general_manager
from apps.accounts.scope_memberships import active_memberships
from .registration_policy import require_registration_coverage, registration_options
from .range_routing import inquiry_referral_agent_options, matching_ranges_by_criteria


def _id(value, field):
    if isinstance(value, bool) or not str(value).isdecimal() or not 0 < int(value) <= 9223372036854775807:
        raise ValidationError({field: 'شناسه معتبر را انتخاب کنید.'})
    return int(value)


def intake_options(actor, preferences, *, permission="case.create", _matching=None):
    require_permission(actor, permission)
    if not actor.is_active:
        raise PermissionDenied('حساب فعال لازم است.')
    if not isinstance(preferences, list) or not preferences or len(preferences) > 12:
        raise ValidationError({'preferences': 'حداقل یک نیاز معتبر و حداکثر ۱۲ نیاز وارد کنید.'})
    own = active_memberships().filter(user=actor, user__is_active=True)
    managed = set(own.filter(membership_role='MANAGER').values_list('sales_range_id', flat=True))
    members = set(own.filter(membership_role='MEMBER').values_list('sales_range_id', flat=True))
    company = user_is_general_manager(actor)
    may_assign = has_permission(actor, 'case.assign')
    may_work = has_permission(actor, 'inquiry.manage') and has_permission(actor, 'inquiry.view')
    coverage = registration_options(actor)
    own_ids = set(own.values_list('sales_range_id', flat=True))
    parsed = []
    for index, preference in enumerate(preferences):
        if not isinstance(preference, dict):
            raise ValidationError({'preferences': 'نیاز معتبر وارد کنید.'})
        deal = _id(preference.get('deal_type') or preference.get('deal_type_id'), 'deal_type')
        preference_id = preference.get('preference', preference.get('id'))
        if preference_id is not None:
            preference_id = _id(preference_id, 'preference')
        districts = preference.get('districts', [])
        if not isinstance(districts, list) or len(districts) > 300:
            raise ValidationError({'districts': 'فهرست محله معتبر نیست.'})
        districts = [_id(value, 'districts') for value in districts]
        require_registration_coverage(actor, deal, districts, _options=coverage)
        parsed.append((index, preference_id, deal, districts))
    matching = _matching if _matching is not None else matching_ranges_by_criteria(
        (deal, district) for _, _, deal, districts in parsed for district in (districts or [None]))
    agents_by_range = {}
    seen = set()
    rows = []
    for index, preference_id, deal, districts in parsed:
        for district in sorted(set(districts)) or [None]:
            key = (preference_id if preference_id is not None else ('new', index), district)
            if key in seen:
                continue
            seen.add(key)
            candidates = matching.get((deal, district), [])
            if not company:
                candidates = [scope for scope in candidates if scope.pk in own_ids]
            ranges = []
            for scope in candidates:
                mode = 'company' if company and may_assign else 'manager' if scope.pk in managed and may_assign else 'self' if scope.pk in members and may_work else 'waiting'
                if mode in ('company', 'manager') and scope.pk not in agents_by_range:
                    agents_by_range[scope.pk] = inquiry_referral_agent_options(scope.pk, actor)
                ranges.append({'id': scope.pk, 'name': scope.name, 'mode': mode,
                    'agents': agents_by_range.get(scope.pk, []) if mode in ('company', 'manager') else []})
            rows.append({'preference': preference_id, 'deal_type': deal, 'district': district, 'ranges': ranges})
    return rows


def expand_responsibility_choices(inquiry, raw_choices):
    """Normalize exact need coverage; never infer an ambiguous same-type need."""
    if not isinstance(raw_choices, list) or len(raw_choices) > 3600:
        raise ValidationError({'route_choices': 'انتخاب مسئول معتبر نیست.'})
    preferences = {pref.pk: pref for pref in inquiry.preferences.all()}
    result = []
    for item in raw_choices:
        if not isinstance(item, dict):
            raise ValidationError({'route_choices': 'انتخاب مسئول معتبر نیست.'})
        if item.get('preference') is not None:
            pref = preferences.get(_id(item['preference'], 'preference'))
        else:
            deal_id = _id(item.get('deal_type'), 'deal_type')
            matching = [pref for pref in preferences.values() if pref.deal_type_id == deal_id]
            if len(matching) > 1:
                raise ValidationError({'preference': 'نیاز مستقل این ارجاع را مشخص کنید.'})
            pref = matching[0] if matching else None
        if pref is None:
            raise ValidationError({'preference': 'نیاز متعلق به این درخواست نیست.'})
        if item.get('deal_type') is not None and _id(item['deal_type'], 'deal_type') != pref.deal_type_id:
            raise ValidationError({'preference': 'نوع معامله با نیاز منتخب سازگار نیست.'})
        districts = item.get('districts') if 'districts' in item else [item.get('district')]
        if not isinstance(districts, list) or not districts or len(districts) > 300:
            raise ValidationError({'districts': 'پوشش این مسئولیت معتبر نیست.'})
        valid = set(pref.districts.values_list('pk', flat=True)) or {None}
        parsed = [_id(value, 'districts') if value is not None else None for value in districts]
        if len(set(parsed)) != len(parsed) or not set(parsed) <= valid:
            raise ValidationError({'districts': 'محله تکراری یا خارج از نیاز است.'})
        normalized = {key:value for key,value in item.items() if key != 'districts'}
        result.extend({**normalized, 'preference': pref.pk, 'deal_type': pref.deal_type_id,
            'district': district} for district in parsed)
    return result


@transaction.atomic
def apply_initial_responsibilities(inquiry, actor, raw_choices, policy, *, routing_options=None, preserve_keys=(), accept_request=True):
    """Called only by create_inquiry inside its parent/policy transaction."""
    from .range_routing import _record, _snapshot, sync_route_task
    from .range_notifications import notify_route_change
    if raw_choices is None:
        raw_choices = []
    raw_choices = expand_responsibility_choices(inquiry, raw_choices)
    if not isinstance(raw_choices, list) or len(raw_choices) > 3600:
        raise ValidationError({'route_choices': 'انتخاب مسئول معتبر نیست.'})
    preferences = [{'preference': pref.pk, 'deal_type': pref.deal_type_id, 'districts': list(pref.districts.values_list('pk', flat=True))} for pref in inquiry.preferences.all()]
    options = {(row['preference'], row['district']): row for row in (intake_options(actor, preferences) if routing_options is None else routing_options)}
    choices = {}
    for item in raw_choices:
        if not isinstance(item, dict):
            raise ValidationError({'route_choices': 'انتخاب مسئول معتبر نیست.'})
        key = (_id(item.get('preference'), 'preference'), _id(item['district'], 'district') if item.get('district') is not None else None)
        if key not in options or key in choices:
            raise ValidationError({'route_choices': 'انتخاب تکراری یا نامرتبط با نیاز ثبت شده است.'})
        choices[key] = item
    planned = []
    manager_assignment = False
    for route in inquiry.range_routes.select_for_update().filter(criteria_active=True).order_by('pk'):
        key = (route.preference_id, route.district_id)
        if key in preserve_keys:
            continue
        row = options[key]
        choice = choices.get(key, {})
        ranges = row['ranges']
        selected = _id(choice['sales_range'], 'sales_range') if choice.get('sales_range') is not None else ranges[0]['id'] if len(ranges) == 1 else None
        scope = next((item for item in ranges if item['id'] == selected), None)
        if selected is not None and scope is None:
            raise ValidationError({'sales_range': 'رنج انتخاب‌شده دیگر مجاز یا منطبق نیست؛ انتخاب را بازبینی کنید.'})
        if len(ranges) > 1 and scope is None:
            raise ValidationError({'sales_range': 'برای هر بخش هم‌پوشان یک رنج مسئول انتخاب کنید.'})
        assignee = None
        raw_agent = choice.get('assigned_to')
        if scope and raw_agent is None:
            current = inquiry.responsibilities.filter(preference_id=route.preference_id, sales_range_id=scope['id'], active=True, state='ASSIGNED').first()
            if current and current.assigned_to_id:
                raw_agent = current.assigned_to_id
        if scope:
            if scope['mode'] == 'self':
                if raw_agent is not None and _id(raw_agent, 'assigned_to') != actor.pk:
                    raise PermissionDenied('فقط ارجاع به خودتان مجاز است.')
                assignee = actor
            elif raw_agent is not None:
                if scope['mode'] not in ('company', 'manager'):
                    raise PermissionDenied('مجوز تعیین کارشناس ندارید.')
                agent_id = _id(raw_agent, 'assigned_to')
                if not any(user['id'] == agent_id for user in scope['agents']):
                    raise ValidationError({'assigned_to': 'کارشناس باید فعال و دارای اختیار رسیدگی در رنج منتخب باشد.'})
                assignee = User.objects.get(pk=agent_id)
                manager_assignment = True
            elif scope['mode'] == 'manager' and scope['agents']:
                raise ValidationError({'assigned_to': 'کارشناس مجاز این رنج را انتخاب کنید.'})
        elif raw_agent is not None:
            raise ValidationError({'assigned_to': 'ابتدا رنج مسئول معتبر انتخاب شود.'})
        planned.append((route, scope, assignee))
    # Keep manual reception distinct from a consultant's proposed responsibility.
    if accept_request and (policy.auto_accept_inquiries or manager_assignment):
        inquiry.lead_status = 'ACCEPTED'
        inquiry.lead_auto_accepted = bool(policy.auto_accept_inquiries)
        inquiry.lead_accepted_at = timezone.now()
        inquiry.lead_accepted_by = None if policy.auto_accept_inquiries else actor
        inquiry.acceptance_status = 'ACCEPTED'
        inquiry.save(update_fields=['lead_status', 'lead_auto_accepted', 'lead_accepted_at', 'lead_accepted_by', 'acceptance_status', 'updated_at'])
    decisions = {}
    for route, scope, assignee in planned:
        if scope:
            group = (route.preference_id, scope['id'])
            owner = getattr(assignee, 'pk', None)
            if group in decisions and decisions[group] != owner:
                raise ValidationError({'assigned_to': 'هر نیاز در یک رنج فقط یک مسئول دارد.'})
            decisions[group] = owner
    for route, scope, assignee in planned:
        before = _snapshot(route)
        if scope:
            route.sales_range_id = scope['id']
            route.assigned_to = assignee
            route.state = 'ASSIGNED' if assignee else 'AWAITING_AGENT'
        changed = _snapshot(route) != before
        if changed:
            _record(route, before, actor, 'تعیین مسئول هنگام ثبت درخواست', defer_work=True)
    from .inquiry_responsibilities import reconcile_responsibilities
    reconcile_responsibilities(inquiry, actor, explicit=decisions)
    return inquiry


def preserved_route_keys(inquiry, *, _routes=None, _matching=None):
    """Responsibilities that can survive an edit without a new decision."""
    routes = list(inquiry.range_routes.filter(criteria_active=True).select_related('assigned_to')) if _routes is None else [route for route in _routes if route.criteria_active]
    matching = _matching if _matching is not None else matching_ranges_by_criteria((route.deal_type_id, route.district_id) for route in routes)
    assignee_ids = {route.assigned_to_id for route in routes if route.assigned_to_id}
    memberships = set(active_memberships().filter(user_id__in=assignee_ids, user__is_active=True,
        membership_role__in=('MEMBER', 'MANAGER')).values_list('sales_range_id', 'user_id')) if assignee_ids else set()
    permitted = {}
    result = set()
    for route in routes:
        if not route.sales_range_id or not any(scope.pk == route.sales_range_id for scope in matching.get((route.deal_type_id, route.district_id), [])):
            continue
        if route.assigned_to_id:
            if (route.sales_range_id, route.assigned_to_id) not in memberships:
                continue
            if route.assigned_to_id not in permitted:
                permitted[route.assigned_to_id] = has_permission(route.assigned_to, 'inquiry.manage') and has_permission(route.assigned_to, 'inquiry.view')
            if not permitted[route.assigned_to_id]:
                continue
        result.add((route.preference_id, route.district_id))
    return result


def _setup_options(inquiry, actor):
    # Read each relation once; district count must not multiply database work.
    routes = list(inquiry.range_routes.select_related('assigned_to'))
    preferences = list(inquiry.preferences.prefetch_related('districts'))
    districts_by_preference = {pref.pk: [district.pk for district in pref.districts.all()] for pref in preferences}
    criteria = {(route.deal_type_id, route.district_id) for route in routes}
    criteria.update((pref.deal_type_id, district) for pref in preferences for district in (districts_by_preference[pref.pk] or [None]))
    matching = matching_ranges_by_criteria(criteria)
    assigned = {(route.preference_id, route.district_id) for route in routes if route.assigned_to_id}
    preserved = preserved_route_keys(inquiry, _routes=routes, _matching=matching) & assigned
    may_review = inquiry.lead_status == 'PENDING' and has_permission(actor, 'case.assign')
    company = user_is_general_manager(actor)
    managed = set(active_memberships().filter(user=actor, membership_role='MANAGER').values_list('sales_range_id', flat=True))
    if may_review:
        preserved -= {(route.preference_id, route.district_id) for route in routes
                      if route.criteria_active and (company or route.sales_range_id in managed)}
    pending = []
    for pref in preferences:
        districts = districts_by_preference[pref.pk]
        changed = [district for district in districts if (pref.pk, district) not in preserved]
        if changed or (not districts and (pref.pk, None) not in preserved):
            pending.append({'preference': pref.pk, 'deal_type': pref.deal_type_id, 'districts': changed})
    existing = {(route.preference_id, route.district_id): route for route in routes if route.criteria_active}
    if not company:
        own = set(active_memberships().filter(user=actor).values_list('sales_range_id', flat=True))
        scoped = []
        for preference in pending:
            districts = []
            for district in preference['districts'] or [None]:
                candidates = matching.get((preference['deal_type'], district), [])
                route = existing.get((preference['preference'], district))
                if any(scope.pk in own for scope in candidates) or (not candidates and (inquiry.created_by_id == actor.pk or route and route.sales_range_id in own)):
                    if district is not None:
                        districts.append(district)
                    else:
                        scoped.append({'preference': preference['preference'], 'deal_type': preference['deal_type'], 'districts': []})
                else:
                    preserved.add((preference['preference'], district))
            if districts:
                scoped.append({'preference': preference['preference'], 'deal_type': preference['deal_type'], 'districts': districts})
        pending = scoped
    permission = 'case.assign' if has_permission(actor, 'case.assign') else 'inquiry.manage'
    options = intake_options(actor, pending, permission=permission, _matching=matching) if pending else []
    for row in options:
        if may_review and not company and managed:
            row['ranges'] = [scope for scope in row['ranges'] if scope['id'] in managed]
        route = existing.get((row['preference'], row['district']))
        row['selected_range'] = route.sales_range_id if route and any(scope['id'] == route.sales_range_id for scope in row['ranges']) else None
    return options, preserved


@transaction.atomic
def saved_needs_routing(inquiry_id, actor, data):
    """Read/complete routing only AFTER needs have been saved. No needs mutation."""
    from apps.basics.identifiers import lock_identifier_graph
    from . import inquiry_workflow as workflow
    from ..models import WorkflowSettings
    from types import SimpleNamespace
    lock_identifier_graph()
    if not has_permission(actor,'case.assign'):
        require_permission(actor,'inquiry.manage')
    require_permission(actor,'inquiry.view')
    inquiry=workflow._lock_inquiry(inquiry_id)
    workflow._require_inquiry_owner(actor,inquiry)
    workflow._require_open_inquiry(inquiry)
    if "route_choices" in data:workflow.ensure_case_version(inquiry,data)
    if not inquiry.needs_confirmed_at:
        raise ValidationError({'preferences':'ابتدا نیاز و بودجه را ثبت کنید.'})
    options,preserved=_setup_options(inquiry,actor)
    if 'route_choices' not in data:
        return inquiry,options
    choices=expand_responsibility_choices(inquiry, data['route_choices'])
    if not isinstance(choices,list):
        raise ValidationError({'route_choices':'انتخاب‌های ارجاع معتبر نیست.'})
    indexed={}
    for item in choices:
        if not isinstance(item,dict):
            raise ValidationError({'route_choices':'انتخاب‌های ارجاع معتبر نیست.'})
        key=(_id(item.get('preference'),'preference'),_id(item['district'],'district') if item.get('district') is not None else None)
        if key in indexed:
            raise ValidationError({'route_choices':'انتخاب تکراری مجاز نیست.'})
        indexed[key]=item
    for row in options:
        key=(row['preference'],row['district']);choice=indexed.get(key,{})
        selected=choice.get('sales_range',row['selected_range'])
        if selected is None and len(row['ranges'])==1:selected=row['ranges'][0]['id']
        scope=next((scope for scope in row['ranges'] if scope['id']==selected),None)
        if scope is None:
            raise ValidationError({'sales_range':'برای هر محله یک رنج مجاز انتخاب کنید.'})
        if scope['mode'] in ('manager','company'):
            if not scope['agents']:
                raise ValidationError({'assigned_to':'کارشناس دارای اختیار در این رنج موجود نیست؛ تنظیمات رنج باید اصلاح شود.'})
            if choice.get('assigned_to') is None:
                raise ValidationError({'assigned_to':'کارشناس هر بخش را در مدیریت ارجاع‌ها تعیین کنید.'})
        elif scope['mode']!='self':
            raise PermissionDenied('تعیین مسئول این بخش در اختیار شما نیست.')
    # Editing an already assigned pending request never auto-accepts it merely
    # because the automatic-reception setting changed later.
    policy=SimpleNamespace(auto_accept_inquiries=False) if preserved else WorkflowSettings.load()
    apply_initial_responsibilities(inquiry,actor,choices,policy,routing_options=options,preserve_keys=preserved)
    if options:
        inquiry.version+=1
        inquiry.save(update_fields=['version','updated_at'])
    return inquiry,[]


def managed_needs_routing(inquiry, actor):
    """The saved-needs API also reads existing responsibilities, without writes.

    Coverage and eligible staff are loaded per request/range, never per district.
    Only visible route projections contribute to this response.
    """
    from .range_routing import visible_routes, subject_allows_routing
    from apps.crm.staff_names import staff_display_name
    require_permission(actor, 'inquiry.view')
    routes = list(visible_routes(actor).filter(inquiry=inquiry, criteria_active=True)
                  .select_related('responsibility', 'assigned_to__consultant_profile').order_by('pk'))
    matching = matching_ranges_by_criteria((row.deal_type_id, row.district_id) for row in routes)
    managed = set(active_memberships().filter(user=actor, membership_role='MANAGER')
                  .values_list('sales_range_id', flat=True))
    company = user_is_general_manager(actor)
    allowed = has_permission(actor, 'case.assign') and subject_allows_routing(inquiry)
    groups = {}
    for row in routes:
        groups.setdefault(row.responsibility_id or -row.pk, []).append(row)
    agents_by_range = {}
    result = []
    for group, covered in groups.items():
        first = covered[0]
        candidates = {scope.pk: scope for scope in matching.get((first.deal_type_id, first.district_id), [])}
        for member in covered[1:]:
            eligible = {scope.pk for scope in matching.get((member.deal_type_id, member.district_id), [])}
            candidates = {pk: scope for pk, scope in candidates.items() if pk in eligible}
        may_assign = allowed and (company or first.sales_range_id in managed)
        candidates = {pk: scope for pk, scope in candidates.items() if company or pk in managed}
        ranges = []
        for scope in candidates.values() if may_assign else []:
            if scope.pk not in agents_by_range:
                agents_by_range[scope.pk] = inquiry_referral_agent_options(scope.pk, actor)
            ranges.append({'id': scope.pk, 'name': scope.name, 'mode': 'company' if company else 'manager',
                           'agents': agents_by_range[scope.pk]})
        if first.sales_range_id and not any(scope['id'] == first.sales_range_id for scope in ranges):
            ranges.append({'id': first.sales_range_id, 'name': first.sales_range.name, 'mode': 'waiting',
                           'agents': [{'id': first.assigned_to_id, 'name': staff_display_name(first.assigned_to)}]
                           if first.assigned_to_id else []})
        for member in covered:
            result.append({'group': group, 'route_id': first.pk, 'version': first.version,
                'responsibility_version': first.responsibility.version if first.responsibility_id else None,
                'preference': member.preference_id, 'deal_type': member.deal_type_id,
                'deal_type_name': member.deal_type.display_name or member.deal_type.name,
                'district': member.district_id, 'district_name': str(member.district) if member.district_id else 'محله تعیین نشده',
                'selected_range': first.sales_range_id, 'assigned_to': first.assigned_to_id, 'ranges': ranges})
    return result


@transaction.atomic
def update_managed_needs_routing(inquiry_id, actor, data):
    """Commit all edited responsibilities atomically through the saved-needs API."""
    from apps.basics.identifiers import lock_identifier_graph
    from . import inquiry_workflow as workflow
    from .range_routing import visible_routes, decide_route
    require_permission(actor, 'inquiry.view')
    require_permission(actor, 'case.assign')
    lock_identifier_graph()
    inquiry = workflow._lock_inquiry(inquiry_id)
    workflow._require_open_inquiry(inquiry)
    decisions = data.get('decisions')
    if not isinstance(decisions, list) or not decisions or len(decisions) > 3600:
        raise ValidationError({'decisions': 'ارجاع معتبر را انتخاب کنید.'})
    from .supply_workflow import CaseVersionConflict
    seen = set()
    validated = []
    for item in decisions:
        if not isinstance(item, dict):
            raise ValidationError({'decisions': 'ارجاع معتبر را انتخاب کنید.'})
        route_id = _id(item.get('route_id'), 'route_id')
        route = visible_routes(actor).filter(pk=route_id, inquiry_id=inquiry.pk, criteria_active=True).select_related('responsibility').first()
        if route is None:
            raise PermissionDenied('ارجاع در محدوده مجاز این درخواست نیست.')
        identity = route.responsibility_id or -route.pk
        if identity in seen:
            raise ValidationError({'decisions': 'مسئولیت تکراری مجاز نیست.'})
        seen.add(identity)
        if _id(item.get('version'), 'version') != route.version:
            raise CaseVersionConflict()
        if route.responsibility_id and _id(item.get('responsibility_version'), 'responsibility_version') != route.responsibility.version:
            raise CaseVersionConflict()
        validated.append((route.pk, item))
    # All client tokens describe the same locked starting state. Accepting the
    # first section can reconcile every section and advance their tokens within
    # this transaction; those internal changes are not concurrent user edits.
    for route_id, item in validated:
        route = inquiry.range_routes.select_related('responsibility').get(pk=route_id)
        decide_route(route.pk, actor, version=route.version,
            responsibility_version=route.responsibility.version if route.responsibility_id else None,
            sales_range_id=_id(item['sales_range'], 'sales_range') if 'sales_range' in item else None,
            assigned_to_id=_id(item['assigned_to'], 'assigned_to') if 'assigned_to' in item else None)
    inquiry.refresh_from_db()
    return inquiry
