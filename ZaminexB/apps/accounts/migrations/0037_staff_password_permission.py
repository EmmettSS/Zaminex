from django.db import migrations


def seed(apps, schema_editor):
    alias = schema_editor.connection.alias
    content_type, _ = apps.get_model('contenttypes', 'ContentType').objects.using(alias).get_or_create(app_label='accounts', model='user')
    apps.get_model('accounts', 'RolePermission').objects.using(alias).update_or_create(
        code='consultant.password_reset', defaults={'name': 'تغییر رمز کارمندان', 'group': 'کارکنان', 'group_order': 50, 'sort_order': 40})
    apps.get_model('auth', 'Permission').objects.using(alias).update_or_create(
        content_type=content_type, codename='consultant.password_reset', defaults={'name': 'تغییر رمز کارمندان'})
    # No editable role is granted this permission implicitly.


class Migration(migrations.Migration):
    dependencies = [('accounts', '0036_management_roles')]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
