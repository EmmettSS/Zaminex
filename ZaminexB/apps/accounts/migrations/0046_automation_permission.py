from django.db import migrations


def add_permission(apps, schema_editor):
    alias = schema_editor.connection.alias
    code = 'automation.manage'
    ct, _ = apps.get_model('contenttypes', 'ContentType').objects.using(alias).get_or_create(app_label='accounts', model='user')
    apps.get_model('accounts', 'RolePermission').objects.using(alias).get_or_create(code=code, defaults={
        'name':'مدیریت پیگیری‌ها و وظایف خودکار', 'group':'تنظیمات', 'group_order':80, 'sort_order':85,
        'description':'تغییر متن و فعال‌بودن کارهای خودکار؛ پیش‌فرض فقط مدیر سیستم و قابل اعطا از جدول دسترسی‌ها.',
    })
    permission, _ = apps.get_model('auth', 'Permission').objects.using(alias).get_or_create(content_type_id=ct.pk, codename=code, defaults={'name':'مدیریت پیگیری‌ها و وظایف خودکار'})
    # This is a new code; leave every other stored permission unchanged.
    groups = apps.get_model('auth', 'Group').objects.using(alias)
    through = apps.get_model('auth', 'Group').permissions.through
    through.objects.using(alias).filter(permission_id=permission.pk).exclude(group_id__in=groups.filter(name='SYSTEM_MANAGER').values('pk')).delete()
    for group in groups.filter(name='SYSTEM_MANAGER'):
        through.objects.using(alias).get_or_create(group_id=group.pk, permission_id=permission.pk)


class Migration(migrations.Migration):
    dependencies = [('accounts','0045_staff_username_permission')]
    operations = [migrations.RunPython(add_permission, migrations.RunPython.noop)]
