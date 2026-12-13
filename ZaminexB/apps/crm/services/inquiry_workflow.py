from __future__ import annotations

from apps.crm.staff_names import staff_display_name

from zoneinfo import ZoneInfo
from decimal import Decimal

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone

from apps.accounts.models import User
from apps.accounts.permissions import has_permission, require_permission, user_is_general_manager
from apps.basics.models import DealType, DealTypeVersion
from apps.basics.terms import validate_terms, scope_terms_schema
from apps.listings.models import PropertyFile
from apps.notifications.services import notify_users
from apps.properties.models import Property
from apps.tasks.models import Task

from .contract_details import contract_details_schema, schema_for, property_defaults, validate_details, validate_payments, validate_fields

from .. import models
from . import (
    case_visibility_filter,
    make_task,
    property_file_snapshot,
    record_transition,
)
from .supply_workflow import CaseVersionConflict, ensure_case_version, notify_workflow_event, parse_dt


INQUIRY_STAGE_LABELS = {
    "routing": "تکمیل ارجاع نیازها",
    "reception": "تأیید و ارجاع مدیر رنج",
    "assignment": "تأیید و ارجاع مدیر رنج",
    "acceptance": "تکمیل نیاز",
    "needs": "تکمیل اطلاعات درخواست",
    "matching": "فایل‌های پیشنهادی",
    "introductions": "معرفی‌شده‌ها",
    "viewings": "بازدید",
    "negotiation": "مذاکره",
    "contract": "قرارداد",
    "closed": "بسته‌شده",
}

CONTRACT_EDITABLE_STATUSES = (models.Contract.Status.DRAFT, models.Contract.Status.SIGNING)


def _lock_inquiry(inquiry_id):
    return models.Inquiry.objects.select_for_update(of=("self",)).select_related("contact", "sales_range").get(pk=inquiry_id)


def _active_introductions(inquiry_id):
    return models.Introduction.objects.filter(inquiry_id=inquiry_id).exclude(
        status=models.Introduction.Status.CLOSED
    ).exclude(deals__stage=models.Deal.Stage.FINALIZED)


def _active_deals(inquiry_id):
    return models.Deal.objects.filter(inquiry_id=inquiry_id).exclude(
        stage__in=(models.Deal.Stage.LOST, models.Deal.Stage.FINALIZED)
    )


def inquiry_stage(inquiry, user=None) -> str:
    from .read_snapshot import inquiry_read_value
    return inquiry_read_value(('stage', id(inquiry), id(user)), lambda: _inquiry_stage(inquiry, user))


def _inquiry_stage(inquiry, user=None) -> str:
    if inquiry.status in (models.CaseStatus.CLOSED, models.CaseStatus.CANCELLED, models.CaseStatus.DUPLICATE):
        return "closed"
    if inquiry.status == models.CaseStatus.COMPLETED:
        return "closed"
    from .range_routing import inquiry_routing_counts
    if inquiry.needs_confirmed_at:
        total_routes, assigned_routes = inquiry_routing_counts(inquiry, user)
        if total_routes and assigned_routes != total_routes:
            return "routing"
    if inquiry.lead_status == models.LeadStatus.PENDING:
        return "reception"
    from .range_routing import inquiry_routing_ready
    if not inquiry_routing_ready(inquiry, user=user):
        return "assignment"
    if inquiry.acceptance_status == models.AcceptanceStatus.WITHDRAWAL_PENDING:
        return "assignment"
    introductions_qs = _active_introductions(inquiry.pk)
    deals_qs = _active_deals(inquiry.pk)
    if user is not None and not user_is_general_manager(user):
        from .range_routing import visible_inquiry_preferences
        from .read_access import resource_read_queryset
        from ..views import IntroductionViewSet
        # Historical participants retain their existing resource read scope,
        # while another expert's saved need does not affect this reader's stage.
        relevant = models.Introduction.objects.filter(inquiry=inquiry).filter(
            Q(preference_id_snapshot__in=visible_inquiry_preferences(user).values('pk'))
            | Q(pk__in=resource_read_queryset(IntroductionViewSet, user).values('pk')))
        introductions_qs = introductions_qs.filter(pk__in=relevant.values('pk'))
        deals_qs = deals_qs.filter(introduction_id__in=relevant.values('pk'))
    introductions = list(introductions_qs)
    deals = list(deals_qs)
    if not inquiry.needs_confirmed_at:
        return "needs"
    if any(deal.stage in (models.Deal.Stage.NEGOTIATION, models.Deal.Stage.AGREED, models.Deal.Stage.CONTRACT) for deal in deals):
        return "negotiation"
    introduction_ids = [intro.pk for intro in introductions]
    if introduction_ids:
        viewings = list(models.Viewing.objects.filter(introduction_id__in=introduction_ids).exclude(result=models.Viewing.Result.CANCELLED))
        if any(viewing.completed_at is None for viewing in viewings):
            return "viewings"
        if any(viewing.completed_at is not None and viewing.result == models.Viewing.Result.PENDING for viewing in viewings):
            return "viewings"
        if any(
            viewing.completed_at is not None
            and viewing.result == models.Viewing.Result.INTERESTED
            and not any(deal.introduction_id == viewing.introduction_id for deal in deals)
            for viewing in viewings
        ):
            return "viewings"
    return "introductions" if introductions else "matching"


def inquiry_stage_responsible(inquiry, stage=None, user=None) -> str:
    stage = stage or inquiry_stage(inquiry, user=user)
    if stage == "routing":
        return "مسئول مجاز تعیین رنج و ارجاع نیازها"
    if inquiry.range_routes.exists():
        from .range_routing import inquiry_read_routes, eligible_assigned_routes
        routes = eligible_assigned_routes(inquiry_read_routes(inquiry, user)).select_related('assigned_to__consultant_profile')
        names = sorted({staff_display_name(route.assigned_to) for route in routes})
        return '، '.join(names) if names else 'مسئول مجاز برای تکمیل ارجاع نیازها'
    return "مسئول نیاز تعیین نشده"


def can_manage_inquiry(user, inquiry) -> bool:
    if user_is_general_manager(user):
        return True
    from .range_routing import inquiry_route_scope
    return (inquiry.created_by_id == user.pk and inquiry.lead_status == models.LeadStatus.PENDING and inquiry.range_routes.exists()) or models.Inquiry.objects.filter(pk=inquiry.pk).filter(inquiry_route_scope(user)).exists()


def _require_inquiry_owner(user, inquiry, message="فقط مسئول پذیرفته‌شده یا مدیر رنج می‌تواند این اقدام را انجام دهد."):
    if not can_manage_inquiry(user, inquiry):
        raise PermissionDenied(message)


def inquiry_action_blocked_reasons(user, inquiry):
    """Inquiry-level capabilities; each selected relation still has its own guards."""
    permissions = {
        "can_create_introduction": "introduction.manage",
        "can_schedule_viewing": "viewing.manage",
        "can_create_deal": "deal.manage",
    }
    reason = None
    if inquiry.status != models.CaseStatus.ACTIVE:
        reason = "این درخواست بسته شده است و تغییر نمی‌پذیرد."
    elif not _routing_ready(inquiry):
        reason = "ابتدا تأیید و پذیرش مسئول درخواست باید کامل شود."
    elif not inquiry.needs_confirmed_at:
        reason = "ابتدا نیاز و بودجه متقاضی را تکمیل کنید."
    owner = can_manage_inquiry(user, inquiry)
    participant = False
    if not owner and user and user.is_authenticated:
        participant = _active_introductions(inquiry.pk).filter(
            Q(buyer_consultant=user) | Q(seller_consultant=user) | Q(introduced_by=user)
        ).exists()
    result = {}
    for action, permission in permissions.items():
        result[action] = reason
        if not result[action] and not has_permission(user, permission):
            result[action] = "شما مجوز این اقدام را ندارید."
        if not result[action] and not (owner or action != "can_create_introduction" and participant):
            result[action] = "این اقدام فقط برای مسئول یا کارشناسان مجاز درخواست است."
    return result


def _accepted_owner(inquiry):
    # A global assignee is no longer a valid acceptance or responsibility source.
    if not _routing_ready(inquiry):
        raise ValidationError({"acceptance_status": "ابتدا رنج و مسئول هر نیاز را تعیین کنید."})


def _require_open_inquiry(inquiry):
    if inquiry.status != models.CaseStatus.ACTIVE:
        raise ValidationError({"status": "این درخواست بسته شده است و تغییر نمی‌پذیرد."})


def _require_confirmed_inquiry(inquiry):
    _require_open_inquiry(inquiry)
    if not _routing_ready(inquiry):
        raise ValidationError({"acceptance_status": "ابتدا تأیید و پذیرش مسئول درخواست باید کامل شود."})
    if not inquiry.needs_confirmed_at:
        raise ValidationError({"needs_confirmed_at": "ابتدا نیاز و بودجه متقاضی را تکمیل کنید."})


def _active_listing_for_matching(user):
    # Inquiry ownership controls actions; published supply uses the staff explorer pool.
    from apps.listings.explorer import active_property_file_queryset
    return active_property_file_queryset()


def _deal_policy(property_file):
    from apps.basics.deal_behaviors import policy_for_version
    return policy_for_version(property_file.deal_type_version)


@transaction.atomic
def create_inquiry(user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "case.create")
    from ..workflow_policy import locked_settings
    policy = locked_settings()
    routed_initial = bool(data.get("preferences"))
    if "route_choices" in data and not routed_initial:
        raise ValidationError({"preferences": "برای تعیین مسئول اولیه، نیاز متقاضی را وارد کنید."})
    if data.get("assigned_to") or data.get("due_at"):
        raise ValidationError({"assigned_to": "مسئول و مهلت هر نیاز را در بخش مسئولیت نیازها تعیین کنید."})
    raw_contact = data.get("contact")
    if raw_contact not in (None, "", 0, "0"):
        if isinstance(raw_contact, bool) or not str(raw_contact).strip().isdecimal():
            raise ValidationError({"contact": "متقاضی معتبر را انتخاب کنید."})
        contact = models.Contact.objects.filter(pk=int(raw_contact)).first()
        if contact is None:
            raise ValidationError({"contact": "متقاضی انتخاب‌شده یافت نشد."})
    else:
        from ..serializers import ContactSerializer
        raw_person = data.get("new_contact")
        if not isinstance(raw_person, dict):
            raise ValidationError({"contact": "شخص موجود را انتخاب یا مشخصات شخص جدید را وارد کنید."})
        full_name = str(raw_person.get("full_name") or "").strip()
        phone = str(raw_person.get("phone") or "").strip()
        if not full_name or not phone:
            raise ValidationError({"new_contact": "نام کامل و شماره تماس متقاضی الزامی است."})
        person = ContactSerializer(data={"full_name":full_name,"phones":[{"phone":phone,"is_primary":True}]})
        person.is_valid(raise_exception=True)
        contact = person.save(created_by=user)
    description = str(data.get("description") or "").strip()
    if len(description) > 5000:
        raise ValidationError({"description": "شرح اولیه حداکثر ۵ هزار نویسه است."})
    inquiry = models.Inquiry.objects.create(
        contact=contact,
        description=description,
        created_by=user,
        lead_status=models.LeadStatus.PENDING,
    )
    deal_type_id = data.get("deal_type") or data.get("deal_type_id")
    if deal_type_id:
        deal_type_id = _id_list([deal_type_id], "deal_type")[0]
        deal_type = DealType.objects.filter(pk=deal_type_id, is_active=True).first()
        if deal_type is None:
            raise ValidationError({"deal_type": "نوع معامله انتخاب‌شده فعال نیست."})
        version = DealTypeVersion.objects.filter(deal_type=deal_type, status=DealTypeVersion.Status.PUBLISHED).order_by("-version_number").first()
        if version is None:
            raise ValidationError({"deal_type": "نوع معامله فاقد نسخهٔ منتشرشده است."})
        from .registration_policy import require_registration_coverage
        district_ids = _id_list(data.get("districts"), "districts")
        require_registration_coverage(user, deal_type.pk, district_ids)
        from apps.basics.models import District
        if District.objects.filter(pk__in=district_ids, is_active=True, city__is_active=True, city__province__is_active=True).count() != len(set(district_ids)):
            raise ValidationError({"districts": "محله‌های فعال و معتبر را انتخاب کنید."})
        preference = models.InquiryPreference.objects.create(inquiry=inquiry, deal_type=deal_type, deal_type_version=version)
        preference.districts.set(district_ids)
    if data.get("preferences"):
        inquiry = save_inquiry_needs(inquiry.pk, user, {"preferences":data["preferences"], "version":inquiry.version}, initial_submission=True, defer_initial_work="route_choices" in data)
        if "route_choices" in data:
            from .inquiry_intake import apply_initial_responsibilities
            inquiry = apply_initial_responsibilities(inquiry, user, data["route_choices"], policy)
    record_transition("INQUIRY", inquiry.pk, "", inquiry_stage(inquiry), user, "ثبت درخواست متقاضی")
    return inquiry


def _normalize_required_conditions(raw):
    if raw in (None, ""):
        return []
    if not isinstance(raw, list):
        raise ValidationError({"required_conditions": "شروط ضروری باید فهرست باشند."})
    if len(raw) > 20:
        raise ValidationError({"required_conditions": "حداکثر ۲۰ شرط ضروری مجاز است."})
    normalized = []
    for item in raw:
        if not isinstance(item, dict):
            raise ValidationError({"required_conditions": "هر شرط ضروری باید یک شیء باشد."})
        label = str(item.get("label") or "").strip()
        if not label:
            raise ValidationError({"required_conditions": "برچسب شرط ضروری الزامی است."})
        field = str(item.get("field") or "").strip()
        operator = str(item.get("operator") or "EQ").upper()
        if operator not in ("EQ", "GTE", "LTE", "IN"):
            raise ValidationError({"required_conditions": "عملگر شرط ضروری معتبر نیست."})
        normalized.append({"label": label[:120], "field": field[:60], "operator": operator, "value": item.get("value")})
    return normalized


def _unchanged_saved_need(pref, item):
    """Compare the exposed saved values without imposing today's policy on history."""
    criteria = pref.criteria or {}
    submitted_criteria = item.get("criteria") or {}
    if not isinstance(submitted_criteria, dict):
        return False
    if any(criteria.get(key) != value for key, value in submitted_criteria.items()):
        return False
    for field in ("min_amount", "max_amount", "max_deposit", "max_monthly_rent"):
        if getattr(pref, field) != _amount(item.get(field), field):
            return False
    for field in ("min_area", "max_area"):
        if getattr(pref, field) != _positive_int(item.get(field), field):
            return False
    if criteria.get("min_rooms") != _positive_int(item.get("min_rooms", submitted_criteria.get("min_rooms")), "min_rooms"):
        return False
    if criteria.get("required", []) != item.get("required_conditions", submitted_criteria.get("required", [])):
        return False
    if criteria.get("financial_limits", {}) != item.get("financial_limits", submitted_criteria.get("financial_limits", {})):
        return False
    if set(pref.districts.values_list("pk", flat=True)) != set(_id_list(item.get("districts"), "districts")):
        return False
    if set(pref.property_types.values_list("pk", flat=True)) != set(_id_list(item.get("property_types"), "property_types")):
        return False
    return item.get("deal_type_version") is None or _id_list([item["deal_type_version"]], "deal_type_version")[0] == pref.deal_type_version_id


@transaction.atomic
def save_inquiry_needs(inquiry_id, user, data, *, initial_submission=False, defer_initial_work=False):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "case.create" if initial_submission else "inquiry.manage")
    inquiry = _lock_inquiry(inquiry_id)
    routed = inquiry.range_routes.exists()
    # A saved contact-only draft can still receive its first neighborhood needs.
    initial_creator = inquiry.created_by_id == user.pk and inquiry.lead_status == models.LeadStatus.PENDING and not routed
    if inquiry.lead_status == models.LeadStatus.PENDING and not initial_creator and not routed:
        raise PermissionDenied("درخواست در انتظار تأیید مدیر رنج است؛ ویرایش نیاز تا تأیید و ارجاع مجاز نیست.")
    if not initial_creator:
        _require_inquiry_owner(user, inquiry)
        if not routed:
            _accepted_owner(inquiry)
    _require_open_inquiry(inquiry)
    ensure_case_version(inquiry, data)
    raw_preferences = data.get("preferences", [])
    if not isinstance(raw_preferences, list) or not raw_preferences:
        raise ValidationError({"preferences": "حداقل یک نیاز با نوع معامله و بودجه لازم است."})
    if len(raw_preferences) > 12:
        raise ValidationError({"preferences": "حداکثر ۱۲ نیاز مجاز است."})
    validated = []
    existing_preferences = {pref.pk: pref for pref in inquiry.preferences.select_related("deal_type_version", "deal_type")}
    by_deal = {}
    for pref in existing_preferences.values():
        by_deal.setdefault(pref.deal_type_id, []).append(pref)
    submitted = []
    explicit_ids = set()
    incoming_counts = {}
    for item in raw_preferences:
        if not isinstance(item, dict):
            raise ValidationError({"preferences": "هر نیاز باید یک شیء معتبر باشد."})
        deal_id = _id_list([item.get('deal_type') or item.get('deal_type_id')], 'deal_type')[0]
        preference_id = _id_list([item['id']], 'id')[0] if item.get('id') is not None else None
        if preference_id is not None:
            if preference_id in explicit_ids or preference_id not in existing_preferences:
                raise ValidationError({'id': 'شناسه نیاز تکراری است یا به این درخواست تعلق ندارد.'})
            if existing_preferences[preference_id].deal_type_id != deal_id:
                raise ValidationError({'deal_type': 'برای تغییر نوع معامله، نیاز تازه ثبت کنید.'})
            explicit_ids.add(preference_id)
        incoming_counts[deal_id] = incoming_counts.get(deal_id, 0) + 1
        submitted.append((item, deal_id, preference_id))
    resolved = []
    for item, deal_id, preference_id in submitted:
        if preference_id is None:
            unmatched = [pref for pref in by_deal.get(deal_id, []) if pref.pk not in explicit_ids]
            if 'id' in item:
                pass  # Explicit null is a new row; only missing ID enables legacy inference.
            elif len(by_deal.get(deal_id, [])) == 1 and incoming_counts[deal_id] == 1 and unmatched:
                preference_id = unmatched[0].pk  # Compatibility with the old single-need payload.
            elif unmatched:
                raise ValidationError({'id': 'برای نیازهای هم‌نوع موجود، شناسه هر نیاز را ارسال کنید.'})
        resolved.append((item, deal_id, preference_id))
    from .registration_policy import require_registration_coverage, registration_options
    registration = registration_options(user)
    protected_ids = set()
    hidden_ids = set()
    pending_creator = inquiry.created_by_id == user.pk and inquiry.lead_status == models.LeadStatus.PENDING
    if not user_is_general_manager(user) and not pending_creator:
        from .range_routing import visible_routes, visible_inquiry_preferences
        # Parent access through one need never grants access to sibling needs.
        hidden_ids = set(existing_preferences) - set(visible_inquiry_preferences(
            user, inquiry.preferences.all()).values_list('pk', flat=True))
        protected_ids.update(hidden_ids)
        protected_ids.update(inquiry.range_routes.filter(criteria_active=True,
            preference__isnull=False).exclude(pk__in=visible_routes(user).values('pk'))
            .values_list('preference_id', flat=True))
    # The read response omits hidden siblings. Their omission is preservation,
    # never deletion; explicitly submitted hidden rows must still be unchanged.
    submitted_ids = {preference_id for _, _, preference_id in resolved}
    preserved_ids = hidden_ids - submitted_ids
    for pref_id, pref in existing_preferences.items():
        try:
            require_registration_coverage(user, pref.deal_type_id, list(pref.districts.values_list("pk", flat=True)), _options=registration)
            if not pref.deal_type.is_active:
                raise ValidationError("نوع معامله غیرفعال است.")
        except ValidationError:
            protected_ids.add(pref_id)
    for item, deal_type_id, preference_id in resolved:
        saved_preference = existing_preferences.get(preference_id)
        if preference_id in protected_ids:
            try:
                unchanged = _unchanged_saved_need(saved_preference, item)
            except ValidationError:
                unchanged = False
            if not unchanged:
                raise PermissionDenied("نیاز خارج از پوشش رنج شما قابل تغییر یا حذف نیست.")
            preserved_ids.add(preference_id)
            continue
        deal_type = DealType.objects.filter(pk=deal_type_id, is_active=True).first()
        if deal_type is None:
            raise ValidationError({"deal_type": "نوع معامله انتخاب‌شده فعال نیست."})
        version = DealTypeVersion.objects.filter(deal_type=deal_type, status=DealTypeVersion.Status.PUBLISHED).order_by("-version_number").first()
        if saved_preference and saved_preference.deal_type_version_id:
            version = saved_preference.deal_type_version
        if version is None:
            raise ValidationError({"deal_type": "نوع معامله فاقد نسخهٔ منتشرشده است."})
        min_amount = _amount(item.get("min_amount"), "min_amount")
        max_amount = _amount(item.get("max_amount"), "max_amount")
        max_deposit = _amount(item.get("max_deposit"), "max_deposit")
        max_monthly_rent = _amount(item.get("max_monthly_rent"), "max_monthly_rent")
        if min_amount is not None and max_amount is not None and min_amount > max_amount:
            raise ValidationError({"max_amount": "حداکثر بودجه نمی‌تواند از حداقل کمتر باشد."})
        min_area = _positive_int(item.get("min_area"), "min_area")
        max_area = _positive_int(item.get("max_area"), "max_area")
        if min_area is not None and max_area is not None and min_area > max_area:
            raise ValidationError({"max_area": "حداکثر متراژ نمی‌تواند از حداقل کمتر باشد."})
        min_rooms = _positive_int(item.get("min_rooms"), "min_rooms")
        criteria = dict(item.get("criteria") or {}) if isinstance(item.get("criteria") or {}, dict) else {}
        criteria["required"] = _normalize_required_conditions(item.get("required_conditions", criteria.get("required", [])))
        from .inquiry_budget import normalize_financial_limits
        criteria['financial_limits'] = normalize_financial_limits(item.get('financial_limits', criteria.get('financial_limits')), version)
        mapping = (version.behavior_snapshot or {}).get('financial_mapping', {})
        for target, values in (('sale_price', (min_amount, max_amount)), ('deposit', (max_deposit,)), ('monthly_rent', (max_monthly_rent,))):
            if not mapping.get(target) and any(value is not None for value in values):
                raise ValidationError({'preferences': 'بودجه باید با فیلدهای مالی نوع معامله انتخاب‌شده منطبق باشد.'})
        allowed_conditions = {'area', 'rooms', 'built_year', 'floor'} | {key for key in ('sale_price', 'deposit', 'monthly_rent', 'down_payment', 'owner_share') if mapping.get(key)}
        if any(condition['field'] not in allowed_conditions for condition in criteria['required']):
            raise ValidationError({'required_conditions': 'فیلد شرط با نوع معامله انتخاب‌شده سازگار نیست.'})
        for condition in criteria['required']:
            values = condition['value'] if condition['operator'] == 'IN' else [condition['value']]
            if not isinstance(values, list) or not values or len(values) > 100:
                raise ValidationError({'required_conditions': 'مقدار شرط باید عدد یا فهرست معتبر اعداد باشد.'})
            for value in values:
                try:
                    number = Decimal(str(value))
                    if isinstance(value, bool) or not number.is_finite() or abs(number) >= Decimal('1e18'):
                        raise ValueError()
                    if condition['field'] != 'floor' and number < 0:
                        raise ValueError()
                    if condition['field'] == 'owner_share' and number > 100:
                        raise ValueError()
                    if condition['field'] != 'owner_share' and number != number.to_integral_value():
                        raise ValueError()
                except (ValueError, TypeError, ArithmeticError):
                    raise ValidationError({'required_conditions': 'مقدار عددی شرط با نوع فیلد سازگار نیست.'})


        if min_rooms is not None:
            criteria["min_rooms"] = min_rooms
        validated.append(
            {
                "_preference_id": preference_id,
                "deal_type": deal_type,
                "deal_type_version": version,
                "min_amount": min_amount,
                "max_amount": max_amount,
                "max_deposit": max_deposit,
                "max_monthly_rent": max_monthly_rent,
                "min_area": min_area,
                "max_area": max_area,
                "criteria": criteria,
                "districts": _id_list(item.get("districts"), "districts"),
                "property_types": _id_list(item.get("property_types"), "property_types"),
            }
        )
    if protected_ids - preserved_ids:
        raise PermissionDenied("نیاز خارج از پوشش رنج شما قابل تغییر یا حذف نیست.")
    for item in validated:
        require_registration_coverage(user, item['deal_type'].pk, item['districts'], _options=registration)
    previous_stage = inquiry_stage(inquiry)
    existing = dict(existing_preferences)
    for pref_id in preserved_ids:
        existing.pop(pref_id, None)
    for item in validated:
        preference_id = item.pop('_preference_id')
        districts = item.pop("districts")
        property_types = item.pop("property_types")
        pref = existing.pop(preference_id, None)
        if pref is None:
            pref = models.InquiryPreference.objects.create(inquiry=inquiry, **item)
        else:
            for field, value in item.items():
                setattr(pref, field, value)
            pref.save()
        pref.districts.set(districts)
        pref.property_types.set(property_types)
    for stale in existing.values():
        stale.delete()
    from .range_routing import sync_inquiry_routes
    sync_inquiry_routes(inquiry.pk, actor=user, defer_work=bool(initial_submission and defer_initial_work), defer_unassigned=True)
    inquiry.needs_confirmed_at = timezone.now()
    inquiry.version += 1
    inquiry.save(update_fields=["needs_confirmed_at", "version", "updated_at"])
    from .inquiry_work_tasks import sync_main_inquiry_task
    if not (initial_submission and defer_initial_work):
        sync_main_inquiry_task(inquiry, user)
    record_transition("INQUIRY", inquiry.pk, previous_stage, inquiry_stage(inquiry), user, "ثبت نیاز و بودجه")
    return inquiry


def _amount(raw, field):
    if raw in (None, ""):
        return None
    if isinstance(raw, bool):
        raise ValidationError({field: "مبلغ باید عدد صحیح تومان باشد."})
    try:
        value = Decimal(str(raw))
    except Exception:
        raise ValidationError({field: "مبلغ باید عدد صحیح تومان باشد."})
    if not value.is_finite() or value < 0 or value >= Decimal("1e18") or value != value.to_integral_value():
        raise ValidationError({field: "مبلغ باید عدد صحیح نامنفی تومان باشد."})
    return value


def _positive_int(raw, field):
    if raw in (None, ""):
        return None
    if isinstance(raw, bool):
        raise ValidationError({field: "مقدار باید عدد صحیح نامنفی باشد."})
    try:
        decimal_value = Decimal(str(raw))
        if not decimal_value.is_finite() or decimal_value < 0 or decimal_value != decimal_value.to_integral_value() or decimal_value > 2147483647:
            raise ValueError()
        value = int(decimal_value)
    except (TypeError, ValueError, ArithmeticError):
        raise ValidationError({field: "مقدار باید عدد صحیح نامنفی باشد."})
    return value


def _id_list(raw, field):
    if raw in (None, ""):
        return []
    if not isinstance(raw, list):
        raise ValidationError({field: "فهرست شناسه‌ها معتبر نیست."})
    values = []
    for item in raw:
        text = str(item).strip()
        if isinstance(item, bool) or not text.isdecimal() or len(text) > 19 or not 0 < int(text) <= 9223372036854775807:
            raise ValidationError({field: "فهرست شناسه‌ها معتبر نیست."})
        values.append(int(text))
    return values


def _condition_result(property_file, property_obj, condition):
    field = condition.get("field") or ""
    operator = condition.get("operator") or "EQ"
    expected = condition.get("value")
    source = {
        "area": property_obj.area,
        "rooms": property_obj.rooms,
        "built_year": property_obj.built_year,
        "floor": property_obj.floor,
        "sale_price": property_file.sale_price,
        "deposit": property_file.deposit,
        "monthly_rent": property_file.monthly_rent,
    }.get(field)
    if getattr(property_file, 'deal_type_version', None) is not None:
        from apps.basics.deal_behaviors import mapped_terms
        mapped = mapped_terms(property_file.deal_type_version, property_file.terms or {})
        if field in ('sale_price', 'deposit', 'monthly_rent', 'down_payment', 'owner_share'):
            source = mapped.get(field)
    if source is None:
        return None
    try:
        if operator == "GTE":
            return Decimal(str(source)) >= Decimal(str(expected))
        if operator == "LTE":
            return Decimal(str(source)) <= Decimal(str(expected))
        if operator == "IN":
            return Decimal(str(source)) in [Decimal(str(item)) for item in (expected or [])]
        return Decimal(str(source)) == Decimal(str(expected))
    except Exception:
        return None


def introduction_listing_candidates(inquiry, user, search=""):
    queryset = _active_listing_for_matching(user)
    if not inquiry.needs_confirmed_at or inquiry.lead_status != models.LeadStatus.ACCEPTED or not _routing_ready(inquiry) or inquiry.status != models.CaseStatus.ACTIVE:
        return queryset.none()
    queryset = queryset.filter(deal_type_id__in=inquiry.preferences.values("deal_type_id"))
    from .range_routing import routed_listing_filter, available_routed_supply
    if inquiry.range_routes.exists():
        queryset = queryset.filter(routed_listing_filter(inquiry, user))
    queryset = available_routed_supply(queryset)
    text = str(search or "").strip()[:200]
    if text:
        query = Q(title__icontains=text) | Q(property__title__icontains=text) | Q(property__neighborhood__icontains=text) | Q(property__internal_code__icontains=text)
        if text.isdecimal() and len(text) <= 19 and int(text) <= 9223372036854775807:
            query |= Q(pk=int(text))
        queryset = queryset.filter(query)
    return queryset.order_by("-pk")


def match_listings(inquiry_id, user=None, *, listing_ids=None):
    inquiry = models.Inquiry.objects.select_related("contact").get(pk=inquiry_id)
    if inquiry.status != models.CaseStatus.ACTIVE or not inquiry.needs_confirmed_at or inquiry.lead_status != models.LeadStatus.ACCEPTED or not _routing_ready(inquiry):
        return []
    preferences = list(inquiry.preferences.select_related("deal_type", "deal_type_version").prefetch_related("districts", "property_types").order_by('pk'))
    district_ids_by_preference = {pref.pk: {district.pk for district in pref.districts.all()} for pref in preferences}
    property_type_ids_by_preference = {pref.pk: {kind.pk for kind in pref.property_types.all()} for pref in preferences}
    preference_labels = {}
    for ordinal, preference in enumerate(preferences, 1):
        label = f'نیاز {ordinal} · {preference.deal_type.display_name}'
        if preference.min_area is not None:
            label += f' · حداقل {preference.min_area} متر'
        if preference.max_area is not None:
            label += f' · حداکثر {preference.max_area} متر'
        preference_labels[preference.pk] = label
    results = []
    candidates = _active_listing_for_matching(user or inquiry.created_by).filter(deal_type_id__in=[pref.deal_type_id for pref in preferences])
    from .range_routing import routed_listing_filter, available_routed_supply, assigned_inquiry_routes, visible_routes
    if inquiry.range_routes.exists():
        candidates = candidates.filter(routed_listing_filter(inquiry, user))
    candidates = available_routed_supply(candidates)
    scoped_routes = assigned_inquiry_routes(inquiry).filter(pk__in=visible_routes(user or inquiry.created_by).values('pk'))
    route_agents = {(route.preference_id, route.district_id): route.assigned_to for route in scoped_routes.select_related("assigned_to")}
    if listing_ids is not None:
        candidates = candidates.filter(pk__in=listing_ids)
    introduction_states = {}
    for preference_id, listing_id, state in models.Introduction.objects.filter(inquiry=inquiry).values_list("preference_id_snapshot", "property_file_id", "status"):
        introduction_states.setdefault((preference_id, listing_id), set()).add(state)
    pairs = ((property_file, pref) for property_file in candidates for pref in preferences
             if pref.deal_type_id == property_file.deal_type_id
             and (pref.pk, property_file.property.district_id) in route_agents)
    for property_file, pref in pairs:
        reasons = []
        blockers = []
        property_obj = property_file.property
        reasons.append({"label": "نوع معامله", "passed": pref is not None, "detail": property_file.deal_type.display_name if property_file.deal_type_id else "نامشخص"})
        if pref is None:
            blockers.append("نوع معامله در نیاز متقاضی نیست")
        else:
            district_ids = district_ids_by_preference[pref.pk]
            property_type_ids = property_type_ids_by_preference[pref.pk]
            district_passed = not district_ids or property_obj.district_id in district_ids
            reasons.append({"label": "منطقه", "passed": district_passed, "detail": property_obj.district.display_name if property_obj.district_id else "منطقه ثبت نشده"})
            if not district_passed:
                blockers.append("منطقه با مناطق مطلوب منطبق نیست")
            type_passed = not property_type_ids or (property_obj.property_type_ref_id and property_obj.property_type_ref_id in property_type_ids)
            reasons.append({"label": "نوع ملک", "passed": type_passed, "detail": property_obj.get_property_type_display()})
            if not type_passed:
                blockers.append("نوع ملک با انواع مطلوب منطبق نیست")
            min_area = pref.min_area
            max_area = pref.max_area
            area_passed = (min_area is None or property_obj.area >= min_area) and (max_area is None or property_obj.area <= max_area)
            reasons.append({"label": "متراژ", "passed": area_passed, "detail": f"{property_obj.area} متر"})
            if not area_passed:
                blockers.append("متراژ در بازه نیاز نیست")
            min_rooms = (pref.criteria or {}).get("min_rooms")
            rooms_passed = not min_rooms or property_obj.rooms >= int(min_rooms)
            reasons.append({"label": "تعداد اتاق", "passed": rooms_passed, "detail": f"{property_obj.rooms} خواب"})
            if not rooms_passed:
                blockers.append("تعداد اتاق کمتر از نیاز است")
            budget_passed, budget_detail = _budget_result(pref, property_file)
            reasons.append({"label": "بودجه", "passed": budget_passed, "detail": budget_detail})
            if not budget_passed:
                blockers.append("مبلغ یا ودیعه خارج از بودجه است")
            for condition in (pref.criteria or {}).get("required", []):
                outcome = _condition_result(property_file, property_obj, condition)
                reasons.append({"label": f"شرط ضروری: {condition.get('label')}", "passed": bool(outcome), "detail": "بررسی‌نشده" if outcome is None else ""})
                if outcome is not True:
                    blockers.append(f"شرط ضروری برقرار نیست: {condition.get('label')}")
        passed_count = sum(1 for reason in reasons if reason["passed"])
        percent = int(round(passed_count * 100 / len(reasons))) if reasons else 0
        prior_states = introduction_states.get((pref.pk, property_file.pk), set())
        already_introduced = models.Introduction.Status.OPEN in prior_states
        results.append(
            {
                "preference": pref.pk,
                "preference_id": pref.pk,
                "preference_label": preference_labels[pref.pk],
                "property_file_id": property_file.pk,
                "listing_id": property_file.pk,
                "property_id": property_file.property_id,
                "title": property_file.title,
                "property_title": property_obj.title,
                "district": property_obj.district.display_name if property_obj.district_id else property_obj.neighborhood,
                "area": property_obj.area,
                "deal_type": property_file.deal_type_id,
                "deal_type_name": property_file.deal_type.display_name if property_file.deal_type_id else "",
                "sale_price": property_file.sale_price,
                "deposit": property_file.deposit,
                "monthly_rent": property_file.monthly_rent,
                "matched": not blockers,
                "match_percent": 100 if not blockers else max(0, min(percent, 99)),
                "reasons": reasons,
                "blockers": blockers,
                "already_introduced": already_introduced,
                "previously_introduced": bool(prior_states),
                "buyer_consultant_id": getattr(route_agents.get((pref.pk, property_obj.district_id)), 'pk', None),
                "buyer_consultant_name": _user_name(route_agents.get((pref.pk, property_obj.district_id))),
                "seller_consultant_name": _user_name(property_file.assigned_to or property_obj.consultant),
                "snapshot": property_file_snapshot(property_file),
            }
        )
    results.sort(key=lambda item: (-item["match_percent"], item["property_file_id"], item["preference"]))
    return results



def _user_name(user):
    if not user:
        return ""
    return staff_display_name(user)


def _budget_result(pref, property_file):
    mapping = _deal_policy(property_file)["financial_mapping"]
    from apps.basics.deal_behaviors import mapped_terms
    from .inquiry_budget import financial_limits_match
    values = mapped_terms(property_file.deal_type_version, property_file.terms or {})
    checks = []
    for target, lower, upper in (
        ('sale_price', pref.min_amount, pref.max_amount),
        ('deposit', None, pref.max_deposit),
        ('monthly_rent', None, pref.max_monthly_rent),
    ):
        if lower is None and upper is None:
            continue
        if target not in mapping:
            checks.append(False)
            continue
        checks.append(financial_limits_match({target:{"min":lower,"max":upper}}, values))
    limits = (pref.criteria or {}).get('financial_limits', {})
    if limits:
        checks.append(financial_limits_match(limits, values))
    if not checks:
        return True, "بدون سقف بودجه"
    return all(checks), "در بازه بودجه" if all(checks) else "خارج از بازه بودجه"


@transaction.atomic
def introduce_listing(inquiry_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "introduction.manage")
    inquiry = _lock_inquiry(inquiry_id)
    _require_inquiry_owner(user, inquiry)
    _require_confirmed_inquiry(inquiry)
    if inquiry.acceptance_status != models.AcceptanceStatus.ACCEPTED and not user_is_general_manager(user):
        raise ValidationError({"acceptance_status": "معرفی فقط برای مسئول پذیرفته‌شده ممکن است."})
    before_stage = inquiry_stage(inquiry)
    listing_id = data.get("listing_id") or data.get("property_file_id") or data.get("property_file") or data.get("listing")
    property_file = get_object_or_404(_active_listing_for_matching(user), pk=listing_id)
    if property_file.status != PropertyFile.Status.ACTIVE or property_file.property.review_status != Property.ReviewStatus.APPROVED:
        raise ValidationError({"listing_id": "فایل انتخاب‌شده فعال و قابل عرضه نیست."})
    preference = _listing_preference(inquiry, property_file, data.get('preference', data.get('preference_id')))
    from .range_routing import consultant_for_listing
    buyer = consultant_for_listing(inquiry, property_file, user, preference_id=preference.pk)
    existing = models.Introduction.objects.filter(
        inquiry=inquiry,
        property_file=property_file,
        preference_id_snapshot=preference.pk,
        status=models.Introduction.Status.OPEN,
    ).first()
    if existing:
        return existing, False
    snapshot = property_file_snapshot(property_file)
    snapshot["property_title"] = property_file.property.title
    snapshot["district"] = property_file.property.district.display_name if property_file.property.district_id else property_file.property.neighborhood
    snapshot["area"] = property_file.property.area
    snapshot["rooms"] = property_file.property.rooms
    snapshot["deal_type_name"] = property_file.deal_type.display_name if property_file.deal_type_id else ""
    seller = property_file.assigned_to or property_file.property.consultant
    try:
        with transaction.atomic():
            intro = models.Introduction.objects.create(
                inquiry=inquiry,
                preference=preference,
                preference_id_snapshot=preference.pk,
                property_file=property_file,
                introduced_terms_snapshot=snapshot,
                introduced_by=user,
                buyer_consultant=buyer,
                seller_consultant=seller,
            )
    except IntegrityError:
        return models.Introduction.objects.get(inquiry=inquiry, property_file=property_file, preference_id_snapshot=preference.pk, status=models.Introduction.Status.OPEN), False
    from apps.followups.models import FollowUp, FollowUpType

    from ..automation import work_spec
    context = {'code': inquiry.code, 'listing': property_file.title, 'deal_type': str(property_file.deal_type)}
    response_copy = work_spec('introduction_response', 'followup', context)
    response_due = timezone.now() + timezone.timedelta(days=2)
    if response_copy['enabled']:
        followup = FollowUp.objects.create(
            title=response_copy['title'],
            follow_up_type=FollowUpType.CALL,
            consultant=buyer,
            created_by=user,
            contact=inquiry.contact,
            contact_name=inquiry.contact.full_name if inquiry.contact_id else "",
            inquiry=inquiry,
            introduction=intro,
            origin=FollowUp.Origin.AUTOMATIC,
            purpose=FollowUp.Purpose.INTRODUCTION_RESPONSE,
            property=property_file.property,
            scheduled_at=response_due,
            notes=response_copy['description'],
        )
    response_task = make_task(
        '', buyer, user, response_due,
        property_obj=property_file.property, inquiry=inquiry,
        automation_key='introduction_response', automation_context=context)
    if response_task:
        response_task.workflow_introduction = intro
        response_task.workflow_purpose = Task.WorkflowPurpose.INTRO_RESPONSE
        response_task.save(update_fields=['workflow_introduction', 'workflow_purpose', 'updated_at'])
    if response_copy['enabled']:
        followup.linked_task = response_task
        followup.save(update_fields=['linked_task'])
    if seller and seller.pk != user.pk:
        notify_workflow_event(
            [seller],
            title="معرفی فایل به متقاضی",
            message=f"فایل {property_file.title} برای درخواست {inquiry.code} معرفی شد.",
            metadata={"subject_type": "INTRODUCTION", "subject_id": intro.pk},
            event_kind='introduction_created', event_key_prefix=f"introduction:{intro.pk}",
        )
    from .range_work import complete_introduction_search
    complete_introduction_search(intro, user)
    record_transition("INQUIRY", inquiry.pk, before_stage, inquiry_stage(inquiry), user, "معرفی فایل", operation_id=f"introduction:{intro.pk}")
    from .inquiry_work_tasks import sync_main_inquiry_task
    sync_main_inquiry_task(inquiry, user)
    return intro, True


@transaction.atomic
def update_introduction(intro_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "introduction.manage")
    candidate = get_object_or_404(models.Introduction, pk=intro_id)
    inquiry = _lock_inquiry(candidate.inquiry_id)
    intro = models.Introduction.objects.select_for_update(of=("self",)).select_related("inquiry", "property_file").get(pk=intro_id)
    _require_existing_introduction_access(intro)
    participants = {intro.buyer_consultant_id, intro.seller_consultant_id, intro.introduced_by_id} - {None}
    if not user_is_general_manager(user) and user.pk not in participants and not can_manage_introduction_route(user, intro):
        raise PermissionDenied("شما اجازه ثبت بازخورد این معرفی را ندارید.")
    ensure_case_version(intro, data)
    if intro.status == models.Introduction.Status.CLOSED and data.get('customer_interest') and data.get('customer_interest') != intro.customer_interest:
        raise ValidationError({'customer_interest': 'بازگرداندن نظر معرفی بسته‌شده فقط از لینک اختصاصی متقاضی مجاز است.'})
    from .introduction_availability import introduction_state
    if data.get('customer_interest') and introduction_state(intro) != 'AVAILABLE':
        raise ValidationError({'customer_interest': 'این ملک در محدوده معرفی فعال نیست؛ نظر آن قابل تغییر نیست.'})
    interest = str(data.get("customer_interest") or "").upper()
    if interest and interest not in models.Introduction.Interest.values:
        raise ValidationError({"customer_interest": "علاقه متقاضی معتبر نیست."})
    rejection_reason = str(data.get("rejection_reason") or "").strip()
    feedback = str(data.get("feedback") or "").strip()
    before_stage = inquiry_stage(inquiry)
    if interest:
        intro.customer_interest = interest
    if rejection_reason:
        intro.rejection_reason = rejection_reason[:2000]
    if feedback:
        intro.feedback = feedback[:5000]
    if interest == models.Introduction.Interest.NOT_INTERESTED:
        intro.status = models.Introduction.Status.CLOSED
    intro.version += 1
    intro.save(update_fields=["customer_interest", "rejection_reason", "feedback", "status", "version", "updated_at"])
    from .introduction_followups import settle_introduction_response, settle_introduction_work
    if interest in (models.Introduction.Interest.INTERESTED, models.Introduction.Interest.NOT_INTERESTED):
        settle_introduction_response(intro, actor=user, source='crm', interest=interest)
    if interest == models.Introduction.Interest.NOT_INTERESTED:
        settle_introduction_work(intro, actor=user, reason='عدم علاقه متقاضی')
        for viewing in models.Viewing.objects.select_for_update().filter(introduction=intro, completed_at__isnull=True).exclude(result=models.Viewing.Result.CANCELLED):
            _cancel_viewing_record(viewing, user, f"عدم علاقه متقاضی: {rejection_reason}" if rejection_reason else "عدم علاقه متقاضی")
    record_transition("INQUIRY", inquiry.pk, before_stage, inquiry_stage(inquiry), user, "ثبت بازخورد معرفی", operation_id=f"introduction:{intro.pk}")
    from .inquiry_work_tasks import sync_main_inquiry_task
    sync_main_inquiry_task(inquiry, user)
    from .introduction_steps import sync_introduction_steps
    sync_introduction_steps(intro, user)
    return intro


@transaction.atomic
def schedule_viewing(user, data):
    require_permission(user, "viewing.manage")
    intro_id = data.get("introduction")
    visible_intro = get_object_or_404(models.Introduction, pk=intro_id)
    # Serialize all viewing creations for the inquiry, including different introduction cycles.
    inquiry = _lock_inquiry(visible_intro.inquiry_id)
    intro = models.Introduction.objects.select_for_update(of=("self",)).select_related("inquiry", "property_file__property").get(pk=visible_intro.pk)
    _require_confirmed_inquiry(inquiry)
    if intro.status != models.Introduction.Status.OPEN:
        raise ValidationError({"introduction": "این معرفی بسته شده است."})
    if intro.customer_interest != models.Introduction.Interest.INTERESTED:
        raise ValidationError({"introduction": "ابتدا علاقه‌مندی متقاضی به این فایل را ثبت کنید."})
    if intro.property_file.status != PropertyFile.Status.ACTIVE or intro.property_file.property.review_status != Property.ReviewStatus.APPROVED:
        raise ValidationError({"introduction": "فایل مرتبط فعال و قابل عرضه نیست."})
    _require_existing_introduction_access(intro)
    participants = {intro.buyer_consultant_id, intro.seller_consultant_id, intro.introduced_by_id} - {None}
    manager = user_is_general_manager(user) or can_manage_introduction_route(user, intro)
    if not manager and user.pk not in participants:
        raise PermissionDenied("فقط مدیر رنج یا کارشناس معرفی‌شده می‌تواند بازدید ثبت کند.")
    scheduled_at = parse_dt(data.get("scheduled_at"), "scheduled_at", required=True)
    if scheduled_at < timezone.now() - timezone.timedelta(days=1):
        raise ValidationError({"scheduled_at": "زمان بازدید نمی‌تواند در گذشته باشد."})
    assigned = None
    if data.get("assigned_to"):
        assigned = get_object_or_404(User, pk=data.get("assigned_to"), is_active=True)
        if not manager and assigned.pk not in participants:
            raise PermissionDenied("مسئول بازدید باید یکی از کارشناسان معرفی‌شده باشد.")
    assigned = assigned or intro.buyer_consultant or user
    companion = None
    if data.get("companion"):
        companion = get_object_or_404(User, pk=data.get("companion"), is_active=True)
    before_stage = inquiry_stage(inquiry)
    existing_viewings = models.Viewing.objects.exclude(result=models.Viewing.Result.CANCELLED)
    duplicate = existing_viewings.filter(introduction=intro, scheduled_at=scheduled_at, completed_at__isnull=True).first()
    if duplicate:
        return duplicate, False
    if existing_viewings.filter(introduction__inquiry=inquiry, introduction__property_file_id=intro.property_file_id).exists():
        raise ValidationError({"introduction": "برای این درخواست و فایل عرضه، بازدید قبلاً ثبت شده است."})
    viewing = models.Viewing.objects.create(
        introduction=intro,
        scheduled_at=scheduled_at,
        assigned_to=assigned,
        companion_id=companion.pk if companion else None,
        notes=str(data.get("notes") or "")[:2000],
    )
    task = make_task(
        f"بازدید {inquiry.code} — {intro.property_file.title}",
        assigned,
        user,
        scheduled_at,
        property_obj=intro.property_file.property,
        task_type=Task.TaskType.VIEWING,
        inquiry=inquiry,
        automation_key='viewing_result', automation_context={'code': inquiry.code, 'listing': intro.property_file.title, 'deal_type': str(intro.property_file.deal_type)},
    )
    viewing.task = task
    viewing.save(update_fields=["task"])
    from .introduction_followups import settle_introduction_work
    settle_introduction_work(intro, actor=user, reason='زمان بازدید ثبت شد؛ دریافت نظر معرفی دیگر لازم نیست.', coordination_completed=True)
    notify_workflow_event(
        [assigned],
        title="بازدید برنامه‌ریزی‌شده",
        message=f"بازدید درخواست {inquiry.code} برای {intro.property_file.title} ثبت شد.",
        metadata={"subject_type": "VIEWING", "subject_id": viewing.pk},
        event_kind='viewing_scheduled', event_key_prefix=f"viewing:{viewing.pk}",
    )
    record_transition("INQUIRY", inquiry.pk, before_stage, inquiry_stage(inquiry), user, "ثبت زمان بازدید", operation_id=f"viewing:{viewing.pk}")
    from .inquiry_work_tasks import sync_main_inquiry_task
    sync_main_inquiry_task(inquiry, user)
    from .introduction_steps import sync_introduction_steps
    sync_introduction_steps(intro, user)
    return viewing, True


def _locked_viewing_action(viewing_id, user):
    require_permission(user, "viewing.manage")
    candidate = get_object_or_404(models.Viewing.objects.select_related("introduction"), pk=viewing_id)
    inquiry = _lock_inquiry(candidate.introduction.inquiry_id)
    intro = models.Introduction.objects.select_for_update().get(pk=candidate.introduction_id)
    viewing = models.Viewing.objects.select_for_update(of=("self",)).select_related("task").get(pk=viewing_id)
    _require_existing_introduction_access(intro)
    participants = {viewing.assigned_to_id, intro.buyer_consultant_id, intro.seller_consultant_id, intro.introduced_by_id} - {None}
    if not user_is_general_manager(user) and user.pk not in participants and not can_manage_introduction_route(user, intro):
        raise PermissionDenied("فقط مسئول بازدید یا مدیر رنج می‌تواند این اقدام را انجام دهد.")
    return viewing, intro, inquiry


def _cancel_viewing_record(viewing, user, reason):
    if viewing.completed_at or viewing.result == models.Viewing.Result.CANCELLED:
        return viewing
    inquiry = viewing.introduction.inquiry
    before_stage = inquiry_stage(inquiry)
    viewing.result = models.Viewing.Result.CANCELLED
    viewing.cancelled_at = timezone.now()
    viewing.cancellation_reason = reason[:2000]
    viewing.version += 1
    viewing.save(update_fields=["result", "cancelled_at", "cancellation_reason", "version", "updated_at"])
    if viewing.task_id:
        task = Task.objects.select_for_update().get(pk=viewing.task_id)
        if task.status in (Task.Status.PENDING, Task.Status.IN_PROGRESS):
            task.status = Task.Status.CANCELLED
            task.completed_at = None
            task.save(update_fields=["status", "completed_at", "updated_at"])
    record_transition("INQUIRY", inquiry.pk, before_stage, inquiry_stage(inquiry), user, f"لغو بازدید {viewing.pk}: {reason}")
    from .introduction_steps import sync_introduction_steps
    sync_introduction_steps(viewing.introduction, user)
    return viewing


@transaction.atomic
def cancel_viewing(viewing_id, user, data):
    viewing, intro, inquiry = _locked_viewing_action(viewing_id, user)
    ensure_case_version(viewing, data)
    if viewing.result == models.Viewing.Result.CANCELLED:
        return viewing
    if viewing.completed_at:
        raise ValidationError({"viewing": "بازدید دارای نتیجه، سابقه انجام‌شده است و لغو نمی‌شود."})
    return _cancel_viewing_record(viewing, user, str(data.get("reason") or "لغو توسط مسئول بازدید").strip())


@transaction.atomic
def reschedule_viewing(viewing_id, user, data):
    viewing, intro, inquiry = _locked_viewing_action(viewing_id, user)
    _require_open_inquiry(inquiry)
    ensure_case_version(viewing, data)
    if viewing.completed_at or viewing.result == models.Viewing.Result.CANCELLED or intro.status != models.Introduction.Status.OPEN:
        raise ValidationError({"viewing": "فقط بازدید باز و انجام‌نشده قابل تغییر زمان است."})
    scheduled_at = parse_dt(data.get("scheduled_at"), "scheduled_at", required=True)
    if scheduled_at <= timezone.now():
        raise ValidationError({"scheduled_at": "زمان جدید بازدید باید در آینده باشد."})
    if scheduled_at == viewing.scheduled_at:
        return viewing
    reason = str(data.get("reason") or "تغییر زمان توسط مسئول").strip()[:2000]
    viewing.reschedule_history = [*(viewing.reschedule_history or []), {"from":viewing.scheduled_at.isoformat(), "to":scheduled_at.isoformat(), "reason":reason, "actor_id":user.pk, "at":timezone.now().isoformat()}]
    viewing.scheduled_at = scheduled_at
    viewing.version += 1
    viewing.save(update_fields=["scheduled_at", "reschedule_history", "version", "updated_at"])
    if viewing.task_id:
        task = Task.objects.select_for_update().get(pk=viewing.task_id)
        if task.status in (Task.Status.PENDING, Task.Status.IN_PROGRESS):
            task.due_at = scheduled_at
            task.due_date = timezone.localtime(scheduled_at, ZoneInfo("Asia/Tehran")).date()
            task.save(update_fields=["due_date", "due_at", "updated_at"])
    record_transition("INQUIRY", inquiry.pk, inquiry_stage(inquiry), inquiry_stage(inquiry), user, f"تغییر زمان بازدید {viewing.pk}: {reason}")
    from .introduction_steps import sync_introduction_steps
    sync_introduction_steps(intro, user)
    return viewing


@transaction.atomic
def complete_viewing(viewing_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    viewing, intro, inquiry = _locked_viewing_action(viewing_id, user)
    if viewing.result == models.Viewing.Result.CANCELLED:
        raise ValidationError({"result": "این بازدید لغو شده است و نتیجه بازدید برای آن ثبت نمی‌شود."})
    result = str(data.get("result") or "").upper()
    if result not in (models.Viewing.Result.INTERESTED, models.Viewing.Result.NOT_INTERESTED):
        raise ValidationError({"result": "نتیجه بازدید نامعتبر است."})
    notes = str(data.get("notes") or "").strip()
    if viewing.completed_at is not None:
        if viewing.result == result:
            return viewing, False
        raise ValidationError({"result": "نتیجه این بازدید قبلاً ثبت شده است."})
    viewing.result = result
    viewing.notes = notes[:5000]
    viewing.completed_at = timezone.now()
    viewing.reschedule_history = [*(viewing.reschedule_history or []), {
        "from": viewing.scheduled_at.isoformat(),
        "to": viewing.completed_at.isoformat(),
        "reason": "ثبت زمان انجام واقعی هم‌زمان با ثبت نتیجه بازدید",
        "actor_id": user.pk,
        "at": viewing.completed_at.isoformat(),
        "event": "COMPLETED",
    }]
    viewing.scheduled_at = viewing.completed_at
    viewing.version += 1
    viewing.save(update_fields=["result", "notes", "scheduled_at", "reschedule_history", "completed_at", "version", "updated_at"])
    from .introduction_followups import settle_introduction_work
    settle_introduction_work(intro, actor=user, reason='نتیجه بازدید ثبت شد؛ پیگیری مقدماتی معرفی دیگر لازم نیست.', coordination_completed=True)
    if viewing.task_id:
        task = Task.objects.select_for_update().get(pk=viewing.task_id)
        if task.status != Task.Status.COMPLETED:
            task.status = Task.Status.COMPLETED
            task.completed_at = viewing.completed_at
            task.due_date = timezone.localtime(viewing.completed_at, ZoneInfo("Asia/Tehran")).date()
            task.save(update_fields=["status", "completed_at", "due_date", "updated_at"])
    if result == models.Viewing.Result.INTERESTED:
        intro.customer_interest = models.Introduction.Interest.INTERESTED
        intro.save(update_fields=["customer_interest", "updated_at"])
    else:
        intro.customer_interest = models.Introduction.Interest.NOT_INTERESTED
        intro.status = models.Introduction.Status.CLOSED
        intro.rejection_reason = notes or "فایل در بازدید مورد پسند متقاضی نبود."
        intro.feedback = notes or intro.feedback
        intro.save(update_fields=["customer_interest", "status", "rejection_reason", "feedback", "updated_at"])
        for pending in models.Viewing.objects.select_for_update().filter(introduction=intro, completed_at__isnull=True).exclude(result=models.Viewing.Result.CANCELLED):
            _cancel_viewing_record(pending, user, f"عدم علاقه متقاضی: {intro.rejection_reason}")
    record_transition("INQUIRY", inquiry.pk, "viewings", "viewings", user, "ثبت نتیجه بازدید", operation_id=f"viewing:{viewing.pk}")
    from .inquiry_work_tasks import sync_main_inquiry_task
    sync_main_inquiry_task(inquiry, user)
    from .introduction_steps import sync_introduction_steps
    sync_introduction_steps(intro, user)
    return viewing, True


def _meeting_window(data, assigned_to_id, exclude_deal_id=None):
    start = parse_dt(data.get('meeting_at'), 'meeting_at', required=True)
    end = parse_dt(data.get('meeting_ends_at'), 'meeting_ends_at', required=True)
    if start <= timezone.now():
        raise ValidationError({'meeting_at': 'زمان جلسه باید در آینده باشد.'})
    if end <= start:
        raise ValidationError({'meeting_ends_at': 'پایان جلسه باید بعد از شروع آن باشد.'})
    if not assigned_to_id:
        raise ValidationError({'assigned_to': 'مسئول مذاکره مشخص نیست.'})
    User.objects.select_for_update().get(pk=assigned_to_id)
    collisions = models.Deal.objects.filter(assigned_to_id=assigned_to_id,
        stage__in=(models.Deal.Stage.NEGOTIATION, models.Deal.Stage.AGREED),
        inquiry__status=models.CaseStatus.ACTIVE, meeting_at__lt=end, meeting_ends_at__gt=start)
    if exclude_deal_id:
        collisions = collisions.exclude(pk=exclude_deal_id)
    if collisions.exists():
        raise ValidationError({'meeting_at': 'این زمان با جلسه مذاکره دیگری برای مسئول پرونده تداخل دارد؛ ساعت دیگری انتخاب کنید.'})
    return start, end


@transaction.atomic
def create_deal(user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "deal.manage")
    intro_id = data.get("introduction") or data.get("introduction_id")
    viewing_id = data.get("viewing") or data.get("viewing_id")
    introduction = None
    viewing = None
    if viewing_id:
        viewing = get_object_or_404(models.Viewing.objects.select_related("introduction__inquiry"), pk=viewing_id)
        introduction = viewing.introduction
        if viewing.completed_at is None:
            raise ValidationError({"viewing": "ابتدا نتیجه بازدید را ثبت کنید."})
        if viewing.result == models.Viewing.Result.NOT_INTERESTED:
            raise ValidationError({"viewing": "نتیجه بازدید عدم تمایل متقاضی است؛ مذاکره قابل شروع نیست."})
    elif intro_id:
        introduction = get_object_or_404(models.Introduction.objects.select_related("inquiry"), pk=intro_id)
    else:
        raise ValidationError({"introduction": "معرفی یا بازدید مبنا انتخاب نشده است."})
    inquiry = _lock_inquiry(introduction.inquiry_id)
    introduction = models.Introduction.objects.select_for_update(of=('self',)).select_related('property_file__property').get(pk=introduction.pk)
    _require_confirmed_inquiry(inquiry)
    if introduction.status != models.Introduction.Status.OPEN:
        raise ValidationError({"introduction": "این معرفی بسته شده است."})
    property_file = introduction.property_file
    Property.objects.select_for_update().get(pk=property_file.property_id)
    property_file.refresh_from_db()
    if property_file.status != PropertyFile.Status.ACTIVE or property_file.property.review_status != Property.ReviewStatus.APPROVED:
        raise ValidationError({"introduction": "فایل انتخاب‌شده فعال و قابل معامله نیست."})
    _require_existing_introduction_access(introduction)
    if not user_is_general_manager(user) and not can_manage_introduction_route(user, introduction):
        participants = {introduction.buyer_consultant_id, introduction.seller_consultant_id, introduction.introduced_by_id} - {None}
        if user.pk not in participants:
            raise PermissionDenied("شما اجازه شروع مذاکره برای این معرفی را ندارید.")
    existing = models.Deal.objects.filter(
        inquiry=inquiry,
        introduction=introduction,
        property_file=property_file,
        stage__in=(models.Deal.Stage.NEGOTIATION, models.Deal.Stage.AGREED, models.Deal.Stage.CONTRACT),
    ).first()
    if existing:
        return existing, False
    from apps.listings.supply import available_supply
    if not available_supply(PropertyFile.objects.filter(pk=property_file.pk, status="ACTIVE")).exists():
        raise ValidationError({"introduction": "عرضه این ملک به علت مذاکره یا قرارداد متوقف است."})
    from apps.basics.deal_roles import version_role_policy
    policy = version_role_policy(property_file.deal_type_version)
    assignee = introduction.buyer_consultant or user
    meeting_at, meeting_ends_at = _meeting_window(data, assignee.pk)
    deal = models.Deal.objects.create(
        introduction=introduction,
        viewing=viewing,
        property_file=property_file,
        inquiry=inquiry,
        assigned_to=assignee,
        meeting_at=meeting_at, meeting_ends_at=meeting_ends_at,
        deal_type_version=property_file.deal_type_version,
    )
    payloads = data.get("participants") or []
    if not isinstance(payloads, list) or len(payloads) > 50:
        raise ValidationError({"participants": "فهرست طرف‌های مذاکره معتبر نیست."})
    if payloads:
        for payload in payloads:
            _attach_participant(deal, inquiry, property_file, payload, user)
    else:
        for role in _deal_policy(property_file)['roles']:
            contacts = []
            if role['source'] == 'inquiry':
                contacts = [(inquiry.contact_id, True)]
            elif role['source'] == 'owners':
                contacts = list(models.PropertyParty.objects.filter(property_id=property_file.property_id, ended_at__isnull=True, role='OWNER').values_list('contact_id', 'is_primary'))
            for contact_id, primary in contacts:
                models.DealParticipant.objects.get_or_create(deal=deal, contact_id=contact_id, participant_role=role['code'], defaults={'is_primary': primary})
    from apps.basics.deal_behaviors import validate_party_counts
    validate_party_counts(_deal_policy(property_file), [{'contact': p.contact_id, 'role': p.participant_role} for p in deal.participants.all()], 'negotiation')
    from .introduction_followups import settle_introduction_work
    settle_introduction_work(introduction, actor=user, reason='مذاکره همین معرفی آغاز شد؛ پیگیری مقدماتی دیگر لازم نیست.')
    record_transition("INQUIRY", inquiry.pk, inquiry_stage(inquiry), "negotiation", user, "شروع مذاکره", operation_id=f"deal:{deal.pk}")
    record_transition("DEAL", deal.pk, "", models.Deal.Stage.NEGOTIATION, user, "شروع مذاکره")
    if introduction.seller_consultant_id and introduction.seller_consultant_id != user.pk:
        notify_workflow_event(
            [introduction.seller_consultant],
            title="مذاکره جدید",
            message=f"مذاکره‌ای برای فایل {property_file.title} آغاز شد.",
            metadata={"subject_type": "DEAL", "subject_id": deal.pk},
            event_kind='negotiation_started', event_key_prefix=f"deal-start:{deal.pk}",
        )
    from .inquiry_work_tasks import sync_main_inquiry_task
    sync_main_inquiry_task(inquiry, user)
    from .introduction_steps import sync_introduction_steps
    sync_introduction_steps(introduction, user)
    from .inquiry_work_tasks import sync_deal_result_task
    sync_deal_result_task(deal, user)
    from .sms_notifications import queue_negotiation_meeting
    queue_negotiation_meeting(deal)
    return deal, True


def _attach_participant(deal, inquiry, property_file, payload, user):
    if not isinstance(payload, dict):
        raise ValidationError({"participants": "ساختار طرف مذاکره معتبر نیست."})
    contact = models.Contact.objects.filter(pk=payload.get("contact")).first()
    if contact is None:
        raise ValidationError({"participants": "طرف مذاکره انتخاب‌شده وجود ندارد."})
    allowed = {inquiry.contact_id}
    allowed.update(
        models.PropertyParty.objects.filter(property_id=property_file.property_id).values_list("contact_id", flat=True)
    )
    if not user_is_general_manager(user) and contact.pk not in allowed:
        raise PermissionDenied("طرف مذاکره باید با پرونده متقاضی یا اشخاص مرتبط با ملک مرتبط باشد.")
    role = payload.get("participant_role")
    from apps.basics.deal_roles import version_role_policy
    if role not in version_role_policy(deal.deal_type_version)["party_roles"]:
        raise ValidationError({"participant_role": "نقش طرف مذاکره در نسخه معامله تعریف نشده است."})
    from apps.basics.deal_behaviors import policy_for_version
    definition = next(r for r in policy_for_version(deal.deal_type_version)['roles'] if r['code'] == role)
    if definition.get('locked') and definition['source'] == 'owners' and not models.PropertyParty.objects.filter(property_id=property_file.property_id, contact=contact, role='OWNER', ended_at__isnull=True).exists():
        raise ValidationError({'participants': 'نقش قفل‌شده فقط به مالک جاری همین ملک متصل می‌شود.'})
    participant, _ = models.DealParticipant.objects.get_or_create(
        deal=deal,
        contact=contact,
        participant_role=role,
        defaults={"is_primary": bool(payload.get("is_primary"))},
    )
    return participant


@transaction.atomic
def schedule_deal_meeting(deal_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "deal.manage")
    deal = models.Deal.objects.select_for_update(of=("self",)).select_related("inquiry", "introduction").get(pk=deal_id)
    _require_open_inquiry(deal.inquiry)
    _require_existing_introduction_access(deal.introduction)
    if not user_is_general_manager(user) and not can_manage_introduction_route(user, deal.introduction):
        participants = {deal.introduction.buyer_consultant_id, deal.introduction.seller_consultant_id} - {None}
        if user.pk not in participants:
            raise PermissionDenied("شما اجازه تنظیم جلسه این مذاکره را ندارید.")
    ensure_case_version(deal, data)
    if deal.stage not in (models.Deal.Stage.NEGOTIATION, models.Deal.Stage.AGREED):
        raise ValidationError({"stage": "جلسه فقط برای مذاکره باز یا توافق‌شده تنظیم می‌شود."})
    previous_meeting = (deal.meeting_at, deal.meeting_ends_at)
    if data.get("cancel") is True:
        deal.meeting_at = None
        deal.meeting_ends_at = None
    else:
        start, end = _meeting_window(data, deal.assigned_to_id, deal.pk)
        deal.meeting_at = start
        deal.meeting_ends_at = end
    deal.version += 1
    deal.save(update_fields=["meeting_at", "meeting_ends_at", "version"])
    from .inquiry_work_tasks import sync_deal_result_task
    sync_deal_result_task(deal, user)
    if deal.meeting_at and previous_meeting != (deal.meeting_at, deal.meeting_ends_at):
        from .sms_notifications import queue_negotiation_meeting
        queue_negotiation_meeting(deal)
    record_transition("INQUIRY", deal.inquiry_id, inquiry_stage(deal.inquiry), inquiry_stage(deal.inquiry), user, "لغو جلسه مذاکره" if data.get("cancel") is True else "تنظیم زمان جلسه مذاکره")
    return deal


@transaction.atomic
def succeed_deal(deal_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "deal.manage")
    candidate = get_object_or_404(models.Deal, pk=deal_id)
    inquiry = _lock_inquiry(candidate.inquiry_id)
    if not (candidate.stage == models.Deal.Stage.FINALIZED and candidate.result_only):
        _require_open_inquiry(inquiry)
    deal = models.Deal.objects.select_for_update(of=("self",)).select_related("inquiry", "property_file__property").get(pk=deal_id)
    _require_existing_introduction_access(deal.introduction)
    if not user_is_general_manager(user) and not can_manage_introduction_route(user, deal.introduction):
        participants = {deal.introduction.buyer_consultant_id, deal.introduction.seller_consultant_id} - {None}
        if user.pk not in participants:
            raise PermissionDenied("شما اجازه ثبت نتیجه این مذاکره را ندارید.")
    ensure_case_version(deal, data)
    from .contract_configuration import ensure_result_mode
    simple = ensure_result_mode(deal, data)
    if simple and deal.stage in (models.Deal.Stage.NEGOTIATION, models.Deal.Stage.AGREED):
        notes = str(data.get("result_notes") or "").strip()
        if not notes:
            raise ValidationError({"result_notes": "توضیحات نتیجه را وارد کنید."})
        previous = deal.stage
        deal.stage = models.Deal.Stage.FINALIZED
        deal.result_only = True
        deal.result_notes = notes[:5000]
        deal.closed_at = timezone.now()
        deal.version += 1
        deal.save(update_fields=["stage", "result_only", "result_notes", "closed_at", "version"])
        models.Commission.objects.get_or_create(
            result_deal=deal, defaults={"calculation_snapshot": {"calculation_mode": "AGREED", "manual_pending": True}})
        from apps.basics.deal_behaviors import policy_for_version
        from .inquiry_work_tasks import finish_deal_work
        finish_deal_work(deal, user, complete_inquiry=policy_for_version(deal.deal_type_version or deal.property_file.deal_type_version)['inquiry'] == 'complete')
        record_transition("DEAL", deal.pk, previous, deal.stage, user, deal.result_notes)
        return deal, True
    if deal.stage == models.Deal.Stage.FINALIZED and deal.result_only:
        return deal, False
    if deal.stage == models.Deal.Stage.CONTRACT and deal.contracts.exclude(status=models.Contract.Status.CANCELLED).exists():
        return deal, False
    if deal.stage not in (models.Deal.Stage.NEGOTIATION, models.Deal.Stage.AGREED):
        raise ValidationError({"stage": "این مذاکره در مرحله مذاکره نیست."})
    changed = deal.stage == models.Deal.Stage.NEGOTIATION
    if changed:
        deal.stage = models.Deal.Stage.AGREED
        deal.result_notes = str(data.get("result_notes") or "")[:5000]
        deal.version += 1
        deal.save(update_fields=["stage", "result_notes", "version"])
        record_transition("DEAL", deal.pk, models.Deal.Stage.NEGOTIATION, models.Deal.Stage.AGREED, user, deal.result_notes)
    from .inquiry_work_tasks import complete_negotiation_work, sync_deal_result_task
    complete_negotiation_work(deal, user)
    sync_deal_result_task(deal, user)
    return deal, changed


def _inquiry_close_reviewers(inquiry, property_file, preference_id):
    from apps.accounts.scope_memberships import active_memberships
    from .range_routing import assigned_inquiry_routes
    routes = assigned_inquiry_routes(inquiry).filter(
        preference_id=preference_id,
        deal_type_id=property_file.deal_type_id,
        district_id=property_file.property.district_id,
    )
    range_ids = routes.values('sales_range_id')
    memberships = active_memberships().filter(sales_range_id__in=range_ids, membership_role='MANAGER')
    # The review action uses case.assign; a manager title alone cannot receive it.
    return [candidate for candidate in User.objects.filter(
        pk__in=memberships.values('user_id'), is_active=True).distinct()
        if has_permission(candidate, 'case.assign')]


@transaction.atomic
def close_deal(deal_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "deal.manage")
    candidate = get_object_or_404(models.Deal, pk=deal_id)
    inquiry = _lock_inquiry(candidate.inquiry_id)
    _require_open_inquiry(inquiry)
    deal = models.Deal.objects.select_for_update(of=("self",)).select_related("inquiry").get(pk=deal_id)
    _require_existing_introduction_access(deal.introduction)
    if not user_is_general_manager(user) and not can_manage_introduction_route(user, deal.introduction):
        raise PermissionDenied("شما اجازه بستن این مذاکره را ندارید.")
    ensure_case_version(deal, data)
    reason = str(data.get("closure_reason") or data.get("reason") or "").strip()
    if not reason:
        raise ValidationError({"closure_reason": "ثبت دلیل عدم توافق الزامی است."})
    if deal.stage == models.Deal.Stage.LOST:
        return deal, False
    if deal.stage in (models.Deal.Stage.FINALIZED,):
        raise ValidationError({"stage": "مذاکره نهایی‌شده قابل بستن نیست."})
    if models.Contract.objects.filter(deal=deal).exclude(status=models.Contract.Status.CANCELLED).exists():
        raise ValidationError({"contract": "این مذاکره قرارداد فعال دارد؛ ابتدا قرارداد را از مسیر مجاز تعیین تکلیف کنید."})
    from .contract_configuration import ensure_result_mode
    simple = ensure_result_mode(deal, data)
    next_action = str(data.get("next_action") or "").strip().upper()
    if next_action not in ("CONTINUE_SEARCH", "REQUEST_CLOSE"):
        raise ValidationError({"next_action": "اقدام بعدی را انتخاب کنید."})
    followup_at = None
    search_consultant = None
    search_route = None
    if next_action == "CONTINUE_SEARCH":
        from .range_routing import assigned_inquiry_routes, consultant_for_listing
        search_consultant = consultant_for_listing(inquiry, deal.property_file, user,
            preference_id=_introduction_need_id(deal.introduction))
        search_route = assigned_inquiry_routes(inquiry).filter(
            preference_id=_introduction_need_id(deal.introduction),
            deal_type_id=deal.property_file.deal_type_id,
            district_id=deal.property_file.property.district_id,
            assigned_to=search_consultant,
        ).first()
    decision_makers = []
    if next_action == "CONTINUE_SEARCH":
        followup_at = parse_dt(data.get("followup_at"), "followup_at", required=True)
        if followup_at <= timezone.now():
            raise ValidationError({"followup_at": "موعد پیگیری باید در آینده باشد."})
        if search_route is None or search_consultant is None or not search_consultant.is_active:
            raise ValidationError({"assigned_to": "ابتدا مسئول فعال درخواست را مشخص کنید."})
    else:
        decision_makers = _inquiry_close_reviewers(inquiry, deal.property_file, _introduction_need_id(deal.introduction))
        if not decision_makers:
            raise ValidationError({"next_action": "مدیر فعالی برای بررسی پیشنهاد بستن تعیین نشده است."})
    previous = deal.stage
    deal.stage = models.Deal.Stage.LOST
    deal.closure_reason = reason[:5000]
    if simple:
        deal.result_only = True
        deal.result_notes = reason[:5000]
    deal.closed_at = timezone.now()
    deal.version += 1
    deal.save(update_fields=["stage", "closure_reason", "closed_at", "version", "result_only", "result_notes"])
    description = f"مذاکره #{deal.pk} · {deal.property_file.title}\n{reason[:5000]}"
    if next_action == "CONTINUE_SEARCH":
        from apps.followups.models import FollowUp, FollowUpType
        from ..automation import work_spec
        context = {'code': inquiry.code, 'listing': deal.property_file.title, 'reason': reason}
        copy = work_spec('continue_search', 'followup', context)
        followup = None
        if copy['enabled']:
            followup = FollowUp.objects.create(
                title=copy['title'], notes=copy['description'], follow_up_type=FollowUpType.CALL,
                consultant=search_consultant, created_by=user, contact=inquiry.contact,
                contact_name=inquiry.contact.full_name, inquiry=inquiry, origin='automatic',
                purpose=FollowUp.Purpose.CONTINUE_SEARCH, range_route=search_route, scheduled_at=followup_at)
        task = make_task('', search_consultant, user, followup_at, inquiry=inquiry,
        automation_key='continue_search', automation_context=context)
        from .inquiry_work_tasks import tag_deal_task
        tag_deal_task(task, deal, Task.WorkflowPurpose.CONTINUE_SEARCH)
        if followup:
            followup.linked_task = task
            followup.save(update_fields=['linked_task'])
    else:
        for manager in decision_makers:
            task = make_task(
                f"بررسی پیشنهاد بستن درخواست {inquiry.code}"[:255], manager, user,
                timezone.now() + timezone.timedelta(days=1),
                task_type=Task.TaskType.ADMINISTRATIVE,
                inquiry=inquiry, description=description,
                automation_key='close_review', automation_context={'code': inquiry.code, 'reason': reason},
            )
            from .inquiry_work_tasks import tag_deal_task
            tag_deal_task(task, deal, Task.WorkflowPurpose.CLOSE_REVIEW)
    from .inquiry_work_tasks import resolve_deal_tasks, sync_main_inquiry_task
    resolve_deal_tasks(deal, [Task.WorkflowPurpose.NEGOTIATION, Task.WorkflowPurpose.CONTRACT_PREP], status=Task.Status.CANCELLED, actor=user, reason=reason)
    sync_main_inquiry_task(inquiry, user)
    record_transition("DEAL", deal.pk, previous, models.Deal.Stage.LOST, user, reason)
    return deal, True


def listing_contract_defaults(property_file, schema):
    values = {}
    for field in schema.get("fields", []):
        key = field["key"]
        value = (property_file.terms or {}).get(key)
        if value is None or value == "":
            value = getattr(property_file, key, None) if key in {"sale_price", "deposit", "monthly_rent"} else None
        if value is not None and value != "":
            values[key] = str(value) if isinstance(value, Decimal) else value
    return values


def create_contract(deal_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "contract.manage")
    candidate = get_object_or_404(models.Deal, pk=deal_id)
    from .access import require_contract_management
    require_contract_management(user, candidate)
    inquiry = _lock_inquiry(candidate.inquiry_id)
    _require_open_inquiry(inquiry)
    deal = models.Deal.objects.select_for_update(of=("self",)).select_related("inquiry", "property_file__property", "property_file__deal_type").get(pk=deal_id)
    _require_existing_introduction_access(deal.introduction)
    existing = models.Contract.objects.filter(deal=deal).exclude(status=models.Contract.Status.CANCELLED).first()
    if existing:
        return existing, False
    from .contract_configuration import deal_result_only
    if deal_result_only(deal):
        raise ValidationError({"deal": "برای این نوع معامله فقط نتیجه قرار ثبت می‌شود؛ تنظیم قرارداد غیرفعال است."})
    if deal.stage != models.Deal.Stage.AGREED:
        raise ValidationError({"deal": "قرارداد فقط از مذاکرهٔ توافق‌شده ساخته می‌شود."})
    property_file = deal.property_file
    if property_file.status != PropertyFile.Status.ACTIVE:
        raise ValidationError({"deal": "فایل مرتبط فعال نیست."})
    version = deal.deal_type_version or property_file.deal_type_version
    if version is None:
        raise ValidationError({"deal": "نسخهٔ نوع معامله برای این فایل ثبت نشده است."})
    from apps.basics.deal_behaviors import policy_for_version, validate_party_counts
    behavior = policy_for_version(version)
    validate_party_counts(behavior, [{"contact": p.contact_id, "role": p.participant_role} for p in deal.participants.all()], "contract")
    template = models.ContractTermsTemplate.objects.select_for_update().filter(deal_type_id=version.deal_type_id, is_active=True).first()
    general_terms = {"template_id":template.pk, "title":template.title, "body":template.body, "body_document":template.body_document, "template_updated_at":template.updated_at.isoformat()} if template else {}
    schema = scope_terms_schema(version.terms_schema, "final")
    # A new agreement always starts without final terms, including when its
    # immutable version predates the builder. Asking terms remain suggestions.
    initial_terms = {}
    from .contract_layout import layout_for_version, validate_section_templates
    layout = layout_for_version(version)
    configuration = getattr(version, "contract_configuration", None)
    if configuration:
        general_terms = {**configuration.general_terms, "version_configuration_id":configuration.pk, "configuration_revision":configuration.revision}
    if template and not configuration:
        section_templates = validate_section_templates(None, template.section_templates, layout)
        for section in layout["sections"]:
            section["template"] = section_templates.get(section["key"], section["template"])
    content_schema = contract_details_schema(version)
    content_schema["layout"] = layout
    if layout.get("document"):
        content_schema["party_fields"].append({"key":"identity_issue_place","label":"صادره از","type":"text"})

    contract = models.Contract.objects.create(
        deal=deal,
        deal_type_version=version,
        terms_snapshot=initial_terms,
        sale_price=_decimal_or_none(initial_terms.get("sale_price")),
        deposit=_decimal_or_none(initial_terms.get("deposit")),
        monthly_rent=_decimal_or_none(initial_terms.get("monthly_rent")),
        general_terms_snapshot=general_terms,
        terms_schema_snapshot=schema,
        details_schema_snapshot=content_schema,
        contract_details=property_defaults(property_file.property),
        created_by=user,
    )
    for participant in deal.participants.select_related("contact"):
        contact = participant.contact
        identity_snapshot = {
            "full_name": contact.full_name,
            "national_code": contact.national_code,
            "phones": list(contact.phones.values_list("phone", flat=True)),
        }
        if participant.participant_role in [r["code"] for r in behavior["roles"] if r["source"] == "owners"]:
            owner_share = models.PropertyParty.objects.filter(
                property_id=property_file.property_id,
                contact_id=contact.pk,
                ended_at__isnull=True,
                role__in=(models.PropertyParty.Role.OWNER,),
            ).order_by("-is_primary", "id").values_list("share_percent", flat=True).first()
            if owner_share is not None:
                identity_snapshot["share"] = f"{owner_share.normalize():f}٪"
        party, _ = models.ContractParty.objects.get_or_create(
            contract=contract,
            contact=contact,
            party_role=participant.participant_role,
            defaults={"identity_snapshot": identity_snapshot},
        )
        models.ContractSignature.objects.get_or_create(contract_party=party)
    deal.stage = models.Deal.Stage.CONTRACT
    deal.version += 1
    deal.save(update_fields=["stage", "version"])
    record_transition("DEAL", deal.pk, models.Deal.Stage.AGREED, models.Deal.Stage.CONTRACT, user, "تنظیم قرارداد", operation_id=f"contract:{contract.pk}")
    from .inquiry_work_tasks import resolve_deal_tasks, sync_main_inquiry_task
    resolve_deal_tasks(deal, [Task.WorkflowPurpose.CONTRACT_PREP], actor=user, reason='پیش‌نویس قرارداد ساخته شد')
    sync_main_inquiry_task(deal.inquiry, user)
    return contract, True



def can_cancel_contract(user, contract):
    from .access import require_contract_management
    try:
        require_contract_management(user, contract)
    except PermissionDenied:
        return False
    if not (contract.status == models.Contract.Status.DRAFT and contract.deal.stage == models.Deal.Stage.CONTRACT and not contract.signed_at and not contract.finalized_at):
        return False
    parties = contract.parties.all() if "parties" in getattr(contract, "_prefetched_objects_cache", {}) else contract.parties.select_related("signature")
    return not any(getattr(getattr(party, "signature", None), "status", None) == models.ContractSignature.Status.SIGNED for party in parties)


@transaction.atomic
def cancel_contract_draft(contract_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    contract = models.Contract.objects.select_for_update(of=("self",)).select_related("deal__inquiry").get(pk=contract_id)
    from .access import require_contract_management
    require_contract_management(user, contract)
    inquiry = contract.deal.inquiry
    deal = models.Deal.objects.select_for_update().get(pk=contract.deal_id)
    contract.deal = deal
    if not can_cancel_contract(user, contract):
        raise ValidationError({"status": "فقط پیش‌نویس بدون امضا در مرحله تنظیم قرارداد قابل لغو است."})
    if data.get("version") is None:
        raise ValidationError({"version": "نسخه قرارداد برای لغو الزامی است؛ صفحه را تازه‌سازی کنید."})
    ensure_case_version(contract, data)
    reason = data.get("reason")
    if not isinstance(reason, str) or not reason.strip() or len(reason.strip()) > 2000:
        raise ValidationError({"reason": "دلیل لغو را بین ۱ تا ۲۰۰۰ نویسه وارد کنید."})
    previous_stage = inquiry_stage(inquiry)
    contract.status = models.Contract.Status.CANCELLED
    contract.cancellation_reason = reason.strip()
    contract.cancelled_at = timezone.now()
    contract.cancelled_by = user
    contract.version += 1
    contract.save(update_fields=["status", "cancellation_reason", "cancelled_at", "cancelled_by", "version", "updated_at"])
    deal.stage = models.Deal.Stage.NEGOTIATION
    deal.version += 1
    deal.save(update_fields=["stage", "version"])
    from .inquiry_work_tasks import sync_main_inquiry_task
    sync_main_inquiry_task(inquiry, user)
    record_transition("CONTRACT", contract.pk, models.Contract.Status.DRAFT, contract.status, user, reason.strip())
    record_transition("DEAL", deal.pk, models.Deal.Stage.CONTRACT, deal.stage, user, reason.strip())
    record_transition("INQUIRY", inquiry.pk, previous_stage, inquiry_stage(inquiry), user, reason.strip())
    return contract

def contract_terms_schema(contract):
    if (contract.terms_schema_snapshot or {}).get("fields"):
        return scope_terms_schema(contract.terms_schema_snapshot, "final")
    version = contract.deal_type_version
    if version is None:
        return {}
    return scope_terms_schema(version.terms_schema, "final")


def _contract_text(value, field, limit):
    if not isinstance(value, str) or len(value) > limit:
        raise ValidationError({field: f"متن باید حداکثر {limit} نویسه باشد."})
    return value.strip()


def save_contract_content(contract_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    contract = models.Contract.objects.select_for_update().get(pk=contract_id)
    from .access import require_contract_management
    require_contract_management(user, contract)
    ensure_case_version(contract, data)
    if contract.status not in CONTRACT_EDITABLE_STATUSES or contract.parties.filter(signature__status=models.ContractSignature.Status.SIGNED).exists():
        raise ValidationError({"status": "پس از اولین امضا، متن قرارداد قابل ویرایش مستقیم نیست."})
    details_schema = schema_for(contract)
    details = contract.contract_details or {}
    incoming = validate_details(details_schema, data["contract_details"]) if "contract_details" in data else {}
    from .ownership_transfer import is_sale
    if is_sale(contract):
        incoming.pop("ownership_share", None)
    details = {**details, **incoming}
    from .contract_rich_text import contract_article_keys
    article_keys = contract_article_keys(details_schema)
    documents = dict(contract.content_documents or {})
    if "content_documents" in data:
        from .contract_rich_text import validate_contract_document, document_text
        raw_documents = data["content_documents"]
        from .contract_rich_text import contract_document_keys
        allowed = contract_document_keys(details_schema)
        if not isinstance(raw_documents, dict) or set(raw_documents) - allowed:
            raise ValidationError({"content_documents": "قالب‌بندی شرایط معتبر نیست."})
        for key, document in raw_documents.items():
            documents[key] = validate_contract_document(document)
            if key != "specific_terms" and key not in article_keys:
                details = {**details, key:document_text(documents[key]) if documents[key] else str(incoming.get(key, details.get(key, "")))}
    # Plain-text clients must not leave obsolete formatting over changed content.
    for key, text in incoming.items():
        if key not in data.get("content_documents", {}) and text != (contract.contract_details or {}).get(key):
            documents.pop(key, None)
    if "specific_terms" in data and "specific_terms" not in data.get("content_documents", {}) and data["specific_terms"] != contract.specific_terms:
        documents.pop("specific_terms", None)
    payments = contract.payment_schedule or []
    party_updates = []
    if "contract_details" in data:
        incoming = validate_details(details_schema, data["contract_details"])
        if is_sale(contract):
            incoming.pop("ownership_share", None)
        details = validate_details(details_schema, {**details, **incoming})
    for key, document in documents.items():
        if key != "specific_terms" and key not in article_keys and document:
            from .contract_rich_text import document_text
            details[key] = document_text(document)
    details = validate_details(details_schema, details)
    if "payment_schedule" in data:
        payments = validate_payments(data["payment_schedule"])
    if "party_details" in data:
        raw_parties = data["party_details"]
        if not isinstance(raw_parties, list) or len(raw_parties) > 100:
            raise ValidationError({"party_details":"اطلاعات طرفین معتبر نیست."})
        by_id = {party.pk:party for party in contract.parties.all()}
        seen = set()
        for item in raw_parties:
            if not isinstance(item, dict) or set(item) != {"id","identity"} or type(item.get("id")) is not int or item["id"] not in by_id or item["id"] in seen:
                raise ValidationError({"party_details":"طرف قرارداد معتبر و غیرتکراری انتخاب کنید."})
            seen.add(item["id"])
            identity = validate_fields(details_schema["party_fields"], item["identity"], "party_details")
            party_updates.append((by_id[item["id"]], identity))
    general = contract.general_terms_snapshot or {}
    specific = contract.specific_terms
    registration = contract.registration_details or {}
    subject = contract.subject_text
    if "registration_details" in data:
        raw = data["registration_details"]
        keys = {"main_plate", "sub_plate", "registry_section", "separated_from", "partition_piece"}
        if not isinstance(raw, dict) or set(raw) - keys:
            raise ValidationError({"registration_details": "مشخصات ثبتی معتبر نیست."})
        registration = {key:_contract_text(value, key, 200) for key,value in raw.items()}
    if details.get("title_type") == "دستدارمی":
        registration = {}
    if "subject_text" in data:
        subject = _contract_text(data["subject_text"], "subject_text", 50000)
    if "general_terms" in data:
        value = data["general_terms"]
        if not isinstance(value, dict):
            raise ValidationError({"general_terms": "ساختار متن عمومی معتبر نیست."})
        from .contract_rich_text import validate_contract_document, document_text
        document = validate_contract_document(value.get("body_document", {}))
        if document:
            value = {**value, "body":document_text(document)}
        general = {**general,"body_document":document,"title":_contract_text(value.get("title", "بندهای عمومی قرارداد"), "title", 200), "body":_contract_text(value.get("body", ""), "body", 50000), "edited_by":user.pk, "edited_at":timezone.now().isoformat()}
    if "specific_terms" in data:
        specific = _contract_text(data["specific_terms"], "specific_terms", 50000)
    if documents.get("specific_terms"):
        from .contract_rich_text import document_text
        specific = _contract_text(document_text(documents["specific_terms"]), "specific_terms", 50000)
    contract.content_history = [*(contract.content_history or []), {"content_documents":contract.content_documents,"version":contract.version,"changed_by":user.pk,"changed_at":timezone.now().isoformat(),"general_terms_snapshot":contract.general_terms_snapshot or {},"specific_terms":contract.specific_terms,"registration_details":contract.registration_details,"subject_text":contract.subject_text,"contract_details":contract.contract_details,"payment_schedule":contract.payment_schedule,"party_details":[{"id":p.pk,"contact":p.contact_id,"party_role":p.party_role,"identity":p.identity_snapshot} for p in contract.parties.all()]}]
    from .contract_party_contacts import sync_party_contact
    for party, identity in party_updates:
        from .ownership_transfer import is_sale
        if is_sale(contract):
            # Percent allocations are owned by the structured transfer plan.
            identity.pop("share", None)
        merged_identity = {**(party.identity_snapshot or {}), **identity}
        sync_party_contact(party, merged_identity, user, fixed_roles=details_schema.get("fixed_roles", []))
        # Preserve historical snapshot keys not managed by this form (e.g. phones).
        party.identity_snapshot = {**(party.identity_snapshot or {}), **identity}
        party.save(update_fields=["identity_snapshot"])
    contract.details_schema_snapshot = details_schema
    contract.contract_details = details
    contract.payment_schedule = payments
    if details.get("effective_date"):
        from datetime import datetime, time, date
        contract.effective_at = timezone.make_aware(datetime.combine(date.fromisoformat(details["effective_date"]), time(12)), ZoneInfo("Asia/Tehran"))
    elif "effective_date" in data.get("contract_details", {}):
        contract.effective_at = None
    contract.general_terms_snapshot = general
    contract.specific_terms = specific
    from .company_contract_text import bind_company_name, company_name
    name = company_name()
    contract.content_documents = bind_company_name(documents, name)
    contract.contract_details = bind_company_name(contract.contract_details, name)
    contract.subject_text = bind_company_name(contract.subject_text, name)
    contract.specific_terms = bind_company_name(contract.specific_terms, name)
    contract.general_terms_snapshot = bind_company_name(contract.general_terms_snapshot, name)
    contract.registration_details = registration
    contract.subject_text = subject
    contract.version += 1
    contract.save(update_fields=["content_documents","details_schema_snapshot","contract_details","payment_schedule","effective_at","registration_details","subject_text","general_terms_snapshot","specific_terms","content_history","version","updated_at"])
    return contract


def _contract_terms(contract, data):
    version = contract.deal_type_version
    if version is None:
        raise ValidationError({"deal_type_version": "نسخهٔ نوع معامله برای قرارداد ثبت نشده است."})
    schema = contract_terms_schema(contract)
    fields = (schema or {}).get("fields") or []
    allowed = {field.get("key") for field in fields if isinstance(field, dict)}
    raw = data.get("terms", data.get("terms_snapshot"))
    if raw is None:
        raw = {}
    if not isinstance(raw, dict):
        raise ValidationError({"terms": "شرایط قرارداد باید یک شیء ساخت‌یافته باشد."})
    if set(raw) - allowed:
        raise ValidationError({"terms": "فیلد ناشناخته یا مختص عرضه در شرایط قرارداد مجاز نیست."})
    terms = {}
    for key in allowed:
        value = raw.get(key)
        if value in (None, ""):
            mapping = version.behavior_snapshot.get("financial_mapping", {})
            target = next((target for target, source in mapping.items() if source == key and target in {"sale_price", "deposit", "monthly_rent"}), None)
            mapped = data.get(target) if target else None
            value = mapped
        if value in (None, ""):
            continue
        if isinstance(value, Decimal):
            value = str(value)
        terms[key] = value
    validate_terms(schema, terms)
    return terms


def save_contract_terms(contract_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "contract.manage")
    contract = models.Contract.objects.select_for_update().get(pk=contract_id)
    from .access import require_contract_management
    require_contract_management(user, contract)
    if contract.status not in CONTRACT_EDITABLE_STATUSES:
        raise ValidationError({"status": "قرارداد قطعی‌شده قابل ویرایش نیست."})
    if contract.parties.filter(signature__status=models.ContractSignature.Status.SIGNED).exists():
        raise ValidationError({"status": "پس از امضای طرفین، شرایط قابل تغییر نیست."})
    ensure_case_version(contract, data)
    terms = _contract_terms(contract, data)
    history = list(contract.terms_history or [])
    history.append({"changed_by": user.pk, "changed_at": timezone.now().isoformat(), "version": contract.version, "terms": contract.terms_snapshot or {}, "payment_terms": contract.payment_terms})
    contract.terms_history = history
    contract.terms_snapshot = terms
    if "payment_terms" in data:
        contract.payment_terms = _contract_text(data["payment_terms"], "payment_terms", 10000)
    from apps.basics.deal_behaviors import mapped_terms
    financial = mapped_terms(contract.deal_type_version, terms)
    contract.sale_price = _decimal_or_none(financial.get("sale_price"))
    contract.deposit = _decimal_or_none(financial.get("deposit"))
    contract.monthly_rent = _decimal_or_none(financial.get("monthly_rent"))
    effective_at = data.get("effective_at")
    if effective_at not in (None, ""):
        contract.effective_at = parse_dt(effective_at, "effective_at", required=True)
    contract.version += 1
    contract.save(update_fields=["terms_history", "terms_snapshot", "payment_terms", "sale_price", "deposit", "monthly_rent", "effective_at", "version", "updated_at"])
    return contract


def _decimal_or_none(value):
    if value in (None, ""):
        return None
    return Decimal(str(value))


def validate_contract_terms(contract):
    version = contract.deal_type_version
    if version is None:
        raise ValidationError({"deal_type_version": "نسخهٔ نوع معامله ثبت نشده است."})
    validate_terms(contract_terms_schema(contract), contract.terms_snapshot or {})


@transaction.atomic
def sign_contract(contract_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "contract.manage")
    contract = models.Contract.objects.select_for_update().get(pk=contract_id)
    from .access import require_contract_management
    require_contract_management(user, contract)
    if contract.status == models.Contract.Status.CANCELLED:
        raise ValidationError({"status": "قرارداد لغوشده قابل امضا یا قطعی‌سازی نیست."})
    if contract.status == models.Contract.Status.FINALIZED:
        raise ValidationError({"status": "قرارداد قطعی‌شده قابل تغییر نیست."})
    Property.objects.select_for_update().get(pk=contract.deal.property_file.property_id)
    contract.deal.refresh_from_db()
    if contract.deal.stage != models.Deal.Stage.CONTRACT:
        raise ValidationError({'deal': 'مذاکره قرارداد دیگر فعال نیست؛ امضا متوقف شد.'})
    from .ownership_transfer import is_sale, prepare_transfer
    if is_sale(contract):
        if data.get("version") is None:
            raise ValidationError({"version": "نسخه قرارداد را برای ثبت امضا ارسال کنید."})
        ensure_case_version(contract, data)
        Property.objects.select_for_update().get(pk=contract.deal.property_file.property_id)
        prepare_transfer(contract)
    if not contract.parties.exists():
        raise ValidationError({"parties": "طرفین قرارداد ثبت نشده‌اند."})
    from .contract_party_contacts import validate_contract_party_links
    validate_contract_party_links(contract)
    validate_contract_terms(contract)
    from .deal_policy import validate_parties, signatures_complete
    validate_parties(contract, "signature")
    from .finance_workflow import freeze_contract_finance
    freeze_contract_finance(contract, user)
    party = get_object_or_404(models.ContractParty, pk=data.get("contract_party") or data.get("party"), contract=contract)
    signature, _ = models.ContractSignature.objects.get_or_create(contract_party=party)
    if signature.status == models.ContractSignature.Status.SIGNED:
        raise ValidationError({"contract_party": "این طرف قبلاً امضا کرده است."})
    signature.status = models.ContractSignature.Status.SIGNED
    signature.signed_at = timezone.now()
    signature.recorded_by = user
    signature.save(update_fields=["status", "signed_at", "recorded_by"])
    if contract.status == models.Contract.Status.DRAFT:
        contract.status = models.Contract.Status.SIGNING
    if signatures_complete(contract):
        contract.signed_at = timezone.now()
    contract.version += 1
    contract.save(update_fields=["status", "signed_at", "version", "updated_at"])
    record_transition("CONTRACT", contract.pk, models.Contract.Status.DRAFT, contract.status, user, "ثبت امضای طرف", operation_id=f"signature:{party.pk}")
    return contract


@transaction.atomic
def finalize_contract(contract_id, user, data=None):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "contract.manage")
    contract = models.Contract.objects.select_for_update(of=("self",)).select_related("deal__property_file__property", "deal__inquiry").get(pk=contract_id)
    from .access import require_contract_management
    require_contract_management(user, contract)
    if contract.status == models.Contract.Status.CANCELLED:
        raise ValidationError({"status": "قرارداد لغوشده قابل امضا یا قطعی‌سازی نیست."})
    if contract.status == models.Contract.Status.FINALIZED:
        return contract, False
    from .ownership_transfer import is_sale
    if is_sale(contract):
        if not data or data.get("version") is None:
            raise ValidationError({"version": "نسخه قرارداد را برای قطعی‌سازی ارسال کنید."})
        ensure_case_version(contract, data)
    from .contract_party_contacts import validate_contract_party_links
    validate_contract_party_links(contract)
    validate_contract_terms(contract)
    policy = schema_for(contract)
    for section in policy.get("layout", {}).get("sections", []):
        missing_fields = [item["label"] for item in section["fields"] if item.get("required") and (contract.contract_details or {}).get(item["key"]) in (None, "")]
        if missing_fields:
            raise ValidationError({"contract_details": "اطلاعات الزامی تکمیل نشده: " + "، ".join(missing_fields)})
    from .deal_policy import validate_parties, signatures_complete
    validate_parties(contract, 'finalize')
    if not signatures_complete(contract):
        raise ValidationError({'parties': 'تعهدهای امضای طرفین کامل نیست.'})
    deal = contract.deal
    property_file = deal.property_file
    prop = Property.objects.select_for_update().get(pk=property_file.property_id)
    from apps.basics.deal_behaviors import policy_for_version
    behavior = policy_for_version(contract.deal_type_version)
    from apps.listings.supply import assert_current_supply, blocking_deals
    assert_current_supply(property_file)
    from apps.basics.deal_behaviors import policy_for_version
    from apps.listings.supply import completed_supply_periods
    previous_period = completed_supply_periods().filter(deal__property_file__property=prop).exclude(pk=contract.pk).order_by('-finalized_at').values_list('finalized_at', flat=True).first()
    sibling_rows = models.Deal.objects.select_for_update().filter(property_file__property=prop).exclude(pk=deal.pk)
    if previous_period:
        sibling_rows = sibling_rows.filter(property_file__created_at__gt=previous_period)
    active_siblings = list(sibling_rows)
    # The existing graph lock serializes live compatibility edits with finalization.
    # Snapshots remain fixed; compatibility intentionally uses current base settings.
    from apps.basics.models import DealBehavior
    base_id = contract.deal_type_version.behavior_revision.behavior_id
    base_ids = {base_id} | {row.deal_type_version.behavior_revision.behavior_id for row in active_siblings}
    live_groups = dict(DealBehavior.objects.filter(pk__in=base_ids).values_list('pk', 'conflict_groups'))
    affected = []
    for sibling in active_siblings:
        incompatible = sale_effect = behavior['ownership']['enabled']
        other_base_id = sibling.deal_type_version.behavior_revision.behavior_id
        incompatible = incompatible or bool(set(live_groups[base_id]) & set(live_groups[other_base_id]))
        same = sibling.deal_type_version.behavior_revision.behavior_id == contract.deal_type_version.behavior_revision.behavior_id
        close = sale_effect or behavior['supply'] == 'end_period' or behavior['parallel'] == 'same_behavior' and same or behavior['parallel'] == 'incompatible' and incompatible
        related_contracts = models.Contract.objects.filter(deal=sibling).exclude(status='CANCELLED')
        if incompatible and related_contracts.filter(status='FINALIZED').exists():
            raise ValidationError({'detail': 'برای این ملک قرارداد قطعی ناسازگار وجود دارد.'})
        if close and related_contracts.filter(parties__signature__status='SIGNED').exists():
            raise ValidationError({'detail': 'مذاکره موازی دارای قرارداد امضاشده است؛ ابتدا آن را از مسیر مجاز تعیین تکلیف کنید.'})
        if close and sibling.stage in ('NEGOTIATION', 'AGREED', 'CONTRACT'):
            affected.append(sibling)
    contract.status = models.Contract.Status.FINALIZED
    contract.finalized_at = timezone.now()
    contract.finalized_by = user
    from .ownership_transfer import is_sale, apply_transfer
    sale = is_sale(contract)
    if sale:
        apply_transfer(contract, user, contract.finalized_at)
    if contract.effective_at is None:
        contract.effective_at = contract.finalized_at
    contract.version += 1
    contract.save(update_fields=["content_history", "status", "finalized_at", "finalized_by", "effective_at", "version", "updated_at"])
    deal.stage = models.Deal.Stage.FINALIZED
    deal.closed_at = timezone.now()
    deal.version += 1
    deal.save(update_fields=["stage", "closed_at", "version"])
    record_transition("DEAL", deal.pk, models.Deal.Stage.CONTRACT, models.Deal.Stage.FINALIZED, user, "قطعی‌سازی قرارداد", operation_id=f"contract:{contract.pk}")
    if sale or behavior['supply'] == 'end_period':
        from apps.listings.supply import complete_property_supply
        complete_property_supply(prop.pk, contract.finalized_at, contract=contract)
    elif behavior['supply'] == 'stop_all':
        from apps.listings.supply import pause_property_supply
        pause_property_supply(prop.pk)
    elif behavior['supply'] == 'stop_linked':
        property_file.status = PropertyFile.Status.PAUSED
        property_file.save(update_fields=['status', 'updated_at'])
    for sibling in affected:
        sibling.stage = models.Deal.Stage.LOST
        sibling.closure_reason = 'به دلیل اثر قرارداد قطعی و پایان عرضه یا تعارض تنظیم‌شده بسته شد.'
        sibling.closed_at = timezone.now()
        sibling.version += 1
        sibling.save(update_fields=['stage', 'closure_reason', 'closed_at', 'version'])
        from .introduction_followups import cancel_automatic_followups
        from .inquiry_work_tasks import resolve_deal_tasks, sync_main_inquiry_task
        cancel_automatic_followups(sibling.inquiry, actor=user, reason=sibling.closure_reason, introduction_ids=[sibling.introduction_id])
        resolve_deal_tasks(sibling, [Task.WorkflowPurpose.NEGOTIATION, Task.WorkflowPurpose.CONTRACT_PREP], status=Task.Status.CANCELLED, actor=user, reason=sibling.closure_reason)
        sync_main_inquiry_task(sibling.inquiry, user)
    inquiry = deal.inquiry
    from .inquiry_work_tasks import finish_deal_work
    finish_deal_work(deal, user, complete_inquiry=behavior['inquiry'] == 'complete')
    record_transition("INQUIRY", inquiry.pk, "contract", "contract", user, "قرارداد قطعی شد", operation_id=f"contract:{contract.pk}")
    _create_commission(contract, deal, user)
    notify_workflow_event(
        [deal.assigned_to, property_file.assigned_to, contract.created_by],
        title="قرارداد قطعی شد",
        message=f"قرارداد {contract.contract_number} قطعی و اثرهای منتشرشده نوع پایه اعمال شد.",
        metadata={"subject_type": "CONTRACT", "subject_id": contract.pk},
        event_kind='contract_finalized', event_key_prefix=f"contract-finalized:{contract.pk}",
    )
    return contract, True


def _create_commission(contract, deal, user):
    from .finance_workflow import auto_create_commissions
    return auto_create_commissions(contract, user)


def create_amendment(contract_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "contract.manage")
    contract = models.Contract.objects.select_for_update().get(pk=contract_id)
    from .access import require_contract_management
    require_contract_management(user, contract)
    if contract.status != models.Contract.Status.FINALIZED:
        raise ValidationError({"status": "اصلاحیه فقط برای قرارداد قطعی ثبت می‌شود."})
    reason = str(data.get("reason") or "").strip()
    if not reason:
        raise ValidationError({"reason": "دلیل اصلاحیه الزامی است."})
    effective_at = parse_dt(data.get("effective_at"), "effective_at", required=True)
    new_terms = data.get("new_terms_snapshot", data.get("terms"))
    if not isinstance(new_terms, dict) or not new_terms:
        raise ValidationError({"new_terms_snapshot": "شرایط جدید اصلاحیه الزامی است."})
    validate_terms(contract_terms_schema(contract), new_terms)
    number = (contract.amendments.order_by("-amendment_number").values_list("amendment_number", flat=True).first() or 0) + 1
    amendment = models.ContractAmendment.objects.create(
        contract=contract,
        amendment_number=number,
        reason=reason[:5000],
        previous_terms_snapshot=contract.terms_snapshot or {},
        new_terms_snapshot=new_terms,
        effective_at=effective_at,
        status=models.ContractAmendment.Status.APPROVED,
        approved_by=user,
    )
    record_transition("CONTRACT", contract.pk, "FINALIZED", "FINALIZED", user, f"اصلاحیه {number}", operation_id=f"amendment:{amendment.pk}")
    notify_workflow_event(
        [contract.created_by, contract.deal.assigned_to],
        title="اصلاحیه قرارداد ثبت شد",
        message=f"اصلاحیه شماره {number} برای قرارداد {contract.contract_number} ثبت شد.",
        metadata={"subject_type": "CONTRACT", "subject_id": contract.pk},
        event_kind='contract_amended', event_key_prefix=f"amendment:{amendment.pk}",
    )
    return amendment


def inquiry_relation_snapshot(inquiry):
    introductions = list(models.Introduction.objects.filter(inquiry=inquiry).select_related("property_file").order_by("-created_at"))
    deals = list(models.Deal.objects.filter(inquiry=inquiry).select_related("property_file").order_by("-started_at"))
    contracts = list(models.Contract.objects.filter(deal__inquiry=inquiry).order_by("-created_at"))
    viewings = list(models.Viewing.objects.filter(introduction__inquiry=inquiry).order_by("scheduled_at"))
    return {
        "introductions": introductions,
        "deals": deals,
        "contracts": contracts,
        "viewings": viewings,
    }


def scope_visibility_for_followups(user):
    return case_visibility_filter(user, "inquiry")


def _routing_ready(inquiry):
    from .range_routing import inquiry_routing_ready
    return inquiry_routing_ready(inquiry)


def _listing_preference(inquiry, property_file, preference_id=None):
    needs = inquiry.preferences.filter(deal_type_id=property_file.deal_type_id,
        districts__pk=property_file.property.district_id).distinct()
    if preference_id is not None:
        preference_id = _id_list([preference_id], 'preference')[0]
        preference = needs.filter(pk=preference_id).first()
        if preference is None:
            raise ValidationError({'preference': 'نیاز انتخاب‌شده به این درخواست، نوع معامله و محله فایل تعلق ندارد.'})
        return preference
    choices = list(needs[:2])
    if len(choices) != 1:
        raise ValidationError({'preference': 'نیاز مشخص مربوط به این فایل را انتخاب کنید.'})
    return choices[0]


def _introduction_need_id(introduction):
    if (introduction.preference_id and introduction.preference_id_snapshot
            and introduction.preference_id != introduction.preference_id_snapshot):
        raise ValidationError({'preference': 'شناسه نیاز مبنای معرفی با سابقه آن منطبق نیست.'})
    preference_id = introduction.preference_id_snapshot or introduction.preference_id
    if not preference_id:
        raise ValidationError({'preference': 'نیاز مبنای این معرفی مشخص نیست؛ سابقه محفوظ است.'})
    return _listing_preference(introduction.inquiry, introduction.property_file, preference_id).pk


def _require_existing_introduction_access(introduction):
    """Historical identity survives deletion, but it never targets another need."""
    return _introduction_need_id(introduction)


def can_manage_introduction_route(user, introduction):
    from .range_routing import assigned_inquiry_routes
    from apps.accounts.scope_memberships import active_memberships
    inquiry = introduction.inquiry
    try:
        preference_id = _introduction_need_id(introduction)
    except ValidationError:
        return False
    if user_is_general_manager(user):
        return True
    managed = active_memberships().filter(user=user, membership_role='MANAGER').values('sales_range_id')
    return assigned_inquiry_routes(inquiry).filter(preference_id=preference_id, deal_type_id=introduction.property_file.deal_type_id, district_id=introduction.property_file.property.district_id).filter(Q(assigned_to=user) | Q(sales_range_id__in=managed)).exists()
