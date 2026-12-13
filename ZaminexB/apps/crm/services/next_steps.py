"""Read-only guidance, bounded by each resource's existing visibility rules."""
from apps.accounts.names import staff_display_name
from datetime import datetime
from django.utils import timezone
from django.db.models import Exists, OuterRef, Q, Subquery
from .. import models
from apps.accounts.permissions import has_permission, user_is_general_manager


def step(key, headline, *, body='', allowed=False, page=None, pk=None, owner='', due=None, state=None, query=None):
    return {'key': key, 'headline': headline, 'body': body, 'canAct': bool(allowed),
            'state': state or ('action' if allowed else 'waiting'), 'owner': owner or '',
            'dueAt': due.isoformat() if due else None,
            'target': {'page': page, 'id': pk, **({'query': query} if query else {})} if allowed and page and pk else None}


def choose_step(steps, now):
    def rank(item):
        due = datetime.fromisoformat(item['dueAt']) if item['dueAt'] else None
        actionable = item['canAct'] and item['state'] == 'action'
        return (0 if actionable and due and due < now else 1 if actionable else
                2 if item['state'] == 'waiting' else 3, due or now, item['key'], str(item.get('target')))
    return min(steps, key=rank)


def describe_deal(deal, *, can_manage, result_only, contract, can_contract, contract_known, now):
    owner = (staff_display_name(deal.assigned_to) or '')
    args = {'owner': owner, 'page': 'crm-deals', 'pk': deal.pk}
    if deal.stage == 'FINALIZED':
        return step('completed', 'معامله با موفقیت تکمیل شده است', state='done')
    if deal.stage == 'LOST':
        return step('lost', 'مذاکره بدون توافق پایان یافته است', state='done')
    if deal.inquiry.status != 'ACTIVE' or deal.closed_at:
        return step('closed', 'این پرونده بسته شده است', state='done')
    if not result_only and (deal.stage in ('AGREED', 'CONTRACT') or contract):
        if not contract_known:
            return step('unknown', 'اطلاعات قرارداد برای این حساب در دسترس نیست', state='unknown')
        if contract:
            if contract.status == 'FINALIZED':
                return step('completed', 'قرارداد قطعی شده است', state='done')
            signing = contract.status == 'SIGNING'
            return step('contract_signing' if signing else 'contract_draft',
                        ('امضاها و شرایط قطعی‌سازی را بررسی کنید' if signing else 'پیش‌نویس قرارداد را تکمیل کنید')
                        if can_contract else 'منتظر تکمیل قرارداد توسط مسئول مجاز',
                        allowed=can_contract, page='crm-contracts', pk=contract.pk, owner='مسئول مجاز قرارداد',
                        body='ادامه از قرارداد مرتبط؛ قطعی‌سازی تابع تکمیل شرایط قرارداد است.')
        return step('create_contract', 'قرارداد را تنظیم کنید' if can_contract else 'منتظر تنظیم قرارداد توسط مسئول مجاز',
                    allowed=can_contract, page='crm-contracts', pk=deal.pk, query='deal', owner='مسئول مجاز قرارداد',
                    body='آماده‌سازی قرارداد همین مذاکره؛ ساخت قرارداد نیازمند اقدام صریح شماست.')
    if not can_manage:
        return step('await_owner', 'منتظر اقدام مسئول مجاز مذاکره', owner=owner)
    if deal.stage == 'AGREED' and result_only:
        return step('deal_result', 'نتیجه قرار را ثبت کنید', allowed=True, **args)
    if not deal.meeting_at:
        return step('schedule_meeting', 'زمان جلسه مذاکره را مشخص کنید', allowed=True, **args,
                    body='اگر نتیجه آماده است، ثبت آن بدون تعیین جلسه نیز از اقدامات مذاکره در دسترس است.')
    if not deal.meeting_ends_at or deal.meeting_ends_at <= deal.meeting_at:
        return step('unknown', 'زمان پایان جلسه مشخص نیست؛ اطلاعات جلسه را بررسی کنید',
                    allowed=True, state='unknown', **args)
    if deal.meeting_at > now:
        return step('meeting_scheduled', 'جلسه مذاکره برنامه‌ریزی شده است', due=deal.meeting_at, state='waiting', **args)
    if deal.meeting_ends_at > now:
        return step('meeting_in_progress', 'جلسه مذاکره در حال برگزاری است', due=deal.meeting_ends_at, state='waiting', **args)
    return step('deal_result', 'نتیجه قرار را ثبت کنید' if result_only else 'نتیجه مذاکره را ثبت کنید',
                allowed=True, due=deal.meeting_ends_at, **args)


def visible(view, user, permission):
    from .dashboard_actions import _queryset
    return _queryset(view, user) if permission is None or has_permission(user, permission) else view.queryset.none()


def deal_next_step(deal, user, now=None):
    from ..views import ContractViewSet
    from .inquiry_workflow import can_manage_introduction_route
    from .contract_configuration import deal_result_only
    from .access import scoped_deal_queryset
    from . import can_manage_sales_range
    manage = has_permission(user, 'deal.manage') and (
        can_manage_introduction_route(user, deal.introduction) or user.pk in
        (deal.introduction.buyer_consultant_id, deal.introduction.seller_consultant_id))
    known = has_permission(user, 'contract.view')
    contract = visible(ContractViewSet, user, 'contract.view').filter(deal=deal).exclude(status='CANCELLED').order_by('-pk').first() if known else None
    can_contract = known and has_permission(user, 'contract.manage') and (
        scoped_deal_queryset(user).filter(pk=deal.pk).exists() or can_manage_sales_range(user, deal.inquiry.sales_range_id))
    return describe_deal(deal, can_manage=manage, result_only=deal_result_only(deal),
                         contract=contract, can_contract=can_contract, contract_known=known, now=now or timezone.now())


def restricted_step(resource):
    """A known restricted stage is waiting work, not corrupt/missing data."""
    labels = {'deal': 'مذاکره یا قرارداد', 'viewing': 'بازدید',
              'followup': 'پیگیری نظر متقاضی', 'introduction': 'معرفی فایل'}
    label = labels[resource]
    return step(f'await_{resource}', f'منتظر ادامه {label} توسط مسئول مجاز',
        body=f'دسترسی این حساب به اطلاعات {label} کافی نیست؛ ادامه این مرحله با مسئول دارای دسترسی است.')


def inquiry_next_step(inquiry, user):
    from ..views import IntroductionViewSet, ViewingViewSet, DealViewSet
    from .inquiry_workflow import can_manage_inquiry, inquiry_action_blocked_reasons, inquiry_stage
    from .introduction_availability import introduction_state
    now = timezone.now()
    own = can_manage_inquiry(user, inquiry)
    from .range_routing import inquiry_read_routes, eligible_assigned_routes
    routed = inquiry.range_routes.exists()
    owners = eligible_assigned_routes(inquiry_read_routes(inquiry, user)).select_related('assigned_to__consultant_profile')
    owner = '، '.join(dict.fromkeys(staff_display_name(route.assigned_to) or '' for route in owners))
    base = {'page': 'crm-inquiry-register', 'pk': inquiry.pk, 'owner': owner, 'due': inquiry.due_at}
    if inquiry.status == 'COMPLETED':
        return step('completed', 'پرونده با موفقیت تکمیل شده است', state='done')
    if inquiry.status != 'ACTIVE':
        return step('closed', 'این درخواست بسته شده است', state='done')
    from .range_routing import inquiry_routing_ready
    stage = inquiry_stage(inquiry, user=user)
    if stage == 'routing':
        return step('routing', 'تعیین رنج و کارشناس نیازها را کامل کنید', body='درخواست را باز کنید و مراحل انتخاب رنج و ارجاع نیازها را تکمیل کنید.', allowed=False, **base)
    read_routes = inquiry_read_routes(inquiry, user)
    ready = inquiry_routing_ready(inquiry, user=user)
    # Historical viewing participants can read/act on their own work without
    # inheriting ownership of a saved need. Its global prerequisite still applies.
    if not read_routes.exists():
        ready = inquiry_routing_ready(inquiry)
    if routed and not ready:
        return step('assign', 'منتظر تأیید و پذیرش مدیر رنج', allowed=False, **base)
    if not routed:
        return step('routing', 'تعیین رنج و کارشناس نیازها را کامل کنید', allowed=False, **base)
    if not inquiry.needs_confirmed_at:
        allowed = own and has_permission(user, 'inquiry.manage')
        return step('needs', 'نیاز و بودجه را تکمیل کنید' if allowed else 'منتظر تکمیل نیاز توسط مسئول درخواست', allowed=allowed, **base)
    # Parent visibility through one need must not turn a sibling's progress
    # into this expert's next action. Historical participants keep read scope.
    from .range_routing import visible_inquiry_preferences, eligible_assigned_routes
    visible_intros = visible(IntroductionViewSet, user, 'introduction.view').filter(inquiry=inquiry)
    relevant_intros = models.Introduction.objects.filter(inquiry=inquiry)
    if not user_is_general_manager(user):
        relevant_intros = relevant_intros.filter(
            Q(preference_id_snapshot__in=visible_inquiry_preferences(user).values('pk')) |
            Q(pk__in=visible_intros.values('pk')))
    active_intros = relevant_intros.filter(status='OPEN').exclude(customer_interest='NOT_INTERESTED')
    active_deals = models.Deal.objects.filter(inquiry=inquiry,
        introduction_id__in=relevant_intros.values('pk')).exclude(stage__in=['LOST', 'FINALIZED'])
    if not active_intros.exists() and not active_deals.exists():
        allowed = inquiry_action_blocked_reasons(user, inquiry)['can_create_introduction'] is None
        return step('matching', 'فایل‌های پیشنهادی را بررسی کنید' if allowed else 'منتظر معرفی فایل توسط مسئول مجاز', allowed=allowed, **base)
    deals = list(visible(DealViewSet, user, 'deal.view').filter(pk__in=active_deals.values('pk')).exclude(stage__in=['LOST', 'FINALIZED']).select_related('introduction', 'assigned_to', 'deal_type_version', 'property_file__deal_type_version'))
    candidates = []
    if active_deals.exclude(pk__in=[deal.pk for deal in deals]).exists():
        candidates.append(restricted_step('deal'))
    for deal in deals:
        candidate = deal_next_step(deal, user, now)
        candidate['body'] = f'فایل «{deal.property_file.title}»؛ ' + candidate['body']
        candidates.append(candidate)
    active_intro_ids = {deal.introduction_id for deal in deals}
    from apps.followups.views import FollowUpViewSet
    latest_viewing = models.Viewing.objects.filter(introduction_id=OuterRef('pk')).exclude(result='CANCELLED').order_by('-pk')
    from apps.followups.models import FollowUp
    latest_followup = FollowUp.objects.filter(introduction_id=OuterRef('pk'), status='scheduled', is_archived=False, completed_at__isnull=True).order_by('scheduled_at', 'pk')
    from apps.accounts.scope_memberships import active_memberships
    routes = eligible_assigned_routes(models.RangeRoute.objects.filter(
        inquiry_id=OuterRef('inquiry_id'), preference_id=OuterRef('preference_id_snapshot'),
        deal_type_id=OuterRef('property_file__deal_type_id'),
        district_id=OuterRef('property_file__property__district_id')))
    if not user_is_general_manager(user):
        managed = active_memberships().filter(user=user, membership_role='MANAGER').values('sales_range_id')
        routes = routes.filter(Q(assigned_to=user) | Q(sales_range_id__in=managed))
    intros = list(visible_intros.filter(pk__in=active_intros.values('pk'))
        .select_related('property_file__property', 'buyer_consultant__consultant_profile')
        .annotate(_can_manage_route=Exists(routes))
        .annotate(_latest_viewing_id=Subquery(latest_viewing.values('pk')[:1]),
                  _latest_followup_id=Subquery(latest_followup.values('pk')[:1])).order_by('pk'))
    viewings = {}
    for viewing in visible(ViewingViewSet, user, 'viewing.view').filter(introduction__inquiry=inquiry).exclude(result='CANCELLED').select_related('assigned_to__consultant_profile').order_by('pk'):
        viewings[viewing.introduction_id] = viewing
    followups = {}
    for followup in visible(FollowUpViewSet, user, None).filter(introduction__inquiry=inquiry, status='scheduled', is_archived=False, completed_at__isnull=True).select_related('consultant__consultant_profile').order_by('-scheduled_at', '-pk'):
        followups[followup.introduction_id] = followup
    reasons = inquiry_action_blocked_reasons(user, inquiry)
    can_feedback = has_permission(user, 'introduction.manage')
    can_viewing = has_permission(user, 'viewing.manage')
    can_followup = has_permission(user, 'followup.manage')
    for intro in intros:
        if intro.pk in active_intro_ids:
            continue
        availability = introduction_state(intro)
        if availability in ('NEGOTIATION', 'CONTRACT'):
            candidates.append(restricted_step('deal'))
            continue
        if availability != 'AVAILABLE':
            continue
        viewing = viewings.get(intro.pk)
        if intro._latest_viewing_id and (not viewing or viewing.pk != intro._latest_viewing_id):
            candidates.append(restricted_step('viewing'))
            continue
        participant = intro._can_manage_route and intro.preference_id == intro.preference_id_snapshot
        args = {'page': 'crm-introductions', 'pk': intro.pk, 'query': 'introduction', 'owner': (staff_display_name(intro.buyer_consultant) or '')}
        body = f'فایل «{intro.property_file.title}»؛ ادامه از بخش همین فایل.'
        if viewing:
            args.update(page='crm-viewings', pk=viewing.pk, query=None, owner=(staff_display_name(viewing.assigned_to) or ''))
            if not viewing.completed_at:
                allowed = (participant or viewing.assigned_to_id == user.pk) and can_viewing
                past = viewing.scheduled_at <= now
                candidates.append(step('viewing_result' if past else 'viewing_scheduled',
                    ('نتیجه بازدید را ثبت کنید' if allowed else 'منتظر ثبت نتیجه بازدید توسط مسئول مجاز') if past else 'بازدید برنامه‌ریزی شده است',
                    body=body, allowed=allowed and past, due=viewing.scheduled_at, state=None if past else 'waiting', **args))
                continue
            if viewing.result == 'INTERESTED':
                allowed = participant and reasons['can_create_deal'] is None
                candidates.append(step('start_deal', 'مذاکره این فایل را شروع کنید' if allowed else 'منتظر اقدام مسئول مجاز مذاکره', body=body, allowed=allowed, **args))
                continue
            if viewing.result == 'NOT_INTERESTED':
                continue
        args.update(page='crm-introductions', pk=intro.pk, query='introduction', owner=(staff_display_name(intro.buyer_consultant) or ''))
        if intro.customer_interest == 'UNKNOWN':
            followup = followups.get(intro.pk)
            if intro._latest_followup_id and (not followup or followup.pk != intro._latest_followup_id):
                candidates.append(restricted_step('followup'))
                continue
            if followup:
                allowed = can_followup and (followup.consultant_id == user.pk or participant)
                past = followup.scheduled_at <= now
                candidates.append(step('followup', 'نتیجه پیگیری نظر متقاضی را ثبت کنید' if past and allowed else 'پیگیری نظر متقاضی برنامه‌ریزی شده است',
                    body=body, due=followup.scheduled_at, state='action' if past and allowed else 'waiting', allowed=allowed,
                    page='follow-ups', pk=followup.pk, query='followup', owner=(staff_display_name(followup.consultant) or '')))
            else:
                allowed = participant and can_feedback
                candidates.append(step('feedback', 'نظر متقاضی را ثبت کنید' if allowed else 'منتظر دریافت نظر متقاضی توسط مسئول مجاز', body=body, allowed=allowed, **args))
        else:
            allowed = participant and (reasons['can_schedule_viewing'] is None or reasons['can_create_deal'] is None)
            candidates.append(step('choose_next', 'قدم بعد این معرفی را انتخاب کنید' if allowed else 'منتظر اقدام مسئول مجاز معرفی', body=body+' بازدید یا مذاکره مستقیم، مطابق اقدام‌های مجاز همین فایل.', allowed=allowed, **args))
    if candidates:
        return choose_step(candidates, now)
    if active_intros.exclude(pk__in=[intro.pk for intro in intros]).exists():
        return restricted_step('introduction')
    allowed = reasons['can_create_introduction'] is None
    return step('matching', 'فایل‌های پیشنهادی را بررسی کنید' if allowed else 'منتظر معرفی فایل توسط مسئول مجاز', allowed=allowed, **base)


def missing_required_supply_price(listing):
    """Use required financial fields of this listing's published schema; zero is set."""
    from decimal import Decimal, InvalidOperation
    from apps.basics.terms import scope_terms_schema
    version = listing.deal_type_version
    if not version:
        return False
    schema = version.terms_schema or {}
    mapping = schema.get('financial_mapping') or {}
    required = {field['key'] for field in scope_terms_schema(schema, 'listing').get('fields', [])
                if field.get('required') and field['key'] in mapping.values()}
    for key in required:
        value = (listing.terms or {}).get(key)
        if value in (None, ''):
            scalar = next((name for name, source in mapping.items() if source == key), None)
            value = getattr(listing, scalar, None) if scalar else None
        try:
            amount = Decimal(str(value))
            if isinstance(value, bool) or not amount.is_finite() or amount < 0:
                return True
        except (InvalidOperation, ValueError, TypeError):
            return True
    return False


def pending_case_supply_step(case, user):
    from apps.listings.models import PropertyFile
    from .supply_access import can_operate_supply, can_create_supply, supply_scope_queryset
    from .appraisal_supply import appraisal_supply_options
    if not case.resulting_property_id or not all(has_permission(user, code) for code in ('case.view', 'listing.view')):
        return None
    listings = supply_scope_queryset(user).filter(property_id=case.resulting_property_id).exclude(status='ARCHIVED').select_related('deal_type_version', 'property')
    for listing in listings:
        if can_operate_supply(user, listing) and missing_required_supply_price(listing):
            return step('price_supply', 'در انتظار ثبت قیمت', allowed=True,
                        body='قیمت و شرایط فایل عرضه را تکمیل کنید.')
    # Unranged historical appraisal assignments do not create a supply obligation.
    if PropertyFile.objects.filter(property_id=case.resulting_property_id).exclude(status='ARCHIVED').exists():
        return None
    own_registration = case.assigned_to_id == user.pk and bool(case.sales_range_id or case.created_by_id == user.pk)
    managed_creation = False
    if can_create_supply(user, case.resulting_property):
        from .case_supply_referrals import referral_options
        managed_creation = bool(referral_options(user, case).get('available'))
    if managed_creation or (own_registration and appraisal_supply_options(case, user)):
        return step('create_supply', 'در انتظار ساخت فایل عرضه', allowed=True,
                    body='نوع معامله را انتخاب و فایل عرضه را ایجاد کنید.')
    return None


def supply_next_step(case, user, capabilities):
    from .supply_workflow import property_case_stage, can_manage_case
    stage = property_case_stage(case)
    args = {'page': 'crm-property-register', 'pk': case.pk, 'owner': (staff_display_name(case.assigned_to) or ''), 'due': case.due_at}
    if case.status == 'COMPLETED':
        pending = pending_case_supply_step(case, user)
        if pending:
            return pending
        return step('completed', 'کارشناسی تکمیل و پرونده پایان یافته است', state='done', body='ادامه عرضه از جزئیات ملک انجام می‌شود.')
    if case.status != 'ACTIVE':
        return step('closed', 'این پرونده بسته شده است', state='done')
    if stage in ('reception', 'assignment'):
        allowed = can_manage_case(case, user, 'case.accept_lead' if stage == 'reception' else 'case.assign')
        args['owner'] = 'مدیر رنج'
        return step('assign', 'پرونده را بررسی و ارجاع دهید' if allowed else 'منتظر بررسی و ارجاع مدیر رنج', allowed=allowed, **args)
    if stage == 'review':
        allowed = bool(capabilities.get('can_finalize'))
        return step('complete_legacy_appraisal', 'تکمیل تأیید خودکار پرونده قبلی' if allowed else 'منتظر تکمیل کارشناسی توسط مسئول مجاز', allowed=allowed, **args)
    allowed = bool(capabilities.get('can_finalize'))
    return step('appraisal', 'کارشناسی و موارد اصلاحی را تکمیل کنید' if allowed else 'منتظر تکمیل کارشناسی توسط مسئول مجاز', allowed=allowed, **args)
