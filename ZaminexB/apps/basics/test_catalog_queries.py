from unittest.mock import patch
from django.test import TestCase
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIRequestFactory, force_authenticate
from apps.accounts.models import User
from apps.basics.models import Province, City, District, PropertyUsage, PropertyType, Attribute, PropertyTypeAttribute
from apps.basics.views import DistrictViewSet, PropertyTypeViewSet
from apps.properties.models import Property


class CatalogQueryTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user(username='catalog-query-test', role='AGENT')
        province = Province.objects.create(name='catalog-query-province', display_name='آزمایشی')
        city = City.objects.create(name='catalog-query-city', display_name='آزمایشی', province=province)
        usage = PropertyUsage.objects.create(name='catalog-query-usage', display_name='آزمایشی')
        for n in range(12):
            district = District.objects.create(name=f'catalog-query-district-{n}', display_name=f'آزمایشی {n}', city=city)
            kind = PropertyType.objects.create(name=f'catalog-query-type-{n}', display_name=f'آزمایشی {n}', property_usage=usage)
            if n == 11:
                cls.district_id, cls.type_id = district.pk, kind.pk
                for index in range(2):
                    Property.objects.create(title='آزمایشی شمارش', internal_code=f'CATALOG-COUNT-{index}',
                        consultant=cls.user, area=100, address='آزمایشی', district=district,
                        property_type_ref=kind, property_usage=usage)
                for index, active in enumerate([True, True, False]):
                    attribute = Attribute.objects.create(name=f'catalog-query-attr-{index}', display_name='آزمایشی')
                    PropertyTypeAttribute.objects.create(property_type=kind, attribute=attribute, is_active=active)

    def read(self, view, size):
        request = APIRequestFactory().get('/')
        selected = view.queryset.filter(name__startswith='catalog-query-').order_by('pk')
        ids = list(selected.values_list('pk', flat=True)[:size])
        force_authenticate(request, self.user)
        with patch.object(view, 'queryset', view.queryset.filter(pk__in=ids)), CaptureQueriesContext(connection) as captured:
            response = view.as_view({'get':'list'})(request)
            response.render()
        self.assertEqual(response.status_code, 200)
        body = response.data
        return len(captured), body['results'] if isinstance(body, dict) else body

    def test_district_counts_are_batched_and_exact(self):
        one, _ = self.read(DistrictViewSet, 1)
        many, rows = self.read(DistrictViewSet, 100)
        self.assertLessEqual(many, one+1)
        self.assertEqual(next(row['propertyCount'] for row in rows if row['id']==self.district_id), 2)

    def test_type_counts_are_batched_without_join_multiplication(self):
        one, _ = self.read(PropertyTypeViewSet, 1)
        many, rows = self.read(PropertyTypeViewSet, 100)
        self.assertLessEqual(many, one+1)
        row = next(row for row in rows if row['id']==self.type_id)
        self.assertEqual(row['propertyCount'], 2)
        self.assertEqual(row['attributeCount'], 2)
