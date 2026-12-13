from django.db import migrations


DEFINITIONS = (
    ('scope.view', 'مشاهده رنج‌ها و اعضا', 10),
    ('scope.create', 'ثبت رنج', 20),
    ('scope.edit', 'ویرایش رنج و اعضا', 30),
    ('scope.delete', 'حذف رنج', 40),
)


def seed(apps, schema_editor):
    alias = schema_editor.connection.alias
    RolePermission = apps.get_model('accounts', 'RolePermission')
    Role = apps.get_model('accounts', 'Role')
    Group = apps.get_model('auth', 'Group')
    Permission = apps.get_model('auth', 'Permission')
    ct, _ = apps.get_model('contenttypes', 'ContentType').objects.using(alias).get_or_create(app_label='accounts', model='user')
    role_permissions, auth_permissions = {}, {}
    for code, label, order in DEFINITIONS:
        role_permissions[code], _ = RolePermission.objects.using(alias).update_or_create(
            code=code, defaults={'name': label, 'group': 'رنج‌ها', 'group_order': 19, 'sort_order': order})
        auth_permissions[code], _ = Permission.objects.using(alias).update_or_create(
            content_type=ct, codename=code, defaults={'name': label})
    full_roles = {'ADMIN', 'GENERAL_MANAGER', 'INTERNAL_MANAGER'}
    full_groups = {'SYSTEM_MANAGER', 'GENERAL_MANAGER', 'INTERNAL_MANAGER'}
    for role in Role.objects.using(alias).all():
        if role.code in full_roles:
            role.permissions.add(*role_permissions.values())
        elif role.code == 'RANGE_MANAGER' or role.permissions.filter(code='scope.manage').exists():
            role.permissions.add(role_permissions['scope.view'])
        if role.code == 'RANGE_MANAGER':
            role.permissions.remove(*(v for k, v in role_permissions.items() if k != 'scope.view'))
    for group in Group.objects.using(alias).all():
        if group.name in full_groups:
            group.permissions.add(*auth_permissions.values())
        elif group.name == 'RANGE_MANAGER' or group.permissions.filter(codename='scope.manage').exists():
            group.permissions.add(auth_permissions['scope.view'])
        if group.name == 'RANGE_MANAGER':
            group.permissions.remove(*(v for k, v in auth_permissions.items() if k != 'scope.view'))
    RolePermission.objects.using(alias).filter(code='scope.manage').delete()
    Permission.objects.using(alias).filter(content_type=ct, codename='scope.manage').delete()


class Migration(migrations.Migration):
    dependencies = [('accounts', '0037_staff_password_permission')]
    # Reversing the schema history never restores the unsafe shared write grant.
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
