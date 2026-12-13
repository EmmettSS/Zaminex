from copy import deepcopy
from django.test import SimpleTestCase
from django.core.exceptions import ValidationError
from apps.crm.services.sale_source_contract import sale_source_layout, shared_sale_layout, source_data
from apps.crm.services.contract_layout import validate_layout


class SharedArticlesTests(SimpleTestCase):
    def test_sale_conversion_preserves_fields_and_later_articles(self):
        before = sale_source_layout()
        after = validate_layout(shared_sale_layout(before))
        self.assertEqual(after['sections'][2:], before['sections'][2:])
        self.assertEqual([s['fields'] for s in after['sections']], [s['fields'] for s in before['sections']])
        note = next(row['text'] for row in source_data()['paragraphs'] if row['index'] == 45)
        self.assertEqual(after['shared_articles']['financial']['body'], note)
        self.assertNotIn(note, after['sections'][1]['template'])
        self.assertNotIn('shared_articles', before)
        self.assertEqual(shared_sale_layout(after), after)

    def test_invalid_shared_structure_is_rejected(self):
        layout = shared_sale_layout(sale_source_layout())
        for bad in ({}, {'parties':{'title':'x','body':''}}):
            invalid = deepcopy(layout)
            invalid['shared_articles'] = bad
            with self.assertRaises(ValidationError):
                validate_layout(invalid)

    def test_section_document_preserves_color_and_checks_text_and_tokens(self):
        layout=shared_sale_layout(sale_source_layout())
        section=layout['sections'][2]
        section['template']='شماره {{notary_number}}'
        section['template_document']={'type':'doc','content':[{'type':'paragraph','content':[{'type':'text','text':section['template'],'marks':[{'type':'textStyle','attrs':{'color':'#b91c1c'}}]}]}]}
        self.assertEqual(validate_layout(layout),layout)
        section['template']='متن متفاوت'
        with self.assertRaises(ValidationError): validate_layout(layout)

    def test_drafting_date_is_an_independent_date_not_bound_to_effective_date(self):
        from apps.crm.services.contract_details import contract_details_schema, validate_details
        layout=shared_sale_layout(sale_source_layout())
        field=next(f for section in layout['sections'] for f in section['fields'] if f['key']=='sale_effective_date')
        self.assertEqual(field['type'],'date')
        self.assertNotIn('value_source',field)
        schema=contract_details_schema()
        schema['sections']+=layout['sections']
        values={'effective_date':'2026-11-01','sale_effective_date':'2026-11-08'}
        self.assertEqual(validate_details(schema,values),values)
