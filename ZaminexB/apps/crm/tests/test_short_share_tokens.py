import uuid
from types import SimpleNamespace
from unittest.mock import patch
from django.core import signing
from django.http import Http404
from django.test import SimpleTestCase
from django.utils.http import urlsafe_base64_encode
from apps.crm.services import inquiry_shares as shares


class ShortShareTokenTests(SimpleTestCase):
    def setUp(self):
        self.link = SimpleNamespace(public_id=uuid.uuid4())

    def test_new_url_is_about_half_the_previous_full_url(self):
        path = shares.link_path(self.link)
        token = path.split('/')[2]
        self.assertEqual(len(token), 16)
        self.assertRegex(token, r'^[A-Za-z0-9]+$')
        self.assertEqual(shares.link_path(self.link, compact=True), path)
        old = '/offers/' + signing.Signer(salt=shares.SALT).sign(self.link.public_id.hex) + '/'
        domain = 'http://localhost:8000'
        self.assertLessEqual(len(domain + path), len(domain + old) / 2)

    def test_short_and_both_legacy_tokens_keep_the_same_lifecycle_checks(self):
        tokens = [
            shares.link_path(self.link).split('/')[2],
            urlsafe_base64_encode(self.link.public_id.bytes[5:]),
            urlsafe_base64_encode(self.link.public_id.bytes[8:]),
            urlsafe_base64_encode(self.link.public_id.bytes),
            signing.Signer(salt=shares.SALT).sign(self.link.public_id.hex),
            signing.Signer(salt=shares.SALT).sign(urlsafe_base64_encode(self.link.public_id.bytes)),
        ]
        for token in tokens:
            with self.subTest(token_length=len(token)), patch.object(shares, 'link_advisors', return_value={1: object()}) as advisors, patch.object(shares.models.InquiryShareLink.objects, 'select_related') as manager:
                manager.return_value.get.return_value = self.link
                self.assertIs(shares.resolve_share(token), self.link)
                filters = manager.return_value.get.call_args.kwargs
                if len(token) in (15, 16):
                    self.assertEqual(filters['public_id__endswith'], str(self.link.public_id)[11:])
                elif len(token) == 11:
                    self.assertEqual(filters['public_id__endswith'], str(self.link.public_id)[19:])
                else:
                    self.assertEqual(filters['public_id'], self.link.public_id)
                self.assertTrue(filters['revoked_at__isnull'])
                self.assertIn('expires_at__gt', filters)
                self.assertNotIn('inquiry__assigned_to__is_active', filters)
                advisors.assert_called_once_with(self.link)
                self.assertEqual(filters['inquiry__status'], shares.models.CaseStatus.ACTIVE)

    def test_malformed_tokens_are_not_looked_up(self):
        for token in ['', 'x'*21, 'x'*23, '!'*22, 'x'*101, '۰'*22]:
            with self.subTest(length=len(token)), patch.object(shares.models.InquiryShareLink.objects, 'select_related') as manager:
                with self.assertRaises(Http404): shares.resolve_share(token)
                manager.assert_not_called()

    def test_unknown_short_token_is_not_found(self):
        with patch.object(shares.models.InquiryShareLink.objects, 'select_related') as manager:
            manager.return_value.get.side_effect = shares.models.InquiryShareLink.DoesNotExist
            with self.assertRaises(Http404): shares.resolve_share(urlsafe_base64_encode(uuid.uuid4().bytes))

    def test_ambiguous_short_codes_fail_closed(self):
        with patch.object(shares.models.InquiryShareLink.objects, 'select_related') as manager:
            manager.return_value.get.side_effect = shares.models.InquiryShareLink.MultipleObjectsReturned
            with self.assertRaises(Http404):
                shares.resolve_share(urlsafe_base64_encode(self.link.public_id.bytes[8:]))


class CustomerLinkOriginTests(SimpleTestCase):
    def test_configured_origin_is_used_and_sms_path_stays_relative(self):
        link = SimpleNamespace(public_id=uuid.uuid4())
        with patch('apps.accounts.models.SmsProviderSettings.get_solo', return_value=SimpleNamespace(notification_public_base_url='https://customer.example/')):
            self.assertEqual(shares.customer_link_url(link), 'https://customer.example' + shares.link_path(link))
            self.assertTrue(shares.link_path(link).startswith('/offers/'))

    def test_empty_origin_keeps_existing_relative_link(self):
        link = SimpleNamespace(public_id=uuid.uuid4())
        with patch('apps.accounts.models.SmsProviderSettings.get_solo', return_value=SimpleNamespace(notification_public_base_url='')):
            self.assertEqual(shares.customer_link_url(link), shares.link_path(link))

    def test_origin_changes_apply_to_existing_links(self):
        link = SimpleNamespace(public_id=uuid.uuid4())
        config = SimpleNamespace(notification_public_base_url='https://first.example')
        with patch('apps.accounts.models.SmsProviderSettings.get_solo', return_value=config):
            first = shares.customer_link_url(link)
            config.notification_public_base_url = 'https://second.example'
            self.assertEqual(shares.customer_link_url(link), first.replace('first.example', 'second.example'))
