from django.db import migrations


def add_permission(apps, schema_editor):
    alias = schema_editor.connection.alias
    code = 'ai.manage'
    label = 'مدیریت تنظیمات هوش مصنوعی'
    ct, _ = apps.get_model('contenttypes', 'ContentType').objects.using(alias).get_or_create(app_label='accounts', model='user')
    apps.get_model('accounts', 'RolePermission').objects.using(alias).get_or_create(code=code, defaults={
        'name': label, 'group': 'تنظیمات', 'group_order': 80, 'sort_order': 86,
        'description': 'تعیین محل تحلیل ملک و کارمندان و فاصله تحلیل مجدد؛ مجوز مشاهده داده را اضافه نمی‌کند.',
    })
    apps.get_model('auth', 'Permission').objects.using(alias).get_or_create(content_type_id=ct.pk, codename=code, defaults={'name': label})
    # Existing system-manager policy supplies this code. Do not grant to staff groups.


class Migration(migrations.Migration):
    dependencies = [('accounts', '0046_automation_permission')]
    operations = [migrations.RunPython(add_permission, migrations.RunPython.noop)]
