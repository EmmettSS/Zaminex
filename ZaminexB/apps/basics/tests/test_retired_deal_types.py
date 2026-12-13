from apps.common.testing import CRMClient
from django.test import TestCase
from django.core.cache import cache
from apps.common.testing import CRMAPIClient as APIClient
from apps.accounts.models import User
from apps.basics.models import DealType
from apps.common.test_deal_schemas import dynamic_version_fixture


class RetiredDealTypeTests(TestCase):
    client_class = CRMClient
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.user = User.objects.create_user(username='retired-type-admin', role='ADMIN')
        self.client.force_authenticate(self.user)
        self.current = [DealType.objects.get_or_create(name=name, defaults={'display_name': label})[0]
                        for name, label in [('sale', 'فروش'), ('mortgage_rent', 'رهن و اجاره'),
                                            ('presale', 'پیش‌فروش'), ('partnership', 'مشارکت در ساخت')]]
        self.retired = [DealType.objects.create(name=name, display_name=label, is_active=False)
                        for name, label in [('full_mortgage', 'رهن کامل'), ('exchange', 'معاوضه')]]

    def test_all_selection_catalogs_exclude_retired_but_preserve_records(self):
        expected = {item.pk for item in self.current}
        for url in ['/crm/api/deal-types/', '/basics/api/deal-types/', '/basics/api/deal-types/?all=1']:
            response = self.client.get(url)
            self.assertEqual(response.status_code, 200, response.content)
            rows = response.data.get('results', []) if isinstance(response.data, dict) else response.data
            self.assertEqual({item['id'] for item in rows}, expected, url)
        catalog = self.client.get('/basics/api/catalog/')
        self.assertEqual(catalog.status_code, 200, catalog.content)
        self.assertEqual({item['id'] for item in catalog.data['dealTypes']}, expected)
        self.assertEqual(DealType.objects.count(), 6)
        for item in self.retired:
            response = self.client.get(f'/crm/api/deal-types/{item.pk}/')
            self.assertEqual(response.status_code, 200, response.content)

    def test_inactive_types_are_excluded_even_with_a_published_sale_policy(self):
        dynamic_version_fixture(self.retired[0], "SALE")
        response = self.client.get('/crm/api/deal-types/')
        rows = response.data.get('results', []) if isinstance(response.data, dict) else response.data
        self.assertNotIn(self.retired[0].pk, {item['id'] for item in rows})

    def test_new_commission_policies_cannot_target_retired_types(self):
        for item in self.retired:
            response = self.client.post('/crm/api/commission-policies/', {
                'name': 'سیاست آزمایشی', 'deal_type': item.pk, 'version_number': 1,
                'calculation_method': 'PERCENT', 'parameters': {'percent': '1'},
            }, format='json')
            self.assertEqual(response.status_code, 400, response.content)
