from django.test import SimpleTestCase
from apps.crm.models import WorkflowSettings
from apps.crm.serializers import WorkflowSettingsSerializer


class AIWorkflowSettingTests(SimpleTestCase):
    def test_default_is_one_hour_and_setting_is_serialized(self):
        instance = WorkflowSettings()
        self.assertEqual(getattr(instance, 'staff_ai_refresh_hours', None), 1)
        self.assertIn('staff_ai_refresh_hours', WorkflowSettingsSerializer().fields)

    def test_only_whole_hours_from_one_to_720_are_accepted(self):
        for value in (0, -1, 721, 1.5):
            serializer = WorkflowSettingsSerializer(data={'staff_ai_refresh_hours': value}, partial=True)
            self.assertFalse(serializer.is_valid(), (value, serializer.errors))
        for value in (1, 2, 24, 720):
            serializer = WorkflowSettingsSerializer(data={'staff_ai_refresh_hours': value}, partial=True)
            self.assertTrue(serializer.is_valid(), serializer.errors)
            self.assertEqual(serializer.validated_data['staff_ai_refresh_hours'], value)
