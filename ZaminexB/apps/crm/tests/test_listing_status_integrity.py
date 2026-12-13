from decimal import Decimal

from django.test import TestCase
from apps.common.testing import CRMAPIClient as APIClient

from apps.accounts.models import User
from apps.basics.models import DealType, DealTypeVersion
from apps.common.test_deal_schemas import dynamic_version_fixture
from apps.crm.models import Contact, PropertyRegistrationRequest
from apps.crm.serializers import PropertyCaseSerializer
from apps.listings.models import PropertyFile
from apps.properties.models import Property


class ListingStatusIntegrityTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='status-integrity', role='ADMIN')
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.prop = Property.objects.create(title='ملک آزمایشی', consultant=self.user,
            area=100, address='آزمایشی', review_status='APPROVED', status='AVAILABLE')
        self.deal = DealType.objects.create(name='integrity-sale', display_name='فروش آزمایشی')
        self.version = dynamic_version_fixture(self.deal, 'SALE')
        self.listing = PropertyFile.objects.create(property=self.prop, title='فایل آزمایشی',
            created_by=self.user, assigned_to=self.user, deal_type=self.deal,
            deal_type_version=self.version, status='ACTIVE', sale_price=1000000000,
            terms={'sale_price': 1000000000})

    def test_pause_and_resume_preserve_financial_data_and_history(self):
        original = self.listing.snapshot()
        for state in ['PAUSED', 'ACTIVE']:
            response = self.client.patch(f'/crm/api/listings/{self.listing.pk}/',
                {'deal_type': self.deal.pk, 'status': state}, format='json')
            self.assertEqual(response.status_code, 200, response.content)
            self.listing.refresh_from_db()
            self.assertEqual(self.listing.sale_price, Decimal('1000000000'))
            self.assertEqual(self.listing.terms, original['terms'])
            self.assertEqual(self.listing.deal_type_version_id, self.version.pk)
            self.assertEqual(self.listing.price_history.count(), 0)

    def test_transition_validation_returns_400_and_keeps_state(self):
        PropertyFile.objects.filter(pk=self.listing.pk).update(status='PAUSED', sale_price=None, terms={})
        response = self.client.post(f'/listings/api/listings/{self.listing.pk}/transition/',
            {'status': 'ACTIVE'}, format='json')
        self.assertEqual(response.status_code, 400, response.content)
        self.assertIn('ثمن معامله', str(response.data))
        self.listing.refresh_from_db()
        self.assertEqual(self.listing.status, 'PAUSED')
        self.assertEqual(self.listing.versions.count(), 1)

    def test_case_exposes_actual_property_review_and_reason(self):
        contact = Contact.objects.create(full_name='مالک آزمایشی', created_by=self.user)
        case = PropertyRegistrationRequest.objects.create(contact=contact, created_by=self.user,
            resulting_property=self.prop)
        for state, reason in [('APPROVED', ''), ('CHANGES_REQUIRED', 'نشانی دقیق وارد شود')]:
            self.prop.review_status = state
            self.prop.rejection_reason = reason
            self.prop.save()
            data = PropertyCaseSerializer(case).data
            self.assertEqual(data.get('property_review_status'), state)
            self.assertEqual(data.get('property_review_reason'), reason)
