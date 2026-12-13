from apps.accounts.names import staff_display_name
from django.contrib.auth.models import Group, Permission
from django.contrib.auth.signals import user_logged_in, user_logged_out
from django.contrib.contenttypes.models import ContentType
from django.db.models.signals import m2m_changed, post_migrate, pre_save, post_save
from django.dispatch import receiver

from .models import LoginSettings, Role, SmsProviderSettings, UserRole, group_name_for_role


@receiver(post_migrate)
def ensure_auth_groups(sender, **kwargs):
    if sender.label != "accounts":
        return

    Group.objects.get_or_create(name=UserRole.ADMIN)
    Group.objects.get_or_create(name=UserRole.RANGE_MANAGER)
    Group.objects.get_or_create(name=UserRole.AGENT)


@receiver(post_migrate)
def ensure_login_singletons(sender, **kwargs):
    if sender.label != "accounts":
        return

    LoginSettings.get_solo()
    SmsProviderSettings.get_solo()


@receiver(post_migrate)
def ensure_general_manager_permissions(sender, **kwargs):
    group, _ = Group.objects.get_or_create(name="SYSTEM_MANAGER")
    group.permissions.add(*Permission.objects.all())


@receiver(post_migrate)
def ensure_permission_catalog(sender, **kwargs):
    if sender.label != "accounts":
        return
    from .models import RolePermission, User
    from .permission_catalog import PERMISSION_DEFINITIONS, DEFAULT_ROLE_PERMISSIONS, ROLE_DEFINITIONS, AUDIT_PERMISSION_DEFINITIONS

    content_type = ContentType.objects.get_for_model(User)
    for code, label, category, group_order, sort_order in PERMISSION_DEFINITIONS:
        definition, created = RolePermission.objects.update_or_create(code=code, defaults={"name": label, "group": category, "group_order": group_order, "sort_order": sort_order})
        if created and code in {item[0] for item in AUDIT_PERMISSION_DEFINITIONS}:
            definition.description = "این مجوز فقط در محدوده مجاز کارمند اعمال می‌شود؛ قفل گردش و سلسله‌مراتب حفظ است. به نقش‌های موجود خودکار اعطا نمی‌شود."
            definition.save(update_fields=["description"])
        Permission.objects.update_or_create(content_type=content_type, codename=code, defaults={"name": label})
    for code, name, order, locked in ROLE_DEFINITIONS:
        Role.objects.get_or_create(code=code, defaults={"name": name, "sort_order": order, "is_locked": locked})
    for role in Role.objects.filter(permissions_provisioned=False):
        codes = set(role.permissions.values_list("code", flat=True)) or set(DEFAULT_ROLE_PERMISSIONS.get(role.code, ()))
        role.permissions.set(RolePermission.objects.filter(code__in=codes))
        group, created = Group.objects.get_or_create(name=group_name_for_role(role.code))
        if created or not group.permissions.filter(codename__contains=".").exists():
            group.permissions.add(*Permission.objects.filter(content_type=content_type, codename__in=codes))
        role.permissions_provisioned = True
        role.save(update_fields=["permissions_provisioned"])


@receiver(m2m_changed, sender=Role.permissions.through)
def synchronize_role_group_permissions(sender, instance, action, reverse, **kwargs):
    if reverse or action not in {"post_add", "post_remove", "post_clear"}:
        return
    from .models import User

    group_name = group_name_for_role(instance.code)
    group, _ = Group.objects.get_or_create(name=group_name)
    content_type = ContentType.objects.get_for_model(User)
    codes = instance.permissions.values_list("code", flat=True)
    group.permissions.set(Permission.objects.filter(content_type=content_type, codename__in=codes))


@receiver(user_logged_in, dispatch_uid="staff_audit_login")
def record_staff_login(sender, request, user, **kwargs):
    record_auth_event(user, "login", "ورود به سیستم")


@receiver(user_logged_out, dispatch_uid="staff_audit_logout")
def record_staff_logout(sender, request, user, **kwargs):
    record_auth_event(user, "logout", "خروج از سیستم")


def record_auth_event(user, event, label):
    if user is None or not user.pk:
        return
    from apps.activity.models import ActivityLog
    # Explicit actor: thread-local request may still contain the previous login.
    ActivityLog.objects.create(user=user, action="status_change", target_type="system",
        description=label, metadata={"event": event, "actor_name": staff_display_name(user)})


@receiver(pre_save, sender="accounts.User", dispatch_uid="staff_audit_password_before")
def cache_password_changed(sender, instance, raw=False, update_fields=None, **kwargs):
    if raw or not instance.pk or (update_fields is not None and 'password' not in update_fields):
        return
    old = sender.objects.filter(pk=instance.pk).values_list('password', flat=True).first()
    instance._audit_password_changed = old is not None and old != instance.password


@receiver(post_save, sender="accounts.User", dispatch_uid="staff_audit_password_after")
def record_password_changed(sender, instance, created, raw=False, **kwargs):
    if raw or created or not instance.__dict__.pop('_audit_password_changed', False):
        return
    from apps.activity.models import ActivityLog
    from apps.common.thread_locals import get_current_user
    from .models import ConsultantProfile
    actor = get_current_user()
    if not actor or not getattr(actor, 'is_authenticated', False):
        actor = instance
    profile_id = ConsultantProfile.objects.filter(user_id=instance.pk).values_list('pk', flat=True).first()
    ActivityLog.objects.create(user=actor, action='update',
        target_type='consultant' if profile_id else 'system', target_id=profile_id,
        description='رمز عبور تغییر کرد', metadata={'event':'password_changed',
            'actor_name': staff_display_name(actor)})
