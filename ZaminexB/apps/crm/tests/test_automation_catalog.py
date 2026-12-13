from types import SimpleNamespace
from django.test import SimpleTestCase
from django.core.exceptions import ValidationError


class AutomationCatalogTests(SimpleTestCase):
    def test_catalog_and_human_defaults(self):
        from apps.crm.automation import catalog, work_spec
        policy = SimpleNamespace(automation_preferences={}, automatic_followups_enabled=True, automatic_tasks_enabled=True)
        rows = catalog()
        self.assertEqual(len({r['key'] for r in rows}), len(rows))
        self.assertTrue(all(r['group'] and r['title'] and r['description'] for r in rows))
        spec = work_spec('inquiry_search', 'followup', {'code': 'ZF-1206', 'district': 'گلستان', 'deal_type': 'فروش', 'range': 'فروش'}, policy)
        self.assertIn('فروش', spec['title'])
        self.assertNotIn('ارجاع مستقل', spec['description'])
        self.assertNotIn('#', spec['description'])

    def test_channel_switch_and_templates_are_independent(self):
        from apps.crm.automation import work_spec
        policy = SimpleNamespace(automation_preferences={'followup.viewing_schedule': {'enabled': False}, 'task.viewing_schedule': {'title': 'بازدید برای #code#', 'description': 'ملک: #listing#'}}, automatic_followups_enabled=True, automatic_tasks_enabled=True)
        self.assertFalse(work_spec('viewing_schedule', 'followup', {}, policy)['enabled'])
        self.assertEqual(work_spec('viewing_schedule', 'task', {'code':'ZF-1206','listing':'آپارتمان'}, policy)['title'], 'بازدید برای ZF-1206')
        policy.automatic_tasks_enabled = False
        self.assertFalse(work_spec('viewing_schedule', 'task', {}, policy)['enabled'])

    def test_invalid_preferences_and_template_tags_rejected(self):
        from apps.crm.automation import validate_preferences
        for value in [[], {'oops': {}}, {'task.viewing_schedule': {'enabled': 'yes'}}, {'task.viewing_schedule': {'title': '#secret#'}}, {'task.viewing_schedule': {'title': ''}}]:
            with self.subTest(value=value), self.assertRaises(ValidationError): validate_preferences(value)

    def test_settings_serializer_exposes_catalog_and_rejects_bad_templates(self):
        from apps.crm.serializers import WorkflowNotificationsSerializer
        from apps.crm.models import WorkflowSettings
        data = WorkflowNotificationsSerializer(WorkflowSettings()).data
        self.assertTrue(data['automation_catalog'])
        serializer = WorkflowNotificationsSerializer(data={'automation_preferences': {'task.viewing_schedule': {'title':'#secret#'}}}, partial=True)
        self.assertFalse(serializer.is_valid())
