"""Capability links disclose only selected, still-valid introductions."""
import re
import secrets
import uuid
from datetime import timedelta
from django.core import signing
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.db.models import Q
from django.http import Http404
from django.utils import timezone
from django.utils.crypto import salted_hmac
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from .. import models
from apps.accounts.permissions import require_permission
from .inquiry_workflow import can_manage_inquiry

SALT = 'zaminex.crm.inquiry-offers.v1'


TOKEN_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'


def _short_token(public_id):
    value = int.from_bytes(public_id.bytes[5:], 'big')
    encoded = ''
    while value:
        value, digit = divmod(value, 62)
        encoded = TOKEN_ALPHABET[digit] + encoded
    return 'Z' + encoded.rjust(15, '0')


def link_path(link, *, compact=False):
    # The same 82 random UUID suffix bits, with an unambiguous alphanumeric format.
    return '/offers/' + _short_token(link.public_id) + '/'


def customer_link_url(link):
    """Use the configured public origin for copyable links; SMS keeps link_path."""
    from apps.accounts.models import SmsProviderSettings
    from .sms_notifications import public_url
    path = link_path(link)
    base = SmsProviderSettings.get_solo().notification_public_base_url
    return public_url(base, path) if base else path


def require_manager(inquiry, user):
    require_permission(user, 'inquiry.share')
    require_permission(user, 'inquiry.view')
    if not can_manage_inquiry(user, inquiry):
        raise PermissionDenied('فقط مسئول درخواست، مدیر رنج مربوط یا مدیرکل می‌تواند لینک را مدیریت کند.')


def selected_share_preference(inquiry, user, preference=None):
    from .range_routing import visible_inquiry_preferences
    eligible = visible_inquiry_preferences(user, queryset=inquiry.preferences.all())
    if preference is None or preference == '':
        ids = list(eligible.values_list('pk', flat=True)[:2])
        if len(ids) != 1:
            raise ValidationError({'preference': 'نیاز مربوط به لینک معرفی‌ها را انتخاب کنید.'})
        return ids[0]
    if isinstance(preference, bool) or not re.fullmatch(r'[1-9][0-9]{0,18}', str(preference)):
        raise ValidationError({'preference': 'شناسه نیاز معتبر نیست.'})
    preference = int(preference)
    if not eligible.filter(pk=preference).exists():
        raise PermissionDenied('این نیاز در محدوده مسئولیت شما نیست.')
    return preference


def _link_need(link):
    # Validate raw membership before filtering unavailable introductions; a mixed
    # legacy capability must never silently become a single-need capability.
    rows = list(link.introductions.all())
    needs = {intro.preference_id_snapshot for intro in rows}
    if len(needs) != 1 or None in needs or any(
            intro.inquiry_id != link.inquiry_id or intro.preference_id != intro.preference_id_snapshot for intro in rows):
        return None
    return next(iter(needs))


def _authorized_route_keys(inquiry, user):
    from .range_routing import assigned_inquiry_routes
    from apps.accounts.scope_memberships import active_memberships
    from apps.accounts.permissions import user_is_general_manager
    routes = assigned_inquiry_routes(inquiry)
    if not user_is_general_manager(user):
        managed = active_memberships().filter(user=user, membership_role='MANAGER').values('sales_range_id')
        routes = routes.filter(Q(assigned_to=user) | Q(sales_range_id__in=managed))
    return set(routes.values_list('preference_id', 'deal_type_id', 'district_id'))


@transaction.atomic
def create_share(inquiry_id, user, request_key='', *, preference=None):
    inquiry = models.Inquiry.objects.select_for_update().get(pk=inquiry_id)
    require_manager(inquiry, user)
    if inquiry.status != models.CaseStatus.ACTIVE:
        raise ValidationError({'inquiry': 'درخواست فعال با مشاور راهنما لازم است.'})
    if len(request_key) > 120:
        raise ValidationError({'idempotency_key': 'کلید درخواست طولانی است.'})
    preference = selected_share_preference(inquiry, user, preference)
    key = salted_hmac(SALT, f'{preference}:' + (request_key or secrets.token_urlsafe(24))).hexdigest()
    existing = models.InquiryShareLink.objects.filter(inquiry=inquiry, created_by=user, request_key=key).first()
    if existing:
        if not manageable_share_links(inquiry, user).filter(pk=existing.pk).exists():
            raise PermissionDenied('این لینک در محدوده مسئولیت فعلی شما نیست.')
        if not share_is_active(existing):
            raise ValidationError({'link': 'لینک قبلی دیگر معتبر نیست؛ درخواست ساخت لینک تازه بفرستید.'})
        return existing
    from apps.accounts.models import StaffProfile
    introductions = list(shareable_introductions(inquiry.introductions.filter(preference_id_snapshot=preference)).select_related('property_file__property'))
    allowed = _authorized_route_keys(inquiry, user)
    introductions = [intro for intro in introductions if (intro.preference_id_snapshot, intro.property_file.deal_type_id, intro.property_file.property.district_id) in allowed]
    advisors = introduction_advisors(inquiry, introductions)
    ids = [intro.pk for intro in introductions if intro.pk in advisors]
    if not ids:
        raise ValidationError({'introductions': 'حداقل یک معرفی فعال با مسئول نیاز معتبر در محدوده شما لازم است.'})
    advisor_ids = {advisors[pk].pk for pk in ids}
    reachable = set(StaffProfile.objects.filter(user_id__in=advisor_ids).exclude(mobile__isnull=True).exclude(mobile='').values_list('user_id', flat=True))
    if advisor_ids != reachable:
        raise ValidationError({'advisor': 'ابتدا شماره تماس مسئول نیاز معرفی‌ها را در پروفایل او ثبت کنید.'})
    now = timezone.now()
    manageable_share_links(inquiry, user, preference=preference).filter(revoked_at__isnull=True).update(revoked_at=now)
    link = models.InquiryShareLink.objects.create(inquiry=inquiry, created_by=user, request_key=key, expires_at=now + timedelta(days=5))
    link.introductions.set(ids)
    from apps.activity.activity import log_activity
    log_activity(user=user, action='create', target_type='system', target_id=inquiry.pk, description='لینک پنج‌روزه معرفی‌ها ساخته شد.', metadata={'entity_type': 'inquiry', 'inquiry_id': inquiry.pk, 'share_id': link.pk, 'count': len(ids)})
    from .sms_notifications import queue_share
    queue_share(link)
    return link


def revoke_shares(inquiry_id, user, *, preference=None):
    with transaction.atomic():
        inquiry = models.Inquiry.objects.select_for_update().get(pk=inquiry_id)
        require_manager(inquiry, user)
        preference = selected_share_preference(inquiry, user, preference)
        count = manageable_share_links(inquiry, user, preference=preference).filter(revoked_at__isnull=True).update(revoked_at=timezone.now())
        if count:
            from apps.activity.activity import log_activity
            log_activity(user=user, action='update', target_type='system', target_id=inquiry.pk, description='لینک معرفی‌ها غیرفعال شد.', metadata={'entity_type': 'inquiry', 'inquiry_id': inquiry.pk, 'revoked_count': count})
        return count


def resolve_share(token):
    try:
        if len(token) > 100:
            raise ValueError
        if re.fullmatch(r'Z[A-Za-z0-9]{15}', token):
            value = 0
            for digit in token[1:]:
                value = value * 62 + TOKEN_ALPHABET.index(digit)
            if value >= 1 << 88:
                raise ValueError
            raw = value.to_bytes(11, 'big')
            suffix = raw.hex()
            lookup = {'public_id__endswith': suffix[:2] + '-' + suffix[2:6] + '-' + suffix[6:10] + '-' + suffix[10:]}
        elif re.fullmatch(r'[A-Za-z0-9_-]{15}', token):
            raw = urlsafe_base64_decode(token)
            if len(raw) != 11 or urlsafe_base64_encode(raw) != token:
                raise ValueError
            suffix = raw.hex()
            lookup = {'public_id__endswith': suffix[:2] + '-' + suffix[2:6] + '-' + suffix[6:10] + '-' + suffix[10:]}
        elif re.fullmatch(r'[A-Za-z0-9_-]{11}', token):
            raw = urlsafe_base64_decode(token)
            if len(raw) != 8 or urlsafe_base64_encode(raw) != token:
                raise ValueError
            suffix = raw.hex()
            lookup = {'public_id__endswith': suffix[:4] + '-' + suffix[4:]}
        elif re.fullmatch(r'[A-Za-z0-9_-]{22}', token):
            raw = urlsafe_base64_decode(token)
            if urlsafe_base64_encode(raw) != token:
                raise ValueError
            lookup = {'public_id': uuid.UUID(bytes=raw)}
        else:
            # Previously sent signed hex and signed base64 links remain valid.
            value = signing.Signer(salt=SALT).unsign(token)
            lookup = {'public_id': uuid.UUID(hex=value) if len(value) == 32 else uuid.UUID(bytes=urlsafe_base64_decode(value))}
        link = models.InquiryShareLink.objects.select_related('inquiry').get(
            **lookup, revoked_at__isnull=True, expires_at__gt=timezone.now(),
            inquiry__status=models.CaseStatus.ACTIVE)
        if not link_advisors(link):
            raise Http404
        return link
    except (signing.BadSignature, ValueError, models.InquiryShareLink.DoesNotExist, models.InquiryShareLink.MultipleObjectsReturned):
        raise Http404 from None


def shareable_introductions(queryset):
    from .introduction_availability import with_introduction_state
    return with_introduction_state(queryset).filter(
        Q(status=models.Introduction.Status.OPEN) | Q(customer_interest=models.Introduction.Interest.NOT_INTERESTED)
    ).filter(_superseded=False).filter(
        Q(_own_contract=True) | Q(_own_negotiation=True) | Q(_other_progress=False,
        property_file__status='ACTIVE', property_file__property__review_status='APPROVED', property_file__property__status__in=['AVAILABLE', 'RESERVED']))


def shared_introductions(link):
    if _link_need(link) is None:
        return models.Introduction.objects.none()
    queryset = shareable_introductions(models.Introduction.objects.filter(
        inquiry_id=link.inquiry_id, pk__in=link.introductions.values('pk')))
    advisors = introduction_advisors(link.inquiry, queryset.select_related('property_file__property'))
    return queryset.filter(pk__in=advisors)


def shared_files(link):
    from apps.listings.models import PropertyFile
    return PropertyFile.objects.filter(pk__in=shared_introductions(link).values('property_file_id')).select_related(
        'property__district__city','property__property_type_ref','deal_type').prefetch_related('property__images', 'property__videos').order_by('pk')


def introduction_advisors(inquiry, introductions):
    """Current eligible district/deal responsibility is the sole advisor source."""
    from .range_routing import assigned_inquiry_routes
    routes = {(route.preference_id, route.district_id): route.assigned_to
              for route in assigned_inquiry_routes(inquiry).select_related('assigned_to')}
    return {intro.pk: routes[(intro.preference_id_snapshot, intro.property_file.property.district_id)]
            for intro in introductions
            if (intro.preference_id_snapshot, intro.property_file.property.district_id) in routes}


def link_advisors(link):
    if _link_need(link) is None:
        return {}
    return introduction_advisors(link.inquiry, shareable_introductions(link.introductions.all()).select_related('property_file__property'))


def share_is_active(link):
    return bool(link and not link.revoked_at and link.expires_at > timezone.now()
                and link.inquiry.status == models.CaseStatus.ACTIVE and link_advisors(link))


def manageable_share_links(inquiry, user, *, preference=None):
    """Only exact current route responsibility can read or revoke a need link."""
    from apps.accounts.permissions import has_permission
    if not has_permission(user, 'inquiry.share') or not has_permission(user, 'inquiry.view'):
        return inquiry.share_links.none()
    allowed = _authorized_route_keys(inquiry, user)
    ids = []
    for link in inquiry.share_links.prefetch_related('introductions__property_file__property'):
        need = _link_need(link)
        if need is None or preference is not None and need != preference:
            continue
        introductions = list(link.introductions.all())
        if all((intro.preference_id_snapshot, intro.property_file.deal_type_id,
                intro.property_file.property.district_id) in allowed for intro in introductions):
            ids.append(link.pk)
    return inquiry.share_links.filter(pk__in=ids)
