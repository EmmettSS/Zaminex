from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("common", "0021_company_print_letterhead")]
    operations = [
        migrations.AddField(model_name="companysettings", name="guild_id", field=models.CharField(blank=True, max_length=50, verbose_name="شناسه صنفی")),
        migrations.AddField(model_name="companysettings", name="real_estate_id", field=models.CharField(blank=True, max_length=50, verbose_name="شناسه مشاور املاک")),
    ]
