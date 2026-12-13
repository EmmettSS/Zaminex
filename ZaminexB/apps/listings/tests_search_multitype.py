from django.test import TestCase
from django.http import QueryDict
from django.contrib.auth import get_user_model
from rest_framework.exceptions import ValidationError
from apps.basics.models import DealType, PropertyType, PropertyUsage, Attribute, PropertyTypeAttribute
from apps.common.test_deal_schemas import versioned_listing_metadata
from apps.common.testing import CRMClient
from apps.properties.models import Property, PropertyAttributeValue
from apps.listings.models import PropertyFile
from apps.listings.views import _apply_property_file_search_filters


class FileMultiTypeSearchTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username='multi-search-admin', role='ADMIN')
        usage = PropertyUsage.objects.create(name='multi_search', display_name='آزمایشی')
        self.kind = PropertyType.objects.create(name='multi_search', display_name='آزمایشی', property_usage=usage)
        self.sale = DealType.objects.create(name='opaque_a', display_name='نوع الف آزمایشی')
        self.rent = DealType.objects.create(name='opaque_b', display_name='نوع ب آزمایشی')
        self.rows=[]
        for i,(deal,preset,amount) in enumerate(((self.sale,'SALE',100),(self.sale,'SALE',300),(self.rent,'RENT',10),(self.rent,'RENT',50))):
            prop=Property.objects.create(title='آزمایشی',internal_code=f'MULTITYPE-{i}',consultant=self.user,property_type_ref=self.kind,area=100+i,address='آزمایشی',review_status='APPROVED')
            values={'sale_price':amount} if preset=='SALE' else {'deposit':amount,'monthly_rent':amount}
            metadata=versioned_listing_metadata(deal,preset,**values)
            self.rows.append(PropertyFile.objects.create(property=prop,title='آزمایشی',created_by=self.user,assigned_to=self.user,status='ACTIVE',deal_type=deal,publish_channel='WEBSITE',**values,**metadata))
        self.selection=f'{self.sale.pk},{self.rent.pk}'

    def ids(self, query):
        return set(_apply_property_file_search_filters(PropertyFile.objects.all(),QueryDict(query)).values_list('pk',flat=True))

    def test_multiple_types_are_or_and_duplicate_ids_do_not_duplicate_results(self):
        self.assertEqual(self.ids(f'dealType={self.selection},{self.sale.pk}'),{f.pk for f in self.rows})
        self.assertEqual(self.ids(f'dealType={self.sale.pk}'),{f.pk for f in self.rows[:2]})

    def test_financial_bounds_apply_per_released_mapping_not_type_name(self):
        self.assertEqual(self.ids(f'dealType={self.selection}&saleMax=150&depositMax=20&rentMax=20'),{self.rows[0].pk,self.rows[2].pk})
        self.assertEqual(self.ids(f'dealType={self.selection}&saleMin=۲۰۰&rentMax=۲۰'),{self.rows[1].pk,self.rows[2].pk})

    def test_invalid_multi_type_and_reversed_financial_bounds_rejected(self):
        for query in ('dealType=1,bad','dealType=0,1',f'dealType={self.selection}&saleMin=20&saleMax=10'):
            with self.subTest(query=query),self.assertRaises(ValidationError):self.ids(query)

    def test_management_endpoint_uses_related_property_attributes_and_area(self):
        attr=Attribute.objects.create(name='multi_search_height',display_name='آزمایشی',data_type='decimal',filter_type='range',entity='property')
        PropertyTypeAttribute.objects.create(property_type=self.kind,attribute=attr)
        for i,row in enumerate(self.rows):PropertyAttributeValue.objects.create(property=row.property,attribute=attr,value_decimal=i)
        client=CRMClient();client.force_login(self.user)
        url=f'/property-files/api/property-files/?dealType={self.selection}&propertyTypeRef={self.kind.pk}&attr_multi_search_height_min=2&areaMin=102.5'
        response=client.get(url)
        self.assertEqual(response.status_code,200,response.content[:250])
        self.assertEqual([f['id'] for f in response.json()['results']],[self.rows[3].pk])
        denied=get_user_model().objects.create_user(username='multi-search-denied')
        client.force_login(denied)
        self.assertEqual(client.get(url).status_code,403)

    def test_file_attribute_across_selected_types_remains_bound_to_each_type(self):
        from apps.basics.models import DealTypeAttribute
        from apps.listings.models import PropertyFileAttributeValue
        attr=Attribute.objects.create(name='multi_file_flag',display_name='آزمایشی',data_type='boolean',filter_type='exists',entity='property_file')
        DealTypeAttribute.objects.create(deal_type=self.sale,attribute=attr)
        for row in self.rows:PropertyFileAttributeValue.objects.create(property_file=row,attribute=attr,value_boolean=True)
        query=f'dealType={self.selection}&fileattr_multi_file_flag=true'
        self.assertEqual(self.ids(query),{row.pk for row in self.rows[:2]})
        DealTypeAttribute.objects.create(deal_type=self.rent,attribute=attr)
        self.assertEqual(self.ids(query),{row.pk for row in self.rows})
        PropertyFileAttributeValue.objects.filter(property_file=self.rows[2],attribute=attr).update(value_boolean=False)
        self.assertEqual(self.ids(query),{row.pk for row in self.rows if row != self.rows[2]})

    def test_single_type_still_validates_financial_input_and_empty_selection_keeps_all(self):
        self.assertEqual(self.ids(''),{row.pk for row in self.rows})
        self.assertEqual(self.ids(f'dealType={self.sale.pk}&saleMax=۱۵۰'),{self.rows[0].pk})
        for query in (f'dealType={self.selection}&saleMin=-1',f'dealType={self.selection}&saleMin=1.5',f'dealType={self.selection}&rentMax=nan'):
            with self.subTest(query=query),self.assertRaises(ValidationError):self.ids(query)

    def test_public_explorer_uses_same_multitype_financial_contract(self):
        client=CRMClient();client.force_login(self.user)
        response=client.get(f'/property-files/api/property-files/explore/?dealType={self.selection}&saleMax=150&depositMax=20')
        self.assertEqual(response.status_code,200,response.content[:250])
        self.assertEqual({f['id'] for f in response.json()['results']},{self.rows[0].pk,self.rows[2].pk})


    def test_district_selection_matches_any_selected_district_in_both_searches(self):
        from apps.basics.models import Province, City, District
        province = Province.objects.create(name='district_test', display_name='استان آزمایشی')
        city = City.objects.create(province=province, name='district_test', display_name='شهر آزمایشی')
        other = City.objects.create(province=province, name='other_test', display_name='شهر دیگر آزمایشی')
        districts = [District.objects.create(city=city if i < 3 else other, name=f'district_{i}', display_name=f'محله آزمایشی {i}') for i in range(4)]
        for row, district in zip(self.rows, districts):
            row.property.district = district
            row.property.neighborhood = district.display_name
            row.property.save(update_fields=['district', 'neighborhood'])
        client = CRMClient(); client.force_login(self.user)
        for path, expected in [('/property-files/api/property-files/', [row.pk for row in self.rows[:2]]), ('/properties/api/properties/', [row.property_id for row in self.rows[:2]])]:
            for selection in [f'{districts[0].pk},{districts[1].pk},{districts[3].pk}', ','.join(d.display_name for d in [districts[0], districts[1], districts[3]])]:
                response = client.get(path, {'city': city.pk, 'district': selection})
                self.assertEqual(response.status_code, 200, response.content[:250])
                self.assertEqual(set(item['id'] for item in response.json()['results']), set(expected))
            response = client.get(path, {'city': city.pk, 'district': districts[0].display_name})
            self.assertEqual([item['id'] for item in response.json()['results']], expected[:1])
