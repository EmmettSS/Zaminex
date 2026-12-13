"""Create permission definitions only; preserve every existing role/group selection."""
from django.db import migrations

DEFINITIONS = (
    ('task.view', 'مشاهده وظایف مجاز', 'وظایف', 40, 5),
    ('followup.view', 'مشاهده پیگیری‌های مجاز', 'پیگیری‌ها', 30, 5),
    ('staff.create', 'ایجاد کارمند', 'کارکنان', 50, 11),
    ('staff.status', 'فعال یا غیرفعال‌کردن کارمند', 'کارکنان', 50, 12),
    ('staff.delete', 'حذف منطقی کارمند (غیرفعال‌سازی حساب)', 'کارکنان', 50, 13),
    ('basics.property_types', 'مدیریت نوع و کاربری ملک', 'اطلاعات پایه', 80, 21),
    ('basics.attributes', 'مدیریت ویژگی‌ها و اتصال فرم و جست‌وجو', 'اطلاعات پایه', 80, 22),
    ('channels.publish', 'مدیریت کانال‌های انتشار', 'اطلاعات پایه', 80, 23),
    ('channels.incoming', 'مدیریت کانال‌های ورودی', 'اطلاعات پایه', 80, 24),
)

def add_definitions(apps, schema_editor):
    alias = schema_editor.connection.alias
    RolePermission = apps.get_model('accounts', 'RolePermission')
    Permission = apps.get_model('auth', 'Permission')
    ContentType = apps.get_model('contenttypes', 'ContentType')
    content_type, _ = ContentType.objects.using(alias).get_or_create(app_label='accounts', model='user')
    for code, label, group, group_order, sort_order in DEFINITIONS:
        RolePermission.objects.using(alias).get_or_create(code=code, defaults={
            'name': label, 'group': group, 'group_order': group_order, 'sort_order': sort_order,
            'description': 'این مجوز فقط در محدوده مجاز کارمند اعمال می‌شود؛ قفل گردش و سلسله‌مراتب حفظ است. به نقش‌های موجود خودکار اعطا نمی‌شود.',
        })
        # Earlier catalog provisioning can create the new rows before this
        # migration. Fill only empty help; preserve any administrator-authored text.
        RolePermission.objects.using(alias).filter(code=code, description='').update(
            description='این مجوز فقط در محدوده مجاز کارمند اعمال می‌شود؛ قفل گردش و سلسله‌مراتب حفظ است. به نقش‌های موجود خودکار اعطا نمی‌شود.'
        )
        Permission.objects.using(alias).get_or_create(content_type_id=content_type.pk, codename=code, defaults={'name': label})

class Migration(migrations.Migration):
    dependencies = [('accounts', '0042_sales_range_coverage')]
    operations = [migrations.RunPython(add_definitions, migrations.RunPython.noop)]
