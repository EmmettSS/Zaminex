from django.db import migrations


def seed(apps, schema_editor):
    alias = schema_editor.connection.alias
    Catalog = apps.get_model('accounts', 'RolePermission')
    Permission = apps.get_model('auth', 'Permission')
    ContentType = apps.get_model('contenttypes', 'ContentType')
    Role = apps.get_model('accounts', 'Role')
    Group = apps.get_model('auth', 'Group')
    content_type, _ = ContentType.objects.using(alias).get_or_create(app_label='accounts', model='user')
    catalog, _ = Catalog.objects.using(alias).update_or_create(
        code='inquiry.share', defaults={'name': 'مدیریت لینک معرفی متقاضی', 'group': 'متقاضی', 'group_order': 17, 'sort_order': 35})
    permission, _ = Permission.objects.using(alias).update_or_create(
        content_type=content_type, codename='inquiry.share', defaults={'name': 'مدیریت لینک معرفی متقاضی'})
    # Preserve existing sharing access once, including custom internal-manager roles.
    # Later migrations/post_migrate must not regrant an explicitly revoked permission.
    for role in Role.objects.using(alias).filter(permissions__code='introduction.manage').distinct():
        role.permissions.add(catalog)
    for group in Group.objects.using(alias).filter(permissions__codename='introduction.manage').distinct():
        group.permissions.add(permission)


class Migration(migrations.Migration):
    dependencies = [('accounts', '0034_alter_smsprovidersettings_kavenegar_listing_template_name_and_more')]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
