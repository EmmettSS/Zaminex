from apps.common.testing import enter_private_crm
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase
from rest_framework.test import APIClient

from apps.common.models import BusinessNumber
from apps.crm.models import Contact, Inquiry, PropertyRegistrationRequest, Introduction, Deal, Contract
from apps.listings.models import PropertyFile
from apps.properties.models import Property
from apps.tickets.models import Ticket


class DocumentSearchTests(TestCase):
    url = '/common/api/document-search/'

    def setUp(self):
        User = get_user_model()
        from django.contrib.auth.models import Permission
        Group.objects.get(name='AGENT').permissions.add(Permission.objects.get(codename='property.view'))
        self.gm = User.objects.create_user(username='document-gm', role='ADMIN')
        self.gm.groups.add(Group.objects.get_or_create(name='GENERAL_MANAGER')[0])
        self.other = User.objects.create_user(username='document-agent', role='AGENT')
        self.client = APIClient()
        enter_private_crm(self.client)
        self.client.force_authenticate(self.gm)
        self.prop = Property.objects.create(title='ملک آزمایشی', consultant=self.other, area=90)
        self.person = Contact.objects.create(full_name='متقاضی آزمایشی')

    def lookup(self, value):
        response = self.client.get(self.url, {'q': value})
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()['results']

    def test_property_number_resolves_exact_record_and_destination(self):
        rows = self.lookup(self.prop.internal_code)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['target_id'], self.prop.pk)
        self.assertEqual(rows[0]['target_page'], 'property-detail')
        self.assertEqual(rows[0]['type_label'], 'ملک')
        self.assertEqual(rows[0]['title'], self.prop.title)

    def test_previous_number_and_persian_digits_are_supported(self):
        BusinessNumber.objects.filter(number=self.prop.internal_code).update(previous_number='ZF_4242')
        self.assertEqual(self.lookup('  zf_۴۲۴۲  ')[0]['number'], self.prop.internal_code)
        self.assertEqual(self.lookup('۱۱۱۱')[0]['target_id'], self.prop.pk)

    def test_other_types_have_their_own_destinations(self):
        case = PropertyRegistrationRequest.objects.create(contact=self.person, created_by=self.gm)
        inquiry = Inquiry.objects.create(contact=self.person, created_by=self.gm)
        listing = PropertyFile.objects.create(property=self.prop, title='عرضه آزمایشی', created_by=self.gm)
        intro = Introduction.objects.create(inquiry=inquiry, property_file=listing)
        deal = Deal.objects.create(introduction=intro, inquiry=inquiry, property_file=listing)
        contract = Contract.objects.create(deal=deal)
        ticket = Ticket.objects.create(subject_type='PROPERTY', subject_id=self.prop.pk, property=self.prop, created_by=self.gm, title='تیکت آزمایشی')
        for obj, field, page in [(case,'code','crm-property-register'), (inquiry,'code','crm-inquiry-register'),
                                  (contract,'contract_number','crm-contracts'), (ticket,'ticket_number','tickets-all')]:
            with self.subTest(page=page):
                row = self.lookup(getattr(obj, field))[0]
                self.assertEqual(row['target_page'], page)
                self.assertEqual(row['target_id'], obj.pk)
                self.assertTrue(row['available'])

    def test_deleted_record_is_identified_without_open_link(self):
        number = self.prop.internal_code
        self.prop.delete()
        row = self.lookup(number)[0]
        self.assertFalse(row['available'])
        self.assertIsNone(row['target_page'])

    def test_unknown_is_empty_and_empty_or_oversized_queries_are_rejected(self):
        self.assertEqual(self.lookup('ZF-900000'), [])
        for value in ['', 'x' * 61]:
            self.assertEqual(self.client.get(self.url, {'q':value}).status_code, 400)

    def test_other_roles_can_search_but_cannot_see_unrelated_records(self):
        for role in ['AGENT', 'RANGE_MANAGER', 'FINANCE']:
            user = get_user_model().objects.create_user(username=f'document-{role}', role=role)
            self.client.force_authenticate(user)
            response = self.client.get(self.url, {'q':self.prop.internal_code})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()['results'], [])
        guest = APIClient()
        enter_private_crm(guest)
        self.assertEqual(guest.get(self.url, {'q':self.prop.internal_code}).status_code, 403)

    def test_numeric_search_uses_sequence_even_after_format_change(self):
        from apps.common.models import NumberingRule
        rule = NumberingRule.objects.get(pk=1)
        rule.width = 6
        rule.save(update_fields=['width'])
        other = Property.objects.create(title='ملک آزمایشی دوم', consultant=self.other, area=90)
        self.assertEqual(other.internal_code, 'ZF-001112')
        row = self.lookup('۱۱۱۲')[0]
        self.assertEqual(row['number'], 'ZF-001112')

    def test_consultant_can_find_own_property_but_not_deleted_records(self):
        self.client.force_authenticate(self.other)
        self.assertEqual(self.lookup(self.prop.internal_code)[0]['target_id'], self.prop.pk)
        number = self.prop.internal_code
        self.prop.delete()
        self.assertEqual(self.lookup(number), [])
