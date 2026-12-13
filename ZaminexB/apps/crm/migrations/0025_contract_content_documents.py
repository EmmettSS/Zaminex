from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('crm', '0024_contract_template_rich_text')]
    operations = [
        migrations.AddField(
            model_name='contract',
            name='content_documents',
            field=models.JSONField(default=dict, blank=True, verbose_name='قالب‌بندی شرایط قرارداد'),
        ),
    ]
