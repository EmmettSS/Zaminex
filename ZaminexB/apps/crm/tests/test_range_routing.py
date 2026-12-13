from django.test import TestCase
from apps.accounts.models import SalesRange, User
from apps.basics.models import Province, City, District, DealType
from apps.crm.models import Contact, Inquiry, InquiryPreference
from apps.crm.services import range_routing


class RangeRoutingTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from apps.basics.models import MarketingChannel
        for kind, code in [('incoming', 'OWNER_REFERRAL'), ('publish', 'WEBSITE')]:
            MarketingChannel.objects.get_or_create(kind=kind, code=code, defaults={'label':'کانال آزمایشی'})
        cls.city = City.objects.create(name='شهر آزمایشی رنج', province=Province.objects.create(name='استان آزمایشی رنج'))
        cls.a = District.objects.create(name='معلم آزمایشی', city=cls.city)
        cls.b = District.objects.create(name='فرهنگ آزمایشی', city=cls.city)
        cls.buy = DealType.objects.create(name='خرید آزمایشی رنج')
        cls.rent = DealType.objects.create(name='اجاره آزمایشی رنج')
        cls.r1 = SalesRange.objects.create(name='رنج معلم آزمایشی')
        cls.r2 = SalesRange.objects.create(name='رنج فرهنگ آزمایشی')
        cls.r1.deal_types.add(cls.buy)
        cls.r1.districts.add(cls.a)
        cls.r2.deal_types.add(cls.rent)
        cls.r2.districts.add(cls.b)
        cls.actor = User.objects.create_user(username='routing-admin-test', role='ADMIN')
        from django.contrib.auth.models import Group, Permission
        group = Group.objects.get(name='RANGE_MANAGER')
        group.permissions.add(*Permission.objects.filter(codename__in=['case.assign', 'inquiry.view', 'case.view']))
        cls.contact = Contact.objects.create(full_name='متقاضی آزمایشی رنج')

    def test_matching_does_not_combine_two_ranges(self):
        self.assertEqual(list(range_routing.matching_ranges(deal_type_id=self.buy.pk, district_id=self.a.pk)), [self.r1])
        self.assertFalse(range_routing.matching_ranges(deal_type_id=self.buy.pk, district_id=self.b.pk).exists())
        self.r1.cities.add(self.city)
        self.assertEqual(list(range_routing.matching_ranges(deal_type_id=self.buy.pk, district_id=self.b.pk)), [self.r1])
        self.r1.is_active = False
        self.r1.save()
        self.assertFalse(range_routing.matching_ranges(deal_type_id=self.buy.pk, district_id=self.a.pk).exists())

    def test_independent_referrals_are_idempotent_and_preserve_history(self):
        inquiry = Inquiry.objects.create(contact=self.contact)
        pref = InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.buy)
        pref.districts.set([self.a, self.b])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        routes = {r.district_id:r for r in inquiry.range_routes.all()}
        self.assertEqual(len(routes), 2)
        self.assertEqual(routes[self.a.pk].sales_range_id, self.r1.pk)
        self.assertEqual(routes[self.a.pk].state, 'AWAITING_AGENT')
        self.assertEqual(routes[self.b.pk].state, 'NO_MATCH')
        self.r2.deal_types.add(self.buy)
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        self.assertEqual(inquiry.range_routes.get(district=self.b).sales_range_id, self.r2.pk)
        pref.districts.remove(self.a)
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        removed = inquiry.range_routes.get(district=self.a)
        self.assertEqual(removed.state, 'REVIEW')
        self.assertTrue(removed.events.exists())

    def make_route(self):
        inquiry = Inquiry.objects.create(contact=self.contact)
        pref = InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.buy)
        pref.districts.set([self.a, self.b])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        return inquiry.range_routes.get(district=self.a)

    def test_range_selection_and_independent_agent_assignment_enforce_scope(self):
        from django.core.exceptions import PermissionDenied, ValidationError
        from apps.crm.services.supply_workflow import CaseVersionConflict
        route = self.make_route()
        manager = User.objects.create_user(username='routing-manager-test', role='RANGE_MANAGER')
        agent = User.objects.create_user(username='routing-agent-test', role='AGENT')
        outsider = User.objects.create_user(username='routing-outside-test', role='AGENT')
        self.r1.managers.add(manager)
        self.r1.members.add(agent)
        self.assertTrue(range_routing.route_payload(route,manager)['can_choose_range'])
        with self.assertRaises(PermissionDenied):
            range_routing.decide_route(route.pk, outsider, version=route.version, sales_range_id=self.r1.pk)
        with self.assertRaises(PermissionDenied):
            range_routing.decide_route(route.pk, outsider, version=route.version, assigned_to_id=agent.pk)
        with self.assertRaises(ValidationError):
            range_routing.decide_route(route.pk, manager, version=route.version, assigned_to_id=outsider.pk)
        updated = range_routing.decide_route(route.pk, manager, version=route.version, assigned_to_id=agent.pk)
        self.assertEqual(updated.assigned_to_id, agent.pk)
        self.assertEqual(updated.state, 'ASSIGNED')
        self.assertIsNone(route.inquiry.range_routes.get(district=self.b).assigned_to_id)
        with self.assertRaises(CaseVersionConflict):
            range_routing.decide_route(route.pk, manager, version=route.version, assigned_to_id=agent.pk)
        self.r1.members.remove(agent)
        range_routing.sync_inquiry_routes(route.inquiry_id, actor=self.actor)
        updated.refresh_from_db()
        self.assertEqual(updated.state, 'REVIEW')
        self.assertEqual(updated.assigned_to_id, agent.pk)

    def test_overlap_requires_company_manager_and_revalidates_criteria(self):
        from django.core.exceptions import ValidationError
        self.r2.deal_types.add(self.buy)
        self.r2.districts.add(self.a)
        route = self.make_route()
        self.assertEqual(route.state, 'AWAITING_RANGE')
        chosen = range_routing.decide_route(route.pk, self.actor, version=route.version, sales_range_id=self.r2.pk)
        self.assertEqual(chosen.sales_range_id, self.r2.pk)
        self.r2.is_active = False
        self.r2.save()
        with self.assertRaises(ValidationError):
            range_routing.decide_route(route.pk, self.actor, version=chosen.version, sales_range_id=self.r2.pk)
        range_routing.sync_inquiry_routes(route.inquiry_id)
        chosen.refresh_from_db()
        self.assertEqual(chosen.state, 'REVIEW')

    def test_api_needs_routing_does_not_expose_unrelated_routes(self):
        from apps.common.testing import CRMAPIClient
        route = self.make_route()
        manager = User.objects.create_user(username='routing-queue-manager', role='RANGE_MANAGER')
        client = CRMAPIClient(); client.force_authenticate(manager)
        url = f'/crm/api/inquiries/{route.inquiry_id}/routing-setup/'
        self.assertIn(client.get(url).status_code, (403,404))
        self.r1.managers.add(manager)
        response = client.get(url)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual({row['route_id'] for row in response.data['routes']}, {route.pk})
        foreign = route.inquiry.range_routes.get(district=self.b)
        response = client.post(url, {'mode':'manage','decisions':[{'route_id':foreign.pk,
            'version':foreign.version,'sales_range':self.r2.pk}]}, format='json')
        self.assertIn(response.status_code, (403,404))

    def test_property_case_route_filter_preserves_range_and_read_permission(self):
        from apps.common.testing import CRMAPIClient
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.models import PropertyRegistrationRequest
        from apps.crm.services.supply_workflow import save_listing
        from apps.properties.models import Property
        from django.contrib.auth.models import Group, Permission
        version = dynamic_version_fixture(self.buy, 'SALE')
        manager = User.objects.create_user(username='case-route-manager-test', role='RANGE_MANAGER')
        group = Group.objects.get(name='RANGE_MANAGER')
        group.permissions.add(*Permission.objects.filter(codename__in=['listing.view', 'property_file.assign']))
        self.r1.managers.add(manager)
        cases, routes = [], []
        for index, district in enumerate([self.a, self.a, self.b]):
            prop = Property.objects.create(title=f'ملک آزمایشی فیلتر {index}', consultant=self.actor,
                area=100, address='آزمایشی', district=district, review_status='APPROVED',
                status='AVAILABLE', property_type='APARTMENT')
            case = PropertyRegistrationRequest.objects.create(contact=self.contact, resulting_property=prop)
            listing = save_listing(self.actor, {'property':prop.pk, 'deal_type':self.buy.pk,
                'deal_type_version':version.pk, 'terms':{'sale_price':1000000}, 'status':'DRAFT'})
            cases.append(case)
            routes.append(listing.range_routes.get(criteria_active=True))
        client = CRMAPIClient()
        def rows_for(case):
            # A fresh user instance also verifies permission changes across requests.
            client.force_authenticate(User.objects.get(pk=manager.pk))
            response = client.get(f'/crm/api/property-files/{case.resulting_property.property_files.first().pk}/referral/')
            if response.status_code in (403,404): return []
            self.assertEqual(response.status_code, 200, response.data)
            return response.data
        self.assertEqual([row['id'] for row in rows_for(cases[0])], [routes[0].pk])
        self.assertEqual([row['id'] for row in rows_for(cases[1])], [routes[1].pk])
        self.assertEqual(rows_for(cases[2]), [])
        self.r1.deal_types.remove(self.buy)
        self.assertEqual(rows_for(cases[0]), [])
        client.force_authenticate(User.objects.get(pk=manager.pk))
        denied = client.post(f'/crm/api/property-files/{routes[0].listing_id}/referral/',
            {'version':routes[0].version, 'assigned_to':manager.pk}, format='json')
        self.assertEqual(denied.status_code, 404)
        self.r1.deal_types.add(self.buy)
        group.permissions.remove(Permission.objects.get(codename='listing.view'))
        self.assertEqual(rows_for(cases[0]), [])

    def test_range_edit_rechecks_existing_referrals(self):
        from apps.common.testing import CRMAPIClient
        route = self.make_route()
        client = CRMAPIClient()
        client.force_authenticate(self.actor)
        response = client.patch(f'/accounts/ranges/{self.r1.pk}/', {'is_active':False}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        route.refresh_from_db()
        self.assertEqual(route.state, 'REVIEW')

    def test_inactive_city_cannot_match_by_district(self):
        self.city.is_active = False
        self.city.save()
        self.assertFalse(range_routing.matching_ranges(deal_type_id=self.buy.pk, district_id=self.a.pk).exists())

    def test_save_needs_creates_routes_in_real_workflow(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import save_inquiry_needs
        dynamic_version_fixture(self.buy, 'SALE')
        # First needs belong to the creator's pending draft; a global assignee is
        # no longer proof of accepted canonical responsibility.
        inquiry = Inquiry.objects.create(contact=self.contact, created_by=self.actor, lead_status='PENDING')
        save_inquiry_needs(inquiry.pk, self.actor, {'version':inquiry.version, 'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk,self.b.pk]}]})
        self.assertEqual(inquiry.range_routes.count(), 2)

    def test_range_api_roundtrip_and_multi_membership(self):
        from apps.common.testing import CRMAPIClient
        client = CRMAPIClient()
        client.force_authenticate(self.actor)
        manager = User.objects.create_user(username='routing-shared-manager', role='RANGE_MANAGER')
        agent = User.objects.create_user(username='routing-shared-agent', role='AGENT')
        payload={'name':'رنج ترکیبی آزمایشی','deal_type_ids':[self.buy.pk,self.rent.pk], 'city_ids':[self.city.pk], 'district_ids':[self.a.pk,self.b.pk], 'manager_ids':[manager.pk], 'member_ids':[agent.pk]}
        created=[]
        for name in ('اول','دوم'):
            response=client.post('/accounts/ranges/', {**payload, 'name':payload['name']+name}, format='json')
            self.assertEqual(response.status_code,201,response.data)
            row=client.get(f"/accounts/ranges/{response.data['id']}/").data
            self.assertEqual(set(row['deal_type_ids']), {self.buy.pk,self.rent.pk})
            self.assertEqual(set(row['district_ids']), {self.a.pk,self.b.pk})
            created.append(response.data['id'])
        self.assertEqual(manager.managed_ranges.filter(pk__in=created).count(),2)
        self.assertEqual(agent.sales_ranges.filter(pk__in=created).count(),2)
        self.buy.is_active=False
        self.buy.save()
        response=client.post('/accounts/ranges/', {**payload,'name':'مرجع غیرفعال آزمایشی'}, format='json')
        self.assertEqual(response.status_code,400)

    def test_introduction_uses_its_district_agent_instead_of_main_owner(self):
        from django.utils import timezone
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.properties.models import Property
        from apps.listings.models import PropertyFile
        from apps.crm.services.inquiry_workflow import introduce_listing
        version=dynamic_version_fixture(self.buy, 'SALE')
        route=self.make_route()
        inquiry=route.inquiry
        # This introduction fixture has one required neighborhood.
        inquiry.preferences.get().districts.set([self.a])
        range_routing.sync_inquiry_routes(inquiry.pk,actor=self.actor)
        route.refresh_from_db()
        inquiry.assigned_to=self.actor
        inquiry.lead_status='ACCEPTED'
        inquiry.acceptance_status='ACCEPTED'
        inquiry.needs_confirmed_at=timezone.now()
        inquiry.save()
        manager=User.objects.create_user(username='routing-intro-manager',role='RANGE_MANAGER')
        agent=User.objects.create_user(username='routing-intro-agent',role='AGENT')
        self.r1.managers.add(manager)
        self.r1.members.add(agent)
        range_routing.decide_route(route.pk,manager,version=route.version,assigned_to_id=agent.pk)
        prop=Property.objects.create(title='ملک آزمایشی رنج', consultant=self.actor, area=100, address='آزمایشی', district=self.a, review_status='APPROVED', status='AVAILABLE', property_type='APARTMENT')
        listing=PropertyFile.objects.create(property=prop,deal_type=self.buy,deal_type_version=version,title='عرضه آزمایشی رنج',created_by=self.actor,status='DRAFT',sale_price=1000000,terms={'sale_price':1000000})
        self.publish_fixture_supply(listing, self.actor)
        introduction,_=introduce_listing(inquiry.pk,self.actor,{'listing_id':listing.pk})
        self.assertEqual(introduction.buyer_consultant_id,agent.pk)

    def test_route_agent_and_manager_can_open_the_parent_inquiry(self):
        from apps.crm.services import can_view_case
        from apps.crm.services.inquiry_workflow import can_manage_inquiry
        from apps.crm.services.access import scoped_case_queryset
        from django.contrib.auth.models import Group, Permission
        Group.objects.get(name='AGENT').permissions.add(*Permission.objects.filter(codename='inquiry.view'))
        route=self.make_route()
        manager=User.objects.create_user(username='routing-view-manager',role='RANGE_MANAGER')
        agent=User.objects.create_user(username='routing-view-agent',role='AGENT')
        self.r1.managers.add(manager)
        self.r1.members.add(agent)
        range_routing.decide_route(route.pk,manager,version=route.version,assigned_to_id=agent.pk)
        for user in (manager,agent):
            self.assertTrue(can_view_case(user,route.inquiry))
            self.assertTrue(can_manage_inquiry(user,route.inquiry))
            self.assertTrue(scoped_case_queryset(user,Inquiry.objects.all(),'inquiry.view').filter(pk=route.inquiry_id).exists())

    def test_reference_deactivation_marks_routes_for_review(self):
        route=self.make_route()
        with self.captureOnCommitCallbacks(execute=True):
            self.a.is_active=False
            self.a.save()
        route.refresh_from_db()
        self.assertEqual(route.state,'REVIEW')

    def test_expired_membership_cannot_decide_or_read_assigned_route(self):
        from django.utils import timezone
        from datetime import timedelta
        from django.core.exceptions import ValidationError
        from apps.accounts.models import ScopeMembership
        from django.contrib.auth.models import Group,Permission
        Group.objects.get(name='AGENT').permissions.add(*Permission.objects.filter(codename='inquiry.view'))
        route=self.make_route()
        manager=User.objects.create_user(username='routing-exp-manager',role='RANGE_MANAGER')
        agent=User.objects.create_user(username='routing-exp-agent',role='AGENT')
        self.r1.managers.add(manager)
        self.r1.members.add(agent)
        range_routing.decide_route(route.pk,manager,version=route.version,assigned_to_id=agent.pk)
        ScopeMembership.objects.filter(user=agent).update(ended_at=timezone.now()-timedelta(seconds=1))
        self.assertFalse(range_routing.visible_routes(agent).filter(pk=route.pk).exists())
        route.refresh_from_db()
        with self.assertRaises(ValidationError):
            range_routing.decide_route(route.pk,manager,version=route.version,assigned_to_id=agent.pk)

    def test_terminal_inquiry_has_no_decision_capabilities(self):
        route=self.make_route()
        inquiry=route.inquiry
        inquiry.status='CLOSED'
        inquiry.save()
        route.refresh_from_db()
        self.assertFalse(range_routing.route_payload(route,self.actor)['can_choose_range'])

    def test_new_inquiry_routes_without_single_global_agent_and_becomes_ready(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import create_inquiry, inquiry_stage
        dynamic_version_fixture(self.buy,'SALE')
        inquiry=create_inquiry(self.actor,{'contact':self.contact.pk,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk,self.b.pk]}]})
        self.assertIsNone(inquiry.assigned_to_id)
        self.assertEqual(inquiry.range_routes.count(),2)
        manager=User.objects.create_user(username='routing-new-manager',role='RANGE_MANAGER')
        agent=User.objects.create_user(username='routing-new-agent',role='AGENT')
        self.r1.managers.add(manager)
        self.r1.members.add(agent)
        route=inquiry.range_routes.get(district=self.a)
        range_routing.decide_route(route.pk,manager,version=route.version,assigned_to_id=agent.pk)
        inquiry.refresh_from_db()
        self.assertEqual(inquiry.lead_status,'ACCEPTED')
        self.assertEqual(inquiry_stage(inquiry),'routing')
        self.assertFalse(range_routing.inquiry_routing_ready(inquiry))
        self.r2.deal_types.add(self.buy)
        self.r2.managers.add(manager)
        self.r2.members.add(agent)
        range_routing.sync_inquiry_routes(inquiry.pk,actor=self.actor)
        other=inquiry.range_routes.get(district=self.b)
        range_routing.decide_route(other.pk,manager,version=other.version,assigned_to_id=agent.pk)
        inquiry.refresh_from_db()
        self.assertTrue(range_routing.inquiry_routing_ready(inquiry))
        self.assertEqual(inquiry_stage(inquiry),'matching')

    def test_saving_supply_routes_it_separately_from_property_appraiser(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.supply_workflow import save_listing
        from apps.properties.models import Property
        version=dynamic_version_fixture(self.buy,'SALE')
        prop=Property.objects.create(title='ملک آزمایشی عرضه مستقل', consultant=self.actor,area=100,address='آزمایشی',district=self.a,review_status='APPROVED',status='AVAILABLE',property_type='APARTMENT')
        listing=save_listing(self.actor,{'property':prop.pk,'deal_type':self.buy.pk,'deal_type_version':version.pk,'terms':{'sale_price':1000000},'status':'DRAFT'})
        route=listing.range_routes.get(criteria_active=True)
        self.assertEqual(route.sales_range_id,self.r1.pk)
        from django.contrib.auth.models import Group, Permission
        Group.objects.get(name='RANGE_MANAGER').permissions.add(*Permission.objects.filter(codename='property_file.assign'))
        manager=User.objects.create_user(username='routing-supply-manager',role='RANGE_MANAGER')
        agent=User.objects.create_user(username='routing-supply-agent',role='AGENT')
        self.r1.managers.add(manager)
        self.r1.members.add(agent)
        range_routing.decide_route(route.pk,manager,version=route.version,assigned_to_id=agent.pk)
        listing.refresh_from_db()
        prop.refresh_from_db()
        self.assertEqual(listing.assigned_to_id,agent.pk)
        self.assertEqual(prop.consultant_id,self.actor.pk)

    def test_closed_supply_cannot_be_assigned(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.properties.models import Property
        from apps.listings.models import PropertyFile
        from django.core.exceptions import ValidationError
        version=dynamic_version_fixture(self.buy,'SALE')
        prop=Property.objects.create(title='ملک آزمایشی بسته',consultant=self.actor,area=100,address='آزمایشی',district=self.a,review_status='APPROVED',status='AVAILABLE',property_type='APARTMENT')
        listing=PropertyFile.objects.create(property=prop,deal_type=self.buy,deal_type_version=version,title='عرضه آزمایشی بسته',created_by=self.actor,assigned_to=self.actor,status='SOLD',sale_price=1000000,terms={'sale_price':1000000})
        range_routing.sync_listing_routes(listing.pk,self.actor)
        route=listing.range_routes.get(criteria_active=True)
        with self.assertRaises(ValidationError):
            range_routing.decide_route(route.pk,self.actor,version=route.version,sales_range_id=self.r1.pk)
        self.assertFalse(range_routing.route_payload(route,self.actor)['can_choose_range'])


    def test_each_geography_and_deal_deactivation_invalidates_assignment(self):
        route=self.make_route()
        for reference in (self.a,self.city,self.city.province,self.buy):
            with self.subTest(reference=reference._meta.model_name):
                with self.captureOnCommitCallbacks(execute=True):
                    reference.is_active=False
                    reference.save()
                route.refresh_from_db()
                self.assertEqual(route.state,'REVIEW')
                with self.captureOnCommitCallbacks(execute=True):
                    reference.is_active=True
                    reference.save()
                route.refresh_from_db()
                self.assertEqual(route.state,'AWAITING_AGENT')


    def test_direct_model_activation_cannot_bypass_pending_route(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.properties.models import Property
        from apps.listings.models import PropertyFile
        from django.core.exceptions import ValidationError
        version=dynamic_version_fixture(self.buy,'SALE')
        prop=Property.objects.create(title='ملک آزمایشی انتشار',consultant=self.actor,area=100,address='آزمایشی',district=self.a,review_status='APPROVED',status='AVAILABLE',property_type='APARTMENT')
        listing=PropertyFile.objects.create(property=prop,deal_type=self.buy,deal_type_version=version,title='عرضه آزمایشی انتشار',created_by=self.actor,assigned_to=self.actor,status='DRAFT',sale_price=1000000,terms={'sale_price':1000000})
        range_routing.sync_listing_routes(listing.pk,self.actor)
        listing.status='ACTIVE'
        with self.assertRaises(ValidationError):
            listing.save(update_fields=['status'])

    def test_assignment_creates_independent_main_work(self):
        route=self.make_route()
        manager=User.objects.create_user(username='routing-task-manager',role='RANGE_MANAGER')
        agent=User.objects.create_user(username='routing-task-agent',role='AGENT')
        self.r1.managers.add(manager)
        self.r1.members.add(agent)
        chosen=range_routing.decide_route(route.pk,manager,version=route.version,assigned_to_id=agent.pk)
        self.assertIsNotNone(chosen.task_id)
        self.assertEqual(chosen.task.assigned_to_id,agent.pk)
        self.assertEqual(chosen.task.inquiry_id,route.inquiry_id)


    def publish_fixture_supply(self, listing, assignee):
        # Positive workflow fixtures use the same draft -> referral -> publish invariant.
        range_routing.sync_listing_routes(listing.pk, self.actor)
        route = listing.range_routes.get(criteria_active=True)
        route.sales_range.members.add(assignee)
        chosen = range_routing.decide_route(route.pk, self.actor, version=route.version, assigned_to_id=assignee.pk)
        self.assertEqual(chosen.state, 'ASSIGNED')
        listing.refresh_from_db()
        listing.status = 'ACTIVE'
        listing.save(update_fields=['status'])
        self.assertEqual(listing.assigned_to_id, assignee.pk)

    def related_route_fixture(self):
        from django.utils import timezone
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.properties.models import Property
        from apps.listings.models import PropertyFile
        from apps.crm.models import Introduction
        from django.contrib.auth.models import Group, Permission
        Group.objects.get(name='AGENT').permissions.add(*Permission.objects.filter(codename__in=['introduction.manage','viewing.manage','deal.manage']))
        version=dynamic_version_fixture(self.buy,'SALE')
        self.r2.deal_types.add(self.buy)
        first=self.make_route()
        inquiry=first.inquiry
        manager=User.objects.create_user(username='routing-related-manager',role='RANGE_MANAGER')
        agents=[User.objects.create_user(username=f'routing-related-agent-{i}',role='AGENT') for i in range(2)]
        for selected_range,agent in zip((self.r1,self.r2),agents):
            selected_range.managers.add(manager)
            selected_range.members.add(agent)
        for route,agent in zip(inquiry.range_routes.order_by('district_id'),agents):
            # Accepting the first responsibility refreshes sibling projections.
            route.refresh_from_db()
            range_routing.decide_route(route.pk,manager,version=route.version,assigned_to_id=agent.pk)
        inquiry.refresh_from_db()
        inquiry.needs_confirmed_at=timezone.now()
        inquiry.save()
        prop=Property.objects.create(title='ملک آزمایشی محله دوم',consultant=self.actor,area=100,address='آزمایشی',district=self.b,review_status='APPROVED',status='AVAILABLE',property_type='APARTMENT')
        listing=PropertyFile.objects.create(property=prop,deal_type=self.buy,deal_type_version=version,title='عرضه آزمایشی محله دوم',created_by=self.actor,status='DRAFT',sale_price=1000000,terms={'sale_price':1000000})
        self.publish_fixture_supply(listing, self.actor)
        intro=Introduction.objects.create(inquiry=inquiry,property_file=listing,buyer_consultant=agents[1],seller_consultant=self.actor,introduced_by=agents[1],customer_interest='INTERESTED')
        return inquiry,intro,agents

    def test_other_district_agent_cannot_mutate_existing_introduction_or_deal(self):
        from django.core.exceptions import PermissionDenied
        from apps.crm.services.inquiry_workflow import update_introduction, create_deal, close_deal
        from apps.crm.models import Deal
        inquiry,intro,agents=self.related_route_fixture()
        with self.assertRaises(PermissionDenied):
            update_introduction(intro.pk,agents[0],{'version':intro.version,'feedback':'نباید ثبت شود'})
        with self.assertRaises(PermissionDenied):
            create_deal(agents[0],{'introduction':intro.pk})
        deal=Deal.objects.create(inquiry=inquiry,introduction=intro,property_file=intro.property_file,assigned_to=agents[1],deal_type_version=intro.property_file.deal_type_version)
        with self.assertRaises(PermissionDenied):
            close_deal(deal.pk,agents[0],{'reason':'آزمایشی','next_action':'CONTINUE_SEARCH'})

    def test_failed_negotiation_continues_with_its_district_agent(self):
        from django.utils import timezone
        from apps.crm.models import Deal
        from apps.crm.services.inquiry_workflow import close_deal
        from apps.followups.models import FollowUp
        inquiry,intro,agents=self.related_route_fixture()
        self.assertIsNone(inquiry.assigned_to_id)
        deal=Deal.objects.create(inquiry=inquiry,introduction=intro,property_file=intro.property_file,assigned_to=agents[1],deal_type_version=intro.property_file.deal_type_version)
        close_deal(deal.pk,self.actor,{'version':deal.version,'reason':'عدم توافق آزمایشی','next_action':'CONTINUE_SEARCH','followup_at':(timezone.now()+timezone.timedelta(days=2)).isoformat()})
        followup=FollowUp.objects.get(inquiry=inquiry,purpose=FollowUp.Purpose.CONTINUE_SEARCH)
        self.assertEqual(followup.consultant_id,agents[1].pk)
        self.assertEqual(followup.linked_task.assigned_to_id,agents[1].pk)


    def test_success_completes_both_independent_main_tasks(self):
        from apps.crm.services.inquiry_work_tasks import settle_inquiry_work
        inquiry,intro,agents=self.related_route_fixture()
        settle_inquiry_work(inquiry,self.actor,success=True)
        self.assertEqual({route.task.status for route in inquiry.range_routes.select_related('task')},{'COMPLETED'})

    def test_automatic_task_setting_is_respected(self):
        from apps.crm.models import WorkflowSettings
        policy=WorkflowSettings.load()
        policy.automatic_tasks_enabled=False
        policy.save()
        route=self.make_route()
        manager=User.objects.create_user(username='routing-no-task-manager',role='RANGE_MANAGER')
        agent=User.objects.create_user(username='routing-no-task-agent',role='AGENT')
        self.r1.managers.add(manager)
        self.r1.members.add(agent)
        chosen=range_routing.decide_route(route.pk,manager,version=route.version,assigned_to_id=agent.pk)
        self.assertIsNone(chosen.task_id)
        self.assertEqual(chosen.state,'ASSIGNED')


    def test_manager_can_transfer_only_between_own_matching_ranges(self):
        from django.core.exceptions import ValidationError
        route=self.make_route()
        manager=User.objects.create_user(username='routing-transfer-manager',role='RANGE_MANAGER')
        self.r1.managers.add(manager)
        self.r2.deal_types.add(self.buy);self.r2.districts.add(self.a)
        payload=range_routing.route_payload(route,manager)
        self.assertEqual({r['id'] for r in payload['ranges']},{self.r1.pk})
        with self.assertRaises(ValidationError):range_routing.decide_route(route.pk,manager,version=route.version,sales_range_id=self.r2.pk)
        self.r2.managers.add(manager)
        self.assertEqual({r['id'] for r in range_routing.route_payload(route,manager)['ranges']},{self.r1.pk,self.r2.pk})
        updated=range_routing.decide_route(route.pk,manager,version=route.version,sales_range_id=self.r2.pk)
        self.assertEqual(updated.sales_range_id,self.r2.pk)
        self.assertIsNone(updated.assigned_to_id)



    def test_joint_transfer_validates_destination_consultant_and_global_manager_scope(self):
        from django.core.exceptions import ValidationError
        from django.contrib.auth.models import Group,Permission
        self.r2.deal_types.add(self.buy);self.r2.districts.add(self.a)
        agent=User.objects.create_user(username='joint-destination-agent',role='AGENT')
        self.r2.members.add(agent)
        for role in ('INTERNAL_MANAGER','GENERAL_MANAGER'):
            actor=User.objects.create_user(username=f'joint-{role}',role=role)
            Group.objects.get(name=role).permissions.add(*Permission.objects.filter(codename__in=['case.assign','inquiry.view']))
            route=self.make_route()
            original_range=route.sales_range_id
            payload=range_routing.route_payload(route,actor)
            self.assertTrue(payload['can_choose_range'])
            if route.sales_range_id:self.assertTrue(payload['can_assign_agent'])
            self.assertIn(self.r2.pk,{item['id'] for item in payload['transfer_ranges']})
            with self.assertRaises(ValidationError):range_routing.decide_route(route.pk,actor,version=route.version,sales_range_id=self.r2.pk,assigned_to_id=actor.pk)
            route.refresh_from_db();self.assertEqual(route.sales_range_id,original_range)
            changed=range_routing.decide_route(route.pk,actor,version=route.version,sales_range_id=self.r2.pk,assigned_to_id=agent.pk)
            self.assertEqual(changed.sales_range_id,self.r2.pk);self.assertEqual(changed.assigned_to_id,agent.pk)


from django.test import TransactionTestCase



class RangeDecisionConcurrencyTests(TransactionTestCase):
    def test_two_concurrent_managers_cannot_overwrite_one_version(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        from django.db import close_old_connections
        from apps.crm.services.supply_workflow import CaseVersionConflict
        RangeRoutingTests.setUpTestData.__func__(type(self))
        route=RangeRoutingTests.make_route(self)
        manager=User.objects.create_user(username='routing-concurrent-manager',role='RANGE_MANAGER')
        agents=[User.objects.create_user(username=f'routing-concurrent-agent-{i}',role='AGENT') for i in range(2)]
        self.r1.managers.add(manager)
        self.r1.members.add(*agents)
        barrier=Barrier(2)
        def decide(agent_id):
            close_old_connections()
            try:
                actor=User.objects.get(pk=manager.pk)
                barrier.wait(timeout=10)
                range_routing.decide_route(route.pk,actor,version=route.version,assigned_to_id=agent_id)
                return 'assigned'
            except CaseVersionConflict:
                return 'conflict'
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as pool:
            futures=[pool.submit(decide,agent.pk) for agent in agents]
            results=[future.result(timeout=20) for future in futures]
        self.assertCountEqual(results,['assigned','conflict'])
        route.refresh_from_db()
        self.assertIn(route.assigned_to_id,[agent.pk for agent in agents])
        self.assertEqual(route.events.filter(reason='انتخاب کارشناس').count(),1)

