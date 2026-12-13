import json
from contextlib import nullcontext
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase

from apps.accounts import notification_sms
from apps.accounts.models import SmsProviderSettings
from apps.crm.services import sms_notifications as queue


class ExpertNotificationFormatTests(SimpleTestCase):
    def test_worker_sends_type_and_code_for_new_and_legacy_rows(self):
        config = SmsProviderSettings(
            notification_enabled=True, smsir_api_key='synthetic',
            smsir_expert_template_id='123', notification_public_base_url='',
        )
        for subject_type, label in queue.EXPERT_TYPES.items():
            for legacy in (False, True):
                values = {'CODE': 'ZF-42'}
                if legacy:
                    values['URL'] = 'https://example.test/app/crm/inquiries/42/'
                else:
                    values['TYPE'] = label
                row = SimpleNamespace(
                    pk=71, kind='expert', subject_type=subject_type, subject_id=42,
                    recipient='09121111111', payload_encrypted='', save=MagicMock(),
                )
                manager = MagicMock()
                manager.select_for_update.return_value.filter.return_value.order_by.return_value.first.side_effect = [row, None]
                with self.subTest(subject_type=subject_type, legacy=legacy), patch.object(
                    queue.models.SmsNotification, 'objects', manager
                ), patch.object(queue.transaction, 'atomic', side_effect=nullcontext), patch.object(
                    queue.SmsProviderSettings, 'get_solo', return_value=config
                ), patch.object(queue, '_is_current', return_value=True), patch.object(
                    queue, 'payload', return_value=values
                ), patch.object(queue, 'encrypt_secret', side_effect=lambda value: value), patch(
                    'apps.notifications.policy.enabled', return_value=True
                ), patch.object(
                    notification_sms, '_http_post', return_value=(200, '{"status":1}')
                ) as post:
                    self.assertEqual(queue.process_pending(), 1)
                self.assertEqual(json.loads(post.call_args.args[1])['parameters'], [
                    {'name': 'TYPE', 'value': label}, {'name': 'CODE', 'value': 'ZF-42'},
                ])
                self.assertEqual(json.loads(row.payload_encrypted), {'TYPE': label, 'CODE': 'ZF-42'})
                self.assertEqual(row.status, 'sent')

    def test_archive_preserves_old_text_and_renders_new_format(self):
        row = SimpleNamespace(kind='expert')
        for label in queue.EXPERT_TYPES.values():
            with patch.object(queue, 'payload', return_value={'TYPE': label, 'CODE': 'ZF-42'}):
                self.assertEqual(queue.message(row), f'درخواست {label} با کد ZF-42 به شما ارجاع شد.')
        with patch.object(queue, 'payload', return_value={'CODE': 'ZF-42'}):
            self.assertEqual(queue.message(row), 'درخواست با کد ZF-42 به شما ارجاع شد.')
        with patch.object(queue, 'payload', return_value={'CODE': 'ZF-42', 'URL': '/old/'}):
            self.assertIn('/old/', queue.message(row))

    def test_assignment_queues_type_for_both_case_models(self):
        for model, label in (
            (queue.models.Inquiry, 'متقاضی جدید'),
            (queue.models.PropertyRegistrationRequest, 'ثبت ملک جدید'),
        ):
            subject = model(pk=42, code='ZF-42', assigned_to_id=8, version=3)
            with self.subTest(model=model.__name__), patch.object(
                queue.StaffProfile.objects, 'filter'
            ) as profiles, patch.object(queue, 'contact_mobile', return_value='09122222222'), patch.object(
                model, 'contact'
            ), patch.object(queue, '_queue') as enqueue:
                profiles.return_value.first.return_value = SimpleNamespace(
                    mobile='09121111111', full_name='کارشناس آزمایشی',
                )
                queue.queue_assignment(subject)
            self.assertEqual(enqueue.call_count, 2)
            self.assertEqual(enqueue.call_args_list[1].args[0], 'expert')
            self.assertEqual(enqueue.call_args_list[1].args[4], {'TYPE': label, 'CODE': 'ZF-42'})
