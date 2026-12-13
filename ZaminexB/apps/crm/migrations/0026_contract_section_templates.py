from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('crm', '0025_contract_content_documents')]
    operations = [
        migrations.AddField(model_name='contracttermstemplate', name='section_templates', field=models.JSONField(default=dict, blank=True, verbose_name='متن بخش‌های مخصوص معامله')),
    ]
