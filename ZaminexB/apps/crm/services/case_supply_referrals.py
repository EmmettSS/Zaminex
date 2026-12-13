"""Commercial referrals from a registration case, independent of physical appraisal."""
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from apps.accounts.permissions import require_permission, has_permission
from apps.basics.models import DealType, DealTypeVersion
from apps.listings.models import PropertyFile
from .supply_access import can_create_supply, supply_deal_type_ids, managed_property_ranges, property_allows_supply
from .range_routing import visible_routes, route_payload, decide_route, supply_referral_agent_options, supply_referral_candidates
from .supply_workflow import CaseVersionConflict


def referral_options(user, case):
    require_permission(user, 'case.view')
    require_permission(user, 'listing.view')
    prop = case.resulting_property
    if not prop or not property_allows_supply(prop):
        return {'routes': [], 'available': [], 'message': 'برای ارجاع عرضه، کارشناسی ملک باید تکمیل و تأیید شده باشد.'}
    routes = visible_routes(user).filter(listing__property=prop, criteria_active=True).exclude(listing__status=PropertyFile.Status.ARCHIVED)
    occupied = PropertyFile.objects.filter(property=prop).exclude(status=PropertyFile.Status.ARCHIVED).values('deal_type_id')
    types = DealType.objects.filter(pk__in=supply_deal_type_ids(user, prop),
        versions__status=DealTypeVersion.Status.PUBLISHED).exclude(pk__in=occupied).distinct().order_by('pk')
    available = []
    for deal_type in types:
        ranges = []
        for sales_range in managed_property_ranges(user, prop, deal_type.pk).order_by('pk'):
            ranges.append({'id': sales_range.pk, 'name': sales_range.name,
                'agents': supply_referral_agent_options(sales_range.pk, user)})
        if ranges:
            available.append({'id': deal_type.pk, 'name': deal_type.display_name or deal_type.name, 'ranges': ranges})
    from .appraisal_supply import appraisal_supply_options
    own_choices = appraisal_supply_options(case, user)
    own_ids = {option['id'] for option in own_choices}
    available = [option for option in available if option['id'] not in own_ids] + own_choices
    message = ''
    if not has_permission(user, 'property_file.assign') and not own_choices:
        message = 'برای تعیین یا تغییر مسئول عرضه، مجوز واگذاری فایل به کارشناس دیگر لازم است.'
    elif not has_permission(user, 'listing.create'):
        message = 'برای افزودن نوع معاملهٔ جدید، مجوز ایجاد عرضه لازم است؛ ارجاع عرضه‌های موجود جداگانه بررسی می‌شود.'
    image = prop.images.first()
    from apps.common.access import can_access_property
    summary = {'id': prop.pk, 'title': prop.title, 'image_url': image.image.url if image and image.image else None, 'can_view_property': can_access_property(user, prop)}
    return {'completion_range_id': case.sales_range_id if case.status == 'COMPLETED' and case.assigned_to_id == user.pk and bool(case.sales_range_id or case.created_by_id == user.pk) else None, 'property': summary, 'routes': [route_payload(r, user) for r in routes], 'available': available, 'message': message}


@transaction.atomic
def create_referral(user, case, *, deal_type_id, sales_range_id, assigned_to_id=None):
    # The caller has scoped the case. Grants are checked again on every mutation.
    for code in ('case.view', 'listing.view', 'listing.create', 'property_file.assign'):
        require_permission(user, code)
    from apps.basics.identifiers import lock_identifier_graph
    from apps.properties.models import Property
    from ..models import PropertyRegistrationRequest
    from .supply_workflow import save_listing
    lock_identifier_graph()
    # Lock the property like save_listing; re-read the case instead of trusting a stale snapshot.
    if not case.resulting_property_id:
        raise ValidationError('هنوز ملک کارشناسی‌شده‌ای برای این پرونده ثبت نشده است.')
    prop = Property.objects.select_for_update().get(pk=case.resulting_property_id)
    case = PropertyRegistrationRequest.objects.get(pk=case.pk)
    if case.resulting_property_id != prop.pk or not can_create_supply(user, prop, deal_type_id):
        raise PermissionDenied('ایجاد و ارجاع این نوع معامله در محدوده و مجوز شما نیست.')
    if PropertyFile.objects.filter(property=prop, deal_type_id=deal_type_id).exclude(status=PropertyFile.Status.ARCHIVED).exists():
        raise CaseVersionConflict('این نوع معامله قبلاً عرضه دارد؛ اطلاعات را تازه کنید و ارجاع همان عرضه را تغییر دهید.')
    if not managed_property_ranges(user, prop, deal_type_id).filter(pk=sales_range_id).exists():
        raise PermissionDenied('رنج انتخاب‌شده برای این نوع معامله و ملک مجاز نیست.')
    if assigned_to_id is not None and not supply_referral_candidates(sales_range_id).filter(pk=assigned_to_id).exists():
        raise ValidationError({'assigned_to': 'کارشناس باید عضو فعال رنج انتخاب‌شده باشد.'})
    listing = save_listing(user, {'property':prop.pk, 'deal_type':deal_type_id, 'terms':{}, 'status':'DRAFT'})
    route = listing.range_routes.get(criteria_active=True)
    if route.sales_range_id != sales_range_id:
        route = decide_route(route.pk, user, version=route.version, sales_range_id=sales_range_id)
    if assigned_to_id is not None:
        route = decide_route(route.pk, user, version=route.version, assigned_to_id=assigned_to_id)
    return route_payload(route, user)


@transaction.atomic
def pause_referred_supply(route, user, *, version):
    from apps.basics.identifiers import lock_identifier_graph
    from apps.properties.models import Property
    from .supply_access import require_supply_operation
    from .supply_workflow import ensure_case_version
    lock_identifier_graph()
    if not route.listing_id:
        raise ValidationError('این ارجاع به عرضه متصل نیست.')
    Property.objects.select_for_update().get(pk=route.listing.property_id)
    listing = PropertyFile.objects.select_for_update().get(pk=route.listing_id)
    require_supply_operation(user, listing, 'listing.status')
    if version is None:
        raise ValidationError({'version': 'نسخه عرضه الزامی است.'})
    ensure_case_version(listing, {'version': version})
    if listing.status != PropertyFile.Status.ACTIVE:
        raise ValidationError({'status': 'فقط عرضه فعال قابل توقف است.'})
    listing.status = PropertyFile.Status.PAUSED
    listing.save(update_fields=['status', 'updated_at'])
    return listing
