from .test_inquiry_workflow import InquiryFlowBase
from apps.listings.models import PropertyFile
from apps.crm import models

class ManualIntroductionSearchTests(InquiryFlowBase):
    fixture_listing_status = 'DRAFT'

    def setUp(self):
        super().setUp()
        self.scope.deal_types.add(self.deal_type, self.rent_type)
        self.scope.districts.add(self.district)
        self.publish_fixture(self.listing, self.agent2)

    def publish_fixture(self, listing, owner):
        from apps.crm.services import range_routing
        from apps.crm.services.supply_workflow import save_listing
        self.scope.members.add(owner)
        range_routing.sync_listing_routes(listing.pk, self.gm)
        route = listing.range_routes.get(criteria_active=True)
        range_routing.decide_route(route.pk, self.gm, version=route.version, assigned_to_id=owner.pk)
        listing.refresh_from_db()
        save_listing(self.gm, {'version': listing.version, 'status': 'ACTIVE'}, listing_instance=listing)
        listing.refresh_from_db()

    def create_accepted_inquiry(self):
        # A contact-only draft has no fabricated global acceptance; the first
        # saved needs receive real canonical assignments in save_needs below.
        from apps.crm.services.inquiry_workflow import create_inquiry
        self.auth(self.agent2)
        return create_inquiry(self.agent2, {'contact': self.buyer.pk})

    def save_needs(self, inquiry, **extra):
        from apps.crm.services import range_routing
        if 'preferences' not in extra:
            extra['preferences'] = [{'deal_type': self.deal_type.pk, 'max_amount': '1500000',
                                     'districts': [self.district.pk], 'min_area': 80}]
        if 'preferences' in extra:
            extra['preferences'] = [{**pref, 'districts': pref.get('districts', [self.district.pk])}
                                    for pref in extra['preferences']]
        response = super().save_needs(inquiry, **extra)
        self.assertEqual(response.status_code, 200, response.content)
        for route in inquiry.range_routes.filter(criteria_active=True):
            route.refresh_from_db()
            if route.assigned_to_id != self.agent2.pk or inquiry.lead_status != 'ACCEPTED':
                range_routing.decide_route(route.pk, self.manager, version=route.version, assigned_to_id=self.agent2.pk)
                inquiry.refresh_from_db()
        self.auth(self.agent2)
        return response

    def test_special_listing_outside_budget_is_searchable_and_introduced_with_snapshot(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry, preferences=[{'deal_type':self.deal_type.pk,'max_amount':'1'}])
        self.listing.title = 'ملک خاص آزمایشی'
        self.listing.save()
        response = self.client.get(f'/crm/api/inquiries/{inquiry.pk}/available-listings/', {'search':'ملک خاص','page_size':1})
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data['count'], 1)
        item = response.data['results'][0]
        self.assertEqual(item['property_file_id'], self.listing.pk)
        self.assertFalse(item['matched'])
        self.assertTrue(item['blockers'])
        for _ in range(2):
            introduced = self.client.post(f'/crm/api/inquiries/{inquiry.pk}/introduce/', {'listing_id':self.listing.pk}, format='json')
            self.assertIn(introduced.status_code, (200,201), introduced.content)
        self.assertEqual(models.Introduction.objects.filter(inquiry=inquiry,property_file=self.listing).count(),1)
        self.assertTrue(models.Introduction.objects.get(inquiry=inquiry).introduced_terms_snapshot)
        self.assertEqual(inquiry.preferences.get().max_amount,1)

    def test_unready_request_and_paused_listing_are_not_search_results(self):
        inquiry = self.create_accepted_inquiry()
        response = self.client.get(f'/crm/api/inquiries/{inquiry.pk}/available-listings/')
        self.assertEqual(response.data['count'],0)
        self.save_needs(inquiry)
        self.listing.status=PropertyFile.Status.PAUSED
        self.listing.save()
        response=self.client.get(f'/crm/api/inquiries/{inquiry.pk}/available-listings/')
        self.assertEqual(response.data['count'],0)
        rejected=self.client.post(f'/crm/api/inquiries/{inquiry.pk}/introduce/',{'listing_id':self.listing.pk},format='json')
        self.assertEqual(rejected.status_code,404)

    def test_shared_listing_search_paginates_but_another_inquiry_is_private(self):
        from apps.accounts.models import User
        from apps.properties.models import Property
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        outside = User.objects.create_user(username='outside-search', password='x', role='AGENT')
        prop = Property.objects.create(title='ملک خارج رنج آزمایشی', internal_code='OUTSIDE-SEARCH', consultant=outside, area=120, rooms=3, district=self.district, review_status=Property.ReviewStatus.APPROVED)
        hidden = PropertyFile.objects.create(property=prop, title='عرضه خارج رنج', deal_type=self.deal_type, deal_type_version=self.sale_version, created_by=outside, assigned_to=outside, status=PropertyFile.Status.DRAFT, sale_price=100, terms={"sale_price": 100})
        self.publish_fixture(hidden, outside)
        url=f'/crm/api/inquiries/{inquiry.pk}/available-listings/'
        response=self.client.get(url, {'search':str(hidden.pk)})
        self.assertEqual(response.status_code,200,response.content)
        self.assertEqual(response.data['count'],1)
        introduced=self.client.post(f'/crm/api/inquiries/{inquiry.pk}/introduce/',{'listing_id':hidden.pk},format='json')
        self.assertEqual(introduced.status_code,201,introduced.content)
        self.auth(outside)
        self.assertEqual(self.client.get(url).status_code,404)
        denied=self.client.post(f'/crm/api/inquiries/{inquiry.pk}/introduce/',{'listing_id':hidden.pk},format='json')
        self.assertEqual(denied.status_code,404)
        self.assertEqual(models.Introduction.objects.filter(inquiry=inquiry).count(),1)
        self.auth(self.gm)
        first=self.client.get(url, {'page_size':1})
        self.assertEqual(first.data['count'],2)
        self.assertIsNotNone(first.data['next'])
        second=self.client.get(url, {'page_size':1,'page':2})
        self.assertNotEqual(first.data['results'][0]['listing_id'],second.data['results'][0]['listing_id'])

    def test_selected_explorer_file_is_evaluated_by_exact_id(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        url=f'/crm/api/inquiries/{inquiry.pk}/available-listings/'
        found=self.client.get(url, {'listing_id':self.listing.pk})
        self.assertEqual(found.status_code,200)
        self.assertEqual([item['listing_id'] for item in found.data['results']],[self.listing.pk])
        missing=self.client.get(url, {'listing_id':99999999})
        self.assertEqual(missing.data['count'],0)
        invalid=self.client.get(url, {'listing_id':'bad'})
        self.assertEqual(invalid.status_code,400)

    def test_purchase_only_filters_matching_and_context_explorer_on_server(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        rent = PropertyFile.objects.create(property=self.property, title='اجاره آزمایشی', deal_type=self.rent_type, deal_type_version=self.rent_version, created_by=self.agent2, assigned_to=self.agent2, status=PropertyFile.Status.DRAFT, deposit=100, monthly_rent=10, terms={"deposit": 100, "monthly_rent": 10})
        self.publish_fixture(rent, self.agent2)
        matches=self.client.get(f'/crm/api/inquiries/{inquiry.pk}/matches/')
        self.assertEqual([item['listing_id'] for item in matches.data],[self.listing.pk])
        url='/property-files/api/property-files/explore/'
        context=self.client.get(url, {'inquiry_id':inquiry.pk})
        self.assertEqual(context.status_code,200,context.content)
        self.assertEqual([item['id'] for item in context.data['results']],[self.listing.pk])
        override=self.client.get(url, {'inquiry_id':inquiry.pk,'dealType':self.rent_type.pk})
        self.assertEqual(override.data['count'],0)
        self.save_needs(inquiry,preferences=[{'deal_type':self.deal_type.pk},{'deal_type':self.rent_type.pk}])
        both=self.client.get(url,{'inquiry_id':inquiry.pk})
        self.assertEqual({item['id'] for item in both.data['results']},{self.listing.pk,rent.pk})
        self.auth(self.finance)
        forbidden=self.client.get(url,{'inquiry_id':inquiry.pk})
        self.assertIn(forbidden.status_code,(403,404))
