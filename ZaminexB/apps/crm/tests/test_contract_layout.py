from types import SimpleNamespace
from django.test import SimpleTestCase
from django.core.exceptions import ValidationError
from apps.crm.services.contract_layout import default_layout, layout_for_version, render_section, validate_section_templates


class ContractLayoutTests(SimpleTestCase):
    def test_base_layout_is_neutral_until_sections_are_explicitly_configured(self):
        self.assertEqual(default_layout(), {'financial_title':'شرایط مالی', 'sections':[]})
        self.assertEqual(layout_for_version(SimpleNamespace(rules={})), default_layout())

    def delivery_layout(self):
        return {'financial_title':'شرایط مالی', 'sections':[{'key':'delivery', 'title':'تحویل', 'fields':[{'key':'handover_date','label':'تاریخ تحویل','type':'date'}, {'key':'handover_conditions','label':'شرایط تحویل','type':'text'}], 'template':'تحویل {{handover_date}}؛ {{handover_conditions}}'}]}

    def test_templates_render_missing_values_explicitly_and_reject_unknown_placeholders(self):
        section = self.delivery_layout()['sections'][0]
        text = render_section(section, {'handover_date':'2026-11-06'})
        self.assertNotIn('{{', text)
        self.assertIn('ثبت نشده', text)
        self.assertEqual(validate_section_templates(None, {'delivery':'تحویل {{handover_date}}'}, self.delivery_layout())['delivery'], 'تحویل {{handover_date}}')
        for templates in [{'delivery':'{{secret}}'}, {'unknown':'متن'}, {'delivery':'{{invalid'}]:
            with self.assertRaises(ValidationError):
                validate_section_templates(None, templates, self.delivery_layout())

    def test_version_layout_is_backend_owned_and_customizable(self):
        layout = self.delivery_layout()
        layout['sections'][0]['title'] = 'تحویل و انتقال آزمایشی'
        version = SimpleNamespace(rules={'contract_layout':layout})
        self.assertEqual(layout_for_version(version)['sections'][0]['title'], 'تحویل و انتقال آزمایشی')
