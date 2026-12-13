from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("common", "0023_business_numbering")]
    operations = [
        migrations.AddField(model_name="companysettings", name="office_manager_name", field=models.CharField(blank=True, max_length=255, verbose_name="نام مسئول دفتر")),
        migrations.AddField(model_name="companysettings", name="city", field=models.CharField(blank=True, max_length=100, verbose_name="شهر")),
    ]
