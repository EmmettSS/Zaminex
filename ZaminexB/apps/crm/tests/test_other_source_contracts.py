import re
from copy import deepcopy
from django.test import SimpleTestCase
from django.core.exceptions import ValidationError
from apps.crm.services.other_source_contracts import source_layout, source_data, HEADINGS
from apps.crm.services.contract_layout import validate_layout
from apps.crm.services.contract_details import contract_details_schema, validate_details
from apps.crm.services.contract_rich_text import contract_article_keys
from apps.crm.services.sale_source_contract import shared_sale_layout, sale_source_layout


class OtherSourceContractTests(SimpleTestCase):
    def test_each_source_has_distinct_articles_and_shared_policies(self):
        for family, count, witnesses in [('RENT',7,'2'),('PRE_SALE',10,'4'),('PARTNERSHIP',25,'3')]:
            layout = source_layout(family)
            self.assertEqual(len(layout['sections']),count)
            self.assertEqual(layout['document']['witness_count'],witnesses)
            self.assertEqual(len(layout['document']['source_sha256']),64)
            self.assertEqual([s['title'] for s in layout['sections']], [source_data(family)['paragraphs'][i]['text'] for i in HEADINGS[family]])
            self.assertEqual(sum(s.get('placement')=='subject' for s in layout['sections']),1)
            self.assertEqual(sum(s.get('placement')=='financial' for s in layout['sections']),1)
            self.assertEqual(len(contract_article_keys({'layout':layout})),count)

    def test_rent_duration_and_presale_specifications_stay_before_financial_article(self):
        for family, title in [('RENT','مدت اجاره'),('PRE_SALE','مشخصات مورد معامله')]:
            sections = source_layout(family)['sections']
            self.assertIn(title,sections[1]['title'])
            self.assertIsNone(sections[1].get('placement'))
            self.assertEqual(sections[2]['placement'],'financial')

    def test_sample_people_projects_prices_and_office_identity_are_not_installed(self):
        for family in ('RENT','PRE_SALE','PARTNERSHIP'):
            layout = source_layout(family)
            text = '\n'.join(s['template'] for s in layout['sections'])
            for sample in ('کلان عمارت','کلان فردا','مشاورین عمارت','عدالت','3110','1310','ساری','جویبار','سعدی صالحی نیا','150 میلیارد','80 میلیارد','35 میلیارد','54 هزار','780 هزار','540 هزار','39S UTM','01/08/1404','1000140409'):
                self.assertNotIn(sample,text)
            self.assertIn('{{company_name}}',text)
            self.assertIn('{{company_city}}',text)
            self.assertIn('{{company_guild_id}}',text)
            self.assertNotRegex(text,r'\.{4,}')
            self.assertFalse(any(f['label'].startswith('تکمیل بند') for s in layout['sections'] for f in s['fields']))

    def test_all_manual_dates_and_amounts_are_validated_and_drafting_date_is_independent(self):
        for family in ('RENT','PRE_SALE','PARTNERSHIP'):
            layout=source_layout(family)
            schema=contract_details_schema()
            schema['sections'].extend(layout['sections'])
            date=next(f for s in layout['sections'] for f in s['fields'] if f['key']=='sale_effective_date')
            self.assertEqual(date['type'],'date')
            self.assertNotIn('value_source',date)
            self.assertEqual(validate_details(schema,{'sale_effective_date':'2026-11-08'})['sale_effective_date'],'2026-11-08')
            with self.assertRaises(ValidationError):validate_details(schema,{'sale_effective_date':'1405/08/17'})

    def test_duplicate_placements_unknown_bindings_and_excessive_sections_still_fail(self):
        for change in ('placement','binding','count'):
            layout=source_layout('RENT')
            if change=='placement':layout['sections'][-1]['placement']='financial'
            elif change=='binding':layout['sections'][0]['fields'][0]['value_source']='private.secret'
            else:layout['sections']*=5
            with self.assertRaises(ValidationError):validate_layout(layout)

    def test_sale_source_is_unchanged_and_old_maximum_is_not_used_for_partnership(self):
        sale=validate_layout(shared_sale_layout(sale_source_layout()))
        self.assertEqual(len(sale['sections']),7)
        self.assertEqual(sale['sections'][1]['placement'],'financial')
        self.assertGreater(len(source_layout('PARTNERSHIP')['sections']),8)
        self.assertEqual(sum('شرایط فسخ' in s['title'] for s in source_layout('PARTNERSHIP')['sections']),1)
