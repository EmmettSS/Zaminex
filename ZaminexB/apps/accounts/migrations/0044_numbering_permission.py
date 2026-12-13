from django.db import migrations


def add_permission(apps, schema_editor):
    alias = schema_editor.connection.alias
    content_type, _ = apps.get_model('contenttypes', 'ContentType').objects.using(alias).get_or_create(app_label='accounts', model='user')
    label = 'مدیریت پیشوند شماره‌گذاری'
    apps.get_model('accounts', 'RolePermission').objects.using(alias).get_or_create(code='numbering.manage', defaults={
        'name': label, 'group': 'تنظیمات', 'group_order': 80, 'sort_order': 11,
        'description': 'مشاهده و تغییر پیشوند مشترک شماره‌های تازه؛ شماره‌های قبلی و شمارنده حفظ می‌شوند. به سایر نقش‌ها خودکار داده نمی‌شود.',
    })
    apps.get_model('auth', 'Permission').objects.using(alias).get_or_create(content_type_id=content_type.pk, codename='numbering.manage', defaults={'name': label})


class Migration(migrations.Migration):
    dependencies = [('accounts', '0043_audit_permission_catalog')]
    operations = [migrations.RunPython(add_permission, migrations.RunPython.noop)]
