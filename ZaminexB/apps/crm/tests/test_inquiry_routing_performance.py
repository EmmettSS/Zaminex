"""Bound SQL growth for overlap routing without weakening coverage or permissions."""
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.db import connection
from django.utils import timezone
from apps.crm.tests import test_inquiry_intake
from apps.crm.models import Inquiry, InquiryPreference, RangeRoute
from apps.basics.models import District
from apps.crm.services import inquiry_intake, range_routing


class InquiryRoutingPerformanceTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        test_inquiry_intake.InquiryIntakeIntegrationTests.setUpTestData.__func__(cls)
        cls.r2.deal_types.add(cls.buy)
        cls.r2.managers.add(cls.manager)
        cls.districts=[District.objects.create(name=f'محله آزمایشی کارایی {i}',city=cls.city) for i in range(40)]
        cls.r1.districts.add(*cls.districts);cls.r2.districts.add(*cls.districts)

    def inquiry(self, districts):
        inquiry=Inquiry.objects.create(contact=self.contact,created_by=self.agent,needs_confirmed_at=timezone.now())
        for _ in range(2):
            pref=InquiryPreference.objects.create(inquiry=inquiry,deal_type=self.buy)
            pref.districts.set(districts)
            RangeRoute.objects.bulk_create([RangeRoute(inquiry=inquiry,preference=pref,deal_type=self.buy,district=d,state='AWAITING_RANGE') for d in districts])
        return inquiry

    def test_setup_query_count_does_not_scale_with_district_count(self):
        small=self.inquiry(self.districts[:1]);large=self.inquiry(self.districts)
        with CaptureQueriesContext(connection) as few:
            inquiry_intake._setup_options(small,self.manager)
        with CaptureQueriesContext(connection) as many:
            options,preserved=inquiry_intake._setup_options(large,self.manager)
        self.assertEqual(len(options),80);self.assertEqual(preserved,set())
        self.assertTrue(all({s['id'] for s in row['ranges']}=={self.r1.pk,self.r2.pk} for row in options))
        self.assertLessEqual(len(many),100)
        self.assertLessEqual(len(many)-len(few),5)

    def test_batched_matching_is_identical_to_single_criterion_policy(self):
        criteria={(deal.pk,district.pk) for deal in [self.buy,self.rent] for district in [self.a,self.b,*self.districts[:2]]}|{(self.buy.pk,None)}
        def compare():
            actual=range_routing.matching_ranges_by_criteria(criteria)
            for deal,district in criteria:
                expected=list(range_routing.matching_ranges(deal_type_id=deal,district_id=district).order_by('pk').values_list('pk',flat=True))
                self.assertEqual([scope.pk for scope in actual[(deal,district)]],expected)
        compare();self.r1.cities.add(self.city);compare()
        self.city.is_active=False;self.city.save();compare()
        self.city.is_active=True;self.city.save();self.buy.is_active=False;self.buy.save();compare()

    def test_repeated_reads_recheck_revoked_memberships_and_grants(self):
        inquiry=self.inquiry(self.districts[:2])
        options,_=inquiry_intake._setup_options(inquiry,self.manager)
        self.assertTrue(all(any(a['id']==self.agent.pk for a in s['agents']) for row in options for s in row['ranges']))
        self.r1.members.remove(self.agent)
        options,_=inquiry_intake._setup_options(inquiry,self.manager)
        self.assertTrue(all(not any(a['id']==self.agent.pk for a in s['agents']) for row in options for s in row['ranges'] if s['id']==self.r1.pk))
        self.agent.groups.clear()
        options,_=inquiry_intake._setup_options(inquiry,self.manager)
        self.assertTrue(all(not any(a['id']==self.agent.pk for a in s['agents']) for row in options for s in row['ranges']))

    def test_full_routing_endpoint_has_a_query_budget(self):
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.crm.views import InquiryViewSet
        inquiry=self.inquiry(self.districts)
        inquiry.created_by=self.manager
        inquiry.save(update_fields=['created_by'])
        request=APIRequestFactory().post(f'/crm/api/inquiries/{inquiry.pk}/routing-setup/', {'version':inquiry.version},format='json')
        force_authenticate(request,self.manager)
        with CaptureQueriesContext(connection) as queries:
            response=InquiryViewSet.as_view({'post':'routing_setup'})(request,pk=inquiry.pk)
        self.assertEqual(response.status_code,200,response.data)
        self.assertEqual(len(response.data['routes']),80)
        self.assertLessEqual(len(queries),200)

    def test_bulk_matching_preserves_soft_deleted_geography_semantics(self):
        criteria={(self.buy.pk,self.a.pk),(self.buy.pk,self.b.pk)}
        self.r1.cities.add(self.city)
        for field in ['deleted_at','is_active']:
            setattr(self.city,field,timezone.now() if field=='deleted_at' else False)
            self.city.save()
            actual=range_routing.matching_ranges_by_criteria(criteria)
            for deal,district in criteria:
                expected=list(range_routing.matching_ranges(deal_type_id=deal,district_id=district).order_by('pk').values_list('pk',flat=True))
                self.assertEqual([scope.pk for scope in actual[(deal,district)]],expected)
            setattr(self.city,field,None if field=='deleted_at' else True)
            self.city.save()
