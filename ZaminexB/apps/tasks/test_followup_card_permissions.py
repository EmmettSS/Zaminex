from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase
from apps.tasks.serializers import TaskSerializer


class FollowupCardPermissionsTests(SimpleTestCase):
    def test_uses_followup_permission_for_request_user(self):
        user = SimpleNamespace(pk=7)
        followup = object()
        serializer = TaskSerializer(context={"request": SimpleNamespace(user=user)})
        serializer._followup_reschedule_permissions = (True, False)
        for allowed in (True, False):
            with self.subTest(allowed=allowed), patch(
                "apps.crm.services.followup_workflow.can_reschedule_follow_up", return_value=allowed
            ) as permission:
                self.assertEqual(serializer.get_followupCanReschedule(SimpleNamespace(linked_followup=followup)), allowed)
                permission.assert_called_once_with(user, followup, permissions=(True, False))

    def test_no_followup_means_no_followup_postpone(self):
        self.assertFalse(TaskSerializer().get_followupCanReschedule(SimpleNamespace()))

    def test_field_is_read_only(self):
        self.assertTrue(TaskSerializer().fields["followupCanReschedule"].read_only)
