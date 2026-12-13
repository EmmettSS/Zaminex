from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from unittest.mock import patch

from .forms import ZaminexAuthenticationForm
from .models import StaffProfile, LoginAttempt


@override_settings(LOGIN_FAILURE_LIMIT=3)
class LoginIdentifierTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username='identifier-test', email='login@example.test', password='test-pass-123'
        )
        self.profile = StaffProfile.objects.create(
            user=self.user, full_name='آزمایشی', mobile='09123456789', branch='آزمایشی'
        )
        self.method = patch('apps.accounts.sms.active_login_method', return_value='password')
        self.method.start()
        self.addCleanup(self.method.stop)

    def form(self, identifier, password='test-pass-123'):
        return ZaminexAuthenticationForm(data={'username': identifier, 'password': password})

    def test_all_identifiers(self):
        for identifier in ['identifier-test', 'login@example.test', 'LOGIN@EXAMPLE.TEST',
                           '09123456789', '+989123456789', '۰۹۱۲۳۴۵۶۷۸۹', '٠٩١٢٣٤٥٦٧٨٩']:
            with self.subTest(identifier=identifier):
                form = self.form(identifier)
                self.assertTrue(form.is_valid(), form.errors)
                self.assertEqual(form.get_user(), self.user)

    def test_shared_lock(self):
        for identifier in ['identifier-test', 'login@example.test', '09123456789']:
            self.assertFalse(self.form(identifier, 'wrong').is_valid())
        for identifier in ['identifier-test', 'login@example.test', '+989123456789']:
            with self.subTest(identifier=identifier):
                self.assertFalse(self.form(identifier).is_valid())
        self.assertEqual(LoginAttempt.objects.get(username=self.user.username).failed_attempts, 3)

    def test_duplicate_email_is_rejected(self):
        get_user_model().objects.create_user(username='other-test', email=self.user.email, password='other-pass')
        self.assertFalse(self.form(self.user.email).is_valid())

    def test_cross_identifier_collision_is_rejected(self):
        get_user_model().objects.create_user(username=self.user.email, password='other-pass')
        self.assertFalse(self.form(self.user.email).is_valid())

    def test_inactive_user_rejected_for_each_identifier(self):
        self.user.is_active = False
        self.user.save(update_fields=['is_active'])
        for identifier in [self.user.username, self.user.email, self.profile.mobile]:
            self.assertFalse(self.form(identifier).is_valid())

    def test_unknown_and_wrong_password_rejected(self):
        self.assertFalse(self.form('unknown@example.test').is_valid())
        self.assertFalse(self.form(self.user.email, 'wrong').is_valid())

    def test_success_clears_shared_failures(self):
        self.form(self.user.username, 'wrong').is_valid()
        self.assertTrue(self.form(self.user.email).is_valid())
        self.assertFalse(LoginAttempt.objects.filter(username=self.user.username).exists())
