from django.test import TestCase
from apps.common.testing import CRMAPIClient as APIClient
from apps.accounts.models import User
from apps.crm import models


class PersonalCaseNameTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.first = User.objects.create_user(username='name-first', role='ADMIN')
        self.second = User.objects.create_user(username='name-second', role='ADMIN')
        contact = models.Contact.objects.create(full_name='آزمایشی نام')
        self.inquiry = models.Inquiry.objects.create(code='I-name', contact=contact, created_by=self.first)
        self.case = models.PropertyRegistrationRequest.objects.create(code='R-name', contact=contact, created_by=self.first)

    def test_private_names_search_and_removal_for_both_case_types(self):
        for endpoint, obj in [('inquiries', self.inquiry), ('property-cases', self.case)]:
            url = f'/crm/api/{endpoint}/{obj.pk}/'
            self.client.force_authenticate(self.first)
            response = self.client.post(url+'personal-name/', {'name':'نام خصوصی آزمایشی'}, format='json')
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual(self.client.get(url).data['personal_name'], 'نام خصوصی آزمایشی')
            self.assertEqual(self.client.get(f'/crm/api/{endpoint}/', {'search':'نام خصوصی'}).data['count'], 1)
            self.client.force_authenticate(self.second)
            self.assertEqual(self.client.get(url).data['personal_name'], '')
            self.assertEqual(self.client.get(f'/crm/api/{endpoint}/', {'search':'نام خصوصی'}).data['count'], 0)
            self.client.post(url+'personal-name/', {'name':'نام مدیر دیگر'}, format='json')
            self.client.force_authenticate(self.first)
            self.assertEqual(self.client.get(url).data['personal_name'], 'نام خصوصی آزمایشی')
            self.assertEqual(self.client.post(url+'personal-name/', {'name':''}, format='json').status_code, 200)
            self.assertEqual(self.client.get(url).data['personal_name'], '')
            obj.refresh_from_db()
            self.assertIn(obj.code, ['I-name','R-name'])

    def test_cannot_name_an_inaccessible_case_or_submit_invalid_name(self):
        outsider = User.objects.create_user(username='name-outside', role='AGENT')
        self.client.force_authenticate(outsider)
        url = f'/crm/api/inquiries/{self.inquiry.pk}/personal-name/'
        self.assertIn(self.client.post(url, {'name':'x'}).status_code, [403,404])
        self.client.force_authenticate(self.first)
        for name in ['x'*101, 42]:
            self.assertEqual(self.client.post(url, {'name':name}, format='json').status_code, 400)
