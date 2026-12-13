from unittest.mock import patch
from django.test import SimpleTestCase
from apps.accounts.models import SmsProviderSettings
from apps.accounts import notification_sms as sms


class NotificationFailureReasonTests(SimpleTestCase):
    def test_smsir_rejection_is_not_replaced_by_missing_backup_settings(self):
        config = SmsProviderSettings(smsir_api_key='synthetic', smsir_share_template_id='123')
        with patch.object(sms, '_http_post', return_value=(200, '{"status":0}')) as post:
            with self.assertRaises(sms.SmsProviderRejected) as caught:
                sms.send_notification(config, '09121111111', 'share', {'CODE':'ZF-1','URL':'https://example.test/offers/AbCdEfGh1234567/'})
        self.assertEqual(str(caught.exception), 'provider_rejected')
        self.assertEqual(caught.exception.provider, 'smsir')
        self.assertEqual(post.call_count, 1)

    def test_truly_missing_settings_do_not_call_a_provider(self):
        with patch.object(sms, '_http_post') as post:
            with self.assertRaises(sms.SmsSendError) as caught:
                sms.send_notification(SmsProviderSettings(), '09121111111', 'share', {'CODE':'ZF-1','URL':'https://example.test/offers/AbCdEfGh1234567/'})
        self.assertEqual(str(caught.exception), 'templates_or_provider_not_configured')
        post.assert_not_called()

    def test_template_parameters_for_current_and_older_queue_rows(self):
        import json
        from urllib.parse import parse_qs

        for kind in ('share', 'expert'):
            config = SmsProviderSettings(smsir_api_key='synthetic', kavenegar_api_key='backup')
            setattr(config, f'smsir_{kind}_template_id', '123')
            setattr(config, f'kavenegar_{kind}_template_name', 'example')
            for legacy in (False, True):
                values = {'CODE': 'ZF-1'}
                if legacy:
                    values['URL'] = 'https://example.test/offers/AbCdEfGh1234567/'
                elif kind == 'share':
                    values['URL'] = '/offers/AbCdEfGh1234567/'
                if kind == 'expert':
                    route = 'property-cases/42' if legacy else 'inquiries/42'
                    values['TYPE'] = 'ثبت ملک جدید' if legacy else 'متقاضی جدید'
                    values['URL'] = 'https://example.test/app/crm/' + route + '/'
                responses = [(200, '{"status":0}'), (200, '{"return":{"status":200}}')]
                with self.subTest(kind=kind, legacy=legacy), patch.object(sms, '_http_post', side_effect=responses) as post:
                    self.assertEqual(sms.send_notification(config, '09121111111', kind, values), 'kavenegar')
                    primary, backup = post.call_args_list
                    expected = [{'name': 'CODE', 'value': 'ZF-1'}]
                    if kind == 'share':
                        expected.append({'name': 'URL', 'value': 'AbCdEfGh1234567'})
                    else:
                        expected.insert(0, {'name': 'TYPE', 'value': values['TYPE']})
                    self.assertEqual(json.loads(primary.args[1])['parameters'], expected)
                    self.assertEqual(parse_qs(backup.args[1].decode()), {
                        'receptor': ['09121111111'], 'template': ['example'], 'token': ['ZF-1'],
                        **({'token20': [values['TYPE']]} if kind == 'expert' else {}),
                    })


class PublicationNegotiationTemplateTests(SimpleTestCase):
    def test_full_title_is_one_unmodified_title_parameter(self):
        import json
        title = 'فروش آپارتمان ۱۲۰ متری گلستان ' * 8
        title = title[:255]
        config = SmsProviderSettings(smsir_api_key='synthetic', smsir_listing_template_id='321')
        with patch.object(sms, '_http_post', return_value=(200, '{"status":1}')) as post:
            self.assertEqual(sms.send_notification(config, '09121111111', 'listing', {'TITLE': title, 'CODE': '1'}), 'smsir')
        values = json.loads(post.call_args.args[1])['parameters']
        self.assertEqual(values, [{'name': 'TITLE', 'value': title}])

    def test_negotiation_has_three_exact_variables(self):
        import json
        config = SmsProviderSettings(smsir_api_key='synthetic', smsir_negotiation_template_id='322')
        params = {'CODE': 'ZF-123', 'DATE': '1405/08/24', 'TIME': '14:30'}
        with patch.object(sms, '_http_post', return_value=(200, '{"status":1}')) as post:
            sms.send_notification(config, '09121111111', 'negotiation', params)
        self.assertEqual({item['name']: item['value'] for item in json.loads(post.call_args.args[1])['parameters']}, params)
