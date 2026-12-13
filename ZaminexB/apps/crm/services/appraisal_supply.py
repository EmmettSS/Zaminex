"""Explicit appraiser supply choices and preparation during completion."""
from django.db import transaction

from apps.accounts.permissions import has_permission
from apps.accounts.models import SalesRange
from apps.accounts.scope_memberships import active_memberships
from apps.basics.models import DealType, DealTypeVersion
from apps.listings.models import PropertyFile
from apps.properties.models import Property

from ..models import CaseStatus, PropertyRegistrationRequest, RangeRoute
from .range_routing import matching_ranges, _record
from .supply_access import active_actor, property_allows_supply


def appraisal_supply_options(case, user, *, include_existing=False):
    """Read-only choices for the current appraiser; never creates commercial data."""
    from .supply_workflow import case_has_locked_contract
    from .unranged_appraisal import instruction_for
    if instruction_for(case):
        return []
    grants = ('case.view', 'case.appraise', 'property.view', 'listing.view', 'listing.create', 'listing.edit')
    if (not active_actor(user) or case.assigned_to_id != user.pk
            or case.status != CaseStatus.COMPLETED or not case.resulting_property_id
            or not all(has_permission(user, code) for code in grants)
            or case_has_locked_contract(case)):
        return []
    prop = case.resulting_property
    if not property_allows_supply(prop):
        return []
    member_ranges = active_memberships().filter(user=user).values('sales_range_id')
    deals = DealType.objects.filter(is_active=True, deleted_at__isnull=True,
        pk__in=SalesRange.objects.filter(pk__in=member_ranges, is_active=True).values('deal_types')).order_by('pk')
    result = []
    for deal in deals:
        version = DealTypeVersion.objects.filter(deal_type=deal, status='PUBLISHED').order_by('-version_number').first()
        if version is None or not (version.terms_schema or {}).get('fields'):
            continue
        if not include_existing and PropertyFile.objects.filter(property=prop, deal_type=deal).exclude(status='ARCHIVED').exists():
            continue
        ranges = matching_ranges(deal_type_id=deal.pk, district_id=prop.district_id).filter(pk__in=member_ranges).order_by('pk')
        choices = [{'id': r.pk, 'name': r.name, 'agents': []} for r in ranges]
        if choices:
            result.append({'id':deal.pk, 'name':deal.display_name or deal.name, 'self_service':True, 'ranges':choices})
    return result


@transaction.atomic
def create_selected_appraisal_supply(case_id, user, *, deal_type_id, sales_range_id, assigned_to_id=None):
    """One explicit user choice; self assignment grants no authority over other staff."""
    from django.core.exceptions import PermissionDenied
    from apps.basics.identifiers import lock_identifier_graph
    from apps.basics.channels import default_channel
    from .supply_workflow import CaseVersionConflict
    from .range_routing import route_payload
    lock_identifier_graph()
    case = PropertyRegistrationRequest.objects.select_related('resulting_property').get(pk=case_id)
    if not case.resulting_property_id:
        raise PermissionDenied('این پرونده ملک قابل عرضه ندارد.')
    prop = Property.objects.select_for_update().get(pk=case.resulting_property_id)
    case = PropertyRegistrationRequest.objects.select_for_update(of=('self',)).select_related('resulting_property').get(pk=case_id)
    options = appraisal_supply_options(case, user, include_existing=True)
    selected = next((option for option in options if option['id'] == deal_type_id
        and any(r['id'] == sales_range_id for r in option['ranges'])), None)
    if selected is None or assigned_to_id not in (None, user.pk) or case.resulting_property_id != prop.pk:
        raise PermissionDenied('ساخت این عرضه فقط برای کارشناس همین پرونده، در نوع معامله و رنج مجاز خودش امکان‌پذیر است.')
    if PropertyFile.objects.filter(property=prop, deal_type_id=deal_type_id).exclude(status='ARCHIVED').exists():
        raise CaseVersionConflict('این نوع معامله قبلاً عرضه دارد؛ اطلاعات را تازه کنید.')
    version = DealTypeVersion.objects.filter(deal_type_id=deal_type_id, status='PUBLISHED').order_by('-version_number').first()
    listing = PropertyFile.objects.create(property=prop, deal_type_id=deal_type_id, deal_type_version=version,
        title=f"{selected['name']} {prop.title}"[:255], status='DRAFT', created_by=user,
        assigned_to=user, publish_channel=default_channel('publish'))
    route = RangeRoute.objects.create(listing=listing, deal_type_id=deal_type_id, district_id=prop.district_id,
        sales_range_id=sales_range_id, assigned_to=user, state=RangeRoute.State.ASSIGNED)
    _record(route, {}, user, 'ایجاد عرضه با انتخاب کارشناس پس از تکمیل کارشناسی')
    return route_payload(route, user)


def prepare_completed_appraisal_supply(case, user):
    """Prepare the sole eligible transaction in the confirmed case range."""
    if (case.status != CaseStatus.COMPLETED or not case.resulting_property_id or not case.sales_range_id):
        return None
    options = [option for option in appraisal_supply_options(case, user)
               if any(item['id'] == case.sales_range_id for item in option['ranges'])]
    if len(options) != 1:
        return None
    return create_selected_appraisal_supply(case.pk, user,
        deal_type_id=options[0]['id'], sales_range_id=case.sales_range_id)
