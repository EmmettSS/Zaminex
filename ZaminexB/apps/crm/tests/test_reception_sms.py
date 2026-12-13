import json
from datetime import timedelta
from unittest.mock import patch
from urllib.parse import parse_qs
from django.db import transaction
from django.test import SimpleTestCase
from django.utils import timezone
from apps.accounts.models import SmsProviderSettings, StaffProfile, User
from apps.crm import models, services
from apps.crm.services import sms_notifications as sms
from .test_inquiry_workflow import InquiryFlowBase


class ReceptionSmsTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        self.config = SmsProviderSettings.get_solo()
        self.config.notification_enabled = True
        self.config.notification_public_base_url = 'https://example.test'
        self.config.save()
        StaffProfile.objects.update_or_create(user=self.manager, defaults={'mobile': '09121110001'})

    def create_lead(self, kind='inquiry', key=None):
        self.auth(self.agent2)
        url = '/crm/api/inquiries/' if kind == 'inquiry' else '/crm/api/property-cases/'
        data = {'contact': self.buyer.pk, 'sales_range': self.scope.pk, 'description': 'سرنخ آزمایشی'}
        extra = {'HTTP_IDEMPOTENCY_KEY': key} if key else {}
        response = self.client.post(url, data, format='json', **extra)
        self.assertIn(response.status_code, (200, 201), response.data)
        return response

    def rows(self):
        return models.SmsNotification.objects.filter(kind='reception')

    def test_both_lead_types_queue_without_network_and_send_to_manager(self):
        with patch.object(sms, 'send_notification', return_value='smsir') as send:
            for kind in ('property', 'inquiry'):
                self.create_lead(kind)
            send.assert_not_called()
            self.assertEqual(self.rows().count(), 2)
            self.assertTrue(all(r.payload_encrypted.startswith('enc:v2:') for r in self.rows()))
            self.assertEqual(sms.process_pending(), 2)
            self.assertEqual(send.call_count, 2)
            for call in send.call_args_list:
                self.assertEqual(call.args[1], '09121110001')
                self.assertEqual(call.args[2], 'reception')
                self.assertEqual(set(call.args[3]), {'TYPE', 'CODE'})
            self.assertEqual({c.args[3]['TYPE'] for c in send.call_args_list}, {'ثبت ملک', 'متقاضی'})

    def test_retry_of_create_and_queue_deduplicates(self):
        for kind in ('property', 'inquiry'):
            first = self.create_lead(kind, key='reception-' + kind)
            again = self.create_lead(kind, key='reception-' + kind)
            self.assertEqual(first.data['id'], again.data['id'])
        self.assertEqual(self.rows().count(), 2)

    def test_each_current_manager_gets_one_and_other_ranges_get_none(self):
        second = User.objects.create_user(username='second-reception-manager', role='RANGE_MANAGER')
        self.scope.managers.add(second)
        StaffProfile.objects.update_or_create(user=second, defaults={'mobile': '09121110002'})
        from apps.accounts.models import SalesRange
        outside = User.objects.create_user(username='outside-reception-manager', role='RANGE_MANAGER')
        other_range = SalesRange.objects.create(name='رنج دیگر آزمایشی')
        other_range.managers.add(outside)
        StaffProfile.objects.update_or_create(user=outside, defaults={'mobile': '09121110003'})
        inactive = User.objects.create_user(username='inactive-reception-manager', role='RANGE_MANAGER', is_active=False)
        self.scope.managers.add(inactive)
        StaffProfile.objects.update_or_create(user=inactive, defaults={'mobile': '09121110004'})
        self.create_lead()
        self.assertEqual(set(self.rows().values_list('recipient', flat=True)), {'09121110001', '09121110002'})
        with patch.object(sms, 'send_notification', return_value='smsir') as send:
            sms.process_pending()
            self.assertEqual(send.call_count, 2)
            sms.process_pending()
            self.assertEqual(send.call_count, 2)

    def test_queue_itself_deduplicates_even_after_unrelated_version_change(self):
        response = self.create_lead()
        subject = models.Inquiry.objects.get(pk=response.data['id'])
        sms.queue_reception(subject)
        subject.version += 1
        subject.save(update_fields=['version'])
        sms.queue_reception(subject)
        self.assertEqual(self.rows().count(), 1)

    def test_closed_lead_or_inactive_range_is_not_sent(self):
        first = self.create_lead()
        models.Inquiry.objects.filter(pk=first.data['id']).update(status='CLOSED')
        with patch.object(sms, 'send_notification') as send:
            sms.process_pending()
            send.assert_not_called()
        self.create_lead('property')
        self.scope.is_active = False
        self.scope.save()
        with patch.object(sms, 'send_notification') as send:
            sms.process_pending()
            send.assert_not_called()
        self.assertEqual(self.rows().filter(status='skipped', error_code='stale_event').count(), 2)

    def test_unknown_result_is_not_sent_again(self):
        from apps.accounts.notification_sms import SmsResultUnknown
        self.create_lead()
        with patch.object(sms, 'send_notification', side_effect=SmsResultUnknown('provider_result_unknown')) as send:
            sms.process_pending()
            sms.process_pending()
            self.assertEqual(send.call_count, 1)
        self.assertEqual(self.rows().get().status, 'unknown')

    def test_pending_lead_transfer_notifies_destination_without_duplicate_for_shared_manager(self):
        from apps.accounts.models import SalesRange
        destination = SalesRange.objects.create(name='رنج مقصد آزمایشی')
        next_manager = User.objects.create_user(username='transfer-reception-manager', role='RANGE_MANAGER')
        destination.managers.add(next_manager, self.manager)
        StaffProfile.objects.update_or_create(user=next_manager, defaults={'mobile': '09121110005'})
        for kind in ('property', 'inquiry'):
            response = self.create_lead(kind)
            model = models.Inquiry if kind == 'inquiry' else models.PropertyRegistrationRequest
            subject = model.objects.get(pk=response.data['id'])
            services.transfer_sales_range(subject, self.gm, destination, payload={'version': subject.version})
        with patch.object(sms, 'send_notification', return_value='smsir') as send:
            sms.process_pending()
            self.assertEqual(send.call_count, 4)
            identities = {(c.args[1], c.args[3]['CODE']) for c in send.call_args_list}
            self.assertEqual(len(identities), 4)
        self.assertEqual(self.rows().filter(status='skipped', error_code='stale_event').count(), 2)

    def test_rollback_discards_queue(self):
        with self.assertRaises(ValueError), transaction.atomic():
            self.create_lead()
            self.assertEqual(self.rows().count(), 1)
            raise ValueError('rollback test')
        self.assertFalse(self.rows().exists())

    def test_accepted_or_rejected_leads_are_not_sent(self):
        for kind in ('property', 'inquiry'):
            row = self.create_lead(kind)
            model = models.Inquiry if kind == 'inquiry' else models.PropertyRegistrationRequest
            model.objects.filter(pk=row.data['id']).update(lead_status='ACCEPTED' if kind == 'inquiry' else 'REJECTED')
        with patch.object(sms, 'send_notification') as send:
            sms.process_pending()
            send.assert_not_called()
        self.assertEqual(self.rows().filter(status='skipped', error_code='stale_event').count(), 2)

    def test_removed_manager_is_not_sent(self):
        self.create_lead()
        self.scope.managers.remove(self.manager)
        with patch.object(sms, 'send_notification') as send:
            sms.process_pending()
            send.assert_not_called()
        self.assertEqual(self.rows().get().error_code, 'stale_event')

    def test_auto_accepted_manager_creation_has_no_reception_sms(self):
        self.auth(self.manager)
        response = self.client.post('/crm/api/inquiries/', {'contact': self.buyer.pk, 'sales_range': self.scope.pk,
            'assigned_to': self.agent2.pk, 'due_at': (timezone.now() + timedelta(days=2)).isoformat()}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertFalse(self.rows().exists())

    def test_disabled_or_missing_mobile_is_archived_without_send(self):
        self.config.notification_enabled = False
        self.config.save()
        self.create_lead('property')
        self.assertEqual(self.rows().get().error_code, 'disabled')
        self.config.notification_enabled = True
        self.config.save()
        StaffProfile.objects.filter(user=self.manager).update(mobile='')
        self.create_lead('inquiry')
        self.assertEqual(self.rows().filter(error_code='invalid_mobile').count(), 1)
        with patch.object(sms, 'send_notification') as send:
            sms.process_pending()
            send.assert_not_called()

    def test_archive_exposes_reception_label_and_text_only_to_general_manager(self):
        self.create_lead()
        self.auth(self.gm)
        response = self.client.get('/crm/api/sms-archive/', {'kind': 'reception'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], 1)
        row = response.data['results'][0]
        self.assertEqual(row['kind_label'], 'سرنخ جدید برای کارتابل پذیرش')
        self.assertIn('کارتابل پذیرش', row['text'])
        self.assertNotIn(self.buyer.full_name, row['text'])
        self.assertNotIn('payload_encrypted', row)
        self.auth(self.manager)
        self.assertEqual(self.client.get('/crm/api/sms-archive/', {'kind': 'reception'}).status_code, 403)

    def test_provider_failure_does_not_undo_lead_creation(self):
        from apps.accounts.notification_sms import SmsSendError
        response = self.create_lead()
        with patch.object(sms, 'send_notification', side_effect=SmsSendError('provider_rejected')):
            sms.process_pending()
        self.assertTrue(models.Inquiry.objects.filter(pk=response.data['id'], lead_status='PENDING').exists())
        self.assertEqual(self.rows().get().status, 'failed')

    def test_reception_template_settings_are_saved_and_manager_only(self):
        self.auth(self.gm)
        response = self.client.patch('/crm/api/sms-settings/current/',
            {'smsir_reception_template_id': '456', 'kavenegar_reception_template_name': 'reception'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data.get('smsir_reception_template_id'), '456')
        self.assertEqual(response.data.get('kavenegar_reception_template_name'), 'reception')
        self.auth(self.manager)
        self.assertEqual(self.client.patch('/crm/api/sms-settings/current/',
            {'smsir_reception_template_id': '999'}, format='json').status_code, 403)


class ReceptionTransportTests(SimpleTestCase):
    def test_reception_uses_separate_template_with_type_and_code(self):
        from apps.accounts import notification_sms as transport
        config = SmsProviderSettings(smsir_api_key='synthetic')
        config.smsir_reception_template_id = '456'
        params = {'TYPE': 'متقاضی', 'CODE': 'ZF-1234'}
        with patch.object(transport, '_http_post', return_value=(200, '{"status":1}')) as post:
            self.assertEqual(transport.send_notification(config, '09121110001', 'reception', params), 'smsir')
        body = json.loads(post.call_args.args[1])
        self.assertEqual(body['templateId'], 456)
        self.assertEqual({p['name']: p['value'] for p in body['parameters']}, params)

    def test_reception_can_fall_back_to_its_kavenegar_template(self):
        from apps.accounts import notification_sms as transport
        config = SmsProviderSettings(smsir_api_key='synthetic', smsir_reception_template_id='456',
                                     kavenegar_api_key='backup', kavenegar_reception_template_name='reception')
        with patch.object(transport, '_http_post', side_effect=[
            transport.SmsProviderRejected('provider_rejected'), (200, '{"return":{"status":200}}')
        ]) as post:
            self.assertEqual(transport.send_notification(config, '09121110001', 'reception',
                {'TYPE': 'ثبت ملک', 'CODE': 'ZF-1234'}), 'kavenegar')
        values = parse_qs(post.call_args.args[1].decode())
        self.assertEqual(values['template'], ['reception'])
        self.assertEqual(values['token'], ['ZF-1234'])
        self.assertEqual(values['token20'], ['ثبت ملک'])
