"""Notifications for actual independent routing transitions, inside their transaction."""
from django.db.models import Q
from apps.accounts.models import User
from apps.accounts.permissions import has_permission
from apps.accounts.scope_memberships import active_memberships
from apps.notifications.services import notify_users
from apps.notifications.presentation import route_notification_title


def notify_route_change(route, before, actor=None):
    if route.inquiry_id and getattr(route, 'responsibility_id', None):
        return
    state = route.state
    if state == 'ASSIGNED':
        if before.get('state') == state and before.get('assigned_to_id') == route.assigned_to_id:
            return
        kind = 'reassigned' if before.get('assigned_to_id') else 'assigned'
    elif state == 'AWAITING_AGENT':
        if before.get('state') == state and before.get('sales_range_id') == route.sales_range_id:
            return
        kind = 'range_selected'
    else:
        kind = {'NO_MATCH': 'no_match', 'AWAITING_RANGE': 'choose_range', 'REVIEW': 'review'}.get(state)
        if not kind or (before.get('state') == state and before.get('criteria_active') == route.criteria_active):
            return
    read_permission = 'inquiry.view' if route.inquiry_id else 'listing.view'
    company = User.objects.filter(is_active=True).filter(Q(is_superuser=True) | Q(groups__name__in=['SYSTEM_MANAGER', 'GENERAL_MANAGER', 'INTERNAL_MANAGER'])).distinct()
    managers = User.objects.filter(is_active=True, pk__in=active_memberships().filter(sales_range_id=route.sales_range_id, membership_role='MANAGER').values('user_id'))
    if kind in ('assigned', 'reassigned'):
        recipients = [route.assigned_to] if route.assigned_to_id else []
    elif kind == 'range_selected':
        recipients = managers
    elif kind == 'review':
        recipients = list(company) + list(managers)
    else:
        recipients = company
    pending_reception = bool(route.inquiry_id and route.inquiry.lead_status != 'ACCEPTED' and state == 'ASSIGNED')
    if pending_reception:
        recipients = managers
    recipients = [user for user in recipients if user.is_active and has_permission(user, read_permission) and (kind in ('assigned', 'reassigned') and not pending_reception or has_permission(user, 'property_file.assign' if route.listing_id else 'case.assign'))]
    if route.listing_id:
        from .supply_access import supply_in_scope
        recipients = [user for user in recipients if supply_in_scope(user, route.listing)]
    subject = route.inquiry or route.listing
    metadata = {'range_route_id': route.pk, 'subject_type': 'INQUIRY' if route.inquiry_id else 'PROPERTY_FILE', 'subject_id': subject.pk}
    if route.listing_id:
        metadata['property_file_id'] = route.listing_id
    district = str(route.district) if route.district_id else 'محله تعیین نشده'
    title = 'درخواست متقاضی در انتظار پذیرش' if pending_reception else route_notification_title(kind, metadata['subject_type'])
    context = f'{getattr(subject, "code", subject.pk)} · {route.deal_type} · {district}'
    if route.listing_id:
        context = f'فایل عرضه «{subject.title}» · {context}'
    else:
        context = f'درخواست متقاضی · {context}'
    if pending_reception:
        action = 'درخواست را بررسی و درباره پذیرش آن تصمیم بگیرید.'
    elif kind in ('assigned', 'reassigned'):
        action = ('مسئول رسیدگی به این فایل عرضه شما هستید. برای تکمیل قیمت و شرایط و ادامه ثبت عرضه، فایل را باز کنید.'
                  if route.listing_id and subject.status == 'DRAFT' else
                  'مسئول پیگیری این فایل عرضه شما هستید.' if route.listing_id else
                  'مسئول رسیدگی به این درخواست شما هستید؛ ملک مناسب پیدا و به متقاضی معرفی کنید.')
    else:
        action = {'no_match':'پوشش رنج‌های این موضوع را بررسی کنید.',
                  'choose_range':'از میان رنج‌های منطبق، رنج مسئول را انتخاب کنید.',
                  'range_selected':'کارشناس مسئول رسیدگی به این موضوع را انتخاب کنید.',
                  'review':'رنج و مسئول فعلی را بررسی و ارجاع را تعیین تکلیف کنید.'}[kind]
    notify_users(recipients, notification_type='task_assigned', title=title, message=f'{context}\n{action}', metadata=metadata, actor=actor, event_kind=f'range_route_{kind}', event_key_prefix=f'range-route:{route.pk}:v{route.version}:{kind}')

    if route.inquiry_id and kind in ('assigned', 'reassigned') and not pending_reception:
        from .sms_notifications import queue_inquiry_route_assignment
        queue_inquiry_route_assignment(route)


def notify_responsibility_change(responsibility, before, actor=None):
    """Publish one transition for a need/range, independently of district count."""
    if not responsibility.active or not responsibility.preference_id:
        return
    state = responsibility.state
    if before.get('state') == state and before.get('assigned_to_id') == responsibility.assigned_to_id:
        return
    if state == 'ASSIGNED':
        kind = 'reassigned' if before.get('assigned_to_id') else 'assigned'
    else:
        kind = {'AWAITING_AGENT': 'range_selected', 'REVIEW': 'review',
                'NO_MATCH': 'no_match', 'AWAITING_RANGE': 'choose_range'}.get(state)
        if not kind:
            return
    inquiry = responsibility.preference.inquiry
    from .inquiry_responsibilities import need_label
    pending = inquiry.lead_status != 'ACCEPTED'
    if kind in ('assigned', 'reassigned') and not pending:
        recipients = [responsibility.assigned_to] if responsibility.assigned_to_id else []
        permissions = ('inquiry.view', 'inquiry.manage')
    else:
        ids = active_memberships().filter(sales_range_id=responsibility.sales_range_id,
                                          membership_role='MANAGER').values('user_id')
        recipients = User.objects.filter(is_active=True, pk__in=ids)
        permissions = ('inquiry.view', 'case.assign')
    recipients = [user for user in recipients if user.is_active
                  and all(has_permission(user, permission) for permission in permissions)]
    action = ('درخواست را بررسی و درباره پذیرش آن تصمیم بگیرید.' if pending else
              'برای این نیاز، ملک مناسب پیدا و به متقاضی معرفی کنید.' if kind in ('assigned', 'reassigned') else
              'رنج و مسئول رسیدگی به این نیاز را مشخص کنید.')
    notify_users(recipients, notification_type='task_assigned',
                 title='درخواست متقاضی در انتظار پذیرش' if pending else route_notification_title(kind, 'INQUIRY'),
                 message=f'درخواست متقاضی {inquiry.code} · {need_label(responsibility.preference)} · {responsibility.sales_range}\n{action}',
                 metadata={'inquiry_responsibility_id': responsibility.pk,
                           'responsibility_version': responsibility.version,
                           'preference_id': responsibility.preference_id,
                           'subject_type': 'INQUIRY', 'subject_id': inquiry.pk},
                 actor=actor, event_kind=f'range_route_{kind}',
                 event_key_prefix=f'responsibility:{responsibility.pk}:v{responsibility.version}:{kind}')
    if kind in ('assigned', 'reassigned') and not pending:
        from .sms_notifications import queue_inquiry_responsibility_assignment
        queue_inquiry_responsibility_assignment(responsibility)


def notify_unresolved_needs(inquiry, actor=None):
    """One actionable alert per saved need, never one alert per district."""
    import hashlib
    import json
    from apps.accounts.permissions import user_is_general_manager
    from .range_routing import matching_ranges
    from . import can_view_inquiry
    if inquiry.status != 'ACTIVE':
        return
    grouped = {}
    routes = inquiry.range_routes.filter(criteria_active=True,
        state__in=('NO_MATCH', 'AWAITING_RANGE'), preference__isnull=False).select_related('preference__deal_type')
    for route in routes.order_by('pk'):
        grouped.setdefault(route.preference_id, []).append(route)
    for preference_id, covered in grouped.items():
        candidate_ids = set()
        fingerprint = []
        for route in covered:
            candidates = sorted(matching_ranges(deal_type_id=route.deal_type_id,
                district_id=route.district_id).values_list('pk', flat=True))
            candidate_ids.update(candidates)
            fingerprint.append((route.pk, route.version, route.state, candidates))
        digest = hashlib.sha256(json.dumps(fingerprint, separators=(',', ':')).encode()).hexdigest()[:32]
        manager_ids = active_memberships().filter(sales_range_id__in=candidate_ids,
            membership_role='MANAGER').values('user_id')
        company = Q(is_superuser=True) | Q(groups__name__in=['SYSTEM_MANAGER','GENERAL_MANAGER','INTERNAL_MANAGER'])
        users = User.objects.filter(is_active=True).filter(company | Q(pk__in=manager_ids)).distinct()
        managers = set(active_memberships().filter(sales_range_id__in=candidate_ids,
            membership_role='MANAGER').values_list('user_id', flat=True))
        recipients = [user for user in users if has_permission(user,'inquiry.view')
            and has_permission(user,'case.assign') and (user_is_general_manager(user) or user.pk in managers)
            and can_view_inquiry(user, inquiry)]
        kind = 'choose_range' if any(route.state == 'AWAITING_RANGE' for route in covered) else 'no_match'
        notify_users(recipients, notification_type='task_assigned',
            title='انتخاب رنج نیاز' if kind == 'choose_range' else 'نیاز بدون رنج منطبق',
            message=f'{inquiry.code} · {covered[0].preference.deal_type} · {len(covered)} محله نیازمند بررسی',
            metadata={'subject_type':'INQUIRY', 'subject_id':inquiry.pk,
                      'preference_id':preference_id, 'unresolved_need':True},
            actor=actor, event_kind=f'range_route_{kind}',
            event_key_prefix=f'unresolved-need:{preference_id}:{digest}')
