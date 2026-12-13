from django.test import SimpleTestCase
from apps.crm.serializers import ContactPhoneSerializer


class ContactPhoneValidationTests(SimpleTestCase):
    def test_rejects_invalid_phone(self):
        for phone in ('123', 'abc09123456789', '00000000000', '0912345678'):
            with self.subTest(phone=phone):
                serializer = ContactPhoneSerializer(data={'phone': phone})
                self.assertFalse(serializer.is_valid())
                self.assertIn('phone', serializer.errors)

    def test_accepts_mobile_landline_and_persian_digits(self):
        for phone in ('09123456789', '۰۹۱۲۳۴۵۶۷۸۹', '+98 912 345 6789', '00989123456789', '02112345678'):
            with self.subTest(phone=phone):
                serializer = ContactPhoneSerializer(data={'phone': phone})
                self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_property_expert_cannot_request_withdrawal(self):
        from types import SimpleNamespace
        from django.core.exceptions import PermissionDenied
        from apps.crm import models, services
        subject = models.PropertyRegistrationRequest(assigned_to_id=7, version=1, acceptance_status='ACCEPTED')
        with self.assertRaises(PermissionDenied):
            services.request_withdrawal(subject, SimpleNamespace(pk=7), 'آزمایشی', payload={'version': 1})
