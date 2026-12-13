from django.db import migrations

DEFINITIONS = (
    ('sms.archive', 'مشاهده آرشیو پیامک حوزه مجاز', 81),
    ('sms.manage', 'مدیریت فنی سرویس پیامک', 82),
    ('system.status', 'مشاهده وضعیت ورود و پیامک', 83),
)


def seed(apps, schema_editor):
    alias = schema_editor.connection.alias
    RP = apps.get_model('accounts', 'RolePermission')
    Permission = apps.get_model('auth', 'Permission')
    ct, _ = apps.get_model('contenttypes', 'ContentType').objects.using(alias).get_or_create(app_label='accounts', model='user')
    rp, perms = {}, {}
    for code, label, order in DEFINITIONS:
        rp[code], _ = RP.objects.using(alias).update_or_create(code=code, defaults={'name': label, 'group': 'تنظیمات', 'group_order': 80, 'sort_order': order})
        perms[code], _ = Permission.objects.using(alias).update_or_create(content_type=ct, codename=code, defaults={'name': label})
    for model, field, mapping in [(apps.get_model('accounts', 'Role'), 'code', rp), (apps.get_model('auth', 'Group'), 'name', perms)]:
        for obj in model.objects.using(alias).all():
            role = getattr(obj, field)
            if role in {'ADMIN', 'SYSTEM_MANAGER'}:
                obj.permissions.add(*mapping.values())
            elif role == 'GENERAL_MANAGER':
                obj.permissions.add(mapping['sms.archive'], mapping['system.status'])
            elif role == 'INTERNAL_MANAGER':
                obj.permissions.add(mapping['sms.archive'])
            # Existing business grants are preserved; unsafe technical grants are retired.
            if role not in {'ADMIN', 'SYSTEM_MANAGER'}:
                lookup = 'code__in' if field == 'code' else 'codename__in'
                obj.permissions.remove(*obj.permissions.filter(**{lookup: ['login.settings', 'sms.manage']}))
    RP.objects.using(alias).filter(code='profile.edit').update(name='ویرایش پروفایل خود')
    RP.objects.using(alias).filter(code='notification.manage').update(name='مدیریت قواعد اعلان')


class Migration(migrations.Migration):
    dependencies = [('accounts', '0038_range_permissions')]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
