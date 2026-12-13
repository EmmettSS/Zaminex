import json
from django.test import TestCase
from django.contrib.auth import get_user_model
from apps.basics.models import Province, City, District, PropertyUsage, PropertyType, DealType
from apps.common.testing import CRMClient
from apps.common.test_deal_schemas import versioned_listing_metadata
from apps.properties.models import Property
from apps.listings.models import PropertyFile


class LocationMultiSearchTests(TestCase):
    def setUp(self):
        self.user=get_user_model().objects.create_user(username='location-search-admin',role='ADMIN')
        province=Province.objects.create(name='location_test',display_name='آزمایشی')
        self.cities=[City.objects.create(province=province,name=f'location_city_{i}',display_name=f'شهر آزمایشی {i}') for i in range(3)]
        self.districts=[District.objects.create(city=city,name='same_name',display_name='محله همنام آزمایشی') for city in self.cities]
        self.districts.append(District.objects.create(city=self.cities[0],name='second',display_name='محله دوم آزمایشی'))
        usage=PropertyUsage.objects.create(name='location_usage',display_name='آزمایشی')
        kind=PropertyType.objects.create(name='location_kind',display_name='آزمایشی',property_usage=usage)
        deal=DealType.objects.create(name='location_deal',display_name='آزمایشی')
        metadata=versioned_listing_metadata(deal)
        self.props=[];self.files=[]
        for i,district in enumerate(self.districts):
            prop=Property.objects.create(title='آزمایشی',internal_code=f'LOCATION-{i}',consultant=self.user,property_type_ref=kind,area=100+i,address='آزمایشی',district=district,review_status='APPROVED')
            self.props.append(prop)
            self.files.append(PropertyFile.objects.create(property=prop,title='آزمایشی',created_by=self.user,assigned_to=self.user,deal_type=deal,status='ACTIVE',publish_channel='WEBSITE',**metadata))
        self.client=CRMClient();self.client.force_login(self.user)
        self.urls=['/properties/api/properties/','/property-files/api/property-files/','/property-files/api/property-files/explore/']

    def check_matches(self,params,indexes):
        for url in self.urls:
            with self.subTest(url=url,params=params):
                response=self.client.get(url,params)
                self.assertEqual(response.status_code,200,response.content[:250])
                rows=self.props if url.startswith('/properties/') else self.files
                self.assertEqual({row['id'] for row in response.json()['results']},{rows[i].pk for i in indexes})

    def test_multiple_cities_are_or(self):
        self.check_matches({'city':json.dumps([str(city.pk) for city in self.cities[:2]])},[0,1,3])

    def test_multiple_districts_use_ids_despite_duplicate_names(self):
        self.check_matches({'city':json.dumps([str(city.pk) for city in self.cities[:2]]),'district':json.dumps([str(self.districts[i].pk) for i in (0,3)])},[0,3])

    def test_city_and_district_intersect_without_cross_city_leak(self):
        self.check_matches({'city':json.dumps([str(self.cities[0].pk)]),'district':json.dumps([str(self.districts[1].pk)])},[])

    def test_scalar_id_and_name_compatibility(self):
        self.check_matches({'city':str(self.cities[0].pk)},[0,3])
        self.check_matches({'city':self.cities[1].display_name,'district':self.districts[1].display_name},[1])

    def test_empty_and_malformed_selection_arrays_return_400(self):
        for key in ('city','district'):
            for value in ('[]','["bad"]','["1",true]','[0]','["1"','{}','[["1"]]'):
                for url in self.urls:
                    with self.subTest(key=key,value=value,url=url):
                        response=self.client.get(url,{key:value})
                        self.assertEqual(response.status_code,400,response.content[:250])
