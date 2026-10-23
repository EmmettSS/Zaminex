from django.contrib.auth.models import Group, Permission
from django.contrib.auth.password_validation import validate_password
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework.exceptions import APIException, PermissionDenied, ValidationError

from apps.accounts.models import GroupSettings, StaffProfile, User
from apps.accounts.permission_catalog import PERMISSION_CODES
from apps.accounts.permissions import require_permission
from apps.activity.models import ActivityLog


class VersionConflict(APIException):
    status_code = 409
    default_detail = "این رکورد تغییر کرده است؛ اطلاعات را تازه کنید و دوباره تلاش کنید."


def require_version(instance, payload):
    value = payload.get("version")
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValidationError({"version": "نسخه صحیح رکورد الزامی است."})
    if value != instance.version:
        raise VersionConflict()


def validate_groups(actor, group_ids):
    if group_ids is None:
        return None
    require_permission(actor, "group.manage")
    if not isinstance(group_ids, list) or any(isinstance(value, bool) or not isinstance(value, int) for value in group_ids):
        raise ValidationError({"groups": "فهرست شناسه گروه‌ها معتبر نیست."})
    groups = list(Group.objects.filter(pk__in=group_ids))
    if len(groups) != len(set(group_ids)) or not groups:
        raise ValidationError({"groups": "حداقل یک گروه معتبر انتخاب کنید."})
    return groups


@transaction.atomic
def save_staff(actor, serializer, payload):
    require_permission(actor, "staff.manage")
    groups = validate_groups(actor, payload.get("groups"))
    profile = serializer.instance
    if profile:
        locked = StaffProfile.objects.select_for_update().select_related("user").get(pk=profile.pk)
        User.objects.select_for_update().get(pk=locked.user_id)
        require_version(locked, payload)
        serializer.instance = locked
    password = serializer.validated_data.get("password")
    if password:
        try:
            validate_password(password, profile.user if profile else None)
        except DjangoValidationError as exc:
            raise ValidationError({"password": exc.messages})
    profile = serializer.save()
    if actor.pk == profile.user_id and not profile.is_active:
        raise ValidationError({"is_active": "غیرفعال‌کردن حساب جاری مجاز نیست."})
    if groups is not None:
        if actor.pk == profile.user_id and actor.groups.filter(name="GENERAL_MANAGER").exists() and not any(group.name == "GENERAL_MANAGER" for group in groups):
            raise ValidationError({"groups": "حذف دسترسی مدیرکل از حساب جاری مجاز نیست."})
        profile.user.groups.set(groups)
    if serializer.instance and payload.get("version") is not None:
        profile.version += 1
        profile.save(update_fields=["version"])
    user = profile.user
    user.is_active = profile.is_active
    user.save(update_fields=["is_active"])
    ActivityLog.objects.create(user=actor, action="update" if payload.get("version") is not None else "create", target_type="consultant", target_id=profile.pk, description="ثبت مشخصات کارمند", metadata={"version": profile.version})
    return profile


@transaction.atomic
def save_group(actor, payload, group=None):
    require_permission(actor, "group.manage")
    name = payload.get("name", group.name if group else "")
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > 150:
        raise ValidationError({"name": "عنوان گروه باید بین ۱ تا ۱۵۰ نویسه باشد."})
    codes = payload.get("permission_codes")
    if codes is not None and (not isinstance(codes, list) or any(not isinstance(code, str) or code not in PERMISSION_CODES for code in codes)):
        raise ValidationError({"permission_codes": "کد مجوز معتبر نیست."})
    if group:
        group = Group.objects.select_for_update().get(pk=group.pk)
        settings, _ = GroupSettings.objects.get_or_create(group=group)
        settings = GroupSettings.objects.select_for_update().get(pk=settings.pk)
        require_version(settings, payload)
        if group.name in {"GENERAL_MANAGER", "RANGE_MANAGER", "AGENT", "FINANCE", "CONTRACT_OFFICER"} and name.strip() != group.name:
            raise ValidationError({"name": "کد گروه پایه قابل تغییر نیست."})
        if group.name == "GENERAL_MANAGER" and codes is not None and set(codes) != set(PERMISSION_CODES):
            raise ValidationError({"permission_codes": "مجوزهای گروه مدیرکل قابل محدودکردن نیست."})
    else:
        if Group.objects.filter(name=name.strip()).exists():
            raise ValidationError({"name": "این گروه قبلاً ثبت شده است."})
        group = Group.objects.create(name=name.strip())
        settings = GroupSettings.objects.create(group=group)
    if Group.objects.filter(name=name.strip()).exclude(pk=group.pk).exists():
        raise ValidationError({"name": "این گروه قبلاً ثبت شده است."})
    group.name = name.strip()
    group.save(update_fields=["name"])
    if codes is not None:
        content_type = ContentType.objects.get_for_model(User)
        group.permissions.set(Permission.objects.filter(content_type=content_type, codename__in=codes))
    if payload.get("version") is not None:
        settings.version += 1
        settings.save(update_fields=["version"])
    ActivityLog.objects.create(user=actor, action="update" if payload.get("version") is not None else "create", target_type="system", target_id=group.pk, description="ثبت مجوزهای گروه", metadata={"version": settings.version, "group_id": group.pk})
    return group
