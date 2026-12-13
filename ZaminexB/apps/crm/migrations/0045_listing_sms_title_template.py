from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('crm', '0044_sms_archive_range_snapshot')]
    operations = [migrations.AddField(
        model_name='workflowsettings', name='listing_sms_title_template',
        field=models.CharField(default='#deal_type#', max_length=500, verbose_name='قالب عنوان پیامک مالکین عرضه'),
    )]
