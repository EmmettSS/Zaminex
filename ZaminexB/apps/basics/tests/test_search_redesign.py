from decimal import Decimal
from django.test import TestCase
from django.http import QueryDict
from rest_framework.exceptions import ValidationError
from apps.basics.models import Attribute, AttributeOption, PropertyUsage, PropertyType, PropertyTypeAttribute, DealType, DealTypeAttribute
from apps.basics.views import _build_search_payload
from apps.properties.models import Property, PropertyAttributeValue
from apps.listings.models import PropertyFile
from django.contrib.auth import get_user_model

class SearchRedesignTests(TestCase):
    def setUp(self):
        usage=PropertyUsage.objects.create(name='search_usage',display_name='کاربری آزمایشی')
        self.kind = PropertyType.objects.create(name='search_kind', display_name='نوع آزمایشی',property_usage=usage)
        self.area = Attribute.objects.create(name='search_area', display_name='مساحت آزمایشی', data_type='decimal', filter_type='range', entity='property')
        PropertyTypeAttribute.objects.create(property_type=self.kind, attribute=self.area)

    def test_schema_follows_form_binding_without_legacy_search_link(self):
        self.assertEqual([f['name'] for f in _build_search_payload(self.kind,None)['propertyFilters']], ['search_area'])
        self.area.filter_type='none'; self.area.save()
        self.assertEqual(_build_search_payload(self.kind,None)['propertyFilters'], [])

    def test_schema_carries_grouping_metadata(self):
        field=_build_search_payload(self.kind,None)['propertyFilters'][0]
        self.assertIn('category',field); self.assertIn('isFacility',field); self.assertIn('inputType',field)

    def test_filter_related_property_and_decimal_bounds(self):
        from apps.common.search_attributes import apply_search_attributes
        user=get_user_model().objects.create_user(username='search-test')
        ids=[]
        for i,number in enumerate(('80.5','100.25')):
            prop=Property.objects.create(title='آزمایشی',internal_code=f'SEARCH-{i}',consultant=user,property_type_ref=self.kind,area=100,address='آزمایشی')
            PropertyAttributeValue.objects.create(property=prop,attribute=self.area,value_decimal=Decimal(number))
            file=PropertyFile.objects.create(property=prop,title='آزمایشی',created_by=user,publish_channel='WEBSITE',status='DRAFT')
            ids.append(file.pk)
        params=QueryDict(f'propertyTypeRef={self.kind.pk}&attr_search_area_min=۹۰٫۵')
        result=apply_search_attributes(PropertyFile.objects.all(),params,property_path='property__')
        self.assertEqual(list(result.values_list('pk',flat=True)),[ids[1]])

    def test_invalid_and_reversed_ranges_are_errors(self):
        from apps.common.search_attributes import apply_search_attributes
        for query in ('attr_search_area_min=abc','attr_search_area_min=10&attr_search_area_max=2'):
            with self.assertRaises(ValidationError):
                apply_search_attributes(Property.objects.all(),QueryDict(f'propertyTypeRef={self.kind.pk}&{query}'))

    def test_disabled_and_unbound_known_attributes_are_rejected(self):
        from apps.common.search_attributes import apply_search_attributes
        self.area.filter_type='none'; self.area.save()
        with self.assertRaises(ValidationError):
            apply_search_attributes(Property.objects.all(),QueryDict(f'propertyTypeRef={self.kind.pk}&attr_search_area_min=10'))

    def test_boolean_false_and_multiselect_or_with_and(self):
        from apps.common.search_attributes import apply_search_attributes
        boolean=Attribute.objects.create(name='search_bool',display_name='پارکینگ آزمایشی',data_type='boolean',filter_type='exists')
        multi=Attribute.objects.create(name='search_multi',display_name='چند گزینه آزمایشی',data_type='multiselect',filter_type='exact')
        for a in (boolean,multi): PropertyTypeAttribute.objects.create(property_type=self.kind,attribute=a)
        for value in ('a','b','c'): AttributeOption.objects.create(attribute=multi,value=value,display_name=value)
        user=get_user_model().objects.create_user(username='search-multi')
        expected=[]
        for i,(flag,options) in enumerate(((False,['a']),(False,['b']),(True,['b']),(False,['c']))):
            prop=Property.objects.create(title='آزمایشی',internal_code=f'MULTI-{i}',consultant=user,property_type_ref=self.kind,area=10,address='آزمایشی')
            PropertyAttributeValue.objects.create(property=prop,attribute=boolean,value_boolean=flag)
            PropertyAttributeValue.objects.create(property=prop,attribute=multi,value_json=options)
            if i in (0,1):expected.append(prop.pk)
        params=QueryDict(f'propertyTypeRef={self.kind.pk}&attr_search_bool=false&attr_search_multi=%5B%22a%22,%22b%22%5D')
        self.assertEqual(set(apply_search_attributes(Property.objects.all(),params).values_list('pk',flat=True)),set(expected))

    def test_file_attribute_namespace_filters_the_file_itself(self):
        from apps.common.search_attributes import apply_search_attributes
        deal=DealType.objects.create(name='search_sale',display_name='معامله آزمایشی')
        field=Attribute.objects.create(name='search_bool',display_name='ویژگی فایل آزمایشی',data_type='boolean',filter_type='exists',entity='property_file')
        DealTypeAttribute.objects.create(deal_type=deal,attribute=field)
        user=get_user_model().objects.create_user(username='search-file')
        prop=Property.objects.create(title='آزمایشی',internal_code='FILE-ONE',consultant=user,property_type_ref=self.kind,area=10,address='آزمایشی')
        from apps.listings.models import PropertyFileAttributeValue
        from apps.common.test_deal_schemas import versioned_listing_metadata
        metadata=versioned_listing_metadata(deal)
        files=[]
        for index,flag in enumerate((True,False)):
            prop=Property.objects.create(title='آزمایشی',internal_code=f'FILE-EXTRA-{index}',consultant=user,property_type_ref=self.kind,area=10,address='آزمایشی')
            file=PropertyFile.objects.create(property=prop,title='آزمایشی',created_by=user,publish_channel='WEBSITE',status='DRAFT',deal_type=deal,**metadata)
            PropertyFileAttributeValue.objects.create(property_file=file,attribute=field,value_boolean=flag);files.append(file.pk)
        result=apply_search_attributes(PropertyFile.objects.all(),QueryDict(f'dealType={deal.pk}&fileattr_search_bool=false'),property_path='property__')
        self.assertEqual(list(result.values_list('pk',flat=True)),[files[1]])

    def test_fixed_area_range_is_decimal_and_validated(self):
        from apps.common.search_attributes import apply_area_bounds
        user=get_user_model().objects.create_user(username='search-fixed')
        for i,area in enumerate((80,100)):
            Property.objects.create(title='آزمایشی',internal_code=f'FIXED-{i}',consultant=user,property_type_ref=self.kind,area=area,address='آزمایشی')
        self.assertEqual(apply_area_bounds(Property.objects.all(),QueryDict('areaMin=۸۰٫۵')).count(),1)
        with self.assertRaises(ValidationError):apply_area_bounds(Property.objects.all(),QueryDict('areaMin=100&areaMax=80'))

    def test_numeric_exists_means_recorded_value_including_zero(self):
        from apps.common.search_attributes import apply_search_attributes
        self.area.filter_type='exists';self.area.save()
        user=get_user_model().objects.create_user(username='search-exists')
        ids=[]
        for i,value in enumerate((0,None,5)):
            prop=Property.objects.create(title='آزمایشی',internal_code=f'EXISTS-{i}',consultant=user,property_type_ref=self.kind,area=10,address='آزمایشی')
            if value is not None:PropertyAttributeValue.objects.create(property=prop,attribute=self.area,value_decimal=value)
            ids.append(prop.pk)
        for value,expected in (('true',{ids[0],ids[2]}),('false',{ids[1]})):
            params=QueryDict(f'propertyTypeRef={self.kind.pk}&attr_search_area={value}')
            self.assertEqual(set(apply_search_attributes(Property.objects.all(),params).values_list('pk',flat=True)),expected)

    def test_property_endpoint_applies_current_attribute_and_rejects_unbound(self):
        from apps.common.testing import CRMClient
        reader=get_user_model().objects.create_user(username='search-admin-api',role='ADMIN')
        client=CRMClient();client.force_login(reader)
        rows=[]
        for i,value in enumerate((5,20)):
            prop=Property.objects.create(title='آزمایشی',internal_code=f'API-ATTR-{i}',consultant=reader,property_type_ref=self.kind,area=100,address='آزمایشی')
            PropertyAttributeValue.objects.create(property=prop,attribute=self.area,value_decimal=value);rows.append(prop.pk)
        url=f'/properties/api/properties/?propertyTypeRef={self.kind.pk}&attr_search_area_min=10'
        response=client.get(url)
        self.assertEqual(response.status_code,200,response.content[:250])
        self.assertEqual([r['id'] for r in response.json()['results']],[rows[1]])
        PropertyTypeAttribute.objects.filter(property_type=self.kind,attribute=self.area).update(is_active=False)
        self.assertEqual(client.get(url).status_code,400)

    def test_file_endpoint_filters_on_the_related_property_and_preserves_permission(self):
        from apps.common.testing import CRMClient
        from apps.common.test_deal_schemas import versioned_listing_metadata
        reader=get_user_model().objects.create_user(username='search-file-admin',role='ADMIN')
        deal=DealType.objects.create(name='search_api_deal',display_name='نوع معامله آزمایشی')
        metadata=versioned_listing_metadata(deal)
        client=CRMClient();client.force_login(reader)
        ids=[]
        for i,value in enumerate((5,20)):
            prop=Property.objects.create(title='آزمایشی',internal_code=f'API-FILE-{i}',consultant=reader,property_type_ref=self.kind,area=100,address='آزمایشی',review_status='APPROVED')
            PropertyAttributeValue.objects.create(property=prop,attribute=self.area,value_decimal=value)
            file=PropertyFile.objects.create(property=prop,title='آزمایشی',created_by=reader,assigned_to=reader,publish_channel='WEBSITE',status='ACTIVE',deal_type=deal,**metadata);ids.append(file.pk)
        url=f'/property-files/api/property-files/explore/?propertyTypeRef={self.kind.pk}&attr_search_area_min=10'
        response=client.get(url)
        self.assertEqual(response.status_code,200,response.content[:250])
        self.assertEqual([r['id'] for r in response.json()['results']],[ids[1]])
        denied=get_user_model().objects.create_user(username='search-file-denied')
        client.force_login(denied)
        self.assertEqual(client.get(url).status_code,403)

    def test_search_tick_changes_reach_fresh_schema_after_api_update(self):
        import json
        from apps.common.testing import CRMClient
        from django.core.cache import cache
        cache.clear()
        reader=get_user_model().objects.create_user(username='search-tick-admin',role='ADMIN')
        client=CRMClient();client.force_login(reader)
        schema_url=f'/basics/api/schema/search/?propertyType={self.kind.pk}'
        self.assertIn(self.area.name,{f['name'] for f in client.get(schema_url).json()['propertyFilters']})
        for filter_type,expected in (('none',False),('range',True)):
            with self.captureOnCommitCallbacks(execute=True):
                response=client.patch(f'/basics/api/attributes/{self.area.pk}/',data=json.dumps({'filterType':filter_type}),content_type='application/json')
            self.assertEqual(response.status_code,200,response.content[:250])
            names={f['name'] for f in client.get(schema_url).json()['propertyFilters']}
            self.assertEqual(self.area.name in names,expected)
        cache.clear()
