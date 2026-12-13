from __future__ import annotations

from datetime import timedelta
from decimal import Decimal, InvalidOperation

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.exceptions import APIException

from apps.accounts.models import SalesRange, User
from apps.accounts.scope_memberships import active_memberships
from apps.accounts.permissions import has_permission, require_permission, user_is_general_manager
from apps.basics.models import Attribute, DealType, DealTypeVersion, District, PropertyType, PropertyUsage
from apps.basics.terms import validate_terms
from apps.listings.models import PropertyFile, PropertyFilePriceHistory
from apps.notifications.models import Notification
from apps.notifications.services import notify_users
from apps.properties.models import Property, PropertyAttributeValue
from apps.tasks.models import Task

from .. import models
from ..phones import normalize_phone


CASE_CONFLICT_DETAIL = "پرونده توسط کاربر دیگری تغییر کرده است؛ اطلاعات را تازه کنید"


class CaseVersionConflict(APIException):
    status_code = 409
    default_detail = CASE_CONFLICT_DETAIL
    default_code = "version_conflict"


def parse_dt(raw, field="due_at", required=False):
    if raw in (None, ""):
        if required:
            raise ValidationError({field: "وارد کردن تاریخ و زمان الزامی است."})
        return None
    if hasattr(raw, "tzinfo"):
        dt = raw
    else:
        dt = parse_datetime(str(raw).strip())
        if dt is None:
            raise ValidationError({field: "فرمت تاریخ و زمان معتبر نیست."})
    if timezone.is_naive(dt):
        dt = timezone.make_aware(dt, timezone.get_current_timezone())
    return dt


def ensure_case_version(instance, payload):
    if payload is None:
        return
    expected = payload.get("version")
    if expected is None:
        return
    if isinstance(expected, bool):
        raise ValidationError({"version": "نسخهٔ ارسالی معتبر نیست."})
    try:
        expected_num = int(expected)
    except (TypeError, ValueError):
        raise ValidationError({"version": "نسخهٔ ارسالی معتبر نیست."})
    if expected_num != instance.version:
        raise CaseVersionConflict(CASE_CONFLICT_DETAIL)


def property_case_stage(case) -> str:
    if case.status == models.CaseStatus.COMPLETED:
        return "completed"
    if case.status in (
        models.CaseStatus.CLOSED,
        models.CaseStatus.CANCELLED,
        models.CaseStatus.DUPLICATE,
    ):
        return "closed"
    if case.lead_status == models.LeadStatus.PENDING:
        return "reception"
    if case.acceptance_status in (
        models.AcceptanceStatus.UNASSIGNED,
        models.AcceptanceStatus.REJECTED,
    ) or not case.assigned_to_id:
        return "assignment"
    prop = getattr(case, "resulting_property", None)
    if prop is not None:
        if prop.review_status == Property.ReviewStatus.PENDING:
            return "review"
        if prop.review_status == Property.ReviewStatus.APPROVED:
            return "listing"
    return "appraisal"


def case_has_locked_contract(case, finalized_only=False) -> bool:
    if not getattr(case, "resulting_property_id", None):
        return False
    base = models.Contract.objects.filter(
        deal__introduction__property_file__property_id=case.resulting_property_id
    )
    if finalized_only:
        return base.filter(status=models.Contract.Status.FINALIZED).exists()
    return base.filter(
        Q(status__in=(models.Contract.Status.SIGNING, models.Contract.Status.FINALIZED))
        | Q(parties__signature__status=models.ContractSignature.Status.SIGNED)
    ).exists()


def notify_workflow_event(users, *, title, message, metadata, event_key_prefix, notification_type=Notification.NotificationType.TASK_ASSIGNED, actor=None, event_kind=None):
    clean = [u for u in (users or []) if getattr(u, "pk", None) and getattr(u, "is_active", True) and (actor is None or u.pk != actor.pk)]
    if not clean:
        return []
    return notify_users(
        clean,
        notification_type=notification_type,
        title=title,
        message=message,
        metadata=metadata,
        event_key_prefix=event_key_prefix,
        event_kind=event_kind,
        actor=actor,
    )


def range_manager_recipients(sales_range):
    from . import sales_range_managers

    managers = sales_range_managers(sales_range)
    if managers:
        return managers
    return list(User.objects.filter(groups__name__in=["SYSTEM_MANAGER", "GENERAL_MANAGER", "INTERNAL_MANAGER"], is_active=True))


def case_responsible_id(payload, *, target_id=None):
    """Accept the legacy name, but never accept two different responsible people."""
    selected = []
    for field in ("case_owner", "assigned_to"):
        raw = (payload or {}).get(field)
        if raw in (None, ""):
            continue
        if isinstance(raw, bool) or not str(raw).isdigit() or int(raw) <= 0:
            raise ValidationError({field: "شناسه مسئول پرونده معتبر نیست."})
        selected.append(int(raw))
    if target_id is not None:
        selected.append(int(target_id))
    if len(set(selected)) > 1:
        raise ValidationError({"case_owner": "مسئول پرونده و انجام‌دهنده کارشناسی باید یک نفر باشند."})
    return selected[0] if selected else None


def sync_case_responsible(case, person, actor, reason="", action="REASSIGNED", *, record_history=True):
    """Called only by an explicit assignment; existing records are never migrated."""
    previous_owner = case.case_owner
    case.case_owner = person
    case.save(update_fields=["case_owner", "updated_at"])
    if record_history and previous_owner != person:
        models.AssignmentHistory.objects.create(
            subject_type="PROPERTY_CASE", property_case=case, responsibility="CASE_OWNER",
            action=action, actor=actor, from_user=previous_owner, to_user=person, reason=reason,
        )
    current_cycle(case)


@transaction.atomic
def create_property_case(user, data):
    data = data.copy()
    responsible_id = case_responsible_id(data)
    if responsible_id is not None:
        data["assigned_to"] = responsible_id
    from . import (
        make_task,
        record_transition,
        resolve_sales_range,
    )

    require_permission(user, "case.create")
    if "desired_deal_type_ids" in data:
        raise ValidationError({"desired_deal_type_ids": "نوع معامله در مرحله ثبت ملک تعیین نمی‌شود؛ آن را در فایل عرضه انتخاب کنید."})
    from ..workflow_policy import locked_settings, automatic_assignment
    policy = locked_settings()
    automatic = policy.auto_accept_property_leads
    contact_id = data.get("contact")
    contact = None
    if contact_id not in (None, "", 0, "0"):
        try:
            cid = int(contact_id)
        except (TypeError, ValueError):
            raise ValidationError({"contact": "شناسه شخص معتبر نیست."})
        require_permission(user, "contact.view")
        from .access import scoped_contact_queryset
        contact = scoped_contact_queryset(user).filter(pk=cid).first()
        if contact is None:
            raise ValidationError({"contact": "شخص انتخاب‌شده یافت نشد یا در محدوده مجاز شما نیست."})
    else:
        raw_contact = data.get("new_contact") if isinstance(data.get("new_contact"), dict) else data
        full_name = str(raw_contact.get("contact_full_name") or raw_contact.get("full_name") or "").strip()
        phone = str(raw_contact.get("contact_phone") or raw_contact.get("phone") or "").strip()
        email = str(raw_contact.get("contact_email") or raw_contact.get("email") or "").strip()
        if not full_name:
            raise ValidationError({"contact_full_name": "نام کامل شخص مرتبط الزامی است."})
        if not phone and not email:
            raise ValidationError({"contact_phone": "حداقل یک راه ارتباطی (شماره تماس یا ایمیل) الزامی است."})
        normalized = ""
        if phone:
            normalized = normalize_phone(phone)
            if not normalized:
                raise ValidationError({"contact_phone": "شماره تماس معتبر نیست."})
        if contact is None:
            contact = models.Contact.objects.create(
                full_name=full_name,
                email=email,
                created_by=user,
            )
            if normalized:
                models.ContactPhone.objects.create(
                    contact=contact,
                    phone=phone,
                    normalized_phone=normalized,
                    is_primary=True,
                )

    description = str(data.get("description") or "").strip()
    from apps.basics.channels import validate_channel, default_channel
    lead_source = str(data.get("lead_source") or default_channel("incoming", "OWNER_REFERRAL")).strip().upper()
    from rest_framework.exceptions import ValidationError as ApiValidationError
    try:
        lead_source = validate_channel("incoming", lead_source)
    except ApiValidationError as exc:
        raise ValidationError({"lead_source": str(exc.detail[0])}) from exc

    from . import user_sales_range_ids
    requested_range = data.get("sales_range", data.get("scope"))
    if not requested_range and not (has_permission(user, "case.assign") and has_permission(user, "case.accept_lead")):
        eligible_ids = list(SalesRange.objects.filter(pk__in=user_sales_range_ids(user) or set(), is_active=True).values_list("pk", flat=True)[:2])
        if len(eligible_ids) != 1:
            raise ValidationError({"sales_range": "رنج پرونده را انتخاب کنید." if eligible_ids else "برای ثبت پرونده باید عضو یک رنج فعال باشید."})
        requested_range = eligible_ids[0]
    sales_range = resolve_sales_range(user, requested_range, required=False)
    manager_created = has_permission(user, "case.accept_lead") and has_permission(user, "case.assign")
    automatic = automatic or manager_created or sales_range is None
    if sales_range is None and not manager_created:
        require_permission(user, "case.appraise")
    now = timezone.now()

    case = models.PropertyRegistrationRequest.objects.create(
        contact=contact,
        description=description,
        lead_source=lead_source,
        sales_range=sales_range,
        created_by=user,
    )
    from .unranged_appraisal import create_instruction
    requested_supplies = data.get('appraisal_deal_type_ids')
    if sales_range is not None and 'appraisal_deal_type_ids' in data:
        raise ValidationError({'appraisal_deal_type_ids': 'تعیین عرضه در کارشناسی فقط برای پرونده بدون رنج است.'})
    if sales_range is None and (manager_created or 'appraisal_deal_type_ids' in data):
        create_instruction(case, user, requested_supplies)
    record_transition("PROPERTY_CASE", case.pk, "", case.lead_status, user)
    if automatic:
        automatic_assignment(case, user, data, policy, manager_created=manager_created)
    elif data.get("assigned_to") not in (None, "", 0, "0"):
        from . import assign_case, assignable_property_staff_users
        require_permission(user, "case.assign")
        try:
            assignee_id = int(data["assigned_to"])
        except (TypeError, ValueError):
            raise ValidationError({"assigned_to": "شناسه مسئول پرونده معتبر نیست."})
        assignee = assignable_property_staff_users(case.sales_range_id, actor=user).filter(pk=assignee_id).first()
        if assignee is None:
            raise ValidationError({"assigned_to": "مسئول پرونده انتخاب‌شده فعال نیست یا برای این ارجاع مجاز نیست."})
        assign_case(case, user, assignee, data.get("due_at"), payload={"version": case.version}, require_explicit_due=True)
    if not automatic:
        managers = range_manager_recipients(sales_range)
        for manager in managers:
            make_task(
                f"بررسی سرنخ {case.code}",
                manager,
                user,
                now + timedelta(days=1),
                property_case=case,
                automation_key='property_lead_review', automation_context={'code': case.code},
            )
        notify_workflow_event(
            managers,
            title="سرنخ جدید",
            message=f"پرونده {case.code} در انتظار پذیرش مدیر است.",
            metadata={"subject_type": "PROPERTY_CASE", "subject_id": case.pk, "code": case.code},
            event_kind='property_lead_created', event_key_prefix=f"case-lead-created:{case.pk}",
        )
        from .sms_notifications import queue_reception
        queue_reception(case)
    return case


@transaction.atomic
def reject_assignment(subject, user, reason, payload=None):
    from . import history, record_transition, subject_kind

    ensure_case_version(subject, payload)
    if isinstance(subject, (models.PropertyRegistrationRequest, models.Inquiry)):
        raise ValidationError({"acceptance_status": "ارجاع پرونده الزامی است و نیاز به قبول یا رد مشاور ندارد."})
    if subject.assigned_to_id != user.pk:
        raise PermissionDenied("فقط مسئول فعلی می‌تواند ارجاع را رد کند.")
    if subject.acceptance_status != models.AcceptanceStatus.PENDING:
        raise ValidationError({"acceptance_status": "این ارجاع در انتظار پذیرش نیست."})
    clean_reason = str(reason or "").strip()
    if not clean_reason:
        raise ValidationError({"reason": "ثبت دلیل برای رد ارجاع الزامی است."})

    previous_user = subject.assigned_to
    old_due = subject.due_at
    subject.assigned_to = None
    subject.assigned_at = None
    subject.accepted_at = None
    subject.due_at = None
    subject.acceptance_status = models.AcceptanceStatus.REJECTED
    subject.version += 1
    subject.save(
        update_fields=[
            "assigned_to",
            "assigned_at",
            "accepted_at",
            "due_at",
            "acceptance_status",
            "version",
            "updated_at",
        ]
    )
    subject.reschedule_requests.filter(
        status=models.AssignmentRescheduleRequest.Status.PENDING
    ).update(status=models.AssignmentRescheduleRequest.Status.CANCELLED)
    subject.withdrawal_requests.filter(
        status=models.ConsultantWithdrawalRequest.Status.PENDING
    ).update(status=models.ConsultantWithdrawalRequest.Status.CANCELLED)
    Task.objects.filter(
        assigned_to=previous_user,
        title__contains=subject.code,
        status=Task.Status.PENDING,
    ).update(status=Task.Status.CANCELLED)
    history(
        subject,
        models.AssignmentHistory.Action.REJECTED,
        user,
        from_user=previous_user,
        reason=clean_reason,
        old_due_at=old_due,
    )
    record_transition(
        subject_kind(subject),
        subject.pk,
        models.AcceptanceStatus.PENDING,
        models.AcceptanceStatus.REJECTED,
        user,
        clean_reason,
    )
    managers = range_manager_recipients(subject.sales_range)
    notify_workflow_event(
        managers,
        title="رد ارجاع پرونده",
        message=f"ارجاع پرونده {subject.code} توسط مشاور رد شد: {clean_reason}",
        metadata={"subject_type": subject_kind(subject), "subject_id": subject.pk, "reason": clean_reason},
        event_kind=('property' if isinstance(subject, models.PropertyRegistrationRequest) else 'inquiry') + '_assignment_rejected', event_key_prefix=f"case-assign-reject:{subject_kind(subject)}:{subject.pk}:v{subject.version}",
    )
    return subject


@transaction.atomic
def change_assignee(subject, user, new_assignee, due_at, reason="", payload=None, *, _permission="case.assign_appraiser"):
    if isinstance(subject, models.Inquiry):
        require_permission(user, "case.assign")
        raise ValidationError({"assigned_to": "مسئول متقاضی را از بخش مسئولیت نیازها تغییر دهید."})
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    from . import can_manage_sales_range, history, make_task, subject_kind

    if isinstance(subject, models.PropertyRegistrationRequest):
        subject.refresh_from_db(from_queryset=models.PropertyRegistrationRequest.objects.select_for_update())
    ensure_case_version(subject, payload)
    if isinstance(subject, models.PropertyRegistrationRequest):
        case_responsible_id(payload, target_id=getattr(new_assignee, "pk", None))
    if subject.lead_status != models.LeadStatus.ACCEPTED:
        raise ValidationError({"lead_status": "ابتدا پذیرش مدیر باید انجام شود."})
    if subject.status in (
        models.CaseStatus.COMPLETED,
        models.CaseStatus.CLOSED,
        models.CaseStatus.CANCELLED,
        models.CaseStatus.DUPLICATE,
    ):
        raise ValidationError({"status": "پرونده بسته است و امکان تغییر مسئول ندارد."})
    if not ((isinstance(subject, models.PropertyRegistrationRequest) and can_manage_case(subject, user, _permission)) or user_is_general_manager(user) or can_manage_sales_range(user, subject.sales_range_id)):
        raise PermissionDenied("شما اجازه تغییر مسئول این پرونده را ندارید.")
    if isinstance(subject, models.PropertyRegistrationRequest):
        from . import assignable_property_staff_users
        if not new_assignee or not assignable_property_staff_users(subject.sales_range_id, actor=user).filter(pk=new_assignee.pk).exists():
            raise ValidationError({"assigned_to": "مسئول پرونده فعال و مجاز همان حوزه را انتخاب کنید."})
    if new_assignee is None or not new_assignee.is_active:
        raise ValidationError({"assigned_to": "مسئول انتخاب‌شده فعال نیست."})
    member = bool(
        subject.sales_range_id
        and SalesRange.objects.filter(pk=subject.sales_range_id, is_active=True)
        .filter(Q(members=new_assignee) | Q(managers=new_assignee))
        .exists()
    )
    if not member and not user_is_general_manager(user) and not user_is_general_manager(new_assignee):
        raise ValidationError({"assigned_to": "مسئول انتخاب‌شده عضو فعال این رنج نیست."})
    parsed_due = parse_dt(due_at, "due_at", required=True)
    if parsed_due <= timezone.now():
        raise ValidationError({"due_at": "موعد انجام باید در آینده باشد."})
    previous = subject.assigned_to
    old_due = subject.due_at
    now = timezone.now()
    subject.assigned_to = new_assignee
    subject.assigned_at = now
    mandatory = isinstance(subject, (models.PropertyRegistrationRequest, models.Inquiry))
    subject.accepted_at = now if mandatory else None
    subject.due_at = parsed_due
    subject.acceptance_status = models.AcceptanceStatus.ACCEPTED if mandatory else models.AcceptanceStatus.PENDING
    subject.version += 1
    subject.save(
        update_fields=[
            "assigned_to",
            "assigned_at",
            "accepted_at",
            "due_at",
            "acceptance_status",
            "version",
            "updated_at",
        ]
    )
    subject.reschedule_requests.filter(
        status=models.AssignmentRescheduleRequest.Status.PENDING
    ).update(status=models.AssignmentRescheduleRequest.Status.CANCELLED)
    subject.withdrawal_requests.filter(
        status=models.ConsultantWithdrawalRequest.Status.PENDING
    ).update(status=models.ConsultantWithdrawalRequest.Status.CANCELLED)
    if previous and previous.pk != new_assignee.pk and isinstance(subject, models.PropertyRegistrationRequest):
        Task.objects.filter(
            Q(appraisal_cycle__case=subject, appraisal_cycle__number=subject.appraisal_cycle) |
            (Q(property_case=subject) | Q(property_case__isnull=True)) & Q(title__in=[f"کارشناسی ملک {subject.code}", f"کارشناسی مجدد {subject.code}"]),
            assigned_to=previous, inquiry__isnull=True,
            status__in=[Task.Status.PENDING, Task.Status.IN_PROGRESS],
        ).update(status=Task.Status.CANCELLED)
        from apps.followups.models import FollowUp, FollowUpStatus
        followups = FollowUp.objects.select_for_update().filter(
            property_case=subject, consultant=previous, status=FollowUpStatus.SCHEDULED,
            is_archived=False, range_route__isnull=True,
        ).order_by("pk")
        for followup in followups:
            followup.consultant = new_assignee
            followup.version += 1
            followup.save(update_fields=["consultant", "consultant_name", "version", "updated_at"])
            if followup.linked_task_id:
                Task.objects.filter(pk=followup.linked_task_id, assigned_to=previous,
                    status__in=[Task.Status.PENDING, Task.Status.IN_PROGRESS]).update(assigned_to=new_assignee)
    history(
        subject,
        models.AssignmentHistory.Action.REASSIGNED,
        user,
        from_user=previous,
        to_user=new_assignee,
        reason=reason,
        old_due_at=old_due,
        new_due_at=parsed_due,
    )
    if isinstance(subject, models.PropertyRegistrationRequest):
        sync_case_responsible(subject, new_assignee, user, reason, record_history=False)
        models.PropertyAppraisal.objects.get_or_create(registration_request=subject)
    if isinstance(subject, models.Inquiry):
        from .inquiry_work_tasks import sync_main_inquiry_task
        sync_main_inquiry_task(subject, user)
    else:
        make_task(
            f"کارشناسی ملک {subject.code}" if isinstance(subject, models.PropertyRegistrationRequest) else f"تکمیل نیاز متقاضی {subject.code}",
            new_assignee,
            user,
            parsed_due,
            getattr(subject, "resulting_property", None),
            property_case=subject if isinstance(subject, models.PropertyRegistrationRequest) else None,
            inquiry=subject if isinstance(subject, models.Inquiry) else None,
            task_type=Task.TaskType.SITE_VISIT if isinstance(subject, models.PropertyRegistrationRequest) else Task.TaskType.FOLLOW_UP,
            status=Task.Status.IN_PROGRESS if isinstance(subject, models.PropertyRegistrationRequest) else Task.Status.PENDING,
            automation_key='appraisal', automation_context={'code': subject.code},
        )
    notify_workflow_event(
        [new_assignee],
        title="ارجاع پرونده",
        message=f"مسئولیت پرونده {subject.code} به شما ارجاع شد.",
        metadata={"subject_type": subject_kind(subject), "subject_id": subject.pk, "code": subject.code},
        event_kind=('property' if isinstance(subject, models.PropertyRegistrationRequest) else 'inquiry') + '_reassigned', event_key_prefix=f"case-change-assignee:{subject_kind(subject)}:{subject.pk}:v{subject.version}",
        actor=user,
    )
    if previous is None or previous.pk != new_assignee.pk:
        from .sms_notifications import queue_assignment
        queue_assignment(subject)
    return subject


def ensure_property_title_access(case, user):
    from . import can_manage_sales_range
    from .unranged_appraisal import guard_instruction_edit
    guard_instruction_edit(case, user)

    if not user or not getattr(user, "is_active", False):
        raise PermissionDenied("اجازه تغییر عنوان ملک را ندارید.")
    for permission in ("case.view", "property.view", "property.edit"):
        require_permission(user, permission)
    if not can_manage_sales_range(user, case.sales_range_id):
        raise PermissionDenied("اجازه تغییر عنوان در این محدوده را ندارید.")
    if case.status not in (models.CaseStatus.ACTIVE, models.CaseStatus.COMPLETED):
        raise ValidationError({"status": "تغییر عنوان فقط برای پرونده فعال یا تکمیل‌شده مجاز است."})
    if case_has_locked_contract(case):
        raise ValidationError({"property_title": "به دلیل قرارداد قفل‌شده، تغییر عنوان مجاز نیست."})


@transaction.atomic
def set_property_title(case, user, title, reason="", payload=None):
    from . import record_transition

    ensure_property_title_access(case, user)
    ensure_case_version(case, payload)
    clean_title = str(title or "").strip()
    if not clean_title:
        raise ValidationError({"property_title": "عنوان ملک نمی‌تواند خالی باشد."})
    if len(clean_title) > 255:
        raise ValidationError({"property_title": "عنوان ملک حداکثر ۲۵۵ نویسه است."})
    old_title = case.property_title or ""
    case.property_title = clean_title
    case.version += 1
    case.save(update_fields=["property_title", "version", "updated_at"])
    if case.resulting_property_id:
        prop = Property.objects.select_for_update().get(pk=case.resulting_property_id)
        prop.title = clean_title
        prop.save(update_fields=["title", "updated_at"])
    record_transition(
        "PROPERTY_CASE",
        case.pk,
        old_title,
        clean_title,
        user,
        str(reason or "تبت یا ویرایش عنوان مدیریتی ملک").strip(),
    )
    return case


def _sync_property_parties(prop, case, data, actor):
    raw_parties = data.get("parties")
    if raw_parties is not None and not isinstance(raw_parties, list):
        raise ValidationError({"parties": "ساختار اشخاص ملک معتبر نیست."})
    if isinstance(raw_parties, list):
        from .access import scoped_contact_queryset
        from .ownership_transfer import check_ownership_version
        check_ownership_version(prop.pk, data.get("ownership_version"))
        # These contacts are already part of the authorized appraisal. Retaining
        # them does not require opening the unrelated contact directory.
        retained_contact_ids = set(models.PropertyParty.objects.filter(
            property=prop, ended_at__isnull=True).values_list("contact_id", flat=True))
        retained_contact_ids.add(case.contact_id)
        now = timezone.now()
        models.PropertyParty.objects.filter(property=prop, ended_at__isnull=True).update(
            ended_at=now, is_primary=False
        )
        for index, item in enumerate(raw_parties):
            if not isinstance(item, dict):
                raise ValidationError({"parties": "ساختار اشخاص ملک معتبر نیست."})
            role = str(item.get("role") or models.PropertyParty.Role.OWNER).strip().upper()
            if role not in models.PropertyParty.Role.values:
                raise ValidationError({"parties": "نقش شخص در ملک معتبر نیست."})
            cid = item.get("contact")
            party_contact = None
            if isinstance(cid, bool):
                raise ValidationError({"parties": "شناسه شخص معتبر نیست."})
            if cid not in (None, "", 0, "0"):
                value = str(cid).strip()
                if not value.isdecimal() or len(value) > 19 or not 0 < int(value) <= 9223372036854775807:
                    raise ValidationError({"parties": "شناسه شخص معتبر نیست."})
                cid = int(value)
                contacts = models.Contact.objects.filter(pk=cid)
                if cid not in retained_contact_ids:
                    contacts = scoped_contact_queryset(actor, contacts) if has_permission(actor, "contact.view") else contacts.none()
                party_contact = contacts.first()
                if party_contact is None:
                    raise ValidationError({"parties": "شخص انتخاب‌شده در محدوده مجاز شما نیست یا وجود ندارد."})
            if party_contact is None:
                fname = str(item.get("full_name") or "").strip()
                phone = str(item.get("phone") or "").strip()
                if not fname:
                    raise ValidationError({"parties": "نام کامل شخص مرتبط با ملک الزامی است."})
                norm = normalize_phone(phone) if phone else ""
                if phone and not norm:
                    raise ValidationError({"parties": "شماره تماس شخص مرتبط معتبر نیست."})
                if party_contact is None:
                    party_contact = models.Contact.objects.create(full_name=fname, created_by=actor)
                    if norm:
                        models.ContactPhone.objects.create(
                            contact=party_contact, phone=phone, normalized_phone=norm, is_primary=True
                        )
            share_raw = item.get("share_percent")
            share_val = None
            if share_raw not in (None, ""):
                try:
                    share_val = Decimal(str(share_raw))
                except (InvalidOperation, ValueError, TypeError):
                    raise ValidationError({"parties": "سهم مالکیت باید عددی بین ۰ تا ۱۰۰ باشد."})
                if not share_val.is_finite() or share_val < 0 or share_val > 100:
                    raise ValidationError({"parties": "سهم مالکیت باید بین ۰ تا ۱۰۰ باشد."})
            link, created = models.PropertyParty.objects.update_or_create(
                property=prop,
                contact=party_contact,
                role=role,
                defaults={
                    "ended_at": None,
                    "share_percent": share_val,
                    "is_primary": bool(item.get("is_primary", index == 0 and role == models.PropertyParty.Role.OWNER)),
                },
            )
            prop.__dict__.pop("_primary_owner_contact", None)
        return

    if not models.PropertyParty.objects.filter(property=prop, role="OWNER", ended_at__isnull=True).exists():
        contact = case.contact
        models.PropertyParty.objects.update_or_create(
            property=prop,
            contact=contact,
            role="OWNER",
            defaults={"ended_at": None, "is_primary": True},
        )
        prop.__dict__.pop("_primary_owner_contact", None)


def _coordinate_value(raw, field, minimum, maximum):
    if raw in (None, ""):
        return None
    try:
        value = Decimal(str(raw).strip())
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError({field: "مختصات باید عدد معتبر باشد."})
    if not value.is_finite() or value < minimum or value > maximum:
        raise ValidationError({field: "مختصات خارج از بازهٔ مجاز است."})
    try:
        return value.quantize(Decimal("0.000001"))
    except InvalidOperation:
        raise ValidationError({field: "دقت مختصات معتبر نیست."})


def _sync_property_attributes(prop, property_type, payload):
    if not isinstance(payload, dict):
        raise ValidationError({"attributes": "ویژگی‌های ملک باید به شکل شیء کلید/مقدار ارسال شوند."})

    from apps.properties.serializers import PropertySerializer

    links = []
    if property_type is not None:
        links = list(
            property_type.attribute_links.filter(
                is_active=True,
                attribute__is_active=True,
                attribute__deleted_at__isnull=True,
                attribute__entity=Attribute.Entity.PROPERTY,
                attribute__is_core=False,
            ).select_related("attribute")
        )
    allowed = {link.attribute.name: link.attribute for link in links}
    unknown = [name for name in payload if name not in allowed]
    if unknown:
        raise ValidationError({"attributes": f"ویژگی‌ها با نوع ملک انتخاب‌شده سازگار نیستند: {'، '.join(unknown)}"})

    # The workspace sends a complete schema-shaped value set. Drop stale values
    # from a previous type and omitted optional values, then use the canonical
    # Property serializer's typed validation/storage implementation.
    PropertyAttributeValue.objects.filter(property=prop).exclude(
        attribute_id__in=[attribute.pk for attribute in allowed.values()]
    ).delete()
    retained_names = list(payload.keys())
    omitted = PropertyAttributeValue.objects.filter(property=prop)
    if retained_names:
        omitted = omitted.exclude(attribute__name__in=retained_names)
    omitted.delete()
    PropertySerializer().save_attribute_payload(prop, payload)


def _sync_legacy_property_feature_columns(prop):
    """Keep legacy searchable property columns in sync with dynamic values."""
    from apps.properties.features import mirror_feature_columns

    mirror_feature_columns(prop)


def _validate_required_property_attributes(prop):
    property_type = prop.property_type_ref
    if property_type is None:
        return
    required_links = property_type.attribute_links.filter(
        is_active=True,
        is_required=True,
        attribute__is_active=True,
        attribute__deleted_at__isnull=True,
        attribute__is_core=False,
    ).select_related("attribute")
    missing = []
    for link in required_links:
        value = PropertyAttributeValue.objects.filter(
            property=prop, attribute=link.attribute
        ).first()
        if value is None or value.value in (None, "", []):
            missing.append(link.attribute.display_name)
    if missing:
        raise ValidationError({"attributes": f"تکمیل ویژگی‌های الزامی نوع ملک لازم است: {'، '.join(missing)}"})


def _attribute_review_snapshot(prop):
    values = []
    for item in prop.attribute_values.select_related("attribute").order_by("attribute__sort_order"):
        raw = item.value
        if isinstance(raw, Decimal):
            raw = str(raw)
        elif hasattr(raw, "isoformat"):
            raw = raw.isoformat()
        values.append({
            "id": item.attribute_id,
            "name": item.attribute.name,
            "display_name": item.attribute.display_name,
            "value": raw,
            "display_value": item.display_value,
        })
    return values


def _automatic_property_title(property_type, type_ref, area, neighborhood, district_id):
    type_label = type_ref.display_name if type_ref else Property.PropertyType(property_type).label
    location = str(neighborhood or "").strip()
    if not location and district_id:
        location = District.objects.get(pk=district_id).display_name
    parts = [type_label]
    if area:
        parts.append(f"{area} متری")
    if location:
        parts.append(f"در {location}")
    return " ".join(parts)[:255]


def ensure_active_appraisal(case, user, *, permission="case.appraise"):
    from .unranged_appraisal import guard_instruction_edit
    guard_instruction_edit(case, user)
    if case.status != models.CaseStatus.ACTIVE:
        raise ValidationError({"status": "پرونده تکمیل یا بسته شده و کارشناسی خواندنی است."})
    require_permission(user, permission)
    if not getattr(user, "is_active", True) or case.assigned_to_id != user.pk:
        raise PermissionDenied("فقط مسئول فعال پرونده مجاز به اصلاح است.")
    if case.lead_status != models.LeadStatus.ACCEPTED or case.acceptance_status not in (models.AcceptanceStatus.PENDING, models.AcceptanceStatus.ACCEPTED):
        raise ValidationError({"status": "چرخه کارشناسی فعال نیست."})
    ensure_appraisal_deadline(case)
    if case.pk and models.AppraisalCycle.objects.filter(case=case, number=case.appraisal_cycle, completed_at__isnull=False).exists():
        raise ValidationError({"appraisal_cycle": "چرخه کارشناسی بسته است؛ بازگشایی مدیریتی لازم است."})
    if case_has_locked_contract(case):
        raise ValidationError({"property": "ملک دارای قرارداد امضاشده یا قطعی است."})


def ensure_property_edit_access(prop, user):
    """Use the same edit policy for API writes and the UI capability flag."""
    from apps.common.access import can_manage_property
    from . import can_manage_sales_range
    require_permission(user, "property.edit")
    linked_case = getattr(prop, "registration_case", None)
    if linked_case:
        from .unranged_appraisal import guard_instruction_edit
        guard_instruction_edit(linked_case, user)
    if linked_case and linked_case.status in (models.CaseStatus.CLOSED, models.CaseStatus.CANCELLED, models.CaseStatus.DUPLICATE):
        raise ValidationError({"status": "پرونده غیرفعال است؛ ویرایش کارشناسی مجاز نیست."})
    if not can_manage_property(user, prop):
        raise PermissionDenied("شما اجازه ویرایش این ملک را ندارید.")
    if user_is_general_manager(user) and getattr(user, "is_active", False):
        case = getattr(prop, "registration_case", None)
        if case and case_has_locked_contract(case):
            raise ValidationError({"property": "ملک دارای قرارداد امضاشده یا قطعی است."})
        return
    if getattr(prop, "review_status", None) == Property.ReviewStatus.PENDING:
        raise ValidationError({"review_status": "ملک در صف بررسی مدیر است و تا ثبت تصمیم، اطلاعات آن قفل است."})
    case = getattr(prop, "registration_case", None)
    if not case:
        return
    management_edit = user_is_general_manager(user) or can_manage_sales_range(user, case.sales_range_id)
    if not management_edit:
        ensure_active_appraisal(case, user)
        return
    if case.status not in (models.CaseStatus.ACTIVE, models.CaseStatus.COMPLETED):
        raise ValidationError({"status": "پرونده بسته یا لغو شده و ملک قابل ویرایش نیست."})
    if case_has_locked_contract(case):
        raise ValidationError({"property": "ملک دارای قرارداد امضاشده یا قطعی است."})
    if case.status == models.CaseStatus.ACTIVE:
        if case.lead_status != models.LeadStatus.ACCEPTED or case.acceptance_status not in (models.AcceptanceStatus.PENDING, models.AcceptanceStatus.ACCEPTED):
            raise ValidationError({"status": "چرخه کارشناسی فعال نیست."})
        ensure_appraisal_deadline(case)
        if models.AppraisalCycle.objects.filter(case=case, number=case.appraisal_cycle, completed_at__isnull=False).exists():
            raise ValidationError({"appraisal_cycle": "چرخه کارشناسی بسته است؛ بازگشایی مدیریتی لازم است."})


def ensure_workspace_edit_access(case, user):
    """Correction is separate from accepting or finalizing the appraiser's work."""
    from .unranged_appraisal import guard_instruction_edit
    guard_instruction_edit(case, user)
    require_permission(user, "case.appraise")
    if case.status in (models.CaseStatus.CLOSED, models.CaseStatus.CANCELLED, models.CaseStatus.DUPLICATE):
        raise ValidationError({"status": "پرونده غیرفعال است؛ ویرایش کارشناسی مجاز نیست."})
    if user_is_general_manager(user) and getattr(user, "is_active", False):
        require_permission(user, "property.edit")
        require_permission(user, "property.view")
        if case_has_locked_contract(case):
            raise ValidationError({"property": "ملک دارای قرارداد امضاشده یا قطعی است."})
        return True
    ensure_active_appraisal(case, user)
    prop = case.resulting_property
    if prop is not None and prop.review_status == Property.ReviewStatus.PENDING:
        raise ValidationError({"property": "ملک در صف بررسی مدیر است و تا اعلام نظر قابل ویرایش نیست."})
    return False


def ensure_appraisal_finalize_access(case, user):
    """Company managers may complete the appraiser's work, with the same validations."""
    from .unranged_appraisal import guard_instruction_edit
    guard_instruction_edit(case, user)
    if not user_is_general_manager(user):
        ensure_active_appraisal(case, user)
        return
    ensure_workspace_edit_access(case, user)
    if case.status != models.CaseStatus.ACTIVE:
        raise ValidationError({"status": "فقط پرونده فعال قابل تکمیل است."})
    if case.lead_status != models.LeadStatus.ACCEPTED:
        raise ValidationError({"lead_status": "ابتدا سرنخ پرونده باید پذیرفته شود."})
    if case.pk and models.AppraisalCycle.objects.filter(case=case, number=case.appraisal_cycle, completed_at__isnull=False).exists():
        raise ValidationError({"appraisal_cycle": "چرخه کارشناسی قبلاً تکمیل شده است."})


def guard_initial_property_media(prop, user):
    """Append media to an assigned, unfinished registration; never grant general editing."""
    from rest_framework.exceptions import ValidationError as ApiValidationError, PermissionDenied as ApiPermissionDenied
    case = models.PropertyRegistrationRequest.objects.select_for_update().filter(resulting_property=prop).first()
    if not case or case.status != models.CaseStatus.ACTIVE:
        return False
    if not (has_permission(user, "property.create") or has_permission(user, "case.appraise")):
        return False
    try:
        ensure_active_appraisal(case, user, permission="property.create" if has_permission(user, "property.create") else "case.appraise")
    except ValidationError as exc:
        raise ApiValidationError(getattr(exc, "message_dict", {"detail": exc.messages})) from exc
    except PermissionDenied as exc:
        raise ApiPermissionDenied(str(exc)) from exc
    return True


def guard_property_appraisal(prop, user):
    from rest_framework.exceptions import ValidationError as ApiValidationError, PermissionDenied as ApiPermissionDenied
    case = models.PropertyRegistrationRequest.objects.select_for_update().filter(resulting_property=prop).first()
    if case:
        try:
            ensure_property_edit_access(prop, user)
        except ValidationError as exc:
            raise ApiValidationError(getattr(exc, "message_dict", {"detail": exc.messages})) from exc
        except PermissionDenied as exc:
            raise ApiPermissionDenied(str(exc)) from exc
    return case


def can_manage_case(case, user, permission):
    from . import can_manage_sales_range
    if not getattr(user, "is_active", False):
        return False
    permitted = has_permission(user, permission) or (
        permission in ("case.assign_owner", "case.assign_appraiser") and has_permission(user, "case.assign")
    )
    if not permitted:
        return False
    return user_is_general_manager(user) or can_manage_sales_range(user, case.sales_range_id) or (
        bool(case.sales_range_id)
        and SalesRange.objects.filter(pk=case.sales_range_id, is_active=True, members=user).exists()
    )


def current_cycle(case):
    cycle, _ = models.AppraisalCycle.objects.get_or_create(case=case, number=case.appraisal_cycle, defaults={
        "appraiser_id": case.assigned_to_id, "case_owner_id": case.case_owner_id,
        "due_at": case.due_at, "started_at": case.assigned_at or case.created_at or timezone.now(),
    })
    if cycle.completed_at is None:
        cycle.appraiser_id = case.assigned_to_id
        cycle.case_owner_id = case.case_owner_id
        cycle.due_at = case.due_at
        cycle.save(update_fields=["appraiser", "case_owner", "due_at"])
    return cycle


def ensure_appraisal_deadline(case):
    if case.due_at is None:
        raise ValidationError({"due_at": "برای کارشناسی فعال موعد آینده لازم است؛ مدیر باید مهلت را تعیین کند."})
    if case.due_at and timezone.now() >= case.due_at:
        raise ValidationError({"due_at": "مهلت کارشناسی گذشته است؛ ثبت و تکمیل کارشناسی قفل است. مدیر رنج باید مهلت را تمدید کند یا مسئول پرونده را تغییر دهد."})


@transaction.atomic
def save_workspace(case, user, data):
    from .unranged_appraisal import instruction_for, submission_in_progress, submit_instruction
    instruction = instruction_for(case)
    if instruction and not submission_in_progress(case):
        if not instruction.submitted_at:
            return submit_instruction(case, user, data)
        from .unranged_appraisal import guard_instruction_edit
        guard_instruction_edit(case, user)
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    from . import can_manage_sales_range

    # `of=("self",)` locks only the case row. `resulting_property` is nullable, so the join is an
    # outer one, and PostgreSQL refuses `FOR UPDATE` on its nullable side; locking the joined rows is
    # not needed here anyway.
    case = models.PropertyRegistrationRequest.objects.select_for_update(of=("self",)).select_related(
        "resulting_property"
    ).get(pk=case.pk)
    ensure_case_version(case, data)
    management_correction = ensure_workspace_edit_access(case, user)
    if not management_correction and case.acceptance_status == models.AcceptanceStatus.PENDING:
        case.acceptance_status = models.AcceptanceStatus.ACCEPTED
        case.accepted_at = timezone.now()
        case.save(update_fields=["acceptance_status", "accepted_at"])
    prop = case.resulting_property

    is_manager = user_is_general_manager(user) or can_manage_sales_range(user, case.sales_range_id)
    previous_automatic_title = (
        _automatic_property_title(prop.property_type, prop.property_type_ref, prop.area, prop.neighborhood, prop.district_id)
        if prop else ""
    )

    def clean_int(val, field, minimum=None, maximum=None):
        if val in (None, ""):
            return None
        if isinstance(val, bool):
            raise ValidationError({field: "مقدار عددی معتبر نیست."})
        try:
            num = int(val)
        except (TypeError, ValueError):
            raise ValidationError({field: "مقدار عددی معتبر نیست."})
        if minimum is not None and num < minimum:
            raise ValidationError({field: f"مقدار باید بزرگ‌تر یا مساوی {minimum} باشد."})
        if maximum is not None and num > maximum:
            raise ValidationError({field: f"مقدار باید کوچک‌تر یا مساوی {maximum} باشد."})
        return num

    if "district" in data:
        district_raw = data.get("district")
        district_id = clean_int(district_raw, "district", minimum=1) if district_raw not in (None, "") else None
    else:
        district_id = prop.district_id if prop else None
    district_obj = None
    if district_id is not None:
        district_obj = District.objects.select_related("city__province").filter(pk=district_id).first()
        if district_obj is None:
            raise ValidationError({"district": "محلهٔ انتخاب‌شده وجود ندارد."})
        if not district_obj.is_active or not district_obj.city_id or not district_obj.city.is_active or not district_obj.city.province.is_active:
            raise ValidationError({"district": "محله باید به شهر و استان فعال متصل باشد."})

    # Physical appraisal geography is independent of commercial range coverage.

    if "property_type_ref" in data:
        type_ref_raw = data.get("property_type_ref")
        property_type_ref_id = clean_int(type_ref_raw, "property_type_ref", minimum=1) if type_ref_raw not in (None, "") else None
    else:
        property_type_ref_id = prop.property_type_ref_id if prop else None
    property_type_ref = None
    if property_type_ref_id is not None:
        property_type_ref = PropertyType.objects.select_related("property_usage").filter(
            pk=property_type_ref_id, is_active=True
        ).first()
        if property_type_ref is None:
            raise ValidationError({"property_type_ref": "نوع ملک انتخاب‌شده فعال یا معتبر نیست."})

    if "property_usage" in data:
        usage_raw = data.get("property_usage")
        property_usage_id = clean_int(usage_raw, "property_usage", minimum=1) if usage_raw not in (None, "") else None
    else:
        property_usage_id = prop.property_usage_id if prop else None
    if property_type_ref is not None:
        if property_usage_id not in (None, property_type_ref.property_usage_id):
            raise ValidationError({"property_usage": "کاربری باید با نوع مرجع ملک انتخاب‌شده مطابقت داشته باشد."})
        property_usage_id = property_type_ref.property_usage_id
    if property_usage_id is not None and not PropertyUsage.objects.filter(pk=property_usage_id, is_active=True).exists():
        raise ValidationError({"property_usage": "کاربری انتخاب‌شده فعال یا معتبر نیست."})

    latitude_raw = data.get("latitude") if "latitude" in data else (prop.latitude if prop else None)
    longitude_raw = data.get("longitude") if "longitude" in data else (prop.longitude if prop else None)
    if (latitude_raw in (None, "")) != (longitude_raw in (None, "")):
        raise ValidationError({"coordinates": "عرض و طول جغرافیایی باید با هم ثبت یا با هم خالی شوند."})
    latitude = _coordinate_value(latitude_raw, "latitude", Decimal("-90"), Decimal("90"))
    longitude = _coordinate_value(longitude_raw, "longitude", Decimal("-180"), Decimal("180"))
    if latitude is not None and longitude is not None:
        duplicate_coords = Property.objects.filter(latitude=latitude, longitude=longitude)
        if prop is not None:
            duplicate_coords = duplicate_coords.exclude(pk=prop.pk)
        if duplicate_coords.exists():
            raise ValidationError({"latitude": "این مختصات برای ملک دیگری ثبت شده است."})

    property_type = str(data.get("property_type") or (prop.property_type if prop else Property.PropertyType.APARTMENT)).strip().upper()
    if property_type_ref is not None:
        from apps.properties.serializers import LEGACY_TYPE_BY_NAME
        property_type = LEGACY_TYPE_BY_NAME.get(property_type_ref.name.lower(), property_type)
    if property_type not in Property.PropertyType.values:
        raise ValidationError({"property_type": "نوع ملک معتبر نیست."})

    area = clean_int(data.get("area"), "area", minimum=0)
    dynamic_attributes_supplied = "attributes" in data
    # Keep compatibility with older workspace clients, but the current CRM
    # form stores these features in the type-specific dynamic attribute map.
    rooms = None if dynamic_attributes_supplied else clean_int(data.get("rooms"), "rooms", minimum=0, maximum=100)
    floor = None if dynamic_attributes_supplied else clean_int(data.get("floor"), "floor", minimum=-10, maximum=200)
    built_year = None if dynamic_attributes_supplied else clean_int(data.get("built_year"), "built_year", minimum=0, maximum=3000)

    address = str(data.get("address") if "address" in data else (prop.address if prop else "")).strip()
    # Property.save canonicalizes the neighborhood to the selected district.
    neighborhood = district_obj.display_name if district_obj else str(data.get("neighborhood") if "neighborhood" in data else (prop.neighborhood if prop else "")).strip()
    prop_desc = str(data.get("description") if "description" in data else (prop.description if prop else case.description or "")).strip()

    if is_manager and str(data.get("property_title") or "").strip():
        case.property_title = str(data.get("property_title")).strip()

    if not case.property_title or case.property_title == previous_automatic_title:
        case.property_title = _automatic_property_title(
            property_type, property_type_ref, area if area is not None else (prop.area if prop else 0),
            neighborhood, district_id,
        )
    resolved_title = case.property_title

    if prop is None:
        prop = Property.objects.create(
            title=resolved_title,
            consultant=case.assigned_to or user,
            property_type=property_type,
            property_type_ref_id=property_type_ref_id,
            property_usage_id=property_usage_id,
            area=area if area is not None else 0,
            rooms=rooms if rooms is not None else 0,
            floor=floor,
            built_year=built_year,
            address=address,
            district_id=district_id,
            latitude=latitude,
            longitude=longitude,
            neighborhood=neighborhood,
            description=prop_desc,
            status=Property.Status.DRAFT,
            review_status=Property.ReviewStatus.NOT_SUBMITTED,
        )
        case.resulting_property = prop
    else:
        prop = Property.objects.select_for_update().get(pk=prop.pk)
        prop.consultant = prop.consultant or case.assigned_to or user
        prop.property_type = property_type
        prop.property_type_ref_id = property_type_ref_id
        prop.property_usage_id = property_usage_id
        if area is not None:
            prop.area = area
        if not dynamic_attributes_supplied:
            if rooms is not None:
                prop.rooms = rooms
            if "floor" in data:
                prop.floor = floor
            if "built_year" in data:
                prop.built_year = built_year
        if "address" in data:
            prop.address = address
        if "district" in data:
            prop.district_id = district_id
        if "latitude" in data or "longitude" in data:
            prop.latitude = latitude
            prop.longitude = longitude
        if "neighborhood" in data:
            prop.neighborhood = neighborhood
        if "description" in data:
            prop.description = prop_desc
        prop.title = resolved_title
        if not management_correction and prop.review_status == Property.ReviewStatus.APPROVED:
            prop.review_status = Property.ReviewStatus.NOT_SUBMITTED
        if not management_correction:
            prop.rejection_reason = ""
        prop.save()
        if not management_correction:
            for active_file in PropertyFile.objects.select_for_update().filter(
                property=prop, status=PropertyFile.Status.ACTIVE
            ):
                active_file.status = PropertyFile.Status.PAUSED
                active_file.save(update_fields=["status", "updated_at"])

    if "attributes" in data:
        _sync_property_attributes(prop, property_type_ref, data.get("attributes"))
        _sync_legacy_property_feature_columns(prop)

    _sync_property_parties(prop, case, data, user)

    findings = data.get("findings")
    if findings is not None and not isinstance(findings, dict):
        raise ValidationError({"findings": "یافته‌های کارشناسی باید یک شیء ساخت‌یافته باشد."})

    appraisal, created = models.PropertyAppraisal.objects.get_or_create(registration_request=case)
    appraisal.property = prop
    if findings is not None:
        appraisal.findings = findings
    if "report_text" in data:
        appraisal.report_text = str(data.get("report_text") or "").strip()
    if "visit_notes" in data:
        appraisal.visit_notes = str(data.get("visit_notes") or "").strip()
    if "is_complete" in data:
        appraisal.is_complete = bool(data.get("is_complete"))
    appraisal.updated_by = user
    if not created:
        appraisal.version += 1
    appraisal.save()

    if not management_correction and case.status == models.CaseStatus.COMPLETED:
        case.status = models.CaseStatus.ACTIVE
    case.version += 1
    case.save(update_fields=["resulting_property", "property_title", "status", "version", "updated_at"])
    return case


def complete_appraisal_tasks(case, completed_at=None, actor=None):
    """Complete only this assignee's generated appraisal work, including exact legacy titles."""
    titles = [f"کارشناسی ملک {case.code}", f"کارشناسی مجدد {case.code}"]
    related = (Q(property_case=case) & (Q(appraisal_cycle__isnull=True) | Q(appraisal_cycle__number=case.appraisal_cycle))) | (Q(property_case__isnull=True) & (Q(property__isnull=True) | Q(property_id=case.resulting_property_id)))
    tasks = Task.objects.select_for_update(of=("self",)).filter(
        Q(appraisal_cycle__case=case, appraisal_cycle__number=case.appraisal_cycle) |
        (related & Q(appraisal_cycle__isnull=True, title__in=titles, task_type__in=[Task.TaskType.SITE_VISIT, Task.TaskType.FOLLOW_UP])),
        assigned_to_id=case.assigned_to_id, inquiry__isnull=True,
        status__in=[Task.Status.PENDING, Task.Status.IN_PROGRESS],
    )
    from apps.common.thread_locals import get_current_user, set_current_user
    previous_actor = get_current_user()
    if actor is not None:
        set_current_user(actor)
    count = 0
    try:
        for task in tasks:
            task.status = Task.Status.COMPLETED
            task.completed_at = completed_at or timezone.now()
            task.save(update_fields=["status", "completed_at", "updated_at"])
            count += 1
    finally:
        set_current_user(previous_actor)
    return count


@transaction.atomic
def submit_property_for_review(case, user, payload=None):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    from . import record_transition

    # Same rule as `save_workspace`: `resulting_property` and the reverse `appraisal` relation are
    # both nullable, so only the case row may be locked.
    case = models.PropertyRegistrationRequest.objects.select_for_update(of=("self",)).select_related(
        "resulting_property", "appraisal"
    ).get(pk=case.pk)
    ensure_case_version(case, payload)
    ensure_appraisal_finalize_access(case, user)
    from .unranged_appraisal import instruction_for, submission_in_progress
    if instruction_for(case) and not submission_in_progress(case):
        raise PermissionDenied('کارشناسی بدون رنج و عرضه‌های آن باید یکجا ثبت شوند.')
    prop = case.resulting_property
    appraisal = getattr(case, "appraisal", None)
    errors = {}
    if prop is None:
        errors["property"] = "ابتدا اطلاعات ملک و کارشناسی را ذخیره کنید."
    else:
        if not str(prop.address or "").strip():
            errors["address"] = "ثبت نشانی ملک الزامی است."
        if not prop.district_id or (prop.district and prop.district.needs_location_review):
            errors["district"] = "انتخاب منطقهٔ معتبر الزامی است."
        if not prop.area or prop.area <= 0:
            errors["area"] = "متراژ ملک باید عددی مثبت باشد."
        if not prop.property_type and not prop.property_type_ref_id:
            errors["property_type"] = "انتخاب نوع ملک الزامی است."
        elif prop.property_type_ref_id:
            try:
                _validate_required_property_attributes(prop)
            except ValidationError as exc:
                errors.update(getattr(exc, "message_dict", {"attributes": exc.messages}))
    if appraisal is None or not appraisal.is_complete or not str(appraisal.report_text or "").strip():
        errors["appraisal"] = "گزارش کارشناسی کامل ثبت نشده است."
    if errors:
        raise ValidationError(errors)

    prop = Property.objects.select_for_update().get(pk=prop.pk)
    if prop.review_status == Property.ReviewStatus.APPROVED:
        raise ValidationError({"property": "این ملک قبلاً تأیید شده است."})
    pending_review = prop.reviews.select_for_update().filter(
        version=prop.submitted_review_version, decision=models.PropertyReview.Decision.PENDING,
    ).first() if prop.review_status == Property.ReviewStatus.PENDING else None

    if pending_review is None:
        prop.review_version += 1
    prop.submitted_review_version = prop.review_version
    prop.review_status = Property.ReviewStatus.PENDING
    prop.review_requested_at = timezone.now()
    prop.rejection_reason = ""
    prop.save(
        update_fields=[
            "review_version",
            "submitted_review_version",
            "review_status",
            "review_requested_at",
            "rejection_reason",
            "updated_at",
        ]
    )
    snapshot = {
        "title": prop.title,
        "property_title": case.property_title,
        "address": prop.address,
        "district_id": prop.district_id,
        "neighborhood": prop.neighborhood,
        "area": prop.area,
        "rooms": prop.rooms,
        "floor": prop.floor,
        "built_year": prop.built_year,
        "property_type": prop.property_type,
        "property_type_ref_id": prop.property_type_ref_id,
        "property_type_ref_name": prop.property_type_ref.name if prop.property_type_ref_id else None,
        "property_type_display": prop.property_type_ref.display_name if prop.property_type_ref_id else prop.get_property_type_display(),
        "property_usage_id": prop.property_usage_id,
        "property_usage_name": prop.property_usage.display_name if prop.property_usage_id else None,
        "review_version": prop.review_version,
        "submitted_review_version": prop.submitted_review_version,
        "province_id": prop.district.city.province_id if prop.district_id and prop.district.city_id else None,
        "province_name": prop.district.city.province.display_name if prop.district_id and prop.district.city_id else None,
        "city_id": prop.district.city_id if prop.district_id else None,
        "city_name": prop.district.city.display_name if prop.district_id and prop.district.city_id else None,
        "location_path": prop.district.full_path if prop.district_id else None,
        "latitude": str(prop.latitude) if prop.latitude is not None else None,
        "longitude": str(prop.longitude) if prop.longitude is not None else None,
        "attributes": _attribute_review_snapshot(prop),
        "videos": [{"id": video.pk, "sort_order": video.sort_order, "url": f"/properties/api/properties/{prop.pk}/videos/{video.pk}/content/"} for video in prop.videos.order_by("sort_order", "id")],
        "images": [
            {
                "id": image.pk,
                "sort_order": image.sort_order,
                "url": image.image.url if image.image else "",
            }
            for image in prop.images.order_by("sort_order", "id")
        ],
    }
    review = pending_review or models.PropertyReview.objects.create(
        property=prop,
        registration_request=case,
        submitted_by=user,
        version=prop.review_version,
        snapshot=snapshot,
        appraisal_snapshot={
            "findings": appraisal.findings,
            "report_text": appraisal.report_text,
            "visit_notes": appraisal.visit_notes,
            "version": appraisal.version,
        },
    )
    # Retain the review record and both stages; an automatic decision has no human reviewer.
    review.decision = models.PropertyReview.Decision.APPROVED
    review.reason = "تأیید خودکار پس از تکمیل معتبر کارشناسی"
    review.reviewed_by = None
    review.reviewed_at = timezone.now()
    review.save(update_fields=["decision", "reason", "reviewed_by", "reviewed_at"])
    if not case.property_title:
        case.property_title = _automatic_property_title(
            prop.property_type, prop.property_type_ref, prop.area, prop.neighborhood, prop.district_id,
        )
    prop.title = case.property_title
    prop.review_status = Property.ReviewStatus.APPROVED
    if prop.status == Property.Status.DRAFT:
        prop.status = Property.Status.AVAILABLE
    prop.save(update_fields=["title", "review_status", "status", "updated_at"])
    cycle = current_cycle(case)
    cycle.completed_at = timezone.now()
    cycle.snapshot = {**(cycle.snapshot or {}), "property": snapshot, "appraisal": review.appraisal_snapshot, "automatic": True}
    cycle.save(update_fields=["completed_at", "snapshot"])
    if case.assigned_to_id:
        prop.consultant_id = case.assigned_to_id
        prop.save(update_fields=["consultant", "updated_at"])
    case.completed_at = cycle.completed_at
    case.completed_by = user
    case.status = models.CaseStatus.COMPLETED
    case.version += 1
    case.save(update_fields=["property_title", "status", "version", "completed_at", "completed_by", "updated_at"])
    record_transition("PROPERTY_CASE", case.pk, "appraisal", "completed", user, review.reason, operation_id=f"appraisal-review:{review.pk}")
    complete_appraisal_tasks(case, actor=user)
    # The locked property was reloaded separately; replace the stale relation snapshot.
    case.resulting_property = prop
    from .appraisal_supply import prepare_completed_appraisal_supply
    prepare_completed_appraisal_supply(case, user)
    notify_workflow_event(
        [case.assigned_to or user],
        title="کارشناسی ملک تکمیل شد",
        message=f"ملک «{prop.title}» در پرونده {case.code} پس از تکمیل کارشناسی ثبت و تأیید شد.",
        metadata={
            "subject_type": "PROPERTY_CASE", "subject_id": case.pk,
            "propertyId": prop.pk, "reviewId": review.pk, "code": case.code,
        },
        event_kind='property_auto_approved', event_key_prefix=f"property-auto-approved:{review.pk}",
        notification_type=Notification.NotificationType.PROPERTY_APPROVED,
        actor=user,
    )
    return review


@transaction.atomic
def review_property(case, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    from . import can_manage_sales_range, record_transition

    require_permission(user, "property.review_decide")
    if case.status != models.CaseStatus.ACTIVE:
        raise ValidationError({"status": "پرونده غیرفعال است و امکان بررسی کارشناسی ندارد."})
    if not (user_is_general_manager(user) or can_manage_sales_range(user, case.sales_range_id)):
        raise PermissionDenied("شما اجازه بررسی و تأیید این ملک را ندارید.")
    if "case_version" in data and data.get("case_version") is not None:
        ensure_case_version(case, {"version": data.get("case_version")})
    prop = case.resulting_property
    if prop is None or prop.review_status != Property.ReviewStatus.PENDING:
        raise ValidationError({"property": "ملکی در انتظار بررسی نیست."})
    prop = Property.objects.select_for_update().get(pk=prop.pk)
    review = (
        prop.reviews.select_for_update()
        .filter(
            version=prop.submitted_review_version,
            decision=models.PropertyReview.Decision.PENDING,
        )
        .order_by("-submitted_at")
        .first()
    )
    if review is None:
        raise ValidationError({"version": "رکورد بررسی فعال یافت نشد."})
    raw_version = data.get("version")
    if raw_version is not None:
        try:
            submitted_version = int(raw_version)
        except (TypeError, ValueError):
            raise ValidationError({"version": "نسخه ارسالی معتبر نیست."})
        if submitted_version != prop.submitted_review_version:
            raise CaseVersionConflict(CASE_CONFLICT_DETAIL)

    decision = str(data.get("decision") or "").strip().upper()
    reason = str(data.get("reason") or "").strip()

    if decision == models.PropertyReview.Decision.APPROVED:
        title = str(data.get("property_title") or case.property_title or "").strip()
        if not title:
            raise ValidationError({"property_title": "برای تأیید ملک، ثبت عنوان مدیریتی ملک الزامی است."})
        case.property_title = title
        prop.title = title
        prop.review_status = Property.ReviewStatus.APPROVED
        if prop.status == Property.Status.DRAFT:
            prop.status = Property.Status.AVAILABLE
        prop.rejection_reason = ""
        case.status = models.CaseStatus.COMPLETED
        notif_type = Notification.NotificationType.PROPERTY_APPROVED
        notif_title = "کارشناسی ملک تأیید شد"
        notif_msg = f"ملک «{title}» در پرونده {case.code} پس از بررسی کارشناسی ثبت و تأیید شد."
        target_stage = "listing"
    elif decision == models.PropertyReview.Decision.CHANGES_REQUIRED:
        if not reason:
            raise ValidationError({"reason": "ثبت دلیل برگشت برای اصلاح الزامی است."})
        prop.review_status = Property.ReviewStatus.CHANGES_REQUIRED
        prop.rejection_reason = reason
        notif_type = Notification.NotificationType.PROPERTY_REJECTED
        notif_title = "نیازمند اصلاح کارشناسی"
        notif_msg = f"ملک پرونده {case.code} برای اصلاح بازگردانده شد: {reason}"
        target_stage = "appraisal"
    else:
        raise ValidationError({"decision": "تصمیم بررسی نامعتبر است."})

    prop.review_requested_at = None
    prop.save(
        update_fields=[
            "title",
            "status",
            "review_status",
            "rejection_reason",
            "review_requested_at",
            "updated_at",
        ]
    )
    review.decision = decision
    review.reason = reason
    review.reviewed_by = user
    review.reviewed_at = timezone.now()
    review.save(update_fields=["decision", "reason", "reviewed_by", "reviewed_at"])

    case.version += 1
    case.save(update_fields=["property_title", "status", "version", "updated_at"])
    record_transition("PROPERTY_CASE", case.pk, "review", target_stage, user, reason)

    recipient = case.assigned_to or review.submitted_by or prop.consultant
    if recipient:
        notify_workflow_event(
            [recipient],
            title=notif_title,
            message=notif_msg,
            metadata={
                "subject_type": "PROPERTY_CASE",
                "subject_id": case.pk,
                "propertyId": prop.pk,
                "reviewId": review.pk,
                "decision": decision,
            },
            event_kind='property_review_approved' if decision == models.PropertyReview.Decision.APPROVED else 'property_review_changes', event_key_prefix=f"property-review-decision:{review.pk}:{decision}",
            notification_type=notif_type,
        )
    return review


@transaction.atomic
def reopen_appraisal(case, user, reason, payload=None):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    from . import can_manage_sales_range, make_task, record_transition

    case = models.PropertyRegistrationRequest.objects.select_for_update().get(pk=case.pk)
    from .unranged_appraisal import instruction_for
    instruction = instruction_for(case)
    if instruction and instruction.submitted_at:
        raise ValidationError({'appraisal': 'این مأموریت یک‌بار ثبت شده و بازگشایی کارشناسی آن مجاز نیست.'})
    ensure_case_version(case, payload)
    payload = payload or {}
    if "version" not in payload:
        raise ValidationError({"version": "نسخه پرونده الزامی است."})
    if not can_manage_case(case, user, "case.reopen"):
        raise PermissionDenied("شما اجازه بازگشایی کارشناسی این پرونده را ندارید.")
    owner = get_object_or_404(User, pk=case_responsible_id(payload), is_active=True)
    appraiser = owner
    from . import assignable_property_staff_users
    if not assignable_property_staff_users(case.sales_range_id, actor=user).filter(pk=appraiser.pk).exists():
        raise ValidationError({"assigned_to": "مسئول پرونده انتخاب‌شده برای این حوزه مجاز نیست."})
    for person in (owner, appraiser):
        validate_case_person(case, person, user)
    due = parse_dt(payload.get("due_at"), required=True)
    if due <= timezone.now():
        raise ValidationError({"due_at": "موعد اصلاح باید در آینده باشد."})
    clean_reason = str(reason or "").strip()
    if not clean_reason:
        raise ValidationError({"reason": "دلیل کارشناسی مجدد الزامی است."})
    if not case.resulting_property_id:
        raise ValidationError({"status": "پرونده فاقد ملک ثبت‌شده برای کارشناسی مجدد است."})
    if case_has_locked_contract(case):
        raise ValidationError({"status": "پرونده دارای قرارداد قطعی است و امکان کارشناسی مجدد ندارد."})

    prop = Property.objects.select_for_update().get(pk=case.resulting_property_id)
    if case.status != models.CaseStatus.COMPLETED or prop.review_status != Property.ReviewStatus.APPROVED:
        raise ValidationError({"status": "فقط ملک تأییدشده قابل بازگشت به کارشناسی مجدد است."})

    appraisal = getattr(case, "appraisal", None)
    if appraisal is not None:
        history_list = list(appraisal.archived_reports or [])
        history_list.append(
            {
                "version": appraisal.version,
                "report_text": appraisal.report_text,
                "visit_notes": appraisal.visit_notes,
                "findings": appraisal.findings,
                "archived_at": timezone.now().isoformat(),
                "archived_by_id": user.pk,
                "reason": clean_reason,
            }
        )
        appraisal.archived_reports = history_list
        appraisal.is_complete = False
        appraisal.version += 1
        appraisal.updated_by = user
        appraisal.save(
            update_fields=["archived_reports", "is_complete", "version", "updated_by", "updated_at"]
        )

    prop.review_status = Property.ReviewStatus.NOT_SUBMITTED
    prop.save(update_fields=["review_status", "updated_at"])

    paused_listing_ids = []
    for active_file in PropertyFile.objects.select_for_update().filter(
        property=prop, status=PropertyFile.Status.ACTIVE
    ):
        paused_listing_ids.append(active_file.pk)
        active_file.status = PropertyFile.Status.PAUSED
        active_file.save(update_fields=["status", "updated_at"])

    for responsibility, previous, target in (("CASE_OWNER", case.case_owner, owner), ("APPRAISER", case.assigned_to, appraiser)):
        models.AssignmentHistory.objects.create(subject_type="PROPERTY_CASE", property_case=case, responsibility=responsibility, action="REASSIGNED", actor=user, from_user=previous, to_user=target, reason=clean_reason, old_due_at=case.due_at, new_due_at=due)
    Task.objects.filter(property_case=case, source=Task.Source.WORKFLOW, status__in=[Task.Status.PENDING, Task.Status.IN_PROGRESS]).update(status=Task.Status.CANCELLED)
    current_cycle(case)
    case.case_owner = owner
    case.assigned_to = appraiser
    case.assigned_at = timezone.now()
    case.accepted_at = case.assigned_at
    case.acceptance_status = models.AcceptanceStatus.ACCEPTED
    case.due_at = due
    case.completed_at = None
    case.completed_by = None
    case.appraisal_cycle += 1
    case.status = models.CaseStatus.ACTIVE
    case.version += 1
    case.save(update_fields=["status", "version", "updated_at", "case_owner", "assigned_to", "assigned_at", "accepted_at", "acceptance_status", "due_at", "completed_at", "completed_by", "appraisal_cycle"])
    cycle = current_cycle(case)
    cycle.reason = clean_reason
    cycle.snapshot = {"correction_hold": {"reason": clean_reason, "paused_listing_ids": paused_listing_ids, "started_at": case.assigned_at.isoformat()}}
    cycle.save(update_fields=["reason", "snapshot"])
    record_transition("PROPERTY_CASE", case.pk, "completed", "appraisal", user, clean_reason)
    if case.assigned_to:
        make_task(
            f"کارشناسی مجدد {case.code}",
            case.assigned_to,
            user,
            case.due_at,
            prop,
            Task.TaskType.SITE_VISIT,
            clean_reason,
            property_case=case,
            status=Task.Status.IN_PROGRESS,
            automation_key='reappraisal', automation_context={'code': case.code, 'reason': clean_reason},
        )
    return case


@transaction.atomic
def mark_duplicate(subject, user, duplicate_of, reason, payload=None):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    return change_case_status(
        subject,
        user,
        models.CaseStatus.DUPLICATE,
        reason=reason,
        duplicate_of=duplicate_of,
        payload=payload,
    )


def can_close_property_case(case, user):
    from . import can_view_case
    return bool(user and getattr(user, "is_active", False)
        and user_is_general_manager(user) and has_permission(user, "case.assign")
        and has_permission(user, "case.view") and can_view_case(user, case)
        and case.status == models.CaseStatus.ACTIVE
        and not case_has_locked_contract(case, finalized_only=False))


@transaction.atomic
def change_case_status(subject, user, status_value, reason="", duplicate_of=None, due_at=None, payload=None):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    from . import can_manage_sales_range, can_view_case, record_transition, subject_kind

    if isinstance(subject, models.PropertyRegistrationRequest):
        subject.refresh_from_db(from_queryset=models.PropertyRegistrationRequest.objects.select_for_update())
    ensure_case_version(subject, payload)
    if isinstance(subject, models.Inquiry):
        require_permission(user, "case.assign")
        from .inquiry_workflow import can_manage_inquiry
        if not can_manage_inquiry(user, subject):
            raise PermissionDenied("شما اجازه تغییر وضعیت این درخواست را ندارید.")
    else:
        require_permission(user, "case.assign")
        require_permission(user, "case.view")
        if not can_view_case(user, subject):
            raise PermissionDenied("پرونده خارج از محدوده مجاز شما است.")
        if not (user_is_general_manager(user) or can_manage_sales_range(user, subject.sales_range_id)):
            raise PermissionDenied("شما اجازه تغییر وضعیت این پرونده را ندارید.")

    normalized = str(status_value or "").strip().upper()
    is_reopen = normalized in ("REOPEN", models.CaseStatus.ACTIVE)

    if isinstance(subject, models.PropertyRegistrationRequest):
        if normalized == models.CaseStatus.COMPLETED:
            raise ValidationError({"status": "تکمیل فقط از فرمان نهایی‌سازی کارشناسی مجاز است."})
        if is_reopen and (subject.status == models.CaseStatus.COMPLETED or (subject.status_snapshot or {}).get("status") == models.CaseStatus.COMPLETED):
            raise ValidationError({"status": "بازگشایی جهت اصلاح فقط از فرمان اختصاصی با چرخه تازه مجاز است."})
    if isinstance(subject, models.PropertyRegistrationRequest):
        if case_has_locked_contract(subject, finalized_only=False) and normalized != models.CaseStatus.COMPLETED:
            raise ValidationError(
                {"status": "در صورت وجود قرارداد امضاشده یا نهایی، تغییر وضعیت پرونده مجاز نیست."}
            )

    clean_reason = str(reason or "").strip()

    if is_reopen:
        old = subject.status
        snap = getattr(subject, "status_snapshot", None) or {}
        restored_status = snap.get("status")
        if restored_status not in (models.CaseStatus.ACTIVE, models.CaseStatus.COMPLETED):
            prop = getattr(subject, "resulting_property", None)
            restored_status = (
                models.CaseStatus.COMPLETED
                if prop is not None and prop.review_status == Property.ReviewStatus.APPROVED
                else models.CaseStatus.ACTIVE
            )
        if isinstance(subject, models.PropertyRegistrationRequest) and restored_status == models.CaseStatus.COMPLETED:
            raise ValidationError({"status": "برای پرونده تکمیل‌شده از بازگشایی جهت اصلاح استفاده کنید."})
        previous_property_status = snap.get("property_status")
        if isinstance(subject, models.PropertyRegistrationRequest) and subject.resulting_property_id and previous_property_status:
            Property.objects.filter(pk=subject.resulting_property_id).update(status=previous_property_status)
        subject.status = restored_status
        subject.closure_reason = ""
        subject.duplicate_of = None
        if due_at not in (None, ""):
            parsed_due = parse_dt(due_at, "due_at", required=False)
            if parsed_due is not None:
                subject.due_at = parsed_due
        if hasattr(subject, "status_snapshot"):
            subject.status_snapshot = {}
        subject.version += 1
        update_fields = ["status", "closure_reason", "duplicate_of", "due_at", "version", "updated_at"]
        if hasattr(subject, "status_snapshot"):
            update_fields.append("status_snapshot")
        subject.save(update_fields=update_fields)
        if isinstance(subject, models.Inquiry) and subject.status == models.CaseStatus.ACTIVE:
            from .inquiry_work_tasks import sync_main_inquiry_task
            sync_main_inquiry_task(subject, user, reopen_cancelled=old != models.CaseStatus.ACTIVE)
        record_transition(subject_kind(subject), subject.pk, old, subject.status, user, clean_reason or "بازگشایی پرونده")
        return subject

    if normalized not in models.CaseStatus.values:
        raise ValidationError({"status": "وضعیت انتخاب‌شده معتبر نیست."})

    if normalized in (
        models.CaseStatus.CLOSED,
        models.CaseStatus.CANCELLED,
        models.CaseStatus.DUPLICATE,
    ) and not clean_reason:
        raise ValidationError({"closure_reason": "ثبت دلیل برای تغییر وضعیت الزامی است."})

    if normalized == models.CaseStatus.DUPLICATE:
        if duplicate_of is None:
            raise ValidationError({"duplicate_of": "انتخاب پرونده اصلی برای ثبت تکراری الزامی است."})
        if type(duplicate_of) is not type(subject) or duplicate_of.pk == subject.pk:
            raise ValidationError({"duplicate_of": "پرونده اصلی باید از همان نوع و متمایز از پرونده فعلی باشد."})
        if duplicate_of.sales_range_id != subject.sales_range_id:
            raise PermissionDenied("پرونده اصلی باید در همان رنج باشد.")
        if not can_view_case(user, duplicate_of):
            raise PermissionDenied("شما به پرونده اصلی دسترسی ندارید.")

    old = subject.status
    paused_listing_ids = []
    previous_property_status = None
    if (
        isinstance(subject, models.PropertyRegistrationRequest)
        and normalized in (models.CaseStatus.CLOSED, models.CaseStatus.CANCELLED, models.CaseStatus.DUPLICATE)
    ):
        if subject.resulting_property_id:
            if old == models.CaseStatus.ACTIVE:
                prop = Property.objects.select_for_update().get(pk=subject.resulting_property_id)
                previous_property_status = prop.status
                prop.status = Property.Status.INACTIVE
                prop.save(update_fields=["status", "updated_at"])
            for pf in PropertyFile.objects.select_for_update().filter(
                property_id=subject.resulting_property_id,
                status=PropertyFile.Status.ACTIVE,
            ):
                pf.status = PropertyFile.Status.PAUSED
                pf.save(update_fields=["status", "updated_at"])
                paused_listing_ids.append(pf.pk)
        subject.reschedule_requests.filter(
            status=models.AssignmentRescheduleRequest.Status.PENDING
        ).update(status=models.AssignmentRescheduleRequest.Status.CANCELLED)
        subject.withdrawal_requests.filter(
            status=models.ConsultantWithdrawalRequest.Status.PENDING
        ).update(status=models.ConsultantWithdrawalRequest.Status.CANCELLED)
        from apps.followups.models import FollowUp, FollowUpStatus
        from .range_work import settle_work_pair

        followups = FollowUp.objects.select_for_update().filter(
            property_case=subject, status=FollowUpStatus.SCHEDULED,
        ).order_by("pk")
        for followup in followups:
            task = Task.objects.select_for_update().filter(pk=followup.linked_task_id).first() if followup.linked_task_id else None
            settle_work_pair(followup, task, user, reason=clean_reason)
        Task.objects.filter(
            property_case=subject,
            status__in=[Task.Status.PENDING, Task.Status.IN_PROGRESS],
        ).update(status=Task.Status.CANCELLED, resolved_at=timezone.now(), resolved_by=user, resolution_reason=clean_reason)
        subject.status_snapshot = {
            "status": old if old in (models.CaseStatus.ACTIVE, models.CaseStatus.COMPLETED) else models.CaseStatus.ACTIVE,
            "paused_listing_ids": paused_listing_ids,
            "property_status": previous_property_status,
        }

    subject.status = normalized
    subject.closure_reason = clean_reason
    subject.duplicate_of = duplicate_of if normalized == models.CaseStatus.DUPLICATE else None
    subject.version += 1
    update_fields = ["status", "closure_reason", "duplicate_of", "version", "updated_at"]
    if hasattr(subject, "status_snapshot"):
        update_fields.append("status_snapshot")
    subject.save(update_fields=update_fields)
    if isinstance(subject, models.Inquiry) and normalized in (models.CaseStatus.CLOSED, models.CaseStatus.CANCELLED, models.CaseStatus.DUPLICATE, models.CaseStatus.COMPLETED):
        from .inquiry_work_tasks import settle_inquiry_work
        settle_inquiry_work(subject, user, reason=clean_reason or 'پایان درخواست')
    record_transition(subject_kind(subject), subject.pk, old, normalized, user, clean_reason)
    return subject


def _decimal_or_none(raw, field):
    if raw in (None, ""):
        return None
    if isinstance(raw, bool):
        raise ValidationError({field: "مبلغ واردشده معتبر نیست."})
    try:
        value = Decimal(str(raw))
    except Exception:
        raise ValidationError({field: "مبلغ واردشده معتبر نیست."})
    if not value.is_finite() or value < 0 or value != value.to_integral_value() or value >= Decimal("1e18"):
        raise ValidationError({field: "مبلغ باید عدد صحیح نامنفی به تومان باشد."})
    return value


def resolve_supply_assignee(user, data, current):
    if "assigned_to" not in data:
        return current
    raw = data["assigned_to"]
    try:
        target_id = int(getattr(raw, "pk", raw))
    except (TypeError, ValueError):
        raise ValidationError({"assigned_to": "مسئول عرضه معتبر نیست."})
    if current and target_id == current.pk:
        return current
    require_permission(user, "property_file.assign")
    from apps.accounts.scoping import user_in_scope
    if not user_in_scope(user, target_id):
        raise PermissionDenied("این کارشناس در رنج شما نیست.")
    return get_object_or_404(User, pk=target_id, is_active=True)


@transaction.atomic
def save_listing(user, data, property_obj=None, listing_instance=None):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    from . import can_manage_sales_range
    submitted_keys = set(data)

    require_permission(user, "listing.edit" if listing_instance else "listing.create")
    if listing_instance is not None:
        prop = Property.objects.select_for_update().get(pk=listing_instance.property_id)
        listing_instance = PropertyFile.objects.select_for_update(of=("self",)).select_related("property", "deal_type").get(pk=listing_instance.pk)
        from apps.listings.supply import assert_current_supply
        assert_current_supply(listing_instance)
        if data.get("version") is not None:
            try:
                expected_ver = int(data.get("version"))
            except (TypeError, ValueError):
                raise ValidationError({"version": "نسخه فایل عرضه معتبر نیست."})
            if expected_ver != listing_instance.version:
                raise CaseVersionConflict(CASE_CONFLICT_DETAIL)
        prop = Property.objects.select_for_update().get(pk=listing_instance.property_id)
    else:
        prop_id = property_obj.pk if property_obj is not None else data.get("property")
        if not prop_id:
            raise ValidationError({"property": "ملک هدف مشخص نشده است."})
        prop = get_object_or_404(Property.objects.select_for_update(), pk=prop_id)

    if prop.review_status != Property.ReviewStatus.APPROVED:
        raise ValidationError({"property": "فایل عرضه فقط برای ملک تأییدشده ساخته یا ویرایش می‌شود."})
    if prop.status in (Property.Status.SOLD, Property.Status.INACTIVE, Property.Status.DRAFT):
        raise ValidationError({"property": "وضعیت ملک اجازهٔ ثبت یا فعال‌سازی فایل عرضه را نمی‌دهد."})

    case = getattr(prop, "registration_case", None)
    if case is not None and case.status in (
        models.CaseStatus.CANCELLED,
        models.CaseStatus.DUPLICATE,
    ):
        raise ValidationError({"property": "پروندهٔ این ملک بسته است و امکان ثبت فایل عرضه وجود ندارد."})

    # The physical appraiser is never a fallback commercial assignee.
    responsible_user = listing_instance.assigned_to if listing_instance else None

    raw_dt = data.get("deal_type")
    if raw_dt in (None, ""):
        if listing_instance is not None:
            deal_type = listing_instance.deal_type
        else:
            raise ValidationError({"deal_type": "انتخاب نوع معامله الزامی است."})
    else:
        try:
            deal_type_id = int(raw_dt)
        except (TypeError, ValueError):
            raise ValidationError({"deal_type": "نوع معامله انتخاب‌شده معتبر نیست."})
        deal_type = get_object_or_404(DealType, pk=deal_type_id)

    if not deal_type.is_active:
        raise ValidationError({"deal_type": "نوع معامله انتخاب‌شده غیرفعال است."})

    from apps.basics.deal_type_availability import require_current_deal_type
    from apps.basics.terms import scope_terms_schema
    require_current_deal_type(deal_type)
    # Reusing an existing supply must retain its released snapshot, even after
    # another release becomes current. The parent property is locked above.
    if listing_instance is None:
        listing_instance = PropertyFile.objects.select_for_update().filter(
            property=prop, deal_type=deal_type,
        ).exclude(status=PropertyFile.Status.ARCHIVED).first()
    if listing_instance is not None:
        require_permission(user, "listing.edit")
    from .supply_access import can_create_supply, require_supply_operation
    if listing_instance is None:
        if not can_create_supply(user, prop, deal_type.pk):
            raise PermissionDenied("ایجاد عرضه نیازمند مجوز ایجاد و تخصیص عرضه در محدوده همان معامله و محله است.")
        if data.get('assigned_to') not in (None, '', 0, '0'):
            raise ValidationError({'assigned_to': 'ابتدا پیش‌نویس عرضه را بسازید و مسئول را از بخش ارجاع رنج تعیین کنید.'})
    else:
        require_supply_operation(user, listing_instance, 'listing.edit')
        if deal_type.pk != listing_instance.deal_type_id and not can_create_supply(user, prop, deal_type.pk):
            raise PermissionDenied('تغییر نوع معامله نیازمند اختیار همان معامله در محدوده ملک است.')

    selected_version_id = data.get("deal_type_version")
    if selected_version_id not in (None, ""):
        try:
            selected_version_id = int(selected_version_id)
        except (ValueError, TypeError):
            raise ValidationError({"deal_type_version": "نسخه انتخاب‌شده معتبر نیست."})
        version = DealTypeVersion.objects.filter(
            pk=selected_version_id, deal_type=deal_type, status=DealTypeVersion.Status.PUBLISHED,
        ).first()
    elif listing_instance and listing_instance.deal_type_id == deal_type.pk:
        version = listing_instance.deal_type_version
    else:
        version = DealTypeVersion.objects.filter(
            deal_type=deal_type, status=DealTypeVersion.Status.PUBLISHED,
        ).order_by("-version_number").first()
    if version is None:
        raise ValidationError({"deal_type_version": "نسخه باید منتشرشده و متعلق به نوع معامله انتخاب‌شده باشد."})
    from apps.listings.terms_policy import validate_version_change, validate_legacy_schema_write
    validate_version_change(listing_instance, deal_type.pk, version.pk)
    validate_legacy_schema_write(version, previous=listing_instance, updates=data)

    # PATCH omits unchanged fields. A status-only request must never clear money.
    from .registration_policy import require_registration_coverage
    require_registration_coverage(user, deal_type.pk, [prop.district_id] if prop.district_id else [])
    same_deal = listing_instance is not None and listing_instance.deal_type_id == deal_type.pk
    if same_deal:
        data = dict(data)
        financial_keys = {"terms", "sale_price", "deposit", "monthly_rent", "price_details"}
        for key in financial_keys:
            data.setdefault(key, getattr(listing_instance, key))
        data.setdefault("status", listing_instance.status)

    sale_price = _decimal_or_none(data.get("sale_price"), "sale_price")
    deposit = _decimal_or_none(data.get("deposit"), "deposit")
    monthly_rent = _decimal_or_none(data.get("monthly_rent"), "monthly_rent")
    price_details = data.get("price_details")
    if price_details in (None, ""):
        price_details = {}
    if not isinstance(price_details, dict):
        raise ValidationError({"price_details": "جزئیات قیمت باید یک شیء JSON باشد."})

    raw_terms = data.get("terms")
    if raw_terms is not None and not isinstance(raw_terms, dict):
        raise ValidationError({"terms": "شرایط معامله باید یک شیء ساخت‌یافته باشد."})

    merged_terms = dict(raw_terms or {})
    has_defined_form = bool((version.terms_schema or {}).get("fields"))
    for key, val in (price_details.items() if has_defined_form and "terms" not in submitted_keys else ()):
        if key not in merged_terms and val not in (None, ""):
            merged_terms[key] = val
    if has_defined_form:
        from apps.listings.terms_policy import normalize_supply_financials
        merged_terms, scalars = normalize_supply_financials(
            version.terms_schema, merged_terms,
            {"sale_price": sale_price, "deposit": deposit, "monthly_rent": monthly_rent},
            explicit_scalar_keys=submitted_keys & {"sale_price", "deposit", "monthly_rent"},
            terms_submitted="terms" in submitted_keys,
        )
        sale_price, deposit, monthly_rent = (scalars[key] for key in ("sale_price", "deposit", "monthly_rent"))

    target_status = str(data.get("status") or PropertyFile.Status.DRAFT).strip().upper()
    if listing_instance is None and target_status != PropertyFile.Status.DRAFT:
        raise ValidationError({'status': 'عرضه تازه ابتدا پیش‌نویس است؛ پس از تعیین مسئول قابل انتشار می‌شود.'})
    if listing_instance is not None and target_status != listing_instance.status:
        require_permission(user, "listing.status")
    if target_status not in (
        PropertyFile.Status.DRAFT,
        PropertyFile.Status.ACTIVE,
        PropertyFile.Status.PAUSED,
    ):
        raise ValidationError({"status": "وضعیت فایل عرضه باید یکی از پیش‌نویس، فعال یا متوقف باشد."})

    if version.terms_schema:
        listing_schema = scope_terms_schema(version.terms_schema, "listing")
        schema_fields = listing_schema.get("fields") or []
        allowed_keys = {f.get("key") for f in schema_fields if isinstance(f, dict) and f.get("key")}
        filtered_terms = {k: v for k, v in merged_terms.items() if not allowed_keys or k in allowed_keys or k in (raw_terms or {})}
        if target_status == PropertyFile.Status.ACTIVE or filtered_terms:
            validation_schema = listing_schema
            if target_status == PropertyFile.Status.DRAFT:
                validation_schema = {**listing_schema, "fields": [{**field, "required": False} for field in schema_fields]}
            validate_terms(validation_schema, filtered_terms)
        merged_terms = filtered_terms

    existing = listing_instance or (
        PropertyFile.objects.select_for_update()
        .filter(property=prop, deal_type=deal_type)
        .exclude(status=PropertyFile.Status.ARCHIVED)
        .first()
    )

    if existing is not None:
        ensure_case_version(existing, data)
    if existing is not None and existing.range_routes.exists() and 'assigned_to' in data and str(data['assigned_to']) != str(existing.assigned_to_id):
        require_permission(user, 'property_file.assign')
        raise ValidationError({'assigned_to': 'مسئول عرضه را از بخش ارجاع رنج همان عرضه تغییر دهید.'})
    if 'assigned_to' in data and data.get('assigned_to') not in (None, '', 0, '0') and str(data['assigned_to']) != str(existing.assigned_to_id if existing else None):
        raise ValidationError({'assigned_to': 'مسئول عرضه را فقط از بخش ارجاع رنج همان عرضه تعیین کنید.'})
    responsible_user = existing.assigned_to if existing else None
    if (
        existing is not None
        and existing.deal_type_id != deal_type.pk
        and PropertyFile.objects.filter(property=prop, deal_type=deal_type)
        .exclude(status=PropertyFile.Status.ARCHIVED)
        .exclude(pk=existing.pk)
        .exists()
    ):
        raise ValidationError({"deal_type": "برای این ملک با این نوع معامله فایل عرضه فعال دیگری ثبت شده است."})

    default_title = f"{deal_type.display_name} {prop.title}"
    from apps.properties.title_policy import resolve_title
    title = resolve_title(user, data, current=existing.title if existing else "",
                          automatic=default_title, prop=prop, responsible_user_id=responsible_user.pk if responsible_user else None)
    if existing and existing.deal_type_id != deal_type.pk and not str(data.get("title") or "").strip():
        title = default_title.strip()[:255]
    description = str(data.get("description") if "description" in data else (existing.description if existing else prop.description or "")).strip()
    from apps.basics.channels import validate_channel, default_channel
    publish_channel = str(data.get("publish_channel") or (existing.publish_channel if existing else default_channel("publish"))).strip().upper()
    from rest_framework.exceptions import ValidationError as ApiValidationError
    try:
        if "publish_channel" in data or existing is None:
            publish_channel = validate_channel("publish", publish_channel, existing.publish_channel if existing else None)
    except ApiValidationError as exc:
        raise ValidationError({"publish_channel": str(exc.detail[0])}) from exc

    price_changed = (
        existing is None
        or existing.deal_type_id != deal_type.pk
        or existing.sale_price != sale_price
        or existing.deposit != deposit
        or existing.monthly_rent != monthly_rent
        or (existing.terms or {}) != merged_terms
        or (existing.price_details or {}) != price_details
    )

    if existing is None:
        listing = PropertyFile.objects.create(
            property=prop,
            deal_type=deal_type,
            deal_type_version=version,
            title=title,
            description=description,
            publish_channel=publish_channel,
            created_by=user,
            assigned_to=responsible_user,
            status=target_status,
            sale_price=sale_price,
            deposit=deposit,
            monthly_rent=monthly_rent,
            terms=merged_terms,
            price_details=price_details,
        )
    else:
        listing = existing
        listing.deal_type = deal_type
        listing.deal_type_version = version
        listing.title = title
        listing.description = description
        listing.publish_channel = publish_channel
        listing.assigned_to = responsible_user
        listing.status = target_status
        listing.sale_price = sale_price
        listing.deposit = deposit
        listing.monthly_rent = monthly_rent
        listing.terms = merged_terms
        listing.price_details = price_details
        listing.save()

    if price_changed:
        PropertyFilePriceHistory.objects.create(
            property_file=listing,
            changed_by=user,
            sale_price=listing.sale_price,
            deposit=listing.deposit,
            monthly_rent=listing.monthly_rent,
            price_details={**(listing.price_details or {}), "terms": listing.terms or {}},
        )

    from .range_routing import sync_listing_routes
    routes = sync_listing_routes(listing.pk, actor=user)
    # The explicitly selected appraisal range supplies scope, never an implicit
    # commercial assignment from historical appraisal ownership alone.
    if existing is None and case is not None and case.status == models.CaseStatus.COMPLETED and case.assigned_to_id == user.pk and case.sales_range_id:
        from .supply_access import supply_creation_ranges
        if supply_creation_ranges(user, prop, deal_type.pk).filter(pk=case.sales_range_id).exists():
            from .range_routing import decide_route
            route = routes.filter(criteria_active=True).first()
            if route:
                decide_route(route.pk, user, version=route.version,
                             sales_range_id=case.sales_range_id, assigned_to_id=user.pk)
                listing.refresh_from_db()
    if listing.status == PropertyFile.Status.ACTIVE and not routes.filter(criteria_active=True, state='ASSIGNED').exists():
        raise ValidationError({'status': 'پیش از انتشار، کارشناس رنج این عرضه را در بخش ارجاع تعیین کنید.'})
    from .range_work import complete_supply_registration
    complete_supply_registration(listing, user)
    return listing


def explore_listings_queryset(params):
    qs = (
        PropertyFile.objects.filter(
            status=PropertyFile.Status.ACTIVE,
            property__review_status=Property.ReviewStatus.APPROVED,
            property__status__in=(Property.Status.AVAILABLE, Property.Status.RESERVED),
            deal_type__is_active=True,
        )
        .filter(
            Q(assigned_to__is_active=True)
            | Q(assigned_to__isnull=True, property__consultant__is_active=True)
        )
        .select_related(
            "deal_type",
            "deal_type_version",
            "property",
            "property__property_type_ref",
            "property__property_usage",
            "property__district",
            "property__district__city",
            "property__district__city__province",
            "assigned_to",
            "property__consultant",
        )
        .prefetch_related("property__images")
    )

    search = str(params.get("q") or params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(title__icontains=search)
            | Q(description__icontains=search)
            | Q(property__title__icontains=search)
            | Q(property__neighborhood__icontains=search)
            | Q(property__district__display_name__icontains=search)
            | Q(property__district__city__display_name__icontains=search)
            | Q(deal_type__display_name__icontains=search)
        )

    deal_type = str(params.get("deal_type") or params.get("dealType") or "").strip()
    if deal_type:
        if deal_type.isdigit():
            qs = qs.filter(deal_type_id=int(deal_type))
        else:
            qs = qs.filter(
                Q(deal_type__name__iexact=deal_type)
                | Q(deal_type__display_name__iexact=deal_type)
            )

    district = str(params.get("district") or "").strip()
    if district:
        if district.isdigit():
            qs = qs.filter(property__district_id=int(district))
        else:
            qs = qs.filter(
                Q(property__district__display_name__icontains=district)
                | Q(property__district__name__icontains=district)
                | Q(property__neighborhood__icontains=district)
            )

    city = str(params.get("city") or "").strip()
    if city:
        if city.isdigit():
            qs = qs.filter(property__district__city_id=int(city))
        else:
            qs = qs.filter(
                Q(property__district__city__display_name__icontains=city)
                | Q(property__district__city__name__icontains=city)
            )

    prop_type = str(params.get("property_type") or params.get("propertyTypeRef") or "").strip()
    if prop_type:
        if prop_type.isdigit():
            qs = qs.filter(property__property_type_ref_id=int(prop_type))
        else:
            qs = qs.filter(
                Q(property__property_type__iexact=prop_type)
                | Q(property__property_type_ref__name__iexact=prop_type)
                | Q(property__property_type_ref__display_name__icontains=prop_type)
            )

    for raw_key, op in (("area_min", "gte"), ("areaMin", "gte"), ("area_max", "lte"), ("areaMax", "lte")):
        raw = str(params.get(raw_key) or "").strip()
        if raw:
            try:
                val = int(raw)
            except (TypeError, ValueError):
                raise ValidationError({raw_key: "متراژ باید عدد صحیح باشد."})
            if val < 0:
                raise ValidationError({raw_key: "متراژ نمی‌تواند منفی باشد."})
            qs = qs.filter(**{f"property__area__{op}": val})

    for raw_key, field, op in (
        ("price_min", "sale_price", "gte"),
        ("saleMin", "sale_price", "gte"),
        ("price_max", "sale_price", "lte"),
        ("saleMax", "sale_price", "lte"),
        ("deposit_min", "deposit", "gte"),
        ("depositMin", "deposit", "gte"),
        ("deposit_max", "deposit", "lte"),
        ("depositMax", "deposit", "lte"),
        ("rent_min", "monthly_rent", "gte"),
        ("rentMin", "monthly_rent", "gte"),
        ("rent_max", "monthly_rent", "lte"),
        ("rentMax", "monthly_rent", "lte"),
    ):
        raw = str(params.get(raw_key) or "").strip()
        if raw:
            val = _decimal_or_none(raw, raw_key)
            qs = qs.filter(**{f"{field}__{op}": val})

    from apps.listings.supply import available_supply
    from .range_routing import available_routed_supply
    return available_routed_supply(available_supply(qs)).order_by("-created_at", "-id")


def validate_case_person(case, person, actor=None):
    if not person or not person.is_active:
        raise ValidationError({"assigned_to": "شخص باید فعال باشد."})
    if user_is_general_manager(person) or (actor and user_is_general_manager(actor)):
        return
    if not case.sales_range_id:
        from . import assignable_property_staff_users
        if assignable_property_staff_users(None, actor=actor).filter(pk=person.pk).exists():
            return
        raise ValidationError({"assigned_to": "شخص انتخاب‌شده برای کارشناسی مجاز نیست."})
    if not SalesRange.objects.filter(pk=case.sales_range_id, is_active=True).filter(Q(members=person) | Q(managers=person)).exists():
        raise ValidationError({"assigned_to": "شخص انتخاب‌شده در حوزه پرونده نیست."})


def case_owner_ranges(case, user):
    """Check operation and source scope before expanding destination scope."""
    if not can_manage_case(case, user, "case.assign_owner") or case.status != models.CaseStatus.ACTIVE:
        return SalesRange.objects.none()
    ranges = SalesRange.objects.filter(is_active=True)
    if not user_is_general_manager(user):
        managed = active_memberships().filter(user=user, membership_role="MANAGER").values("sales_range_id")
        ranges = ranges.filter(Q(pk=case.sales_range_id) | Q(pk__in=managed))
    return ranges.distinct().order_by("name", "pk")


def case_owner_staff(case, user, sales_range_id):
    if sales_range_id is None:
        if case.status != models.CaseStatus.ACTIVE or not user_is_general_manager(user) or not can_manage_case(case, user, "case.assign_owner"):
            return User.objects.none()
        from . import assignable_property_staff_users
        return assignable_property_staff_users(None, actor=user)
    if not case_owner_ranges(case, user).filter(pk=sales_range_id).exists():
        return User.objects.none()
    member_ids = active_memberships().filter(sales_range_id=sales_range_id).values("user_id")
    users = User.objects.filter(is_active=True, pk__in=member_ids).order_by("first_name", "last_name", "username")
    from apps.accounts.scoping import assignable_users_at_or_below
    users = assignable_users_at_or_below(user, users)
    return users.filter(pk__in=[person.pk for person in users if has_permission(person, "case.appraise")])


@transaction.atomic
def change_case_owner(case, user, owner, reason="", payload=None):
    from apps.accounts.models import ScopeTransferHistory
    from apps.basics.identifiers import lock_identifier_graph
    from . import history

    lock_identifier_graph()
    case = models.PropertyRegistrationRequest.objects.select_for_update().get(pk=case.pk)
    if not payload or "version" not in payload:
        raise ValidationError({"version": "نسخه پرونده الزامی است."})
    ensure_case_version(case, payload)
    if not can_manage_case(case, user, "case.assign_owner"):
        raise PermissionDenied("اجازه تغییر مسئول پرونده ندارید.")
    if case.status != models.CaseStatus.ACTIVE:
        raise ValidationError({"status": "پرونده فعال نیست."})
    case_responsible_id(payload, target_id=owner.pk)
    destination = payload.get("sales_range", case.sales_range_id)
    try:
        if isinstance(destination, bool):
            raise ValueError
        destination = None if destination in (None, "") else int(destination)
    except (TypeError, ValueError):
        raise ValidationError({"sales_range": "رنج معتبر را انتخاب کنید."})
    previous = case.assigned_to
    changed_range = destination != case.sales_range_id
    if not case_owner_staff(case, user, destination).filter(pk=owner.pk).exists():
        raise ValidationError({"assigned_to": "کارشناس فعال و مجاز همان رنج را انتخاب کنید."})
    if changed_range:
        target = case_owner_ranges(case, user).filter(pk=destination).first() if destination is not None else None
        if target is None and (destination is not None or not user_is_general_manager(user)):
            raise PermissionDenied("رنج مقصد خارج از محدوده مجاز شما است.")
        if not str(reason or "").strip():
            raise ValidationError({"reason": "دلیل تغییر رنج الزامی است."})
        old_range = case.sales_range
        ScopeTransferHistory.objects.create(
            subject_type=ScopeTransferHistory.SubjectType.PROPERTY_CASE, subject_id=case.pk,
            from_sales_range=old_range, to_sales_range=target, actor=user, reason=reason,
        )
        history(case, models.AssignmentHistory.Action.SCOPE_TRANSFERRED, user,
                from_user=previous, to_user=owner,
                reason=f"{old_range.name if old_range else 'بدون رنج'} ← {target.name if target else 'بدون رنج'}: {reason}")
        case.sales_range = target
        case.save(update_fields=["sales_range", "updated_at"])
    result = change_assignee(
        case, user, owner, payload.get("due_at") or case.due_at, reason, payload,
        _permission="case.assign_owner",
    )
    if changed_range and previous and previous.pk == owner.pk:
        from .sms_notifications import queue_assignment
        queue_assignment(case)
    if previous and previous.pk != owner.pk:
        Task.objects.filter(property_case=case, assigned_to=previous,
            status__in=[Task.Status.PENDING, Task.Status.IN_PROGRESS]).update(assigned_to=owner)
    return result
