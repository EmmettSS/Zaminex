from apps.common.test_deal_schemas import behavior_policy_for_test
import re
from copy import deepcopy
from types import SimpleNamespace
from django.test import SimpleTestCase
from django.core.exceptions import ValidationError
from apps.crm.services.sale_source_contract import source_data, sale_source_layout, ARTICLE_RANGES, PARAGRAPH_FIELDS
from apps.crm.services.contract_layout import validate_layout
from apps.crm.services.contract_details import schema_for


class ExactSaleSourceTests(SimpleTestCase):
    def test_every_article_and_clause_round_trips_to_the_original_text(self):
        original={row['index']:row['text'] for row in source_data()['paragraphs']}
        layout=validate_layout(sale_source_layout())
        self.assertEqual(layout['document']['party_title'],original[0])
        self.assertEqual(layout['document']['witness_statement'],original[92])
        self.assertEqual(len(layout['sections']),7)
        for section,(start,end) in zip(layout['sections'],ARTICLE_RANGES):
            self.assertEqual(section['title'],original[start])
            substitutions={'company_name':'هلدینگ گروه سرمایه گذاری کلان عمارت فردا'}
            for index in range(start+1,end):
                if index not in original:continue
                for definition,blank in zip(PARAGRAPH_FIELDS.get(index,[]),re.findall(r'\.{4,}',original[index])):
                    substitutions[definition[0]]=blank
            if start==36:substitutions.update(postal_code='4847170274',ownership_share='ششدانگ')
            if start==40:substitutions['sale_payment_1_bank']='مسکن'
            restored=re.sub(r'{{(\w+)}}',lambda match:substitutions[match[1]],section['template'])
            self.assertEqual(restored,'\n'.join(original[index] for index in range(start+1,end) if index in original))

    def test_effects_is_an_ordinary_dynamic_section_with_the_full_source_body(self):
        section=sale_source_layout()["sections"][4]
        self.assertNotIn("placement",section)
        self.assertNotIn("general_terms",section)
        general={"title":section["title"],"body":section["template"]}
        self.assertEqual(general['title'],'ماده ۶- آثار قرارداد')
        self.assertIn('21- از مفاد سند مطلع شدم',general['body'])
        self.assertIn('3- کلیه خیارات',general['body'])
        self.assertIn('{{seller_daily_penalty}}',general['body'])
        self.assertNotIn('ثبت و چاپ این قرارداد در سامانه داخلی',general['body'])

    def test_invalid_bindings_and_duplicate_tab_targets_are_rejected(self):
        for value in ('private.secret',[],None):
            layout=sale_source_layout();layout['sections'][0]['fields'][0]['value_source']=value
            with self.assertRaises(ValidationError):validate_layout(layout)
        layout=sale_source_layout();layout['sections'][3]['placement']='subject'
        with self.assertRaises(ValidationError):validate_layout(layout)

    def test_contract_keeps_its_snapshot_when_sale_settings_change(self):
        old={'financial_title':'مالی آزمایشی ثابت', 'sections':[]}
        version=SimpleNamespace(behavior_snapshot=behavior_policy_for_test('SALE'),rules={},contract_configuration=SimpleNamespace(layout=sale_source_layout()))
        contract=SimpleNamespace(details_schema_snapshot={'sections':[],'party_fields':[],'layout':deepcopy(old)},deal_type_version=version)
        self.assertEqual(schema_for(contract)['layout'],old)

    def test_source_fields_are_saved_by_the_existing_dynamic_validation(self):
        from apps.crm.services.contract_details import contract_details_schema, validate_details
        snapshot=contract_details_schema();snapshot['layout']=sale_source_layout()
        version=SimpleNamespace(behavior_snapshot=behavior_policy_for_test('SALE'),rules={})
        contract=SimpleNamespace(details_schema_snapshot=snapshot,deal_type_version=version)
        values={'seller_daily_penalty':'25000','sale_notary_name':'نام آزمایشی','postal_code':'1234567890','ownership_share':'سه دانگ'}
        self.assertEqual(validate_details(schema_for(contract),values),values)
