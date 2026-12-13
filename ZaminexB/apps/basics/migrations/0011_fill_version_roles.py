from django.db import migrations


def forwards(apps, schema_editor):
    Version = apps.get_model('basics', 'DealTypeVersion')
    for version in Version.objects.filter(required_roles=[]).iterator():
        roles = ['TENANT','LANDLORD'] if version.family in ('RENT','FULL_MORTGAGE') else ['BUYER','SELLER']
        Version.objects.filter(pk=version.pk).update(required_roles=roles)


class Migration(migrations.Migration):
    dependencies = [('basics', '0010_repair_legacy_deal_terms')]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
