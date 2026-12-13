from django.db import migrations, models

SOURCES = [
    ('listings', 'PropertyFile', 'deal_type_version_id', False),
    ('listings', 'PropertyFileVersion', 'snapshot', True),
    ('crm', 'InquiryPreference', 'deal_type_version_id', False),
    ('crm', 'Deal', 'deal_type_version_id', False),
    ('crm', 'Contract', 'deal_type_version_id', False),
    ('crm', 'Introduction', 'introduced_terms_snapshot', True),
]


def install(apps, editor):
    version_table = editor.quote_name(apps.get_model('basics', 'DealTypeVersion')._meta.db_table)
    editor.execute('''CREATE FUNCTION zaminex_version_usage_lock() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN PERFORM pg_advisory_xact_lock(184602, 6124); RETURN NULL; END $$''')
    editor.execute(f'''CREATE FUNCTION zaminex_version_usage_latch() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE payload jsonb; value text;
    BEGIN
        payload := to_jsonb(NEW) -> TG_ARGV[0];
        IF TG_ARGV[1] = 'json' THEN
            FOREACH value IN ARRAY ARRAY[payload->>'deal_type_version_id', payload->>'terms_schema_version'] LOOP
                UPDATE {version_table} SET has_been_used = TRUE WHERE id::text = value AND NOT has_been_used;
            END LOOP;
        ELSE
            UPDATE {version_table} SET has_been_used = TRUE WHERE id::text = (payload #>> '{{}}') AND NOT has_been_used;
        END IF;
        RETURN NEW;
    END $$''')
    for app, model, column, json in SOURCES:
        table = editor.quote_name(apps.get_model(app, model)._meta.db_table)
        editor.execute(f'CREATE TRIGGER version_usage_lock BEFORE INSERT OR UPDATE OR DELETE ON {table} FOR EACH STATEMENT EXECUTE FUNCTION zaminex_version_usage_lock()')
        editor.execute(f"CREATE TRIGGER version_usage_latch AFTER INSERT OR UPDATE ON {table} FOR EACH ROW EXECUTE FUNCTION zaminex_version_usage_latch('{column}', '{'json' if json else 'fk'}')")
        expression = f"v.id::text IN (s.{column}->>'deal_type_version_id', s.{column}->>'terms_schema_version')" if json else f'v.id = s.{column}'
        editor.execute(f'UPDATE {version_table} v SET has_been_used = TRUE WHERE EXISTS (SELECT 1 FROM {table} s WHERE {expression})')


def uninstall(apps, editor):
    for app, model, _, _ in SOURCES:
        table = editor.quote_name(apps.get_model(app, model)._meta.db_table)
        editor.execute(f'DROP TRIGGER version_usage_latch ON {table}')
        editor.execute(f'DROP TRIGGER version_usage_lock ON {table}')
    editor.execute('DROP FUNCTION zaminex_version_usage_latch()')
    editor.execute('DROP FUNCTION zaminex_version_usage_lock()')


class Migration(migrations.Migration):
    dependencies = [('basics', '0014_dealbehavior_dealpartyrole_remove_dealtype_family_and_more'), ('crm', '0036_alter_contractparty_party_role_and_more'), ('listings', '0014_propertyfile_terms_propertyfileversion')]
    operations = [migrations.AddField(model_name='dealtypeversion', name='has_been_used', field=models.BooleanField(default=False, editable=False)), migrations.RunPython(install, uninstall)]
