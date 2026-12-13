from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase
from apps.crm import services
from apps.crm.services.supply_workflow import notify_workflow_event


class SelfAssignmentNotificationTests(SimpleTestCase):
    def test_initial_self_assignment_is_silent(self):
        actor = SimpleNamespace(pk=7, is_active=True)
        with patch('apps.crm.services.notify_users') as send:
            services.notify(actor, 'ارجاع', 'آزمایشی', 'PROPERTY_CASE', 1, actor=actor)
        send.assert_not_called()

    def test_assignment_to_another_user_still_notifies(self):
        actor = SimpleNamespace(pk=7, is_active=True)
        recipient = SimpleNamespace(pk=8, is_active=True)
        with patch('apps.crm.services.notify_users') as send:
            services.notify(recipient, 'ارجاع', 'آزمایشی', 'PROPERTY_CASE', 1, actor=actor)
        self.assertEqual(send.call_args.args[0], [recipient])

    def test_reassignment_excludes_actor_but_preserves_other_recipients(self):
        actor = SimpleNamespace(pk=7, is_active=True)
        other = SimpleNamespace(pk=8, is_active=True)
        with patch('apps.crm.services.supply_workflow.notify_users') as send:
            notify_workflow_event([actor, other], title='ارجاع', message='آزمایشی', metadata={}, event_key_prefix='test', actor=actor)
        self.assertEqual(send.call_args.args[0], [other])

    def test_unrelated_events_without_actor_still_notify(self):
        recipient = SimpleNamespace(pk=7, is_active=True)
        with patch('apps.crm.services.supply_workflow.notify_users') as send:
            notify_workflow_event([recipient], title='مهلت', message='آزمایشی', metadata={}, event_key_prefix='test')
        send.assert_called_once()
