from django.db import migrations


def seed(apps, schema_editor):
    alias = schema_editor.connection.alias
    RolePermission = apps.get_model('accounts', 'RolePermission')
    Permission = apps.get_model('auth', 'Permission')
    ct, _ = apps.get_model('contenttypes', 'ContentType').objects.using(alias).get_or_create(app_label='accounts', model='user')
    label = 'ویرایش اطلاعات اصلی پروفایل'
    rp, _ = RolePermission.objects.using(alias).update_or_create(code='profile.edit', defaults={'name': label, 'group': 'تنظیمات', 'group_order': 80, 'sort_order': 40})
    permission, _ = Permission.objects.using(alias).update_or_create(content_type=ct, codename='profile.edit', defaults={'name': label})
    for role in apps.get_model('accounts', 'Role').objects.using(alias).all():
        if role.code in {'ADMIN', 'SYSTEM_MANAGER', 'GENERAL_MANAGER', 'INTERNAL_MANAGER'}:
            role.permissions.add(rp)
        else:
            role.permissions.remove(rp)
    for group in apps.get_model('auth', 'Group').objects.using(alias).all():
        if group.name in {'ADMIN', 'SYSTEM_MANAGER', 'GENERAL_MANAGER', 'INTERNAL_MANAGER'}:
            group.permissions.add(permission)
        else:
            group.permissions.remove(permission)


class Migration(migrations.Migration):
    dependencies = [('accounts', '0039_settings_role_permissions')]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
