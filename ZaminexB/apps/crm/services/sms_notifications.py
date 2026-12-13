"""Durable queue: CRM requests never perform SMS network calls."""
from apps.accounts.names import staff_display_name
from contextlib import contextmanager
import json
import re
from datetime import timedelta
from urllib.parse import urlsplit
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from apps.accounts.models import SmsProviderSettings, StaffProfile
from apps.accounts.notification_sms import SmsSendError, SmsResultUnknown, send_notification
from apps.common.crypto import encrypt_secret, decrypt_secret
from .. import models
from ..phones import normalize_phone
LEGACY_MESSAGES = {'assignment': 'کارشناس درخواست شما با کد {CODE} تعیین گردید.\nکارشناس: {EXPERT}\nتماس: {PHONE}', 'expert': 'درخواست با کد {CODE} به شما ارجاع شد.\nمشاهده و پیگیری:\n{URL}', 'share': 'فایل\u200cهای پیشنهادی برای درخواست {CODE}:\n{URL}\nاعتبار لینک: ۵ روز از زمان ساخت.'}
MESSAGES = {
    'assignment': LEGACY_MESSAGES['assignment'],
    'expert': 'درخواست {TYPE} با کد {CODE} به شما ارجاع شد.',
    'reception': 'سرنخ {TYPE} با کد {CODE} در انتظار پذیرش شماست. کارتابل پذیرش را بررسی کنید.',
    'share': 'فایل‌های پیشنهادی برای درخواست {CODE} آماده شد.',
    'listing': 'فایل عرضه {TITLE} شما برای معرفی ثبت گردید.',
    'negotiation': 'مدیر کل محترم، زمان مذاکره پرونده {CODE} برای تاریخ {DATE} ساعت {TIME} تعیین شد.',
}
RECEPTION_TYPES = {'inquiry': 'متقاضی', 'property': 'ثبت ملک'}
EXPERT_TYPES = {'inquiry': 'متقاضی جدید', 'property': 'ثبت ملک جدید'}
ERRORS = {'invalid_share_url': 'کد لینک معرفی قابل استخراج نیست؛ یک لینک تازه بسازید.', 'invalid_mobile': 'شماره موبایل معتبر ثبت نشده است.', 'disabled': 'اطلاع\u200cرسانی پیامکی غیرفعال است.', 'advisor_phone_missing': 'شماره تماس کارشناس ثبت نشده است.', 'public_url_missing': 'نشانی سایت در تنظیمات پیامک کامل نیست.', 'templates_or_provider_not_configured': 'قالب یا سرویس پیامک تنظیم نشده است.', 'provider_rejected': 'سرویس پیامک ارسال را نپذیرفت.', 'provider_result_unknown': 'پاسخ قطعی دریافت نشد؛ پیش از ارسال مجدد، پنل سرویس بررسی شود.', 'stale_event': 'ارجاع تغییر کرده یا لینک منقضی/غیرفعال شده است.', 'template_value_too_long': 'طول یکی از متغیرها از محدودیت قالب سرویس بیشتر است.', 'unexpected_error': 'پردازش پیامک ناموفق بود؛ بررسی پردازشگر لازم است.'}

def mobile(value):
    value = normalize_phone(value)
    if len(value) == 10 and value.startswith('9'):
        value = '0' + value
    return value if re.fullmatch('09[0-9]{9}', value) else ''

def contact_mobile(contact):
    for phone in contact.phones.order_by('-is_primary', 'pk'):
        number = mobile(phone.phone)
        if number:
            return number
    return ''

def public_url(base, path):
    parsed = urlsplit(base)
    if parsed.scheme not in {'http', 'https'} or not parsed.netloc or parsed.username or parsed.password or parsed.query or parsed.fragment or (parsed.path not in ('', '/')):
        raise ValueError('public_url_missing')
    return base.rstrip('/') + path

def payload(row):
    return json.loads(decrypt_secret(row.payload_encrypted))

def message(row):
    values = payload(row)
    if row.kind == 'expert' and 'TYPE' in values:
        return MESSAGES['expert'].format(**values)
    templates = LEGACY_MESSAGES if 'URL' in values else MESSAGES
    if row.kind == 'expert' and 'URL' not in values:
        return 'درخواست با کد {CODE} به شما ارجاع شد.'.format(**values)
    return templates[row.kind].format(**values)

def _queue(kind, subject_type, subject, recipient, values, event_key, assignee=None, error='', *, range_snapshot=None):
    config = SmsProviderSettings.get_solo()
    error = error or ('invalid_mobile' if not recipient else '')
    from apps.notifications.policy import enabled
    if not config.notification_enabled or not enabled(f'sms.{kind}'):
        error = 'disabled'
    range_id = None
    if subject_type in {'inquiry', 'property'}:
        range_id = subject.sales_range_id
    elif subject_type == 'deal':
        range_id = subject.inquiry.sales_range_id
    elif subject_type == 'share':
        range_id = subject.inquiry.sales_range_id
    elif subject_type == 'listing':
        range_id = models.PropertyRegistrationRequest.objects.filter(resulting_property_id=subject.property_id).values_list('sales_range_id', flat=True).first()
    if range_snapshot is not None:
        range_id = range_snapshot
    models.SmsNotification.objects.get_or_create(event_key=event_key, defaults={'sales_range_id_snapshot': range_id, 'kind': kind, 'subject_type': subject_type, 'subject_id': subject.pk, 'subject_version': getattr(subject, 'version', 1), 'assignee_id_snapshot': assignee, 'recipient': recipient, 'payload_encrypted': encrypt_secret(json.dumps(values, ensure_ascii=False)), 'status': 'skipped' if error else 'pending', 'error_code': error, 'completed_at': timezone.now() if error else None})

def queue_assignment(subject, *, notify_expert=True):
    if not isinstance(subject, (models.Inquiry, models.PropertyRegistrationRequest)):
        return
    kind = 'inquiry' if isinstance(subject, models.Inquiry) else 'property'
    profile = StaffProfile.objects.filter(user_id=subject.assigned_to_id).first()
    if subject.assigned_to is not None:
        subject.assigned_to._state.fields_cache['consultant_profile'] = profile
    phone = mobile(profile.mobile if profile else '')
    name = (staff_display_name(subject.assigned_to) or '').strip()
    name = ' '.join(name.split()[:8])[:100]
    key = f'assignment:{kind}:{subject.pk}:v{subject.version}'
    _queue('assignment', kind, subject, contact_mobile(subject.contact), {'CODE': subject.code, 'EXPERT': name, 'PHONE': phone}, key + ':customer', subject.assigned_to_id, error='' if phone else 'advisor_phone_missing')
    expert_values = {'TYPE': EXPERT_TYPES[kind], 'CODE': subject.code}
    if notify_expert:
        _queue('expert', kind, subject, phone, expert_values, key + ':expert', subject.assigned_to_id)

def queue_inquiry_route_assignment(route):
    """Independent inquiry routes have their own assignee, scope and event key."""
    if getattr(route, 'responsibility_id', None):
        return
    if (not route.inquiry_id or route.state != 'ASSIGNED' or not route.criteria_active
            or not route.assigned_to_id or route.inquiry.status != 'ACTIVE'
            or route.inquiry.lead_status != 'ACCEPTED'):
        return
    profile = StaffProfile.objects.filter(user_id=route.assigned_to_id, is_active=True).first()
    phone = mobile(profile.mobile if profile else '')
    _queue('expert', 'inquiry', route.inquiry, phone,
           {'TYPE': EXPERT_TYPES['inquiry'], 'CODE': route.inquiry.code,
            'ROUTE_ID': route.pk, 'ROUTE_VERSION': route.version},
           f'route-assignment:{route.pk}:v{route.version}:expert', route.assigned_to_id,
           range_snapshot=route.sales_range_id)


def _inquiry_route_is_current(row, values):
    from .range_routing import inquiry_referral_candidates, matching_ranges
    route = models.RangeRoute.objects.filter(
        pk=values['ROUTE_ID'], version=values.get('ROUTE_VERSION'),
        inquiry_id=row.subject_id, inquiry__status='ACTIVE', inquiry__lead_status='ACCEPTED',
        state='ASSIGNED', criteria_active=True, assigned_to_id=row.assignee_id_snapshot,
        sales_range_id=row.sales_range_id_snapshot, sales_range__is_active=True,
    ).first()
    if route is None or getattr(route, 'responsibility_id', None):
        return False
    if not matching_ranges(deal_type_id=route.deal_type_id, district_id=route.district_id).filter(pk=route.sales_range_id).exists():
        return False
    if not inquiry_referral_candidates(route.sales_range_id).filter(pk=row.assignee_id_snapshot).exists():
        return False
    profile = StaffProfile.objects.filter(user_id=row.assignee_id_snapshot, is_active=True).first()
    return bool(profile and mobile(profile.mobile) == row.recipient)


def queue_inquiry_responsibility_assignment(responsibility):
    if not responsibility.preference_id:
        return
    inquiry = responsibility.preference.inquiry
    if (not responsibility.active or responsibility.state != 'ASSIGNED'
            or not responsibility.assigned_to_id or inquiry.status != 'ACTIVE'
            or inquiry.lead_status != 'ACCEPTED'):
        return
    profile = StaffProfile.objects.filter(user_id=responsibility.assigned_to_id, is_active=True).first()
    _queue('expert', 'inquiry', inquiry, mobile(profile.mobile if profile else ''),
           {'TYPE': EXPERT_TYPES['inquiry'], 'CODE': inquiry.code,
            'RESPONSIBILITY_ID': responsibility.pk, 'RESPONSIBILITY_VERSION': responsibility.version},
           f'responsibility-assignment:{responsibility.pk}:v{responsibility.version}:expert',
           responsibility.assigned_to_id, range_snapshot=responsibility.sales_range_id)


def _inquiry_responsibility_is_current(row, values):
    from apps.accounts.permissions import has_permission
    from .range_routing import inquiry_referral_candidates, matching_ranges
    responsibility = models.InquiryResponsibility.objects.select_related(
        'preference__inquiry', 'assigned_to').filter(
        pk=values['RESPONSIBILITY_ID'], version=values.get('RESPONSIBILITY_VERSION'),
        active=True, state='ASSIGNED', preference__inquiry_id=row.subject_id,
        preference__inquiry__status='ACTIVE', preference__inquiry__lead_status='ACCEPTED',
        assigned_to_id=row.assignee_id_snapshot, sales_range_id=row.sales_range_id_snapshot,
        sales_range__is_active=True, assigned_to__is_active=True,
    ).first()
    if responsibility is None:
        return False
    if not all(has_permission(responsibility.assigned_to, code) for code in ('inquiry.view', 'inquiry.manage')):
        return False
    if not inquiry_referral_candidates(responsibility.sales_range_id).filter(pk=row.assignee_id_snapshot).exists():
        return False
    preference = responsibility.preference
    districts = set(preference.districts.values_list('pk', flat=True))
    routes = list(models.RangeRoute.objects.filter(responsibility_id=responsibility.pk, criteria_active=True))
    if not routes:
        return False
    for route in routes:
        if (route.preference_id != preference.pk or route.inquiry_id != row.subject_id
                or route.district_id not in districts or route.deal_type_id != preference.deal_type_id
                or route.sales_range_id != responsibility.sales_range_id or route.state != 'ASSIGNED'
                or route.assigned_to_id != responsibility.assigned_to_id):
            return False
        if not matching_ranges(deal_type_id=preference.deal_type_id, district_id=route.district_id).filter(
                pk=responsibility.sales_range_id).exists():
            return False
    profile = StaffProfile.objects.filter(user_id=row.assignee_id_snapshot, is_active=True).first()
    return bool(profile and mobile(profile.mobile) == row.recipient)


def reception_managers(subject):
    from . import sales_range_managers
    from .supply_workflow import range_manager_recipients
    if subject.sales_range_id and not subject.sales_range.is_active:
        return []
    if isinstance(subject, models.PropertyRegistrationRequest):
        return range_manager_recipients(subject.sales_range)
    return sales_range_managers(subject.sales_range)


def queue_reception(subject, *, event="created"):
    if not isinstance(subject, (models.Inquiry, models.PropertyRegistrationRequest)):
        return
    if subject.lead_status != models.LeadStatus.PENDING or subject.status != models.CaseStatus.ACTIVE:
        return
    subject_type = 'inquiry' if isinstance(subject, models.Inquiry) else 'property'
    for manager in {user.pk: user for user in reception_managers(subject) if user.is_active}.values():
        profile = StaffProfile.objects.filter(user_id=manager.pk).first()
        number = mobile(profile.mobile) if profile and profile.is_active else ''
        _queue('reception', subject_type, subject, number,
               {'TYPE': RECEPTION_TYPES[subject_type], 'CODE': subject.code},
               f'reception:{subject_type}:{subject.pk}:{event}:manager:{manager.pk}', manager.pk)


def queue_share(link):
    _queue('share', 'share', link, contact_mobile(link.inquiry.contact), {'CODE': link.inquiry.code}, f'share:{link.pk}')

def queue_listing_publication(listing):
    # Disabled publication never causes a later retroactive message.
    if not SmsProviderSettings.get_solo().notification_enabled:
        return
    from ..listing_sms_template import render_listing_sms_title
    title = render_listing_sms_title(listing, models.WorkflowSettings.load().listing_sms_title_template)
    recipients = set()
    for party in models.PropertyParty.objects.filter(property_id=listing.property_id, role='OWNER', ended_at__isnull=True).select_related('contact').order_by('pk'):
        number = contact_mobile(party.contact)
        if not number or number in recipients:
            continue
        recipients.add(number)
        _queue('listing', 'listing', listing, number,
               {'TITLE': title, 'CODE': str(listing.pk), 'PROPERTY_ID': listing.property_id, 'PUBLISHED_AT': listing.first_publication_recorded_at.isoformat()},
               f'listing:first-publication:{listing.pk}:{number}')


def negotiation_managers():
    from django.contrib.auth import get_user_model
    return get_user_model().objects.filter(is_active=True, groups__name='GENERAL_MANAGER').distinct()


def queue_negotiation_meeting(deal):
    import jdatetime
    from zoneinfo import ZoneInfo
    if not deal.meeting_at:
        return
    start = timezone.localtime(deal.meeting_at, ZoneInfo('Asia/Tehran'))
    values = {'CODE': deal.inquiry.code,
              'DATE': jdatetime.datetime.fromgregorian(datetime=start).strftime('%Y/%m/%d'),
              'TIME': start.strftime('%H:%M'),
              'MEETING_AT': deal.meeting_at.isoformat(),
              'MEETING_ENDS_AT': deal.meeting_ends_at.isoformat()}
    recipients = set()
    for manager in negotiation_managers().order_by('pk'):
        profile = StaffProfile.objects.filter(user_id=manager.pk, is_active=True).first()
        number = mobile(profile.mobile) if profile else ''
        if number and number in recipients:
            continue
        if number:
            recipients.add(number)
        _queue('negotiation', 'deal', deal, number, values,
               f'negotiation:deal:{deal.pk}:v{deal.version}:manager:{manager.pk}', manager.pk)


def _is_current(row):
    if row.kind == 'expert' and row.subject_type == 'inquiry':
        values = payload(row)
        if 'RESPONSIBILITY_ID' in values:
            return _inquiry_responsibility_is_current(row, values)
        if 'ROUTE_ID' in values:
            return _inquiry_route_is_current(row, values)
    if row.kind == 'negotiation':
        deal = models.Deal.objects.filter(pk=row.subject_id, inquiry__status='ACTIVE',
            stage__in=['NEGOTIATION', 'AGREED'], meeting_at__gt=timezone.now()).first()
        values = payload(row)
        if (deal is None or deal.meeting_at != parse_datetime(values.get('MEETING_AT', ''))
                or not deal.meeting_ends_at or deal.meeting_ends_at != parse_datetime(values.get('MEETING_ENDS_AT', ''))):
            return False
        if not negotiation_managers().filter(pk=row.assignee_id_snapshot).exists():
            return False
        profile = StaffProfile.objects.filter(user_id=row.assignee_id_snapshot, is_active=True).first()
        return bool(profile and mobile(profile.mobile) == row.recipient) and not models.SmsNotification.objects.filter(
            kind='negotiation', subject_type='deal', subject_id=row.subject_id,
            assignee_id_snapshot=row.assignee_id_snapshot, pk__gt=row.pk).exists()
    if row.kind == 'listing':
        from apps.listings.models import PropertyFile
        listing = PropertyFile.objects.filter(pk=row.subject_id, status='ACTIVE').first()
        values = payload(row)
        if listing is None or listing.property_id != values.get('PROPERTY_ID') or not listing.first_publication_recorded_at or listing.first_publication_recorded_at.isoformat() != values.get('PUBLISHED_AT'):
            return False
        return any(contact_mobile(party.contact) == row.recipient for party in
                   models.PropertyParty.objects.filter(property_id=listing.property_id, role='OWNER', ended_at__isnull=True).select_related('contact'))

    if row.kind == 'reception':
        model = {'inquiry': models.Inquiry, 'property': models.PropertyRegistrationRequest}.get(row.subject_type)
        if model is None:
            return False
        subject = model.objects.select_related('sales_range').filter(
            pk=row.subject_id, status=models.CaseStatus.ACTIVE, lead_status=models.LeadStatus.PENDING,
        ).first()
        if subject is None or row.assignee_id_snapshot not in {user.pk for user in reception_managers(subject)}:
            return False
        if models.SmsNotification.objects.filter(
            kind='reception', subject_type=row.subject_type, subject_id=row.subject_id,
            assignee_id_snapshot=row.assignee_id_snapshot, pk__gt=row.pk,
        ).exists():
            return False
        profile = StaffProfile.objects.filter(user_id=row.assignee_id_snapshot, user__is_active=True, is_active=True).first()
        return bool(profile and mobile(profile.mobile) == row.recipient)
    if row.subject_type == 'share':
        from .inquiry_shares import share_is_active
        return share_is_active(models.InquiryShareLink.objects.select_related('inquiry').filter(pk=row.subject_id).first())
    model = models.Inquiry if row.subject_type == 'inquiry' else models.PropertyRegistrationRequest
    return model.objects.filter(pk=row.subject_id, status='ACTIVE', assigned_to_id=row.assignee_id_snapshot, assigned_to__is_active=True).exists() and (not models.SmsNotification.objects.filter(subject_type=row.subject_type, subject_id=row.subject_id, kind=row.kind, pk__gt=row.pk).exists())

@contextmanager
def _responsibility_delivery_guard(row):
    """Keep the canonical assignment stable through final check and provider call."""
    values = payload(row) if row.kind == 'expert' and row.subject_type == 'inquiry' else {}
    if 'RESPONSIBILITY_ID' not in values:
        yield
        return
    from apps.basics.identifiers import lock_identifier_graph
    with transaction.atomic():
        # Match the routing service lock order. Never lock the queue row here:
        # a routing transition may enqueue while holding the parent inquiry.
        lock_identifier_graph()
        models.Inquiry.objects.select_for_update().filter(pk=row.subject_id).first()
        models.InquiryResponsibility.objects.select_for_update().filter(
            pk=values['RESPONSIBILITY_ID'], inquiry_id=row.subject_id).first()
        yield


def process_pending(limit=100):
    models.SmsNotification.objects.filter(status='processing', started_at__lt=timezone.now() - timedelta(minutes=5)).update(status='unknown', error_code='provider_result_unknown', completed_at=timezone.now())
    processed = 0
    for _ in range(limit):
        with transaction.atomic():
            row = models.SmsNotification.objects.select_for_update(skip_locked=True).filter(status='pending').order_by('pk').first()
            if row is None:
                break
            row.status = 'processing'
            row.started_at = timezone.now()
            row.save(update_fields=['status', 'started_at'])
        error = ''
        provider = ''
        state = 'failed'
        try:
            with _responsibility_delivery_guard(row):
                config = SmsProviderSettings.get_solo()
                from apps.notifications.policy import enabled
                if not config.notification_enabled or not enabled(f'sms.{row.kind}'):
                    state, error = ('skipped', 'disabled')
                elif not _is_current(row):
                    state, error = ('skipped', 'stale_event')
                else:
                    values = payload(row)
                    if row.kind == 'share' and not values.get('URL'):
                        from .inquiry_shares import link_path
                        link = models.InquiryShareLink.objects.get(pk=row.subject_id)
                        values['URL'] = link_path(link)
                    if row.kind == 'expert':
                        values = {'TYPE': EXPERT_TYPES[row.subject_type], 'CODE': values['CODE']}
                    if row.kind == 'share' and values['URL'].startswith('/'):
                        values['URL'] = public_url(config.notification_public_base_url, values['URL'])
                        row.payload_encrypted = encrypt_secret(json.dumps(values, ensure_ascii=False))
                    provider = send_notification(config, row.recipient, row.kind, values)
                    if provider == 'kavenegar' and row.kind == 'share':
                        row.payload_encrypted = encrypt_secret(json.dumps({'CODE': values['CODE']}))
                    state = 'sent'
        except SmsResultUnknown as exc:
            provider = getattr(exc, 'provider', '')
            state, error = ('unknown', 'provider_result_unknown')
        except SmsSendError as exc:
            provider = getattr(exc, 'provider', '')
            error = str(exc) if str(exc) in ERRORS else 'provider_rejected'
        except ValueError as exc:
            error = 'public_url_missing' if str(exc) == 'public_url_missing' else 'unexpected_error'
        except Exception:
            error = 'unexpected_error'
        row.status, row.error_code, row.provider = (state, error, provider)
        row.completed_at = timezone.now()
        row.save(update_fields=['status', 'error_code', 'provider', 'completed_at', 'payload_encrypted'])
        processed += 1
    return processed
