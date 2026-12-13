from django.db import migrations


def add_permission(apps, schema_editor):
    alias = schema_editor.connection.alias
    content_type, _ = apps.get_model('contenttypes', 'ContentType').objects.using(alias).get_or_create(app_label='accounts', model='user')
    label = 'تغییر نام کاربری کارکنان'
    apps.get_model('accounts', 'RolePermission').objects.using(alias).get_or_create(code='staff.username', defaults={
        'name': label, 'group': 'کارکنان', 'group_order': 30, 'sort_order': 45,
        'description': 'فقط مدیر سیستم؛ تغییر مستقل نام ورود کارمند در قلمرو مجاز بدون تغییر رمز و سایر مشخصات.',
    })
    apps.get_model('auth', 'Permission').objects.using(alias).get_or_create(content_type_id=content_type.pk, codename='staff.username', defaults={'name': label})


class Migration(migrations.Migration):
    dependencies = [('accounts', '0044_numbering_permission')]
    operations = [migrations.RunPython(add_permission, migrations.RunPython.noop)]
