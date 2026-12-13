from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase
from django.core.exceptions import PermissionDenied
from rest_framework.exceptions import PermissionDenied as ApiPermissionDenied
from apps.crm.services import supply_workflow as workflow


class InitialMediaAccessTests(SimpleTestCase):
    def check_access(self, status='ACTIVE', permitted=True, denied=False):
        case = SimpleNamespace(status=status)
        with patch.object(workflow.models.PropertyRegistrationRequest.objects, 'select_for_update') as query, patch.object(workflow, 'has_permission', return_value=permitted), patch.object(workflow, 'ensure_active_appraisal') as validate:
            query.return_value.filter.return_value.first.return_value = case
            if denied:
                validate.side_effect = PermissionDenied('outside assignment')
            result = workflow.guard_initial_property_media(SimpleNamespace(), SimpleNamespace())
            return result, validate.call_count

    def test_creation_upload_validates_active_assignment(self):
        self.assertEqual(self.check_access(), (True, 1))

    def test_completion_requires_regular_edit_path(self):
        self.assertEqual(self.check_access(status='COMPLETED'), (False, 0))

    def test_revocation_requires_regular_edit_path(self):
        self.assertEqual(self.check_access(permitted=False), (False, 0))

    def test_outside_assignment_is_denied(self):
        with self.assertRaises(ApiPermissionDenied):
            self.check_access(denied=True)
