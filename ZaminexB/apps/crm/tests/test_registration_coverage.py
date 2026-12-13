from django.test import TestCase
from django.core.exceptions import PermissionDenied, ValidationError
from django.contrib.auth.models import Group, Permission
from apps.accounts.models import User
from apps.common.testing import CRMAPIClient
from . import test_range_routing as fixture


class RegistrationCoverageTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        fixture.RangeRoutingTests.setUpTestData.__func__(cls)
        cls.agent=User.objects.create_user(username='coverage-agent-test',role='AGENT')
        cls.r1.members.add(cls.agent);cls.r2.members.add(cls.agent)
        Group.objects.get(name='AGENT').permissions.add(*Permission.objects.filter(codename__in=['case.create','inquiry.manage','listing.create']))

    def test_coverage_requires_deal_and_district_in_the_same_own_range(self):
        from apps.crm.services.registration_policy import require_registration_coverage
        require_registration_coverage(self.agent,self.buy.pk,[self.a.pk])
        with self.assertRaises(ValidationError):
            require_registration_coverage(self.agent,self.buy.pk,[self.b.pk])
        with self.assertRaises(ValidationError):
            require_registration_coverage(self.agent,self.buy.pk,[])

    def test_inactive_membership_or_range_cannot_create(self):
        from apps.crm.services.registration_policy import require_registration_coverage
        self.r1.members.remove(self.agent)
        with self.assertRaises(ValidationError):
            require_registration_coverage(self.agent,self.buy.pk,[self.a.pk])

    def test_company_scope_is_global_but_does_not_grant_operation_permission(self):
        from apps.crm.services.registration_policy import require_registration_coverage
        from apps.crm.services.inquiry_workflow import create_inquiry
        manager=User.objects.create_user(username='coverage-company-test',role='GENERAL_MANAGER')
        require_registration_coverage(manager,self.buy.pk,[self.b.pk])
        Group.objects.get(name='GENERAL_MANAGER').permissions.clear()
        with self.assertRaises(PermissionDenied):
            create_inquiry(manager,{'contact':self.contact.pk,'preferences':[]})

    def test_registration_options_expose_only_own_coverage(self):
        client=CRMAPIClient();client.force_authenticate(self.agent)
        response=client.get('/crm/api/scopes/registration-options/')
        self.assertEqual(response.status_code,200,response.data)
        self.assertTrue(response.data['restricted'])
        self.assertEqual({r['id'] for r in response.data['ranges']},{self.r1.pk,self.r2.pk})
        r1=next(r for r in response.data['ranges'] if r['id']==self.r1.pk)
        self.assertEqual(r1['deal_type_ids'],[self.buy.pk])
        self.assertEqual(r1['district_ids'],[self.a.pk])

    def test_real_creation_rejects_out_of_coverage_and_rolls_back(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import create_inquiry
        from apps.crm.models import Inquiry
        dynamic_version_fixture(self.buy,'SALE')
        count=Inquiry.objects.count()
        with self.assertRaises(ValidationError):
            create_inquiry(self.agent,{'contact':self.contact.pk,'preferences':[{'deal_type':self.buy.pk,'districts':[self.b.pk]}]})
        self.assertEqual(Inquiry.objects.count(),count)

    def test_budget_and_financial_conditions_must_match_transaction_policy(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import create_inquiry
        dynamic_version_fixture(self.buy,'SALE')
        for patch in ({'max_deposit':'100'}, {'required_conditions':[{'label':'ودیعه','field':'deposit','operator':'LTE','value':100}]}):
            with self.subTest(patch=patch), self.assertRaises(ValidationError):
                create_inquiry(self.agent,{'contact':self.contact.pk,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk],**patch}]})

    def test_revoked_operation_is_checked_by_needs_service(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import create_inquiry,save_inquiry_needs
        dynamic_version_fixture(self.buy,'SALE')
        inquiry=create_inquiry(self.agent,{'contact':self.contact.pk,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk]}]})
        Group.objects.get(name='AGENT').permissions.remove(*Permission.objects.filter(codename='inquiry.manage'))
        with self.assertRaises(PermissionDenied):
            save_inquiry_needs(inquiry.pk,self.agent,{'version':inquiry.version,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk]}]})

    def test_property_geography_is_limited_even_before_a_transaction_is_chosen(self):
        from apps.crm.services.registration_policy import require_registration_district
        require_registration_district(self.agent,self.a.pk)
        self.r2.members.remove(self.agent)
        with self.assertRaises(ValidationError):
            require_registration_district(self.agent,self.b.pk)
        with self.assertRaises(ValidationError):
            require_registration_district(self.agent,None)

    def test_other_range_need_cannot_be_changed_or_deleted_and_is_preserved_verbatim(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import create_inquiry,save_inquiry_needs
        from apps.crm.services.range_routing import decide_route
        dynamic_version_fixture(self.buy,'SALE');dynamic_version_fixture(self.rent,'RENT')
        self.r2.members.remove(self.agent)
        inquiry=create_inquiry(self.actor,{'contact':self.contact.pk,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk]},{'deal_type':self.rent.pk,'districts':[self.b.pk],'max_deposit':'200'}]})
        manager=User.objects.create_user(username='coverage-range-manager-test',role='RANGE_MANAGER');self.r1.managers.add(manager)
        route=inquiry.range_routes.get(district=self.a)
        decide_route(route.pk,manager,version=route.version,assigned_to_id=self.agent.pk)
        foreign=inquiry.preferences.get(deal_type=self.rent);foreign.criteria={'kept':'metadata','required':[{'label':'شرط تاریخی','field':'legacy_custom_field','operator':'EQ','value':'قدیمی'}]};foreign.save()
        inquiry.refresh_from_db()
        own={'deal_type':self.buy.pk,'districts':[self.a.pk],'max_amount':'100'}
        other={'deal_type':self.rent.pk,'districts':[self.b.pk],'max_deposit':'200','required_conditions':foreign.criteria['required']}
        save_inquiry_needs(inquiry.pk,self.agent,{'version':inquiry.version,'preferences':[own,other]})
        foreign.refresh_from_db();self.assertEqual(foreign.criteria['kept'],'metadata')
        self.rent.is_active=False;self.rent.save()
        inquiry.refresh_from_db()
        save_inquiry_needs(inquiry.pk,self.agent,{'version':inquiry.version,'preferences':[own,other]})
        foreign.refresh_from_db();self.assertEqual(foreign.criteria['kept'],'metadata')
        # Hidden siblings are no longer sent by the scoped read response.
        inquiry.refresh_from_db()
        save_inquiry_needs(inquiry.pk,self.agent,{'version':inquiry.version,'preferences':[own]})
        foreign.refresh_from_db();self.assertEqual(foreign.criteria['kept'],'metadata')
        for rows in ([own,{**other,'max_deposit':'999'}],[own,{**other,'required_conditions':[]}],[own,{**other,'criteria':{'kept':'changed'}}]):
            inquiry.refresh_from_db()
            with self.assertRaises(PermissionDenied):
                save_inquiry_needs(inquiry.pk,self.agent,{'version':inquiry.version,'preferences':rows})

    def test_existing_need_keeps_its_published_budget_policy(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import create_inquiry,save_inquiry_needs
        old=dynamic_version_fixture(self.buy,'SALE')
        inquiry=create_inquiry(self.agent,{'contact':self.contact.pk,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk],'max_amount':'100'}]})
        dynamic_version_fixture(self.buy,'RENT')
        save_inquiry_needs(inquiry.pk,self.agent,{'version':inquiry.version,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk],'max_amount':'200'}]})
        pref=inquiry.preferences.get();self.assertEqual(pref.deal_type_version_id,old.pk)
        self.assertEqual(pref.max_amount,200)

    def test_dynamic_noncore_financial_limits_are_saved_validated_and_matched(self):
        from types import SimpleNamespace
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import create_inquiry,_budget_result
        version=dynamic_version_fixture(self.buy,'PRE_SALE')
        inquiry=create_inquiry(self.agent,{'contact':self.contact.pk,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk],'financial_limits':{'down_payment':{'max':'500'}}}]})
        pref=inquiry.preferences.get()
        self.assertEqual(pref.criteria['financial_limits']['down_payment']['max'],'500')
        listing=SimpleNamespace(deal_type_version=version,terms={'down_payment':600})
        self.assertFalse(_budget_result(pref,listing)[0])
        listing.terms={'down_payment':400};self.assertTrue(_budget_result(pref,listing)[0])
        listing.terms={};self.assertFalse(_budget_result(pref,listing)[0])
        for limits in ({'owner_share':{'max':'10'}},{'down_payment':{'min':'600','max':'500'}},{'down_payment':{'max':True}}):
            with self.subTest(limits=limits),self.assertRaises(ValidationError):
                create_inquiry(self.agent,{'contact':self.contact.pk,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk],'financial_limits':limits}]})

    def test_percentage_budget_bounds_are_not_money_and_allow_fractional_values(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import create_inquiry
        dynamic_version_fixture(self.buy,'PARTNERSHIP')
        inquiry=create_inquiry(self.agent,{'contact':self.contact.pk,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk],'financial_limits':{'owner_share':{'min':'25.5','max':'60'}}}]})
        self.assertEqual(inquiry.preferences.get().criteria['financial_limits']['owner_share']['min'],'25.5')
        for value in ('101','-1','NaN'):
            with self.subTest(value=value),self.assertRaises(ValidationError):
                create_inquiry(self.agent,{'contact':self.contact.pk,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk],'financial_limits':{'owner_share':{'max':value}}}]})

    def test_unmapped_new_supply_policy_cannot_silently_ignore_saved_budget(self):
        from types import SimpleNamespace
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import _budget_result
        version=dynamic_version_fixture(self.buy,'RENT')
        pref=SimpleNamespace(min_amount=None,max_amount=100,max_deposit=None,max_monthly_rent=None,criteria={})
        listing=SimpleNamespace(deal_type_version=version,terms={'deposit':100})
        self.assertFalse(_budget_result(pref,listing)[0])

    def test_direct_needs_input_does_not_silently_coerce_identifiers_or_room_counts(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import create_inquiry
        dynamic_version_fixture(self.buy,'SALE')
        for patch in ({'deal_type':True},{'districts':[True]},{'districts':[self.a.pk+0.5]},{'min_rooms':1.5},{'required_conditions':[{'label':'قیمت','field':'sale_price','operator':'LTE','value':True}]}):
            with self.subTest(patch=patch),self.assertRaises(ValidationError):
                create_inquiry(self.agent,{'contact':self.contact.pk,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk],**patch}]})

    def test_financial_matching_does_not_use_stale_projected_columns(self):
        from types import SimpleNamespace
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import _budget_result,_condition_result
        rent_version=dynamic_version_fixture(self.buy,'RENT')
        prop=SimpleNamespace(area=100,rooms=2,built_year=1400,floor=1)
        listing=SimpleNamespace(deal_type_version=rent_version,terms={'deposit':100},sale_price=100,deposit=100,monthly_rent=None)
        self.assertIsNone(_condition_result(listing,prop,{'field':'sale_price','operator':'LTE','value':200}))
        sale_version=dynamic_version_fixture(self.buy,'SALE')
        listing.deal_type_version=sale_version;listing.terms={'sale_price':500}
        pref=SimpleNamespace(min_amount=None,max_amount=200,max_deposit=None,max_monthly_rent=None,criteria={})
        self.assertFalse(_budget_result(pref,listing)[0])

    def test_legacy_single_deal_registration_keeps_validated_geography_and_rejects_boolean_ids(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import create_inquiry
        dynamic_version_fixture(self.buy,'SALE')
        with self.assertRaises(ValidationError):
            create_inquiry(self.agent,{'contact':self.contact.pk,'deal_type':True,'districts':[self.a.pk]})
        inquiry=create_inquiry(self.agent,{'contact':self.contact.pk,'deal_type':self.buy.pk,'districts':[self.a.pk]})
        self.assertEqual(list(inquiry.preferences.get().districts.values_list('pk',flat=True)),[self.a.pk])
