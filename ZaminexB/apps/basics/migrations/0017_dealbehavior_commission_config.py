from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('basics', '0016_dealbehavior_conflict_groups')]
    operations = [migrations.AddField(model_name='dealbehavior', name='commission_config', field=models.JSONField(blank=True, default=None, null=True))]
