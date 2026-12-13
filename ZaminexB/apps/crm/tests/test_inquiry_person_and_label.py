from django.test import SimpleTestCase
from apps.basics.models import DealType
from apps.crm.foundation_api import DealTypeSerializer
from apps.crm import models
from .test_inquiry_workflow import InquiryFlowBase


class InquiryDealLabelTests(SimpleTestCase):
    def test_inquiry_preserves_manager_label_and_identity(self):
        deal = DealType(id=42, name='sale', display_name='فروش')
        deal._prefetched_objects_cache = {'versions': []}
        data = DealTypeSerializer(deal).data
        self.assertEqual(data['inquiry_display_name'], 'فروش')
        self.assertEqual(data['display_name'], 'فروش')
        self.assertEqual(data['id'], 42)
        self.assertNotIn('family', data)

    def test_other_deal_labels_are_preserved(self):
        deal = DealType(id=43, name='rent', display_name='رهن و اجاره')
        deal._prefetched_objects_cache = {'versions': []}
        self.assertEqual(DealTypeSerializer(deal).data['inquiry_display_name'], 'رهن و اجاره')


class InquiryNewPersonTests(InquiryFlowBase):
    def test_duplicate_mobile_rejects_new_person_and_allows_existing_contact(self):
        self.auth(self.agent)
        before = models.Contact.objects.count()
        inquiries = models.Inquiry.objects.count()
        result = self.client.post('/crm/api/inquiries/', {'new_contact':{'full_name':'متقاضی جدید آزمایشی','phone':'۰۹۱۲۲۲۲۲۲۲۲'}, 'sales_range':self.scope.pk}, format='json')
        self.assertEqual(result.status_code, 400, result.content)
        self.assertEqual(models.Contact.objects.count(), before)
        self.assertEqual(models.Inquiry.objects.count(), inquiries)
        result = self.client.post('/crm/api/inquiries/', {'contact': self.buyer.pk,
            'sales_range': self.scope.pk}, format='json')
        self.assertEqual(result.status_code, 201, result.content)
        self.assertEqual(result.data['contact'], self.buyer.pk)
        self.assertEqual(models.Contact.objects.count(), before)
        self.assertEqual(models.Inquiry.objects.count(), inquiries + 1)

    def test_invalid_phone_or_needs_does_not_leave_a_person_or_inquiry(self):
        self.auth(self.agent)
        for extra in ({'new_contact':{'full_name':'آزمایشی','phone':'123'}}, {'new_contact':{'full_name':'آزمایشی','phone':'09121112233'},'preferences':[{'deal_type':999999}]}):
            with self.subTest(extra=extra):
                contacts = models.Contact.objects.count()
                inquiries = models.Inquiry.objects.count()
                response = self.client.post('/crm/api/inquiries/', {'sales_range':self.scope.pk, **extra}, format='json')
                self.assertEqual(response.status_code, 400, response.content)
                self.assertEqual(models.Contact.objects.count(), contacts)
                self.assertEqual(models.Inquiry.objects.count(), inquiries)
