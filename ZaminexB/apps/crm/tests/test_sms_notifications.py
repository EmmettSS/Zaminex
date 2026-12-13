import json
from datetime import timedelta
from unittest.mock import patch
from urllib.parse import parse_qs
from django.test import SimpleTestCase
from django.db import transaction
from django.utils import timezone
from apps.accounts.models import SmsProviderSettings, StaffProfile
from apps.crm import models, services
from .test_inquiry_workflow import InquiryFlowBase
from apps.crm.services.sms_notifications import process_pending

class NotificationTransportTests(SimpleTestCase):
    def test_notification_transport_and_fallback(self):
        from apps.accounts import notification_sms as sms
        self.assertTrue(hasattr(sms, 'send_notification'), 'Notification transport missing')
        config = SmsProviderSettings(smsir_api_key='test-key', kavenegar_api_key='test-backup')
        config.smsir_assignment_template_id = '123'
        config.kavenegar_assignment_template_name = 'assignment'
        params = {'CODE':'ZF-1', 'EXPERT':'کارشناس آزمایشی', 'PHONE':'09122222222'}
        with patch.object(sms, '_http_post', return_value=(200, '{"status":1}')) as post:
            self.assertEqual(sms.send_notification(config, '09121111111', 'assignment', params), 'smsir')
        self.assertEqual(json.loads(post.call_args.args[1])['templateId'], 123)
        self.assertEqual({p['name']:p['value'] for p in json.loads(post.call_args.args[1])['parameters']}, params)
        with patch.object(sms, '_http_post', side_effect=[sms.SmsProviderRejected('provider_rejected'), (200, '{"return":{"status":200}}')]) as post:
            self.assertEqual(sms.send_notification(config, '09121111111', 'assignment', params), 'kavenegar')
        payload = parse_qs(post.call_args.args[1].decode())
        self.assertEqual(payload['token20'], ['کارشناس آزمایشی'])
        self.assertEqual(payload['token2'], ['09122222222'])
        self.assertEqual(payload['template'], ['assignment'])

class AssignmentSmsTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        StaffProfile.objects.update_or_create(user=self.agent2, defaults={'full_name':'کارشناس آزمایشی', 'mobile':'09123333333'})
        config = SmsProviderSettings.get_solo()
        config.notification_enabled = True
        config.notification_public_base_url = 'https://example.test'
        config.save()

    def case(self, model=models.Inquiry):
        return model.objects.create(contact=self.buyer, created_by=self.agent, sales_range=self.scope, lead_status='ACCEPTED')

    def assign(self, case):
        return services.assign_case(case, self.manager, self.agent2, timezone.now()+timedelta(days=2))

    def test_both_case_types_send_customer_and_expert_after_commit(self):
        self.assertTrue(hasattr(models, 'SmsNotification'), 'SMS tracking missing')
        with patch('apps.crm.services.sms_notifications.send_notification', return_value='smsir') as send:
            for model in (models.Inquiry, models.PropertyRegistrationRequest):
                case = self.case(model)
                with self.captureOnCommitCallbacks(execute=True), transaction.atomic():
                    self.assign(case)
                self.assertEqual(send.call_count, 2 if model == models.PropertyRegistrationRequest else 0)
                process_pending()
                self.assertEqual(models.SmsNotification.objects.filter(status='sent').count(), send.call_count)
            self.assertEqual(send.call_count, 4)
            self.assertEqual(send.call_args_list[0].args[1], '09122222222')
            self.assertEqual(send.call_args_list[0].args[3]['EXPERT'], 'کارشناس آزمایشی')
            self.assertEqual(send.call_args_list[1].args[1], '09123333333')
            for index, label in ((1, 'متقاضی جدید'), (3, 'ثبت ملک جدید')):
                self.assertEqual(send.call_args_list[index].args[3]['TYPE'], label)
                self.assertNotIn('URL', send.call_args_list[index].args[3])

    def test_same_assignee_no_duplicate_and_rollback_no_sms(self):
        self.assertTrue(hasattr(models, 'SmsNotification'), 'SMS tracking missing')
        case = self.case()
        with patch('apps.crm.services.sms_notifications.send_notification', return_value='smsir') as send:
            with self.captureOnCommitCallbacks(execute=True), transaction.atomic():
                self.assign(case)
                self.assign(case)
            self.assertEqual(send.call_count, 0)
            process_pending()
            self.assertEqual(send.call_count, 2)
            try:
                with self.captureOnCommitCallbacks(execute=True), transaction.atomic():
                    self.assign(self.case())
                    raise ValueError('rollback')
            except ValueError:
                pass
            self.assertEqual(send.call_count, 2)

    def test_failure_does_not_undo_assignment_and_no_secrets_stored(self):
        self.assertTrue(hasattr(models, 'SmsNotification'), 'SMS tracking missing')
        from apps.accounts.sms import SmsSendError
        self.buyer.phones.all().delete()
        case = self.case()
        with patch('apps.crm.services.sms_notifications.send_notification', side_effect=SmsSendError('secret')):
            with self.captureOnCommitCallbacks(execute=True):
                self.assign(case)
            process_pending()
        case.refresh_from_db()
        self.assertEqual(case.assigned_to_id, self.agent2.pk)
        self.assertEqual(set(models.SmsNotification.objects.values_list('status', flat=True)), {'skipped','failed'})
        self.assertNotIn('secret', str(list(models.SmsNotification.objects.values())))

    def test_share_creation_sends_once_get_and_repeated_key_do_not_send(self):
        self.assertTrue(hasattr(models, 'SmsNotification'), 'SMS tracking missing')
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        self.introduced(inquiry)
        self.auth(self.agent2)
        with patch('apps.crm.services.sms_notifications.send_notification', return_value='smsir') as send:
            with self.captureOnCommitCallbacks(execute=True):
                url = f'/crm/api/inquiries/{inquiry.pk}/share-link/'
                response = self.client.post(url, {}, format='json', HTTP_IDEMPOTENCY_KEY='sms-test')
                again = self.client.post(url, {}, format='json', HTTP_IDEMPOTENCY_KEY='sms-test')
                self.client.get(url)
            self.assertEqual(response.status_code, 200, response.content)
            self.assertEqual(response.data['url'], again.data['url'])
            self.assertEqual(send.call_count, 0)
            models.SmsNotification.objects.exclude(kind='share').delete()
            process_pending()
            self.assertEqual(send.call_count, 1)
            self.assertEqual(send.call_args.args[3]['CODE'], inquiry.code)
            self.assertTrue(send.call_args.args[3]['URL'].endswith(response.data['url'].split('/offers/')[-1]))
            self.assertEqual(send.call_args.args[2], 'share')

    def test_archive_and_settings_are_manager_only_and_never_expose_keys(self):
        case = self.case()
        self.assign(case)
        for user in (self.agent, self.manager):
            self.auth(user)
            self.assertEqual(self.client.get('/crm/api/sms-archive/').status_code, 403)
            self.assertEqual(self.client.get('/crm/api/sms-settings/current/').status_code, 403)
            self.assertEqual(self.client.patch('/crm/api/sms-settings/current/', {'smsir_assignment_template_id':'123'}, format='json').status_code, 403)
        self.auth(self.gm)
        response = self.client.get('/crm/api/sms-archive/')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data['count'], 2)
        self.assertIn('کارشناس آزمایشی', response.data['results'][1]['text'])
        self.assertNotIn('payload_encrypted', response.data['results'][0])
        config = self.client.patch('/crm/api/sms-settings/current/', {'smsir_assignment_template_id':'123', 'kavenegar_share_template_name':'offers'}, format='json')
        self.assertEqual(config.status_code, 200, config.content)
        self.assertEqual(config.data['smsir_assignment_template_id'], '123')
        self.assertNotIn('smsir_api_key', config.data)
        self.assertEqual(self.client.patch('/crm/api/sms-settings/current/', {'notification_public_base_url':'https://example.test/path'}, format='json').status_code, 400)

    def test_old_assignment_skipped_when_new_expert_is_assigned(self):
        from apps.crm.services.sms_notifications import process_pending
        StaffProfile.objects.update_or_create(user=self.agent, defaults={'full_name':'کارشناس دوم آزمایشی','mobile':'09124444444'})
        case = self.case(models.PropertyRegistrationRequest)
        self.assign(case)
        services.change_assignee(case, self.manager, self.agent, timezone.now()+timedelta(days=2))
        services.change_assignee(case, self.manager, self.agent2, timezone.now()+timedelta(days=2))
        with patch('apps.crm.services.sms_notifications.send_notification', return_value='smsir') as send:
            self.assertEqual(process_pending(), 6)
            self.assertEqual(send.call_count, 2)
        self.assertEqual(models.SmsNotification.objects.filter(status='skipped',error_code='stale_event').count(), 4)

    def test_revoked_share_not_sent_and_processing_row_not_claimed_twice(self):
        from apps.crm.services.sms_notifications import process_pending
        from apps.crm.services.inquiry_shares import create_share, revoke_shares
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        self.introduced(inquiry)
        create_share(inquiry.pk, self.agent2, 'revoked-sms-test')
        revoke_shares(inquiry.pk, self.agent2)
        models.SmsNotification.objects.exclude(kind='share').update(status='processing')
        with patch('apps.crm.services.sms_notifications.send_notification') as send:
            self.assertEqual(process_pending(), 1)
            self.assertEqual(process_pending(), 0)
            send.assert_not_called()
        self.assertTrue(models.SmsNotification.objects.filter(kind='share',status='skipped',error_code='stale_event').exists())


    def test_stuck_worker_result_becomes_unknown_without_resending(self):
        case = self.case()
        self.assign(case)
        models.SmsNotification.objects.update(status='processing', started_at=timezone.now()-timedelta(minutes=6))
        with patch('apps.crm.services.sms_notifications.send_notification') as send:
            self.assertEqual(process_pending(), 0)
            send.assert_not_called()
        self.assertEqual(models.SmsNotification.objects.filter(status='unknown').count(), 2)

    def test_manager_direct_creation_queues_without_network_and_payload_is_encrypted(self):
        self.auth(self.manager)
        with patch('apps.crm.services.sms_notifications.send_notification') as send:
            response = self.client.post('/crm/api/inquiries/', {'contact':self.buyer.pk,'sales_range':self.scope.pk,'description':'درخواست آزمایشی پیامک','assigned_to':self.agent2.pk,'due_at':(timezone.now()+timedelta(days=2)).isoformat()}, format='json')
            self.assertEqual(response.status_code, 201, response.content)
            send.assert_not_called()
        rows = models.SmsNotification.objects.filter(subject_id=response.data['id'])
        self.assertEqual(rows.count(), 2)
        self.assertEqual(set(rows.values_list('status',flat=True)), {'pending'})
        self.assertTrue(all(row.payload_encrypted.startswith('enc:v2:') for row in rows))


class NotificationTimeoutTests(SimpleTestCase):
    def test_ambiguous_timeout_does_not_send_duplicate_via_backup(self):
        from apps.accounts import notification_sms as sms
        config = SmsProviderSettings(smsir_api_key='test', kavenegar_api_key='backup', smsir_share_template_id='123', kavenegar_share_template_name='offers')
        with patch.object(sms, '_http_post', side_effect=sms.SmsSendError('connection timeout')) as post:
            with self.assertRaises(sms.SmsResultUnknown):
                sms.send_notification(config, '09121111111', 'share', {'CODE':'ZF-1','URL':'https://example.test/offers/AbCdEfGh1234567/'})
        self.assertEqual(post.call_count, 1)
