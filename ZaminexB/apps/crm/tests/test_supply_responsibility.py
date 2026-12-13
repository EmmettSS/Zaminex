"""Supply responsibility never derives from the physical appraiser."""
from types import SimpleNamespace
from unittest.mock import patch, Mock
from django.test import SimpleTestCase
from django.core.exceptions import PermissionDenied


class SupplyResponsibilityPolicyTests(SimpleTestCase):
    def setUp(self):
        self.user = SimpleNamespace(pk=7, is_active=True, is_authenticated=True)
        self.prop = SimpleNamespace(pk=9, district_id=3, consultant_id=7,
                                    status='AVAILABLE', review_status='APPROVED', registration_case=None)
        self.listing = SimpleNamespace(pk=10, property=self.prop, property_id=9, deal_type_id=2,
                                       assigned_to_id=7, status='DRAFT')

    def test_appraiser_is_not_supply_manager(self):
        from apps.crm.services.supply_access import can_create_supply
        with patch('apps.crm.services.supply_access.has_permission', return_value=True), patch('apps.crm.services.supply_access.supply_creation_ranges') as ranges:
            ranges.return_value.exists.return_value = False
            self.assertFalse(can_create_supply(self.user, self.prop))

    def test_manager_without_create_grant_is_denied(self):
        from apps.crm.services.supply_access import can_create_supply
        with patch('apps.crm.services.supply_access.has_permission', return_value=False), patch('apps.crm.services.supply_access.supply_creation_ranges') as ranges:
            self.assertFalse(can_create_supply(self.user, self.prop))
            ranges.assert_not_called()

    def test_assignment_does_not_replace_edit_permission(self):
        from apps.crm.services.supply_access import can_operate_supply
        with patch('apps.crm.services.supply_access.has_permission', return_value=False), patch('apps.crm.services.supply_access.supply_in_scope') as scope:
            self.assertFalse(can_operate_supply(self.user, self.listing, 'listing.edit'))
            scope.assert_not_called()

    def test_revoked_assignment_denies_even_when_assigned_to_field_still_matches(self):
        from apps.crm.services.supply_access import require_supply_operation
        with patch('apps.crm.services.supply_access.has_permission', return_value=True), patch('apps.crm.services.supply_access.supply_in_scope', return_value=False):
            with self.assertRaises(PermissionDenied):
                require_supply_operation(self.user, self.listing, 'listing.edit')

    def test_cancelled_registration_cannot_start_supply(self):
        from apps.crm.services.supply_access import can_create_supply
        self.prop.registration_case = SimpleNamespace(status='CANCELLED')
        with patch('apps.crm.services.supply_access.has_permission', return_value=True):
            self.assertFalse(can_create_supply(self.user, self.prop))

from django.test import TestCase
from django.contrib.auth.models import Group, Permission
from apps.accounts.models import SalesRange, User
from apps.basics.models import Province, City, District, DealType, DealTypeVersion
from apps.properties.models import Property
from apps.listings.models import PropertyFile
from apps.crm.models import RangeRoute, RangeRouteEvent
from apps.crm.services import range_routing
from apps.crm.services.access import scoped_property_queryset, scoped_property_file_queryset
from apps.crm.services.supply_access import can_create_supply, can_operate_supply


class SupplyResponsibilityScopeTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.city = City.objects.create(name='شهر آزمایشی مسئولیت', province=Province.objects.create(name='استان آزمایشی مسئولیت'))
        cls.district = District.objects.create(name='محله آزمایشی مسئولیت', city=cls.city)
        cls.outside = District.objects.create(name='محله خارج آزمایشی', city=cls.city)
        cls.sale = DealType.objects.create(name='فروش آزمایشی مسئولیت')
        cls.rent = DealType.objects.create(name='اجاره آزمایشی مسئولیت')
        cls.sales_range = SalesRange.objects.create(name='رنج فروش آزمایشی مسئولیت')
        cls.rent_range = SalesRange.objects.create(name='رنج اجاره آزمایشی مسئولیت')
        for scope, dt in [(cls.sales_range,cls.sale),(cls.rent_range,cls.rent)]:
            scope.deal_types.add(dt); scope.districts.add(cls.district)
        cls.appraiser = User.objects.create_user(username='appraiser-responsibility-test', role='AGENT')
        cls.agent = User.objects.create_user(username='agent-responsibility-test', role='AGENT', first_name='کارشناس', last_name='آزمایشی مسئولیت')
        cls.sale_manager = User.objects.create_user(username='sale-manager-responsibility-test', role='RANGE_MANAGER')
        cls.rent_manager = User.objects.create_user(username='rent-manager-responsibility-test', role='RANGE_MANAGER')
        cls.sales_range.managers.add(cls.sale_manager);cls.rent_range.managers.add(cls.rent_manager)
        cls.sales_range.members.add(cls.agent,cls.appraiser)
        for name, codes in [('AGENT',['property.view','listing.view','listing.edit']),('RANGE_MANAGER',['property.view','listing.view','listing.create','listing.edit','property_file.assign'])]:
            Group.objects.get(name=name).permissions.add(*Permission.objects.filter(codename__in=codes))
        from apps.common.test_deal_schemas import dynamic_version_fixture
        dynamic_version_fixture(cls.sale,'SALE'); dynamic_version_fixture(cls.rent,'RENT')
        cls.prop = Property.objects.create(title='ملک آزمایشی مشترک',consultant=cls.appraiser,property_type='APARTMENT',area=80,address='نشانی آزمایشی',district=cls.district,status='AVAILABLE',review_status='APPROVED')
        cls.sale_file=PropertyFile.objects.create(property=cls.prop,deal_type=cls.sale,deal_type_version=cls.sale.versions.first(),title='عرضه فروش آزمایشی',created_by=cls.sale_manager,assigned_to=None,status='DRAFT',publish_channel='WEBSITE')
        cls.rent_file=PropertyFile.objects.create(property=cls.prop,deal_type=cls.rent,deal_type_version=cls.rent.versions.first(),title='عرضه اجاره آزمایشی',created_by=cls.rent_manager,assigned_to=None,status='DRAFT',publish_channel='WEBSITE')
        cls.route=RangeRoute.objects.create(listing=cls.sale_file,deal_type=cls.sale,district=cls.district,sales_range=cls.sales_range,state='AWAITING_AGENT')
        RangeRoute.objects.create(listing=cls.rent_file,deal_type=cls.rent,district=cls.district,sales_range=cls.rent_range,state='AWAITING_AGENT')

    def test_managers_share_physical_property_but_supply_is_separate(self):
        self.assertTrue(scoped_property_queryset(self.sale_manager).filter(pk=self.prop.pk).exists())
        self.assertTrue(scoped_property_queryset(self.rent_manager).filter(pk=self.prop.pk).exists())
        self.assertTrue(can_create_supply(self.sale_manager,self.prop,self.sale.pk))
        self.assertFalse(can_create_supply(self.sale_manager,self.prop,self.rent.pk))
        self.assertEqual(set(scoped_property_file_queryset(self.sale_manager).values_list('pk',flat=True)),{self.sale_file.pk})
        self.assertEqual(set(scoped_property_file_queryset(self.rent_manager).values_list('pk',flat=True)),{self.rent_file.pk})

    def test_old_appraiser_and_unassigned_member_have_no_commercial_access(self):
        for person in (self.appraiser,self.agent):
            self.assertFalse(scoped_property_queryset(person).filter(pk=self.prop.pk).exists())
            self.assertFalse(scoped_property_file_queryset(person).exists())
            self.assertFalse(can_create_supply(person,self.prop,self.sale.pk))

    def assign(self):
        self.route.assigned_to=self.agent;self.route.state='ASSIGNED';self.route.save()
        self.sale_file.assigned_to=self.agent;self.sale_file.save(update_fields=['assigned_to'])

    def test_assigned_agent_sees_only_own_supply_and_parent_property(self):
        self.assign()
        self.assertTrue(scoped_property_queryset(self.agent).filter(pk=self.prop.pk).exists())
        self.assertEqual(set(scoped_property_file_queryset(self.agent).values_list('pk',flat=True)),{self.sale_file.pk})
        self.assertTrue(can_operate_supply(self.agent,self.sale_file))
        self.assertFalse(can_operate_supply(self.agent,self.rent_file))
        self.assertFalse(can_create_supply(self.agent,self.prop,self.sale.pk))

    def test_membership_or_coverage_revoke_removes_stale_assignment(self):
        self.assign();self.sales_range.members.remove(self.agent)
        self.assertFalse(can_operate_supply(self.agent,self.sale_file))
        self.assertFalse(scoped_property_queryset(self.agent).filter(pk=self.prop.pk).exists())
        self.sales_range.members.add(self.agent);self.sales_range.districts.clear()
        self.assertFalse(can_operate_supply(self.agent,self.sale_file))

    def test_delegated_member_can_assign_with_explicit_grant(self):
        group=Group.objects.create(name='آزمایشی تخصیص مستقل')
        group.permissions.add(*Permission.objects.filter(codename='property_file.assign'))
        self.appraiser.groups.add(group)
        updated=range_routing.decide_route(self.route.pk,self.appraiser,version=self.route.version,assigned_to_id=self.agent.pk)
        self.assertEqual(updated.assigned_to_id,self.agent.pk)
        self.assertTrue(updated.events.exists())
        group.permissions.clear()
        with self.assertRaises(PermissionDenied):
            range_routing.decide_route(updated.pk,self.appraiser,version=updated.version,assigned_to_id=self.appraiser.pk)

    def test_manager_creates_unassigned_draft_without_inheriting_appraiser(self):
        from apps.crm.services.supply_workflow import save_listing
        from apps.basics.models import MarketingChannel
        MarketingChannel.objects.get_or_create(kind='publish',code='WEBSITE',defaults={'label':'وب آزمایشی'})
        prop=Property.objects.create(title='ملک تازه آزمایشی عرضه',consultant=self.appraiser,property_type='APARTMENT',area=90,address='آزمایشی',district=self.district,status='AVAILABLE',review_status='APPROVED')
        item=save_listing(self.sale_manager,{'property':prop.pk,'deal_type':self.sale.pk,'status':'DRAFT'})
        self.assertIsNone(item.assigned_to_id)
        self.assertEqual(item.status,'DRAFT')
        self.assertEqual(item.range_routes.get(criteria_active=True).state,'AWAITING_AGENT')
        with self.assertRaises(PermissionDenied):
            save_listing(self.appraiser,{'property':prop.pk,'deal_type':self.sale.pk,'status':'DRAFT'})

    def test_summary_reports_independent_current_assignee_and_history(self):
        from apps.properties.serializers import PropertySerializer, PropertyListSerializer
        self.assign()
        RangeRouteEvent.objects.create(route=self.route,actor=self.sale_manager,before={'assigned_to_id':None},after={'assigned_to_id':self.agent.pk},reason='ارجاع آزمایشی')
        serializer=PropertySerializer(context={'request':SimpleNamespace(user=self.agent)})
        rows=serializer.get_supply_responsibilities(self.prop)
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]['listing_id'],self.sale_file.pk)
        self.assertEqual(rows[0]['assigned_to_name'],'کارشناس آزمایشی مسئولیت')
        self.assertEqual(rows[0]['history'][0]['to_name'],'کارشناس آزمایشی مسئولیت')
        self.assertIn('supply_responsibilities',PropertyListSerializer.Meta.fields)

    def test_my_properties_follows_supply_not_physical_appraiser(self):
        from apps.crm.services.supply_access import own_property_scope
        self.assign()
        self.assertTrue(scoped_property_queryset(self.agent).filter(own_property_scope(self.agent)).filter(pk=self.prop.pk).exists())
        self.assertFalse(scoped_property_queryset(self.appraiser).filter(own_property_scope(self.appraiser)).filter(pk=self.prop.pk).exists())

    def test_direct_legacy_and_crm_detail_deny_unassigned_appraiser(self):
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.listings.views import PropertyFileViewSet
        from apps.crm.views import PropertyFileCrmViewSet
        factory=APIRequestFactory()
        for view in (PropertyFileViewSet,PropertyFileCrmViewSet):
            request=factory.get('/api/property-files/1/')
            force_authenticate(request,user=self.appraiser)
            response=view.as_view({'get':'retrieve'})(request,pk=self.sale_file.pk)
            self.assertEqual(response.status_code,404)
        self.assign()
        request=factory.patch('/crm/api/property-files/1/',{'description':'آزمایشی'},format='json')
        force_authenticate(request,user=self.agent)
        response=PropertyFileCrmViewSet.as_view({'patch':'partial_update'})(request,pk=self.rent_file.pk)
        self.assertEqual(response.status_code,404)

    def test_edit_grant_revocation_removes_serialized_capability_and_blocks_write(self):
        from apps.listings.serializers import PropertyFileSerializer
        self.assign()
        serializer=PropertyFileSerializer(context={'request':SimpleNamespace(user=self.agent)})
        self.assertTrue(can_operate_supply(self.agent,self.sale_file))
        Group.objects.get(name='AGENT').permissions.remove(*Permission.objects.filter(codename='listing.edit'))
        self.assertFalse(can_operate_supply(self.agent,self.sale_file))
        from apps.crm.services.supply_access import require_supply_operation
        with self.assertRaises(PermissionDenied):
            require_supply_operation(self.agent,self.sale_file)

    def test_outside_geography_cannot_be_created_by_manager(self):
        self.prop.district=self.outside; self.prop.save(update_fields=['district'])
        self.assertFalse(can_create_supply(self.sale_manager,self.prop,self.sale.pk))
        self.assertFalse(scoped_property_queryset(self.sale_manager).filter(pk=self.prop.pk).exists())

    def test_completed_or_closed_registration_does_not_block_independent_supply(self):
        from apps.crm.services.supply_access import property_allows_supply
        for state in ('COMPLETED','CLOSED'):
            prop=SimpleNamespace(review_status='APPROVED',status='AVAILABLE',registration_case=SimpleNamespace(status=state))
            self.assertTrue(property_allows_supply(prop))

    def test_manager_title_without_assign_grant_cannot_initiate_supply(self):
        Group.objects.get(name='RANGE_MANAGER').permissions.remove(*Permission.objects.filter(codename='property_file.assign'))
        self.assertFalse(can_create_supply(self.sale_manager,self.prop,self.sale.pk))
        with self.assertRaises(PermissionDenied):
            range_routing.decide_route(self.route.pk,self.sale_manager,version=self.route.version,assigned_to_id=self.agent.pk)

    def test_legacy_status_operations_reject_invalid_property(self):
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.listings.views import PropertyFileViewSet
        Group.objects.get(name='RANGE_MANAGER').permissions.add(*Permission.objects.filter(codename='listing.status'))
        self.prop.status='INACTIVE'; self.prop.save(update_fields=['status'])
        for action in ('transition','pause','archive','set_status','sold'):
            request=APIRequestFactory().post('/api/property-files/action/',{'status':'PAUSED'},format='json')
            force_authenticate(request,user=self.sale_manager)
            response=PropertyFileViewSet.as_view({'post':action})(request,pk=self.sale_file.pk)
            self.assertEqual(response.status_code,403,action)

    def test_legacy_no_route_cannot_activate_until_independently_assigned(self):
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.listings.views import PropertyFileViewSet
        Group.objects.get(name='RANGE_MANAGER').permissions.add(*Permission.objects.filter(codename='listing.status'))
        self.route.delete()
        request=APIRequestFactory().post('/api/property-files/set_status/',{'status':'ACTIVE'},format='json')
        force_authenticate(request,user=self.sale_manager)
        response=PropertyFileViewSet.as_view({'post':'set_status'})(request,pk=self.sale_file.pk)
        self.assertEqual(response.status_code,400)
        self.sale_file.refresh_from_db();self.assertEqual(self.sale_file.status,'DRAFT')

    def test_property_market_price_uses_visible_supplies_only(self):
        from apps.properties.serializers import PropertySerializer
        self.assign()
        serializer=PropertySerializer(context={'request':SimpleNamespace(user=self.agent)})
        self.sale_file.sale_price=100000; self.sale_file.save(update_fields=['sale_price'])
        rent_view=PropertySerializer(context={'request':SimpleNamespace(user=self.rent_manager)})
        self.assertIsNone(rent_view.get_price(self.prop))
        self.assertIsNone(rent_view.get_pricePerSqm(self.prop))
        self.assertIsNone(rent_view.get_priceDeviationIndex(self.prop))
