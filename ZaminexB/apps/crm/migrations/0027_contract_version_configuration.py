from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [('crm','0026_contract_section_templates'),('basics','0011_fill_version_roles')]
    operations = [
        migrations.CreateModel(
            name='ContractVersionConfiguration',
            fields=[
                ('id',models.BigAutoField(auto_created=True,primary_key=True,serialize=False,verbose_name='ID')),
                ('layout',models.JSONField(default=dict,verbose_name='ساختار فرم قرارداد')),
                ('general_terms',models.JSONField(blank=True,default=dict,verbose_name='بندهای عمومی نسخه')),
                ('revision',models.PositiveIntegerField(default=1,verbose_name='نسخه تنظیمات')),
                ('updated_at',models.DateTimeField(auto_now=True)),
                ('deal_type_version',models.OneToOneField(on_delete=django.db.models.deletion.CASCADE,related_name='contract_configuration',to='basics.dealtypeversion',verbose_name='نسخه معامله')),
            ],
            options={'verbose_name':'تنظیمات قرارداد نسخه معامله','verbose_name_plural':'تنظیمات قرارداد نسخه‌های معامله'},
        ),
    ]
