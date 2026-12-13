from datetime import timedelta
from types import SimpleNamespace

from django.contrib.auth.models import Group, Permission
from django.core.management import get_commands
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import SalesRange, User
from apps.basics.models import Province, City, District, DealType, MarketingChannel
from apps.common.test_deal_schemas import dynamic_version_fixture
from apps.crm.models import Contact, PropertyRegistrationRequest, PropertyAppraisal, RangeRouteEvent
from apps.crm.services.appraisal_supply import prepare_completed_appraisal_supply
from apps.crm.services.access import scoped_property_queryset
from apps.crm.services.supply_access import can_operate_supply
from apps.properties.models import Property
from apps.listings.models import PropertyFile


class AppraisalAutoSupplyTests(TestCase):
    def setUp(self):
        MarketingChannel.objects.get_or_create(kind='publish',code='WEBSITE',defaults={'label':'وب‌سایت آزمایشی'})
        self.user = User.objects.create_user(username='auto-supply-test', role='AGENT')
        self.group = Group.objects.create(name='auto-supply-test')
        self.codes = ('case.appraise', 'property.view', 'listing.view', 'listing.create', 'listing.edit')
        self.group.permissions.add(*Permission.objects.filter(codename__in=self.codes))
        self.group.permissions.add(*Permission.objects.filter(codename='case.view'))
        self.user.groups.set([self.group])
        province = Province.objects.create(name='استان آزمایشی خودکار')
        city = City.objects.create(name='شهر آزمایشی خودکار', province=province)
        self.district = District.objects.create(name='محله آزمایشی خودکار', city=city)
        self.other = District.objects.create(name='خارج محدوده آزمایشی', city=city)
        self.sale = DealType.objects.create(name='فروش آزمایشی خودکار')
        self.rent = DealType.objects.create(name='اجاره آزمایشی خودکار')
        dynamic_version_fixture(self.sale, 'SALE')
        dynamic_version_fixture(self.rent, 'RENT')
        self.scope = SalesRange.objects.create(name='رنج فروش آزمایشی خودکار')
        self.scope.members.add(self.user)
        self.scope.deal_types.add(self.sale)
        self.scope.districts.add(self.district)
        self.prop = Property.objects.create(title='ملک آزمایشی خودکار', property_type='APARTMENT',
            area=80, address='نشانی آزمایشی', district=self.district, consultant=self.user,
            status='AVAILABLE', review_status='APPROVED')
        self.case = PropertyRegistrationRequest.objects.create(code='AUTO-TEST',
            contact=Contact.objects.create(full_name='مالک آزمایشی'), created_by=self.user,
            assigned_to=self.user, sales_range=self.scope, resulting_property=self.prop,
            status='COMPLETED', lead_status='ACCEPTED', acceptance_status='ACCEPTED',
            due_at=timezone.now()+timedelta(days=1))

    def assign(self):
        prepared = prepare_completed_appraisal_supply(self.case, self.user)
        return [self.sale.pk] if prepared else []

    def test_draft_route_history_and_property_access_without_manual_assign_grant(self):
        self.assertEqual(self.assign(), [self.sale.pk])
        listing = PropertyFile.objects.get(property=self.prop)
        self.assertEqual((listing.assigned_to_id, listing.status), (self.user.pk, 'DRAFT'))
        route = listing.range_routes.get()
        self.assertEqual((route.state, route.sales_range_id, route.assigned_to_id),
            ('ASSIGNED', self.scope.pk, self.user.pk))
        self.assertTrue(RangeRouteEvent.objects.filter(route=route).exists())
        self.assertTrue(can_operate_supply(self.user, listing))
        client = APIClient()
        from apps.accounts.models import CRMEntrySettings
        client.get('/'+CRMEntrySettings.get_solo().path+'/')
        client.force_authenticate(self.user)
        self.assertEqual(client.get(f'/properties/api/properties/{self.prop.pk}/').status_code, 200)
        self.assertEqual(client.get(f'/crm/api/property-cases/{self.case.pk}/').data['can_view_property'], True)
        self.assertEqual(self.assign(), [])
        self.assertEqual(PropertyFile.objects.filter(property=self.prop).count(), 1)
        self.assertEqual(RangeRouteEvent.objects.filter(route=route).count(), 1)

    def test_completion_endpoint_commits_property_and_supply_before_response(self):
        self.case.status='ACTIVE'; self.case.save(update_fields=['status'])
        self.prop.review_status='DRAFT'; self.prop.save(update_fields=['review_status'])
        PropertyAppraisal.objects.create(registration_request=self.case, property=self.prop,
            report_text='گزارش آزمایشی کامل', is_complete=True)
        client = APIClient()
        from apps.accounts.models import CRMEntrySettings
        client.get('/'+CRMEntrySettings.get_solo().path+'/')
        client.force_authenticate(self.user)
        # The endpoint additionally requires the case view grant.
        self.group.permissions.add(*Permission.objects.filter(codename='case.view'))
        response = client.post(f'/crm/api/property-cases/{self.case.pk}/submit_property_for_review/',
            {'version':self.case.version}, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        self.case.refresh_from_db()
        self.assertEqual(self.case.status, 'COMPLETED')
        listing = PropertyFile.objects.get(property=self.prop)
        self.assertEqual(listing.assigned_to_id, self.user.pk)
        self.assertEqual(listing.range_routes.get().sales_range_id, self.scope.pk)
        self.assertEqual(response.data['completion']['property_id'], self.prop.pk)
        self.assertEqual(response.data['completion']['status'], 'COMPLETED')
        self.assertEqual(response.data['completion']['supplies'][0]['listing'], listing.pk)
        timeline = client.get(f'/crm/api/property-cases/{self.case.pk}/timeline/')
        self.assertEqual(timeline.status_code, 200)
        rows = timeline.data if isinstance(timeline.data,list) else timeline.data['results']
        self.assertEqual(sum(row['type']=='appraisal.completed' for row in rows),1)
        self.assertFalse(any(row['type'] in ('review.submitted','review.decided') for row in rows))
        self.assertFalse(any(row['type']=='stage.changed' and 'تأیید خودکار' in row['detail'] for row in rows))


    def test_ranged_delegated_appraisal_creates_supply(self):
        creator=User.objects.create_user(username='other-lead-creator',role='AGENT')
        self.case.created_by=creator
        self.case.status='ACTIVE'
        self.case.save(update_fields=['created_by','status'])
        self.prop.review_status='DRAFT'
        self.prop.save(update_fields=['review_status'])
        PropertyAppraisal.objects.create(registration_request=self.case,property=self.prop,
            report_text='گزارش آزمایشی صرف کارشناسی',is_complete=True)
        client=APIClient()
        from apps.accounts.models import CRMEntrySettings
        client.get('/'+CRMEntrySettings.get_solo().path+'/')
        client.force_authenticate(self.user)
        response=client.post(f'/crm/api/property-cases/{self.case.pk}/finalize-appraisal/',
            {'version':self.case.version},format='json')
        self.assertEqual(response.status_code,201,response.content)
        self.case.refresh_from_db()
        self.assertEqual(self.case.status,'COMPLETED')
        listing = PropertyFile.objects.get(property=self.prop)
        self.assertEqual(listing.assigned_to_id, self.user.pk)
        self.assertEqual(listing.range_routes.get().sales_range_id, self.scope.pk)
        self.assertEqual(response.data['completion']['supplies'][0]['listing'], listing.pk)
        self.assertTrue(response.data['completion']['supply_flow'])
        from apps.notifications.models import Notification
        self.assertFalse(Notification.objects.filter(user=self.user,metadata__event_kind='property_auto_approved').exists())

    def test_unranged_historical_assignment_does_not_create_supply(self):
        creator=User.objects.create_user(username='other-lead-creator',role='AGENT')
        self.case.sales_range=None
        self.case.save(update_fields=['sales_range'])
        self.case.created_by=creator
        self.case.status='ACTIVE'
        self.case.save(update_fields=['created_by','status'])
        self.prop.review_status='DRAFT'
        self.prop.save(update_fields=['review_status'])
        PropertyAppraisal.objects.create(registration_request=self.case,property=self.prop,
            report_text='گزارش آزمایشی صرف کارشناسی',is_complete=True)
        client=APIClient()
        from apps.accounts.models import CRMEntrySettings
        client.get('/'+CRMEntrySettings.get_solo().path+'/')
        client.force_authenticate(self.user)
        response=client.post(f'/crm/api/property-cases/{self.case.pk}/finalize-appraisal/',
            {'version':self.case.version},format='json')
        self.assertEqual(response.status_code,201,response.content)
        self.case.refresh_from_db()
        self.assertEqual(self.case.status,'COMPLETED')
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())
        self.assertEqual(response.data['completion']['supplies'],[])
        self.assertFalse(response.data['completion']['supply_flow'])
        from apps.notifications.models import Notification
        self.assertFalse(Notification.objects.filter(user=self.user,metadata__event_kind='property_auto_approved').exists())

    def test_supply_creation_failure_rolls_back_completion(self):
        from unittest.mock import patch
        from django.core.exceptions import ValidationError
        self.case.status='ACTIVE';self.case.save(update_fields=['status'])
        self.prop.review_status='DRAFT';self.prop.save(update_fields=['review_status'])
        PropertyAppraisal.objects.create(registration_request=self.case,property=self.prop,
            report_text='گزارش آزمایشی تراکنش',is_complete=True)
        client=APIClient()
        from apps.accounts.models import CRMEntrySettings
        client.get('/'+CRMEntrySettings.get_solo().path+'/')
        client.force_authenticate(self.user)
        with patch('apps.crm.services.appraisal_supply.create_selected_appraisal_supply',side_effect=ValidationError('خطای آزمایشی ساخت عرضه')):
            response=client.post(f'/crm/api/property-cases/{self.case.pk}/finalize-appraisal/',
                {'version':self.case.version},format='json')
        self.assertEqual(response.status_code,400,response.content)
        self.case.refresh_from_db();self.prop.refresh_from_db()
        self.assertEqual(self.case.status,'ACTIVE')
        self.assertEqual(self.prop.review_status,'DRAFT')
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())
        self.assertFalse(self.prop.reviews.exists())

    def test_each_missing_grant_blocks_automatic_creation(self):
        for code in self.codes:
            with self.subTest(code=code):
                perm = Permission.objects.get(codename=code)
                self.group.permissions.remove(perm)
                self.assertEqual(self.assign(), [])
                self.group.permissions.add(perm)
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())

    def test_geography_and_active_membership_are_required(self):
        self.prop.district=self.other; self.prop.save(update_fields=['district'])
        self.assertEqual(self.assign(), [])
        self.prop.district=self.district; self.prop.save(update_fields=['district'])
        self.scope.members.remove(self.user)
        self.assertEqual(self.assign(), [])

    def test_completion_prepares_only_case_range_not_all_membership_transactions(self):
        rent_range = SalesRange.objects.create(name='رنج اجاره آزمایشی خودکار')
        rent_range.members.add(self.user); rent_range.deal_types.add(self.rent)
        rent_range.districts.add(self.district)
        self.assertEqual(self.assign(), [self.sale.pk])
        self.assertEqual(PropertyFile.objects.filter(property=self.prop).count(), 1)
        self.assertFalse(PropertyFile.objects.filter(property=self.prop, deal_type=self.rent).exists())

    def test_existing_supply_is_never_reassigned_or_modified(self):
        other = User.objects.create_user(username='other-auto-supply-test')
        listing = PropertyFile.objects.create(property=self.prop,deal_type=self.sale,
            deal_type_version=self.sale.versions.first(),title='عرضه قبلی آزمایشی',
            created_by=other,assigned_to=other,status='DRAFT',publish_channel='WEBSITE')
        self.assertEqual(self.assign(), [])
        listing.refresh_from_db(); self.assertEqual(listing.assigned_to_id, other.pk)
        self.assertFalse(listing.range_routes.exists())

    def test_revocation_removes_access_and_capability(self):
        self.assign()
        self.scope.members.remove(self.user)
        self.assertFalse(scoped_property_queryset(self.user).filter(pk=self.prop.pk).exists())
        from apps.crm.serializers import PropertyCaseSerializer
        serializer=PropertyCaseSerializer(context={'request':SimpleNamespace(user=self.user)})
        self.assertFalse(serializer.get_can_view_property(self.case))

    def test_ambiguous_ranges_do_not_guess_without_selected_case_range(self):
        overlap=SalesRange.objects.create(name='رنج همپوشان آزمایشی')
        overlap.members.add(self.user); overlap.deal_types.add(self.sale); overlap.districts.add(self.district)
        self.case.sales_range=None; self.case.save(update_fields=['sales_range'])
        self.assertEqual(self.assign(), [])

    def test_retired_bulk_appraisal_supply_command_is_unavailable(self):
        self.assertNotIn('assign_appraisal_supply', get_commands())
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())

    def test_only_completed_cases_can_create_supply(self):
        for state in ('ACTIVE','CANCELLED','DUPLICATE','CLOSED'):
            self.case.status=state; self.case.save(update_fields=['status'])
            self.assertEqual(self.assign(), [])

    def test_manager_title_without_grants_does_not_authorize_auto_assignment(self):
        manager_group, _ = Group.objects.get_or_create(name='RANGE_MANAGER')
        manager_group.permissions.clear()
        self.user.groups.set([manager_group])
        self.scope.managers.add(self.user)
        self.group.permissions.clear()
        self.assertEqual(self.assign(), [])
        self.assertEqual(self.choose_supply().status_code, 403)

    def test_selected_case_range_resolves_overlap(self):
        overlap=SalesRange.objects.create(name='رنج همپوشان منتخب آزمایشی')
        overlap.members.add(self.user); overlap.deal_types.add(self.sale); overlap.districts.add(self.district)
        self.assign()
        self.assertEqual(PropertyFile.objects.get(property=self.prop).range_routes.get().sales_range_id,self.scope.pk)

    def test_revoked_view_permission_denies_property_and_hides_link(self):
        self.assign()
        self.group.permissions.remove(*Permission.objects.filter(codename='property.view'))
        from apps.crm.serializers import PropertyCaseSerializer
        serializer=PropertyCaseSerializer(context={'request':SimpleNamespace(user=self.user)})
        self.assertFalse(serializer.get_can_view_property(self.case))
        from apps.properties.views import PropertyViewSet
        from rest_framework.test import APIRequestFactory, force_authenticate
        request=APIRequestFactory().get('/properties/api/properties/1/')
        force_authenticate(request,user=self.user)
        self.assertEqual(PropertyViewSet.as_view({'get':'retrieve'})(request,pk=self.prop.pk).status_code,403)

    def test_inactive_type_and_user_are_not_assigned(self):
        self.sale.is_active=False; self.sale.save(update_fields=['is_active'])
        self.assertEqual(self.assign(), [])
        self.sale.is_active=True; self.sale.save(update_fields=['is_active'])
        self.user.is_active=False; self.user.save(update_fields=['is_active'])
        self.assertEqual(self.assign(), [])

    def test_unpublished_type_is_not_created(self):
        unpublished=DealType.objects.create(name='معامله منتشرنشده آزمایشی')
        self.scope.deal_types.add(unpublished)
        self.assertEqual(self.assign(), [self.sale.pk])
        self.assertFalse(PropertyFile.objects.filter(property=self.prop,deal_type=unpublished).exists())


    def choice_client(self):
        from apps.common.testing import CRMAPIClient
        client = CRMAPIClient()
        client.force_authenticate(self.user)
        return client

    def test_options_offer_self_creation_without_creating_any_supply(self):
        response = self.choice_client().get(f'/crm/api/property-cases/{self.case.pk}/supply-referrals/')
        self.assertEqual(response.status_code, 200, response.data)
        option = response.data['available'][0]
        self.assertEqual((option['id'], option['self_service']), (self.sale.pk, True))
        self.assertEqual([r['id'] for r in option['ranges']], [self.scope.pk])
        self.assertEqual(option['ranges'][0]['agents'], [])
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())

    def choose_supply(self, **changes):
        return self.choice_client().post(f'/crm/api/property-cases/{self.case.pk}/supply-referrals/',
            {'deal_type':self.sale.pk, 'sales_range':self.scope.pk, 'create_for_self':True, **changes}, format='json')

    def test_explicit_choice_creates_only_selected_supply_and_assigns_to_appraiser(self):
        self.scope.deal_types.add(self.rent)
        response = self.choose_supply()
        self.assertEqual(response.status_code, 201, response.data)
        listing = PropertyFile.objects.get(property=self.prop)
        self.assertEqual((listing.deal_type_id, listing.assigned_to_id, listing.status), (self.sale.pk, self.user.pk, 'DRAFT'))
        self.assertTrue(can_operate_supply(self.user, listing))
        client = self.choice_client()
        detail = client.get(f'/crm/api/listings/{listing.pk}/')
        self.assertEqual(detail.status_code, 200, detail.data)
        saved = client.patch(f'/crm/api/listings/{listing.pk}/', {'version':listing.version,
            'terms':{'sale_price':1500000000}, 'status':'DRAFT'}, format='json')
        self.assertEqual(saved.status_code, 200, saved.data)
        listing.refresh_from_db()
        self.assertEqual(listing.terms['sale_price'], 1500000000)
        self.assertEqual(self.choose_supply().status_code, 409)
        self.assertEqual(PropertyFile.objects.filter(property=self.prop).count(), 1)

    def test_explicit_choice_cannot_assign_another_person_or_use_outside_range(self):
        other = User.objects.create_user(username='choice-other-test')
        self.assertEqual(self.choose_supply(assigned_to=other.pk).status_code, 403)
        other_range = SalesRange.objects.create(name='رنج خارج آزمایشی انتخاب')
        other_range.deal_types.add(self.sale); other_range.districts.add(self.district)
        self.assertEqual(self.choose_supply(sales_range=other_range.pk).status_code, 403)
        self.assertEqual(self.choose_supply(deal_type=self.rent.pk).status_code, 403)
        other_range.members.add(self.user)
        self.prop.district = self.other; self.prop.save(update_fields=['district'])
        self.assertEqual(self.choose_supply(sales_range=other_range.pk).status_code, 403)
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())

    def test_revoked_create_grant_membership_and_active_case_do_not_allow_choice(self):
        permission = Permission.objects.get(codename='listing.create')
        self.group.permissions.remove(permission)
        self.assertEqual(self.choose_supply().status_code, 403)
        self.group.permissions.add(permission)
        self.scope.members.remove(self.user)
        self.assertEqual(self.choose_supply().status_code, 403)
        self.scope.members.add(self.user)
        self.case.status = 'ACTIVE'; self.case.save(update_fields=['status'])
        self.assertEqual(self.choose_supply().status_code, 403)
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())

    def test_membership_without_being_current_appraiser_does_not_allow_choice(self):
        other = User.objects.create_user(username='choice-new-appraiser')
        self.case.assigned_to = other; self.case.save(update_fields=['assigned_to'])
        self.assertEqual(self.choose_supply().status_code, 403)
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())


    def test_explicit_range_selection_resolves_overlap_without_automatic_creation(self):
        other_range = SalesRange.objects.create(name='رنج دوم آزمایشی انتخاب')
        other_range.deal_types.add(self.sale); other_range.districts.add(self.district); other_range.members.add(self.user)
        options = self.choice_client().get(f'/crm/api/property-cases/{self.case.pk}/supply-referrals/').data['available']
        self.assertCountEqual([r['id'] for r in options[0]['ranges']], [self.scope.pk,other_range.pk])
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())
        response = self.choose_supply(sales_range=other_range.pk)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(PropertyFile.objects.get(property=self.prop).range_routes.get().sales_range_id,other_range.pk)

    def test_each_missing_grant_hides_and_denies_explicit_creation(self):
        for code in ('case.view', *self.codes):
            with self.subTest(code=code):
                permission = Permission.objects.get(codename=code)
                self.group.permissions.remove(permission)
                self.assertEqual(self.choose_supply().status_code,403)
                self.group.permissions.add(permission)
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())

    def test_pending_supply_then_price_clears_after_price_and_is_not_appraiser_duty(self):
        from apps.crm.services.next_steps import supply_next_step
        self.assertEqual(supply_next_step(self.case,self.user,{})['key'],'create_supply')
        self.assign()
        listing=PropertyFile.objects.get(property=self.prop)
        self.assertEqual(supply_next_step(self.case,self.user,{})['key'],'price_supply')
        key=listing.deal_type_version.terms_schema['financial_mapping']['sale_price']
        listing.terms={key:'200'};listing.sale_price=200
        listing.save(update_fields=['terms','sale_price','updated_at'])
        self.assertEqual(supply_next_step(self.case,self.user,{})['key'],'completed')
        listing.delete()
        other=User.objects.create_user(username='other-supply-creator')
        self.case.created_by=other;self.case.save(update_fields=['created_by'])
        self.assertEqual(supply_next_step(self.case,self.user,{})['key'],'create_supply')
        self.case.sales_range=None;self.case.save(update_fields=['sales_range'])
        self.assertEqual(supply_next_step(self.case,self.user,{})['key'],'completed')
