from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("crm", "0041_system_notification_controls")]
    operations = [
        migrations.AddField(model_name="contractversionconfiguration", name="result_only", field=models.BooleanField(default=False, verbose_name="فقط ثبت نتیجه")),
        migrations.AddField(model_name="deal", name="result_only", field=models.BooleanField(default=False, editable=False, verbose_name="نتیجه بدون قرارداد")),
    ]
