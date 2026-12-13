from django.db import migrations, models


def seed_groups(apps, schema_editor):
    Base = apps.get_model('basics', 'DealBehavior')
    Revision = apps.get_model('basics', 'DealBehaviorRevision')
    for base in Base.objects.using(schema_editor.connection.alias).all().iterator():
        groups = []
        for policy in Revision.objects.using(schema_editor.connection.alias).filter(behavior_id=base.pk, status='PUBLISHED').order_by('version_number').values_list('policy', flat=True):
            for group in policy.get('conflict_groups', []):
                if group not in groups:
                    groups.append(group)
        Base.objects.using(schema_editor.connection.alias).filter(pk=base.pk).update(conflict_groups=groups)


class Migration(migrations.Migration):
    dependencies = [('basics', '0015_dealtypeversion_has_been_used')]
    operations = [
        migrations.AddField(model_name='dealbehavior', name='conflict_groups', field=models.JSONField(default=list, blank=True)),
        migrations.RunPython(seed_groups, migrations.RunPython.noop),
    ]
