import re
from unittest.mock import patch
from apps.common.test_deal_schemas import behavior_policy_for_test
from types import SimpleNamespace
from django.test import SimpleTestCase
from django.core.exceptions import ValidationError
from apps.crm.services.company_contracts import company_contract_layout, SUPPORTED_TEMPLATE_KEYS
from apps.crm.services.contract_layout import render_section, layout_for_version
from apps.crm.services.contract_details import schema_for, validate_details


class CompanyContractTests(SimpleTestCase):
    def setUp(self):
        super().setUp()
        self.enterContext(patch('apps.common.models.CompanySettings.get_solo', return_value=SimpleNamespace(company_name='شرکت آزمایشی', city='شهر آزمایشی', guild_id='شناسه آزمایشی')))

    def test_reference_presets_render_known_tokens_without_sample_private_data(self):
        for family in SUPPORTED_TEMPLATE_KEYS:
            with self.subTest(family=family):
                layout = company_contract_layout(family)
                self.assertLessEqual(len(layout['sections']), 32)
                for section in layout['sections']:
                    values = {f['key']: 'آزمایشی' for f in section['fields']}
                    rendered = render_section(section, values)
                    self.assertNotIn('{{', rendered)
                    self.assertNotIn('ثبت نشده', rendered)
                    self.assertLessEqual(set(re.findall(r'{{(\w+)}}', section['template'])), {f['key'] for f in section['fields']} | {'company_name','company_city','company_guild_id'})
                self.assertNotIn('780', str(layout))
                self.assertNotIn('88%', str(layout))
                self.assertNotIn('سعدی', str(layout))
                self.assertNotIn('additional_witnesses', str(layout))

    def test_unknown_reference_templates_are_rejected(self):
        for family in ('FULL_MORTGAGE', 'EXCHANGE'):
            with self.assertRaises(ValidationError):
                company_contract_layout(family)

    def test_existing_snapshot_keeps_its_original_layout(self):
        old = {'financial_title': 'مالی قبلی', 'sections': [{'key': 'old_section', 'title': 'بخش قبلی', 'fields': [], 'template': 'متن قبلی'}]}
        version = SimpleNamespace(behavior_snapshot=behavior_policy_for_test('SALE'), rules={}, contract_configuration=SimpleNamespace(layout=company_contract_layout('SALE')))
        contract = SimpleNamespace(details_schema_snapshot={'sections': [], 'layout': old, 'party_fields': []}, deal_type_version=version, deal_type_version_id=1)
        self.assertEqual(schema_for(contract)['layout'], old)
        self.assertNotEqual(layout_for_version(version), old)

    def test_presets_are_independent_mutable_copies(self):
        first = company_contract_layout('RENT')
        first['sections'].clear()
        self.assertTrue(company_contract_layout('RENT')['sections'])

    def test_new_contract_without_snapshot_uses_explicit_version_configuration(self):
        configured = company_contract_layout('SALE')
        version = SimpleNamespace(behavior_snapshot=behavior_policy_for_test('SALE'), rules={}, contract_configuration=SimpleNamespace(layout=configured))
        contract = SimpleNamespace(details_schema_snapshot={}, deal_type_version=version, deal_type_version_id=1)
        actual = schema_for(contract)['layout']
        expected = company_contract_layout('SALE')
        ownership = next(field for section in expected['sections'] for field in section['fields'] if field['key']=='ownership_share')
        ownership.update(label='سهم مورد معامله (درصد از کل ملک)', read_only=True)
        self.assertEqual(actual, expected)
        self.assertNotEqual(actual, configured)

    def test_selects_and_money_render_as_persian_labels_and_explicit_units(self):
        # Rendering follows configured field metadata, not a template-key fallback.
        from apps.crm.services.contract_layout import validate_layout
        layout = validate_layout({'financial_title':'آزمایشی مالی', 'sections':[{
            'key':'configured_terms', 'title':'شرایط آزمایشی',
            'fields':[{'key':'dispute_method','label':'روش حل اختلاف','type':'select','options':{'ARBITRATION':'داوری طبق توافق طرفین'}}, {'key':'rent_daily_penalty','label':'خسارت (تومان)','type':'integer','unit':'تومان','min':1}],
            'template':'{{dispute_method}}؛ {{rent_daily_penalty}}'}]})
        rendered = render_section(layout['sections'][0], {'dispute_method':'ARBITRATION','rent_daily_penalty':'25000'})
        self.assertIn('داوری طبق توافق طرفین', rendered)
        self.assertIn('25000 تومان', rendered)
        schema = {'sections':layout['sections']}
        for values in ({'dispute_method':'UNKNOWN'}, {'rent_daily_penalty':'0'}, {'rent_daily_penalty':'-1'}):
            with self.assertRaises(ValidationError):
                validate_details(schema, values)

    def test_new_fields_round_trip_through_the_existing_dynamic_schema(self):
        from apps.crm.services.contract_details import contract_details_schema
        version = SimpleNamespace(behavior_snapshot=behavior_policy_for_test('SALE'), rules={}, contract_configuration=SimpleNamespace(layout=company_contract_layout('SALE')))
        snapshot = contract_details_schema()
        snapshot['layout'] = company_contract_layout('SALE')
        contract = SimpleNamespace(details_schema_snapshot=snapshot, deal_type_version=version, deal_type_version_id=1)
        schema = schema_for(contract)
        values = {'sale_notary_name':'دفتر آزمایشی','seller_daily_penalty':'25000'}
        self.assertEqual(validate_details(schema, values), values)
        with self.assertRaises(ValidationError):
            validate_details(schema, {'sale_notary_name':True})
