from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('crm', '0043_staff_ai_refresh_hours')]
    operations = [migrations.AddField(model_name='smsnotification', name='sales_range_id_snapshot', field=models.PositiveBigIntegerField(null=True, blank=True, db_index=True, editable=False))]
