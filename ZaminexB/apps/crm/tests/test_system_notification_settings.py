from django.contrib.auth.models import Group
from django.test import TestCase
from apps.common.testing import CRMAPIClient as APIClient
from apps.accounts.models import User
from apps.crm.models import WorkflowSettings
from apps.notifications.models import Notification
from apps.notifications.services import notify_users


class SystemNotificationSettingsTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username='آزمایشی-admin', role='ADMIN')
        group, _ = Group.objects.get_or_create(name='GENERAL_MANAGER')
        self.admin.groups.add(group)
        self.agent = User.objects.create_user(username='آزمایشی-agent', role='AGENT')
        self.client = APIClient()
        self.url = '/crm/api/workflow-settings/notifications/'

    def test_disabled_type_blocks_new_but_preserves_history_and_other_types(self):
        notify_users([self.agent], notification_type='task_assigned', title='آزمایشی', message='')
        settings = WorkflowSettings.load()
        settings.notification_preferences = {'task_assigned': False}
        settings.save()
        notify_users([self.agent, self.admin], notification_type='task_assigned', title='آزمایشی تازه', message='')
        notify_users([self.agent], notification_type='ticket_created', title='آزمایشی تیکت', message='')
        self.assertEqual(Notification.objects.filter(type='task_assigned').count(), 1)
        self.assertEqual(Notification.objects.filter(type='ticket_created').count(), 1)

    def test_only_general_manager_can_read_and_write(self):
        self.client.force_authenticate(self.agent)
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.assertEqual(self.client.patch(self.url, {'automatic_tasks_enabled': False}, format='json').status_code, 403)

    def test_catalog_and_persisted_switches(self):
        self.client.force_authenticate(self.admin)
        response = self.client.patch(self.url, {'notification_preferences': {'task_assigned': False, 'sms.listing': False}, 'automatic_followups_enabled': False, 'automatic_tasks_enabled': False}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        data = self.client.get(self.url).data
        self.assertFalse(data['automatic_tasks_enabled'])
        self.assertFalse(data['automatic_followups_enabled'])
        self.assertFalse(data['notification_preferences']['sms.listing'])
        internal = {item['key'] for item in data['notification_catalog'] if item['channel'] == 'internal' and not item['key'].startswith('event.')}
        self.assertEqual(internal, set(Notification.NotificationType.values))
        self.assertTrue(all(item['description'] for item in data['notification_catalog']))

    def test_unknown_key_and_non_boolean_are_rejected(self):
        self.client.force_authenticate(self.admin)
        for value in ({'unknown': True}, {'task_assigned': 'false'}, [], {'task_assigned': 0}):
            response = self.client.patch(self.url, {'notification_preferences': value}, format='json')
            self.assertEqual(response.status_code, 400, response.data)

    def test_single_recipient_path_and_reenable_do_not_replay_history(self):
        from apps.notifications.services import create_notification
        settings = WorkflowSettings.load()
        settings.notification_preferences = {'ticket_reply': False}
        settings.save()
        create_notification(user=self.agent, type='ticket_reply', title='آزمایشی خاموش', message='')
        self.assertFalse(Notification.objects.exists())
        settings.notification_preferences = {'ticket_reply': True}
        settings.save()
        self.assertFalse(Notification.objects.exists())
        create_notification(user=self.agent, type='ticket_reply', title='آزمایشی روشن', message='')
        self.assertEqual(Notification.objects.count(), 1)

    def test_model_rejects_invalid_preferences_for_admin_forms(self):
        from django.core.exceptions import ValidationError
        settings = WorkflowSettings.load()
        settings.notification_preferences = {'task_assigned': 'false'}
        with self.assertRaises(ValidationError):
            settings.full_clean()


from .test_inquiry_workflow import InquiryFlowBase
from apps.followups.models import FollowUp
from apps.tasks.models import Task


class GlobalAutomationTests(InquiryFlowBase):
    def prepare(self):
        inquiry = self.create_accepted_inquiry()
        self.assertEqual(self.save_needs(inquiry).status_code, 200)
        return inquiry

    def test_followup_switch_off_keeps_introduction_and_skips_only_automatic_followup(self):
        inquiry = self.prepare()
        settings = WorkflowSettings.load()
        settings.automatic_followups_enabled = False
        settings.save()
        intro = self.introduced(inquiry, interested=False)
        self.assertIsNotNone(intro.pk)
        self.assertFalse(FollowUp.objects.filter(inquiry=inquiry).exists())

    def test_task_switch_off_keeps_followup_without_linked_task(self):
        inquiry = self.prepare()
        settings = WorkflowSettings.load()
        settings.automatic_tasks_enabled = False
        settings.save()
        previous_tasks = set(Task.objects.filter(inquiry=inquiry).values_list('pk', flat=True))
        self.introduced(inquiry, interested=False)
        followup = FollowUp.objects.get(inquiry=inquiry)
        self.assertIsNone(followup.linked_task_id)
        self.assertEqual(set(Task.objects.filter(inquiry=inquiry).values_list('pk', flat=True)), previous_tasks)

    def test_disabled_sms_kind_marks_queue_skipped(self):
        from apps.accounts.models import SmsProviderSettings
        from apps.crm.services.sms_notifications import _queue
        inquiry = self.prepare()
        config = SmsProviderSettings.get_solo()
        config.notification_enabled = True
        config.save()
        settings = WorkflowSettings.load()
        settings.notification_preferences = {'sms.assignment': False}
        settings.save()
        _queue('assignment', 'inquiry', inquiry, '09121111111', {}, 'آزمایشی-disabled')
        from apps.crm.models import SmsNotification
        row = SmsNotification.objects.get(event_key='آزمایشی-disabled')
        self.assertEqual(row.status, 'skipped')
        self.assertEqual(row.error_code, 'disabled')

    def test_disabling_sms_after_queue_prevents_transport(self):
        from unittest.mock import patch
        from apps.accounts.models import SmsProviderSettings
        from apps.crm.models import SmsNotification
        from apps.crm.services.sms_notifications import _queue, process_pending
        inquiry = self.prepare()
        config = SmsProviderSettings.get_solo()
        config.notification_enabled = True
        config.save()
        _queue('assignment', 'inquiry', inquiry, '09121111111', {}, 'آزمایشی-queued')
        settings = WorkflowSettings.load()
        settings.notification_preferences = {'sms.assignment': False}
        settings.save()
        with patch('apps.crm.services.sms_notifications.send_notification') as send:
            process_pending()
        send.assert_not_called()
        row = SmsNotification.objects.get(event_key='آزمایشی-queued')
        self.assertEqual(row.status, 'skipped')
        self.assertEqual(row.error_code, 'disabled')

    def test_listing_template_persists_and_is_protected(self):
        template = '#deal_type#، #property_type#، #area#، #region#'
        self.client.force_authenticate(self.admin)
        response = self.client.patch(self.url, {'listing_sms_title_template': template}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(self.client.get(self.url).data['listing_sms_title_template'], template)
        self.assertEqual(WorkflowSettings.load().listing_sms_title_template, template)
        response = self.client.patch(self.url, {'listing_sms_title_template': '#title#'}, format='json')
        self.assertEqual(response.status_code, 400)
        self.client.force_authenticate(self.agent)
        self.assertEqual(self.client.patch(self.url, {'listing_sms_title_template': '#area#'}, format='json').status_code, 403)
