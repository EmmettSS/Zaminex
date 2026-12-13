from concurrent.futures import ThreadPoolExecutor, TimeoutError
from threading import Barrier, Event

from django.contrib.auth.models import Group, Permission
from django.core.exceptions import ValidationError
from django.db import close_old_connections, transaction
from django.test import TestCase, TransactionTestCase
from apps.accounts.models import User
from apps.common.testing import CRMAPIClient
from apps.crm.models import Contact, ContactPhone, WorkflowSettings


class ContactMobileUniquenessTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='mobile-policy-admin', role='ADMIN')
        self.other = User.objects.create_user(username='mobile-policy-agent', role='AGENT')
        from apps.accounts.permission_catalog import DEFAULT_ROLE_PERMISSIONS
        for role in ('AGENT', 'RANGE_MANAGER'):
            group = Group.objects.get_or_create(name=role)[0]
            group.permissions.add(*Permission.objects.filter(codename__in=DEFAULT_ROLE_PERMISSIONS[role]))
        self.client = CRMAPIClient()
        self.client.force_authenticate(self.user)
        self.person = Contact.objects.create(full_name='شخص آزمایشی موجود', created_by=self.other, notes='یادداشت داخلی آزمایشی')
        ContactPhone.objects.create(contact=self.person, phone='09123456789')

    def policy(self, enabled):
        setting = WorkflowSettings.load()
        setting.prevent_duplicate_contact_mobile = enabled
        setting.save()

    def create(self, phone):
        return self.client.post('/crm/api/contacts/', {'full_name': 'شخص آزمایشی تازه', 'phones': [{'phone': phone}]}, format='json')

    def test_enabled_by_default(self):
        self.assertTrue(WorkflowSettings.load().prevent_duplicate_contact_mobile)
        response = self.client.get('/crm/api/workflow-settings/current/')
        self.assertIs(response.data['prevent_duplicate_contact_mobile'], True)

    def test_duplicate_mobile_rejected_for_all_equivalent_forms_without_orphan(self):
        for number in ('09123456789', '۰۹۱۲۳۴۵۶۷۸۹', '+98 912 345 6789', '00989123456789'):
            with self.subTest(number=number):
                response = self.create(number)
                self.assertEqual(response.status_code, 400, response.data)
                self.assertIn('phone', response.data)
                self.assertEqual(Contact.objects.count(), 1)

    def test_new_mobile_and_shared_landline_are_allowed(self):
        self.assertEqual(self.create('09123456780').status_code, 201)
        self.assertEqual(self.create('02112345678').status_code, 201)
        self.assertEqual(self.create('+982112345678').status_code, 201)

    def test_disabled_allows_duplicate_and_switching_back_keeps_history(self):
        self.policy(False)
        self.assertEqual(self.create('09123456789').status_code, 201)
        self.policy(True)
        self.assertEqual(ContactPhone.objects.filter(normalized_phone='09123456789').count(), 2)
        self.assertEqual(self.create('09123456789').status_code, 400)

    def test_edit_preserves_legacy_duplicate_phone_rows(self):
        self.policy(False)
        created = self.create('09123456789').data
        phone_id = ContactPhone.objects.get(contact_id=created['id']).pk
        self.policy(True)
        response = self.client.patch(f"/crm/api/contacts/{created['id']}/", {
            'version': created['version'], 'full_name': 'نام آزمایشی اصلاح‌شده',
            'phones': [{'phone': '+989123456789', 'is_primary': True}],
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(ContactPhone.objects.get(contact_id=created['id']).pk, phone_id)

    def test_edit_cannot_take_another_persons_mobile_and_rolls_back(self):
        created = self.create('09123456780').data
        response = self.client.patch(f"/crm/api/contacts/{created['id']}/", {
            'version': created['version'], 'full_name': 'نام نباید ذخیره شود',
            'phones': [{'phone': '09123456789'}],
        }, format='json')
        self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(Contact.objects.get(pk=created['id']).full_name, 'شخص آزمایشی تازه')
        self.assertTrue(ContactPhone.objects.filter(contact_id=created['id'], normalized_phone='09123456780').exists())

    def test_direct_model_write_cannot_bypass_policy(self):
        other = Contact.objects.create(full_name='مدل آزمایشی')
        with self.assertRaises(ValidationError), transaction.atomic():
            ContactPhone.objects.create(contact=other, phone='09123456789')

    def test_property_lead_cannot_bypass_policy(self):
        response = self.client.post('/crm/api/property-cases/', {
            'contact_full_name': 'سرنخ آزمایشی', 'contact_phone': '09123456789', 'description': 'آزمایشی',
        }, format='json')
        self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(Contact.objects.count(), 1)

    def test_lookup_has_policy_header_and_does_not_expose_private_notes(self):
        self.client.force_authenticate(self.other)
        # Search as an unrelated employee, not the owner of the private note.
        employee = User.objects.create_user(username='mobile-policy-unrelated', role='AGENT')
        self.client.force_authenticate(employee)
        response = self.client.get('/crm/api/contacts/phone_matches/', {'phone': '+989123456789'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['X-Contact-Mobile-Unique'], 'true')
        self.assertNotIn('notes', response.data[0])
        self.assertEqual(response.data[0]['id'], self.person.pk)
        self.policy(False)
        response = self.client.get('/crm/api/contacts/phone_matches/', {'phone': '09123456789'})
        self.assertEqual(response['X-Contact-Mobile-Unique'], 'false')

    def test_admin_form_returns_field_error_for_duplicate_mobile(self):
        from django.forms import modelform_factory
        other = Contact.objects.create(full_name='شخص آزمایشی ادمین')
        form_class = modelform_factory(ContactPhone, fields=('contact', 'phone', 'label', 'is_primary'))
        form = form_class(data={'contact': other.pk, 'phone': '+989123456789'})
        self.assertFalse(form.is_valid())
        self.assertIn('phone', form.errors)

    def test_contract_identity_change_cannot_create_another_person_with_same_mobile(self):
        from types import SimpleNamespace
        from apps.crm.services.contract_party_contacts import contact_for_identity
        with self.assertRaises(ValidationError), transaction.atomic():
            contact_for_identity(SimpleNamespace(contact=self.person), {
                'full_name': 'طرف تازه آزمایشی', 'phone': '09123456789',
            }, self.user)
        self.assertEqual(Contact.objects.count(), 1)

    def test_admin_handles_race_rejection_without_server_error(self):
        from unittest.mock import patch
        from django.contrib.admin import ModelAdmin, site
        from django.test import RequestFactory
        from apps.crm.admin import ContactPhoneAdmin
        request = RequestFactory().post('/admin/phone/add/')
        with patch.object(ModelAdmin, 'changeform_view', side_effect=ValidationError({'phone': 'شماره تکراری آزمایشی'})), patch.object(ContactPhoneAdmin, 'message_user') as message:
            response = ContactPhoneAdmin(ContactPhone, site).changeform_view(request)
        self.assertEqual(response.status_code, 302)
        message.assert_called_once()

    def test_admin_form_rejects_same_contact_equivalent_mobile(self):
        from django.forms import modelform_factory
        form_class = modelform_factory(ContactPhone, fields=('contact', 'phone'))
        form = form_class(data={'contact': self.person.pk, 'phone': '+989123456789'})
        self.assertFalse(form.is_valid())
        self.assertIn('phone', form.errors)

    def test_inline_rejects_equivalent_numbers_before_saving_new_contact(self):
        from django.contrib.admin import site
        from django.test import RequestFactory
        from apps.crm.admin import ContactPhoneInline
        self.user.is_superuser = True
        self.user.is_staff = True
        self.user.save()
        request = RequestFactory().post('/admin/contact/add/')
        request.user = self.user
        inline = ContactPhoneInline(Contact, site)
        formset_class = inline.get_formset(request)
        formset = formset_class(instance=Contact(full_name='شخص آزمایشی تازه'), prefix='phones', data={
            'phones-TOTAL_FORMS': '2', 'phones-INITIAL_FORMS': '0',
            'phones-0-phone': '09123456780', 'phones-1-phone': '+989123456780',
        })
        self.assertFalse(formset.is_valid())
        self.assertTrue(formset.non_form_errors())

    def test_only_general_manager_can_change_setting(self):
        self.client.force_authenticate(self.other)
        response = self.client.patch('/crm/api/workflow-settings/current/', {'prevent_duplicate_contact_mobile': False}, format='json')
        self.assertEqual(response.status_code, 403)
        self.assertTrue(WorkflowSettings.load().prevent_duplicate_contact_mobile)
        self.client.force_authenticate(self.user)
        response = self.client.patch('/crm/api/workflow-settings/current/', {'prevent_duplicate_contact_mobile': False}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIs(response.data['prevent_duplicate_contact_mobile'], False)


class ContactMobileRaceTests(TransactionTestCase):
    def test_only_one_concurrent_new_mobile_is_saved(self):
        WorkflowSettings.load()
        people = [Contact.objects.create(full_name=f'رقابت آزمایشی {i}') for i in range(2)]
        barrier = Barrier(2)

        def write(person_id):
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                try:
                    with transaction.atomic():
                        ContactPhone.objects.create(contact_id=person_id, phone='09123456789')
                    return 'created'
                except ValidationError:
                    return 'duplicate'
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(write, [person.pk for person in people]))
        self.assertCountEqual(results, ['created', 'duplicate'])
        self.assertEqual(ContactPhone.objects.filter(normalized_phone='09123456789').count(), 1)

    def test_concurrent_enable_is_seen_before_saving_a_duplicate(self):
        setting = WorkflowSettings.load()
        setting.prevent_duplicate_contact_mobile = False
        setting.save()
        first = Contact.objects.create(full_name='اول آزمایشی رقابت تنظیم')
        second = Contact.objects.create(full_name='دوم آزمایشی رقابت تنظیم')
        ContactPhone.objects.create(contact=first, phone='09123456789')
        held, release, writing = Event(), Event(), Event()

        def enable():
            close_old_connections()
            try:
                from apps.crm.workflow_policy import locked_settings
                with transaction.atomic():
                    policy = locked_settings()
                    policy.prevent_duplicate_contact_mobile = True
                    policy.save()
                    held.set()
                    if not release.wait(10):
                        raise RuntimeError('Test lock release timed out')
            finally:
                close_old_connections()

        def write():
            close_old_connections()
            try:
                writing.set()
                try:
                    ContactPhone.objects.create(contact_id=second.pk, phone='09123456789')
                    return 'created'
                except ValidationError:
                    return 'duplicate'
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            toggled = pool.submit(enable)
            self.assertTrue(held.wait(10))
            saved = pool.submit(write)
            self.assertTrue(writing.wait(10))
            try:
                with self.assertRaises(TimeoutError):
                    saved.result(timeout=0.1)
            finally:
                release.set()
            toggled.result(timeout=10)
            self.assertEqual(saved.result(timeout=10), 'duplicate')
        self.assertEqual(ContactPhone.objects.filter(normalized_phone='09123456789').count(), 1)
