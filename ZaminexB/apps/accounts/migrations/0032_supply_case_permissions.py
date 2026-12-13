from django.db import migrations


def seed(apps, schema_editor):
    alias = schema_editor.connection.alias
    Catalog = apps.get_model('accounts', 'RolePermission')
    Permission = apps.get_model('auth', 'Permission')
    ContentType = apps.get_model('contenttypes', 'ContentType')
    content_type, _ = ContentType.objects.using(alias).get_or_create(app_label='accounts', model='user')
    for index, (code, label) in enumerate([('case.reopen', 'بازگشایی اصلاح پرونده'), ('case.assign_owner', 'تغییر مسئول پرونده'), ('case.assign_appraiser', 'تغییر کارشناس پرونده')], 41):
        Catalog.objects.using(alias).update_or_create(code=code, defaults={'name': label, 'group': 'پرونده‌ها', 'group_order': 16, 'sort_order': index})
        Permission.objects.using(alias).get_or_create(content_type=content_type, codename=code, defaults={'name': label})
    # No custom role gains a managerial capability implicitly.


class Migration(migrations.Migration):
    dependencies = [('accounts', '0031_reception_sms')]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
