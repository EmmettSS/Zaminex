from django.test import TestCase
from django.contrib.auth.models import Group, Permission
from rest_framework.test import APIClient
from apps.accounts.models import User, SalesRange, CRMEntrySettings
from apps.crm.models import Contact, PropertyRegistrationRequest


class RequiredRangeApiTests(TestCase):
    def setUp(self):
        self.user=User.objects.create_user(username='range-api-test',role='AGENT')
        self.group=Group.objects.create(name='range-api-test')
        self.group.permissions.add(*Permission.objects.filter(codename__in=['case.create','case.view','case.appraise','contact.view']))
        self.user.groups.set([self.group])
        from apps.basics.models import MarketingChannel
        MarketingChannel.objects.get_or_create(kind='incoming',code='OWNER_REFERRAL',defaults={'label':'کانال آزمایشی'})
        self.contact=Contact.objects.create(full_name='مالک آزمایشی رنج',created_by=self.user)
        self.client=APIClient()
        self.client.get('/'+CRMEntrySettings.get_solo().path+'/')
        self.client.force_authenticate(self.user)

    def send(self, **values):
        return self.client.post('/crm/api/property-cases/',{'contact':self.contact.pk,'description':'آزمایشی بررسی رنج',**values},format='json')

    def test_single_range_selected_by_server(self):
        scope=SalesRange.objects.create(name='آزمایشی تک رنج');scope.members.add(self.user)
        response=self.send()
        self.assertEqual(response.status_code,201,response.content)
        self.assertEqual(PropertyRegistrationRequest.objects.get(pk=response.data['id']).sales_range_id,scope.pk)

    def test_multiple_ranges_require_choice(self):
        a=SalesRange.objects.create(name='آزمایشی اول');a.members.add(self.user)
        b=SalesRange.objects.create(name='آزمایشی دوم');b.members.add(self.user)
        response=self.send()
        self.assertEqual(response.status_code,400,response.content)
        self.assertFalse(PropertyRegistrationRequest.objects.exists())
        response=self.send(sales_range=b.pk)
        self.assertEqual(response.status_code,201,response.content)
        self.assertEqual(PropertyRegistrationRequest.objects.get(pk=response.data['id']).sales_range_id,b.pk)

    def test_no_membership_rejected(self):
        response=self.send()
        self.assertEqual(response.status_code,400,response.content)
        self.assertFalse(PropertyRegistrationRequest.objects.exists())

    def test_other_range_cannot_be_requested(self):
        scope=SalesRange.objects.create(name='آزمایشی خارج قلمرو')
        response=self.send(sales_range=scope.pk)
        self.assertEqual(response.status_code,403,response.content)
        self.assertFalse(PropertyRegistrationRequest.objects.exists())
