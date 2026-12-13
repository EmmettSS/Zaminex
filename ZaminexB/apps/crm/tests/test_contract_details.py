from types import SimpleNamespace
from apps.common.test_deal_schemas import behavior_policy_for_test
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase
from apps.crm.services.contract_details import contract_details_schema, validate_details, validate_payments


class ContractDetailsValidationTests(SimpleTestCase):
    def test_base_schema_is_neutral_and_roles_come_from_published_behavior(self):
        schema = contract_details_schema()
        self.assertEqual([section['key'] for section in schema['sections']], ['property', 'amenities', 'dates'])
        self.assertNotIn('rent_end', str(schema))
        self.assertNotIn('second_main_plate', str(schema))
        self.assertNotIn('unit_allocation', str(schema))
        for preset in ('SALE', 'RENT', 'PRE_SALE', 'PARTNERSHIP'):
            policy = behavior_policy_for_test(preset)
            configured = contract_details_schema(SimpleNamespace(behavior_snapshot=policy))
            self.assertEqual(configured['party_roles'], {role['code']: role['label'] for role in policy['roles']})

    def test_common_title_metadata_preserves_identifiers(self):
        for family in ('SALE','RENT','PRE_SALE','PARTNERSHIP'):
            schema = contract_details_schema(SimpleNamespace(behavior_snapshot=behavior_policy_for_test(family)))
            values = validate_details(schema, {'title_unique':'001234', 'title_series':'الف', 'title_year':'۱۴۰۵', 'registry_area':'ساری'})
            self.assertEqual(values['title_unique'], '001234')
            self.assertEqual(values['title_year'], '1405')

    def test_rejects_unknown_fields_wrong_dates_and_invalid_numbers(self):
        schema = contract_details_schema()
        schema['sections'].append({'key':'lease_test', 'fields':[{'key':key, 'label':'تاریخ آزمایشی', 'type':'date'} for key in ('rent_start','rent_end')]})
        for data in [{'unknown':'x'}, {'area':'NaN'}, {'area':'1e-999999'}, {'postal_code':'123'}, {'rent_end':'2026-13-01'}, {'rent_start':'not-a-date'}]:
            with self.assertRaises(ValidationError):
                validate_details(schema, data)
        self.assertEqual(validate_details(schema, {'floor':'۰','area':'۱۲۰٫۵'})['area'], '120.5')

    def test_schedule_requires_amount_date_and_rejects_hidden_extras(self):
        row={'title':'قسط اول','amount':'۱۰۰۰۰۰','due_date':'2026-11-05','method':'CHECK','reference':'۱۲۳','payee':'فروشنده'}
        for required in ('title','amount','due_date','method'):
            with self.assertRaises(ValidationError):
                validate_payments([{key:value for key,value in row.items() if key != required}])
        self.assertEqual(validate_payments([row])[0]['amount'],'100000')
        self.assertEqual(validate_payments([{**row,'amount':'100.0'}])[0]['amount'],'100')
        for rows in [[{**row,'amount':'-1'}],[{**row,'amount':'0'}],[{**row,'due_date':''}],[{**row,'unsafe':'x'}]]:
            with self.assertRaises(ValidationError):
                validate_payments(rows)

    def test_title_type_is_a_server_select_and_preserves_existing_contract_value(self):
        from types import SimpleNamespace
        from apps.crm.services.contract_details import schema_for
        schema = contract_details_schema()
        field = next(item for item in schema['sections'][0]['fields'] if item['key'] == 'title_type')
        self.assertEqual(field['type'], 'select')
        self.assertEqual(list(field['options']), ['عادی','تک برگ','دفترچه‌ای','دستدارمی'])
        for value in field['options']:
            self.assertEqual(validate_details(schema, {'title_type':value})['title_type'], value)
        with self.assertRaises(ValidationError):
            validate_details(schema, {'title_type':'گزینه نامعتبر'})
        schema['sections'][0]['fields'] = [{'key':'title_type','label':'نوع سند','type':'text'}]
        record = SimpleNamespace(details_schema_snapshot=schema, contract_details={'title_type':'سند قدیمی'}, deal_type_version=SimpleNamespace(behavior_snapshot=behavior_policy_for_test('SALE'),rules={}))
        updated = schema_for(record)
        with self.assertRaises(ValidationError):
            validate_details(updated, {'title_type':'سند قدیمی'})
        self.assertEqual(len(updated['sections'][0]['fields'][0]['options']), 4)
        self.assertEqual(updated['sections'][0]['fields'][0]['type'], 'select')

    def test_version_roles_drive_contract_policy_and_reject_inconsistent_roles(self):
        from apps.basics.deal_roles import version_role_policy
        from apps.basics.deal_behaviors import validate_behavior
        behavior = behavior_policy_for_test('PARTNERSHIP')
        behavior['roles'][0]['label'] = 'مالک'
        behavior['roles'][1]['label'] = 'سازنده'
        representative = {**behavior['roles'][1], 'code':'REPRESENTATIVE', 'label':'نماینده', 'source':'manual', 'minimum':0}
        behavior['roles'].append(representative)
        policy = version_role_policy(SimpleNamespace(behavior_snapshot=behavior))
        self.assertEqual(policy['party_roles'], {'BUYER':'سازنده','SELLER':'مالک','REPRESENTATIVE':'نماینده'})
        self.assertEqual(policy['editable_roles'], ['BUYER','REPRESENTATIVE'])
        self.assertEqual(policy['fixed_roles'], ['SELLER'])
        self.assertEqual(policy['required_roles'], ['SELLER', 'BUYER'])
        for roles in ([], [behavior['roles'][0], behavior['roles'][0]], [{**representative, 'source':'unknown'}], [{**representative, 'minimum':-1}]):
            with self.assertRaises(ValidationError):
                validate_behavior({**behavior, 'roles':roles})
