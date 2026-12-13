from __future__ import annotations

from zoneinfo import ZoneInfo

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils import timezone

from apps.accounts.permissions import require_permission, user_is_general_manager
from apps.crm.models import CaseStatus, Inquiry, PropertyRegistrationRequest
from apps.crm.services import can_view_case, make_task
from apps.followups.models import FollowUp, FollowUpStatus, FollowUpType
from apps.tasks.models import Task

from .supply_workflow import ensure_case_version, parse_dt


SUBJECT_FIELDS = {"inquiry": Inquiry, "property_case": PropertyRegistrationRequest}


def _subject(data, instance=None):
    inquiry = data.get("inquiry", getattr(instance, "inquiry", None))
    property_case = data.get("property_case", getattr(instance, "property_case", None))
    if inquiry and property_case:
        raise ValidationError({"inquiry": "پیگیری فقط به یک پرونده یا درخواست متصل می‌شود."})
    if inquiry:
        return "inquiry", inquiry
    if property_case:
        return "property_case", property_case
    return None, None


def _contact_name(subject):
    contact = getattr(subject, "contact", None)
    return contact.full_name if contact else ""


def _check_subject(user, subject):
    if subject is not None and not can_view_case(user, subject):
        raise PermissionDenied("شما به پرونده مرتبط با این پیگیری دسترسی ندارید.")


def _check_property_case_open(case):
    if case and case.status in (CaseStatus.CLOSED, CaseStatus.CANCELLED, CaseStatus.DUPLICATE):
        raise ValidationError({"status": "برای پرونده بسته امکان ادامه پیگیری وجود ندارد."})


def _contact(user, data, subject):
    from apps.crm.services.access import scoped_contact_queryset
    selected = data.get("contact")
    canonical = getattr(subject, "contact", None)
    if selected and canonical and selected.pk != canonical.pk:
        raise ValidationError({"contactId": "شخص انتخاب‌شده با شخص پرونده مرتبط یکسان نیست."})
    selected = canonical or selected
    if selected is not None and not scoped_contact_queryset(user).filter(pk=selected.pk).exists():
        raise ValidationError({"contactId": "شما به این شخص دسترسی ندارید."})
    return selected


def _notify(user, title, message, followup, *, event_kind=None, actor=None):
    from apps.notifications.services import notify_users

    notify_users(
        [user],
        notification_type="followup_created",
        event_kind=event_kind,
        actor=actor,
        title=title,
        message=message,
        metadata={"subject_type": "FOLLOWUP", "subject_id": followup.pk},
        event_key_prefix=f"followup:{followup.pk}:{title}",
    )


def _locked_followup(followup_id):
    # Inquiry events and public responses use the same inquiry -> followup -> task order.
    candidate = FollowUp.objects.only('inquiry_id', 'property_case_id', 'range_route_id', 'responsibility_id').get(pk=followup_id)
    if candidate.inquiry_id:
        Inquiry.objects.select_for_update().get(pk=candidate.inquiry_id)
    if candidate.property_case_id:
        PropertyRegistrationRequest.objects.select_for_update().get(pk=candidate.property_case_id)
    if candidate.responsibility_id:
        from apps.crm.models import InquiryResponsibility
        InquiryResponsibility.objects.select_for_update().get(pk=candidate.responsibility_id)
    if candidate.range_route_id:
        from apps.crm.models import RangeRoute
        RangeRoute.objects.select_for_update().get(pk=candidate.range_route_id)
    return FollowUp.objects.select_for_update(of=('self',)).select_related('inquiry', 'property_case').get(pk=followup_id)


@transaction.atomic
def create_follow_up(user, data):
    require_permission(user, "followup.manage", "شما اجازه ثبت پیگیری را ندارید.")
    intro = None
    if data.get("introductionId"):
        from apps.crm.models import Introduction
        from django.shortcuts import get_object_or_404
        data = dict(data)
        candidate = get_object_or_404(Introduction, pk=data["introductionId"])
        _check_subject(user, candidate.inquiry)
        Inquiry.objects.select_for_update().get(pk=candidate.inquiry_id)
        intro = Introduction.objects.select_for_update().select_related("property_file").get(pk=candidate.pk)
        if intro.status != Introduction.Status.OPEN or intro.customer_interest == Introduction.Interest.NOT_INTERESTED:
            raise ValidationError({"introductionId":"معرفی بسته یا بدون علاقه، پیگیری تازه ندارد."})
        if data.get("property_case") or (data.get("inquiry") and data["inquiry"].pk != intro.inquiry_id):
            raise ValidationError({"inquiryId":"معرفی با درخواست انتخاب‌شده مرتبط نیست."})
        data["inquiry"] = intro.inquiry
        data["title"] = f"پیگیری معرفی فایل {intro.property_file.title}"[:255]
    title = str(data.get("title") or "").strip()
    if not title:
        raise ValidationError({"title": "موضوع پیگیری الزامی است."})
    scheduled_at = parse_dt(data.get("scheduled_at") or data.get("date"), "scheduled_at", required=True)
    follow_up_type = str(data.get("follow_up_type") or data.get("type") or FollowUpType.CALL)
    if follow_up_type not in FollowUpType.values:
        raise ValidationError({"type": "نوع پیگیری معتبر نیست."})
    kind, subject = _subject(data)
    _check_subject(user, subject)
    if kind == "property_case":
        subject = PropertyRegistrationRequest.objects.select_for_update().get(pk=subject.pk)
        _check_property_case_open(subject)
    contact = _contact(user, data, subject)
    consultant = data.get("consultant") or user
    if not getattr(consultant, "is_active", True):
        raise ValidationError({"consultant": "کارشناس انتخاب‌شده فعال نیست."})
    followup = FollowUp.objects.create(
        created_by=user,
        title=title[:255],
        follow_up_type=follow_up_type,
        contact=contact,
        contact_name=str(data.get("contact_name") or (contact.full_name if contact else "") or _contact_name(subject))[:255],
        scheduled_at=scheduled_at,
        consultant=consultant,
        property=data.get("property"),
        property_case=subject if kind == "property_case" else None,
        inquiry=subject if kind == "inquiry" else None,
        introduction=intro,
        notes=str(data.get("notes") or "")[:5000],
        probability=data.get("probability"),
    )
    followup.linked_task = make_task(
        f"پیگیری: {followup.title}"[:255],
        consultant,
        user,
        timezone.localtime(scheduled_at, ZoneInfo("Asia/Tehran")),
        property_obj=followup.property,
        task_type=Task.TaskType.FOLLOW_UP,
        inquiry=followup.inquiry,
        property_case=followup.property_case,
        automation_key='followup_link', automation_context={'followup': followup.title},
    )
    followup.save(update_fields=["linked_task"])
    _notify(consultant, "پیگیری جدید", f"پیگیری «{followup.title}» ثبت شد.", followup, actor=user)
    return followup, True


@transaction.atomic
def reschedule_follow_up(followup_id, user, data):
    require_permission(user, "followup.manage", "شما اجازه تغییر پیگیری را ندارید.")
    followup = _locked_followup(followup_id)
    if not can_reschedule_follow_up(user, followup):
        raise PermissionDenied("فقط سازندهٔ پیگیری شخصی یا مدیر کل می‌تواند موعد را تغییر دهد.")
    _check_subject(user, followup.inquiry or followup.property_case)
    if followup.is_archived:
        raise ValidationError({"detail": "پیگیری بایگانی‌شده قابل تغییر نیست."})
    ensure_case_version(followup, data)
    _check_property_case_open(followup.property_case)
    scheduled_at = parse_dt(data.get("scheduled_at") or data.get("date"), "scheduled_at", required=True)
    if scheduled_at <= timezone.now() or scheduled_at <= followup.scheduled_at:
        raise ValidationError({"date": "موعد جدید باید در آینده و پس از موعد فعلی باشد."})
    reason = str(data.get("reason") or "").strip()
    if not reason:
        raise ValidationError({"reason": "دلیل تعویق الزامی است."})
    if followup.status != FollowUpStatus.SCHEDULED:
        raise ValidationError({"status": "پیگیری تعیین‌تکلیف‌شده قابل تعویق نیست."})
    history = list(followup.reschedule_history or [])
    history.append(
        {
            "from": followup.scheduled_at.isoformat(),
            "to": scheduled_at.isoformat(),
            "reason": reason[:2000],
            "by": user.pk,
            "at": timezone.now().isoformat(),
        }
    )
    followup.reschedule_history = history
    followup.scheduled_at = scheduled_at
    followup.version += 1
    followup.save(update_fields=["reschedule_history", "scheduled_at", "version", "updated_at"])
    if followup.linked_task_id:
        task = Task.objects.select_for_update().get(pk=followup.linked_task_id)
        if task.status in (Task.Status.PENDING, Task.Status.IN_PROGRESS):
            task.due_at = scheduled_at
            task.due_date = timezone.localtime(scheduled_at, ZoneInfo("Asia/Tehran")).date()
            task.save(update_fields=["due_date", "due_at", "updated_at"])
    return followup, True


def _can_complete_followup(user, followup):
    if user_is_general_manager(user):
        return True
    if not followup.inquiry_id:
        return followup.consultant_id == user.pk
    if followup.responsibility_id:
        from apps.accounts.scope_memberships import active_memberships
        from django.db.models import Q
        from .range_routing import assigned_inquiry_routes
        managed = active_memberships().filter(user=user, membership_role='MANAGER').values('sales_range_id')
        return assigned_inquiry_routes(followup.inquiry).filter(
            responsibility_id=followup.responsibility_id).filter(
                Q(assigned_to=user) | Q(sales_range_id__in=managed)).exists()
    if followup.range_route_id:
        from apps.accounts.scope_memberships import active_memberships
        from django.db.models import Q
        from .range_routing import assigned_inquiry_routes
        managed = active_memberships().filter(user=user, membership_role='MANAGER').values('sales_range_id')
        return assigned_inquiry_routes(followup.inquiry).filter(pk=followup.range_route_id).filter(
            Q(assigned_to=user) | Q(sales_range_id__in=managed)).exists()
    if followup.introduction_id:
        from .inquiry_workflow import can_manage_introduction_route
        return can_manage_introduction_route(user, followup.introduction)
    # A manual inquiry followup belongs to its explicitly selected consultant.
    return followup.consultant_id == user.pk


@transaction.atomic
def complete_follow_up(followup_id, user, data):
    require_permission(user, "followup.manage", "شما اجازه تکمیل پیگیری را ندارید.")
    followup = _locked_followup(followup_id)
    if not _can_complete_followup(user, followup):
        raise PermissionDenied("فقط مسئول پیگیری یا مسئول مجاز مسیر آن می‌تواند نتیجه را ثبت کند.")
    _check_subject(user, followup.inquiry or followup.property_case)
    if followup.is_archived:
        raise ValidationError({"detail": "پیگیری بایگانی‌شده قابل تغییر نیست."})
    ensure_case_version(followup, data)
    if followup.status == FollowUpStatus.COMPLETED:
        return followup, False, None
    if followup.status == FollowUpStatus.CANCELLED:
        raise ValidationError({'status': 'پیگیری لغوشده قابل تکمیل نیست.'})
    _check_property_case_open(followup.property_case)
    from .introduction_steps import stage_followup
    if stage_followup(followup):
        raise ValidationError({'detail': 'این پیگیری با انجام عملیات واقعی پرونده، خودکار تکمیل می‌شود.'})
    outcome = str(data.get("outcome") or "").strip()
    if not outcome:
        raise ValidationError({"outcome": "ثبت نتیجه پیگیری الزامی است."})
    next_action = str(data.get("next_action") or "").strip()
    next_action_at = parse_dt(data.get("next_action_at"), "next_action_at", required=False)
    if bool(next_action) != bool(next_action_at):
        raise ValidationError({"next_action": "اقدام بعدی و موعد آن باید با هم ثبت شوند."})
    if next_action_at and next_action_at <= timezone.now():
        raise ValidationError({"next_action_at": "موعد اقدام بعدی باید در آینده باشد."})
    if "probability" in data:
        value = data["probability"]
        if value is not None and (isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= 100):
            raise ValidationError({"probability": "احتمال موفقیت باید عددی بین ۰ تا ۱۰۰ باشد."})
        followup.probability = value
    continuation_consultant = followup.consultant
    if next_action and followup.responsibility_id:
        from apps.crm.models import InquiryResponsibility
        from .range_routing import assigned_inquiry_routes
        responsibility = InquiryResponsibility.objects.select_related('assigned_to').get(pk=followup.responsibility_id)
        if not assigned_inquiry_routes(followup.inquiry).filter(
                responsibility_id=responsibility.pk, assigned_to_id=responsibility.assigned_to_id).exists():
            raise ValidationError({'responsibility': 'ابتدا مسئول فعال همین نیاز را تعیین کنید.'})
        continuation_consultant = responsibility.assigned_to
    followup.outcome = outcome[:5000]
    followup.next_action = next_action[:255]
    followup.next_action_at = next_action_at
    followup.status = FollowUpStatus.COMPLETED
    followup.completed_at = timezone.now()
    followup.resolved_at = followup.completed_at
    followup.resolved_by = user
    followup.result_source = 'crm'
    followup.version += 1
    followup.save(update_fields=["resolved_at", "resolved_by", "result_source", "probability", "outcome", "next_action", "next_action_at", "status", "completed_at", "version", "updated_at"])
    if followup.linked_task_id:
        task = Task.objects.select_for_update().get(pk=followup.linked_task_id)
        if task.status in (Task.Status.PENDING, Task.Status.IN_PROGRESS):
            task.mark_completed()
    created = None
    if next_action:
        created = FollowUp.objects.create(
            created_by=user,
            title=next_action[:255],
            follow_up_type=followup.follow_up_type,
            contact=followup.contact,
            contact_name=followup.contact_name,
            scheduled_at=next_action_at,
            consultant=continuation_consultant,
            property=followup.property,
            property_case=followup.property_case,
            inquiry=followup.inquiry,
            introduction=followup.introduction,
            range_route_id=followup.range_route_id,
            responsibility_id=followup.responsibility_id,
            origin=followup.origin if followup.responsibility_id else FollowUp.Origin.MANUAL,
            purpose=followup.purpose if followup.range_route_id or followup.responsibility_id else FollowUp.Purpose.MANUAL,
            notes=str(data.get("next_action_notes") or "")[:5000],
        )
        created.linked_task = make_task(
            f"پیگیری: {created.title}"[:255],
            continuation_consultant,
            user,
            timezone.localtime(next_action_at, ZoneInfo("Asia/Tehran")),
            property_obj=followup.property,
            task_type=Task.TaskType.FOLLOW_UP,
            inquiry=followup.inquiry,
            property_case=followup.property_case,
            automation_key='followup_link', automation_context={'followup': created.title},
        )
        created.save(update_fields=["linked_task"])
        if followup.responsibility_id:
            from apps.crm.models import InquiryResponsibility, RangeRoute
            if created.linked_task:
                created.linked_task.workflow_purpose = Task.WorkflowPurpose.INQUIRY_ROUTE
                created.linked_task.save(update_fields=['workflow_purpose', 'updated_at'])
            InquiryResponsibility.objects.filter(pk=followup.responsibility_id).update(task=created.linked_task)
            RangeRoute.objects.filter(responsibility_id=followup.responsibility_id).update(task=created.linked_task)
        elif followup.range_route_id:
            from apps.crm.models import RangeRoute
            if created.linked_task:
                created.linked_task.workflow_purpose = Task.WorkflowPurpose.INQUIRY_ROUTE if followup.inquiry_id else Task.WorkflowPurpose.SUPPLY_ROUTE
                created.linked_task.save(update_fields=["workflow_purpose", "updated_at"])
            RangeRoute.objects.filter(pk=followup.range_route_id).update(task=created.linked_task)
        _notify(continuation_consultant, "اقدام بعدی پیگیری", f"پیگیری «{created.title}» برنامه‌ریزی شد.", created, event_kind="followup_next_action", actor=user)
    return followup, True, created


def can_reschedule_follow_up(user, followup, *, permissions=None):
    from .introduction_steps import stage_followup
    if stage_followup(followup):
        return False
    from apps.accounts.permissions import has_permission
    if permissions is None:
        permissions = (has_permission(user, "followup.manage"), user_is_general_manager(user))
    can_manage, general_manager = permissions
    return bool(user and can_manage and not followup.is_archived
                and followup.status == FollowUpStatus.SCHEDULED
                and (general_manager or
                     (followup.created_by_id == user.pk == followup.consultant_id)))


@transaction.atomic
def archive_follow_up(followup_id, user, archived, data=None):
    require_permission(user, "followup.manage", "شما اجازه بایگانی پیگیری را ندارید.")
    followup = _locked_followup(followup_id)
    _check_subject(user, followup.inquiry or followup.property_case)
    ensure_case_version(followup, data)
    if followup.is_archived == archived:
        return followup
    if followup.linked_task_id:
        task = Task.objects.select_for_update().get(pk=followup.linked_task_id)
        if archived and task.status in (Task.Status.PENDING, Task.Status.IN_PROGRESS):
            followup.archived_task_status = task.status
            task.status = Task.Status.CANCELLED
            task.save(update_fields=["status", "updated_at"])
        elif not archived and task.status == Task.Status.CANCELLED and followup.archived_task_status and followup.status == FollowUpStatus.SCHEDULED:
            task.status = followup.archived_task_status
            task.save(update_fields=["status", "updated_at"])
        if not archived:
            followup.archived_task_status = ""
    followup.is_archived = archived
    followup.archived_at = timezone.now() if archived else None
    followup.version += 1
    followup.save(update_fields=["is_archived", "archived_at", "archived_task_status", "version", "updated_at"])
    return followup


@transaction.atomic
def update_follow_up(followup_id, user, data, expected=None):
    """Keep metadata and its exact generated task in the same transaction."""
    require_permission(user, "followup.manage", "شما اجازه ویرایش پیگیری را ندارید.")
    followup = _locked_followup(followup_id)
    _check_subject(user, followup.inquiry or followup.property_case)
    ensure_case_version(followup, expected)
    for field in ("consultant", "property", "property_case", "inquiry", "contact"):
        if field in data and getattr(followup, field + "_id") != getattr(data[field], "pk", None):
            raise ValidationError({field: "ارتباط و مسئول پیگیری ثبت‌شده قابل تغییر نیست؛ پیگیری تازه ثبت کنید."})
    if {"scheduled_at", "status"} & set(data):
        raise ValidationError({"detail": "از عملیات تکمیل یا تعویق استفاده کنید."})
    for field, value in data.items():
        if field == 'introductionId':
            if value != followup.introduction_id:
                raise ValidationError({'introductionId': 'معرفی پیگیری ثبت‌شده قابل تغییر نیست.'})
        else:
            setattr(followup, field, value)
    followup.version += 1
    followup.save()
    if followup.linked_task_id:
        task = Task.objects.select_for_update().get(pk=followup.linked_task_id)
        title = f"پیگیری: {followup.title}"
        if task.title != title:
            task.title = title[:255]
            task.save(update_fields=["title", "updated_at"])
    return followup
