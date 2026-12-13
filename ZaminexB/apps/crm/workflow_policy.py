"""Initial reception policy: DB locking is authoritative; shared cache is read-only."""
from django.core.exceptions import PermissionDenied, ValidationError
from apps.common import cache_utils

POLICY_FIELDS = ("auto_accept_property_leads", "auto_accept_inquiries")
CACHE_KEY = cache_utils.make_key("crm", "workflow-policy")


def locked_settings():
    from .models import WorkflowSettings
    # The singleton also serializes initial inserts via its primary-key uniqueness.
    instance = WorkflowSettings.objects.select_for_update().filter(pk=1).first()
    if instance is not None:
        return instance
    WorkflowSettings.objects.get_or_create(pk=1)
    return WorkflowSettings.objects.select_for_update().get(pk=1)


def policy_field(subject):
    from .models import PropertyRegistrationRequest
    return POLICY_FIELDS[0] if isinstance(subject, PropertyRegistrationRequest) else POLICY_FIELDS[1]


def validate_policy_change(settings, previous):
    from .models import PropertyRegistrationRequest, Inquiry, LeadStatus
    errors = {}
    if type(settings.staff_ai_refresh_hours) is not int or not 1 <= settings.staff_ai_refresh_hours <= 720:
        errors["staff_ai_refresh_hours"] = "فاصله تحلیل باید عدد صحیح بین ۱ و ۷۲۰ ساعت باشد."
    if any(getattr(settings, field) for field in POLICY_FIELDS) and settings.default_assignment_due_days < 1:
        errors["default_assignment_due_days"] = "برای پذیرش خودکار، مهلت پیش‌فرض باید حداقل یک روز باشد."
    for field, model in zip(POLICY_FIELDS, (PropertyRegistrationRequest, Inquiry)):
        if getattr(settings, field) and not (previous and getattr(previous, field)):
            count = model.objects.filter(lead_status=LeadStatus.PENDING).count()
            if count:
                errors[field] = f"{count} پرونده در انتظار پذیرش است؛ ابتدا آن‌ها را از کارتابل پذیرش تعیین تکلیف کنید."
    if errors:
        raise ValidationError(errors)


def invalidate_policy():
    cache_utils.cache_delete(CACHE_KEY)
    cache_utils.bump_data_version()


def cached_settings():
    from .models import WorkflowSettings
    # Check the DB revision even on a cache hit: an outage or missed invalidation
    # can never keep another worker on a stale policy. Redis is not authoritative.
    revision = WorkflowSettings.objects.filter(pk=1).values_list("updated_at", flat=True).first()
    if revision is None:
        return WorkflowSettings.load()
    revision = revision.isoformat()
    snapshot = cache_utils.cache_get(CACHE_KEY)
    if snapshot and snapshot.get("revision") == revision:
        return WorkflowSettings(**snapshot["fields"])
    instance = WorkflowSettings.load()
    fields = {field.attname: getattr(instance, field.attname) for field in instance._meta.fields}
    # Only scalar values needed by workflow consumers are cached.
    fields.pop("updated_at")
    cache_utils.cache_set(CACHE_KEY, {"revision": instance.updated_at.isoformat(), "fields": fields}, 3600)
    return instance


def automatic_assignment(subject, user, data, settings, *, manager_created=False):
    """Only the creation service calls this, inside the policy-locked transaction."""
    from apps.accounts.permissions import has_permission, require_permission, user_is_general_manager
    from . import models, services
    from .services.supply_workflow import parse_dt
    from django.utils import timezone
    from datetime import timedelta

    manager_authorized = has_permission(user, "case.accept_lead") and has_permission(user, "case.assign")
    if manager_created and (not isinstance(subject, models.PropertyRegistrationRequest) or not manager_authorized):
        raise PermissionDenied("ثبت مستقیم کارشناسی فقط برای مدیر مجاز است.")
    unranged_appraisal = isinstance(subject, models.PropertyRegistrationRequest) and not subject.sales_range_id
    if (not manager_created and not unranged_appraisal and not getattr(settings, policy_field(subject))) or subject.created_by_id != user.pk or subject.version != 1:
        raise PermissionDenied("پذیرش خودکار فقط هنگام ثبت پرونده مجاز است.")
    if not isinstance(subject, models.PropertyRegistrationRequest) and not subject.sales_range_id and not user_is_general_manager(user):
        raise ValidationError({"sales_range": "برای پذیرش خودکار، انتخاب رنج فعال الزامی است."})
    manager = manager_authorized
    if isinstance(subject, models.PropertyRegistrationRequest):
        from .services.supply_workflow import case_responsible_id
        raw = case_responsible_id(data)
    else:
        raw = data.get("assigned_to")
    if manager_created and raw in (None, ""):
        raw = user.pk
    if manager:
        if not manager_created or str(raw) != str(user.pk):
            require_permission(user, "case.assign")
        if not manager_created and (raw in (None, "") or not data.get("due_at")):
            raise ValidationError({"assigned_to": "برای پذیرش خودکار، مشاور مجاز و مهلت آینده را انتخاب کنید."})
    else:
        if data.get("due_at"):
            raise PermissionDenied("مهلت پذیرش خودکار برای مشاور از تنظیمات گردش کار تعیین می‌شود.")
        if raw not in (None, "", user.pk, str(user.pk)):
            raise PermissionDenied("در پذیرش خودکار فقط می‌توانید مسئول پرونده خودتان باشید.")
        raw = user.pk
    if isinstance(raw, bool) or not str(raw).isdecimal():
        raise ValidationError({"assigned_to": "شناسه مشاور معتبر نیست."})
    assignee = services.assignable_property_staff_users(subject.sales_range_id, actor=user).filter(pk=int(raw)).first()
    if assignee is None:
        raise ValidationError({"assigned_to": "مشاور باید عضو فعال و مجاز همان رنج باشد."})
    due_at = parse_dt(data.get("due_at")) or (timezone.now() + timedelta(days=settings.default_assignment_due_days))
    # Direct manager creation is a deliberate acceptance and assignment by its
    # creator, independent of the reception automation setting.
    services.accept_lead(subject, user, _automatic=not manager_created,
                         _direct_creation=manager_created)
    # Creation already holds this settings row lock until its transaction ends.
    # Task creation must use the same policy without another singleton read.
    services.assign_case(subject, user, assignee, due_at, _automatic=not manager_created, _settings=settings)
    return subject
