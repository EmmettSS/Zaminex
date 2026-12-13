from unittest.mock import patch
from django.test import SimpleTestCase
from django.core.exceptions import ValidationError
from apps.crm.services.company_contract_text import bind_company_name, resolve_company_name, COMPANY_TOKEN
from apps.crm.services.contract_layout import validate_template, render_section


class DynamicCompanyTextTests(SimpleTestCase):
    def test_legacy_variants_bind_without_modifying_other_content(self):
        for name in ('هلدینگ گروه سرمایه گذاری کلان عمارت فردا', 'گروه سرمایه گذاری کلان عمارت فردا', 'گروه سرمایه‌گذاری کلان عمارت فردا'):
            self.assertEqual(bind_company_name({'text': 'دفتر '+name+' پایان', 'amount': 15}), {'text': 'دفتر '+COMPANY_TOKEN+' پایان', 'amount': 15})

    def test_company_setting_changes_are_reflected_without_rewriting_prose(self):
        raw = {'content': [{'text': 'دفتر '+COMPANY_TOKEN, 'marks': [{'type': 'bold'}]}]}
        self.assertEqual(resolve_company_name(raw, 'شرکت اول')['content'][0]['text'], 'دفتر شرکت اول')
        self.assertEqual(resolve_company_name(raw, 'شرکت دوم')['content'][0]['text'], 'دفتر شرکت دوم')
        self.assertEqual(raw['content'][0]['text'], 'دفتر '+COMPANY_TOKEN)
        self.assertEqual(resolve_company_name(raw, '')['content'][0]['text'], 'دفتر نام شرکت ثبت نشده')

    def test_saved_editor_text_rebinds_current_name_and_preserves_marks(self):
        doc = {'text': 'متن شرکت آزمایشی', 'marks': [{'type': 'bold'}]}
        self.assertEqual(bind_company_name(doc, 'شرکت آزمایشی'), {'text': 'متن '+COMPANY_TOKEN, 'marks': [{'type': 'bold'}]})

    def test_only_the_reserved_reference_is_accepted(self):
        section = {'fields': [], 'template': 'دفتر '+COMPANY_TOKEN}
        self.assertEqual(validate_template(section['template'], section), section['template'])
        with self.assertRaises(ValidationError):
            validate_template('{{private_name}}', section)
        with patch('apps.crm.services.company_contract_text.company_name', return_value='شرکت آزمایشی'):
            self.assertEqual(render_section(section, {}), 'دفتر شرکت آزمایشی')

    def test_normal_text_does_not_query_settings(self):
        with patch('apps.crm.services.company_contract_text.company_name', side_effect=AssertionError('unexpected query')):
            self.assertEqual(resolve_company_name({'text': 'متن عادی'}), {'text': 'متن عادی'})

    def test_company_reference_and_legacy_name_can_span_formatting_runs(self):
        doc = {'type': 'paragraph', 'content': [
            {'type': 'text', 'text': 'دفتر گروه سرمایه گذاری ', 'marks': [{'type': 'bold'}]},
            {'type': 'text', 'text': 'کلان عمارت فردا پایان'},
        ]}
        bound = bind_company_name(doc)
        self.assertEqual(''.join(n['text'] for n in bound['content']), 'دفتر '+COMPANY_TOKEN+' پایان')
        self.assertEqual(bound['content'][0]['marks'], [{'type': 'bold'}])
        split = {'type': 'paragraph', 'content': [{'type': 'text', 'text': '{{company_'}, {'type': 'text', 'text': 'name}} پایان'}]}
        self.assertEqual(''.join(n['text'] for n in resolve_company_name(split, 'شرکت آزمایشی')['content']), 'شرکت آزمایشی پایان')
