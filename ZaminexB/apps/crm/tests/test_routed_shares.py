from django.test import Client
from django.utils import timezone
from django.core.exceptions import PermissionDenied, ValidationError
from apps.accounts.models import StaffProfile
from apps.crm import models
from apps.crm.services.inquiry_shares import create_share, link_path
from .test_inquiry_workflow import InquiryFlowBase


class RoutedShareTests(InquiryFlowBase):
    fixture_listing_status = "DRAFT"
    def setUp(self):
        super().setUp()
        self.scope.deal_types.add(self.deal_type)
        self.scope.districts.add(self.district)
        models.RangeRoute.objects.create(listing=self.listing,deal_type=self.deal_type,district=self.district,
            sales_range=self.scope,assigned_to=self.agent2,state='ASSIGNED')
        self.listing.status='ACTIVE';self.listing.save(update_fields=['status'])
        self.inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent2,
            lead_status='ACCEPTED', acceptance_status='ACCEPTED', needs_confirmed_at=timezone.now())
        self.preference = models.InquiryPreference.objects.create(inquiry=self.inquiry, deal_type=self.deal_type,
            deal_type_version=self.sale_version)
        self.preference.districts.set([self.district])
        from apps.crm.services import range_routing
        range_routing.sync_inquiry_routes(self.inquiry.pk, self.gm)
        self.route = self.inquiry.range_routes.get(preference=self.preference, criteria_active=True)
        range_routing.decide_route(self.route.pk, self.manager, version=self.route.version, assigned_to_id=self.agent2.pk)
        self.route.refresh_from_db()
        self.intro = models.Introduction.objects.create(inquiry=self.inquiry, property_file=self.listing,
            preference=self.preference, preference_id_snapshot=self.preference.pk,
            introduced_by=self.agent2, buyer_consultant=self.agent2, seller_consultant=self.agent2)
        StaffProfile.objects.update_or_create(user=self.agent2, defaults={'full_name':'مشاور محله آزمایشی','mobile':'09121234567'})
        self.public = Client()

    def test_route_advisor_works_without_old_request_assignee_and_sms_stays_current(self):
        link = create_share(self.inquiry.pk, self.agent2, 'routed')
        response = self.public.get(link_path(link)+'data/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['advisor']['name'], 'مشاور محله آزمایشی')
        self.assertEqual(response.json()['results'][0]['introduction_id'], self.intro.pk)
        self.inquiry.refresh_from_db()
        self.assertIsNone(self.inquiry.assigned_to_id)
        from apps.crm.services.sms_notifications import _is_current
        row=models.SmsNotification.objects.get(subject_type='share',subject_id=link.pk)
        self.assertTrue(_is_current(row))

    def test_reassignment_uses_current_route_advisor_and_not_old_request_field(self):
        link=create_share(self.inquiry.pk,self.agent2,'transfer')
        StaffProfile.objects.update_or_create(user=self.agent,defaults={'full_name':'مشاور جایگزین آزمایشی','mobile':'09129999999'})
        from apps.crm.services import range_routing
        self.route.refresh_from_db()
        range_routing.decide_route(self.route.pk,self.manager,version=self.route.version,assigned_to_id=self.agent.pk)
        response=self.public.get(link_path(link)+'data/')
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.json()['advisor']['name'],'مشاور جایگزین آزمایشی')
        self.assertEqual(response.json()['advisor']['phone'],'09129999999')

    def test_invalid_route_does_not_fall_back_to_old_request_assignee(self):
        link=create_share(self.inquiry.pk,self.agent2,'inactive')
        self.inquiry.assigned_to=self.agent2;self.inquiry.save(update_fields=['assigned_to'])
        self.route.criteria_active=False;self.route.save(update_fields=['criteria_active'])
        self.assertEqual(self.public.get(link_path(link)+'data/').status_code,404)

    def test_share_permission_is_required_even_for_assigned_route_owner(self):
        from django.contrib.auth.models import Group,Permission
        Group.objects.get(name='AGENT').permissions.remove(Permission.objects.get(content_type__app_label='accounts',codename='inquiry.share'))
        with self.assertRaises(PermissionDenied):create_share(self.inquiry.pk,self.agent2,'denied')

    def test_missing_advisor_phone_is_not_replaced_by_creator_phone(self):
        StaffProfile.objects.filter(user=self.agent2).update(mobile='')
        with self.assertRaises(ValidationError):create_share(self.inquiry.pk,self.gm,'missing-phone')

    def test_route_permission_loss_invalidates_existing_link(self):
        link=create_share(self.inquiry.pk,self.agent2,'loss')
        from django.contrib.auth.models import Group,Permission
        Group.objects.get(name='AGENT').permissions.remove(Permission.objects.get(content_type__app_label='accounts',codename='inquiry.manage'))
        self.assertEqual(self.public.get(link_path(link)+'data/').status_code,404)

    def test_unrelated_route_member_cannot_share_outside_their_responsibility(self):
        with self.assertRaises(PermissionDenied):create_share(self.inquiry.pk,self.agent,'outside')

    def add_second_route(self):
        from apps.basics.models import District
        from apps.properties.models import Property
        from apps.listings.models import PropertyFile
        district=District.objects.create(name='محله دوم آزمایشی لینک',city=self.district.city)
        self.scope.districts.add(district)
        prop=Property.objects.create(title='ملک آزمایشی لینک دوم',consultant=self.agent,area=80,
            district=district,review_status='APPROVED',status='AVAILABLE',property_type='APARTMENT')
        listing=PropertyFile.objects.create(property=prop,deal_type=self.deal_type,deal_type_version=self.sale_version,
            title='عرضه دوم آزمایشی',created_by=self.agent,assigned_to=self.agent,status='DRAFT',terms=dict(self.listing.terms))
        models.RangeRoute.objects.create(listing=listing,deal_type=self.deal_type,district=district,
            sales_range=self.scope,assigned_to=self.agent,state='ASSIGNED')
        listing.status='ACTIVE';listing.save(update_fields=['status'])
        preference=models.InquiryPreference.objects.create(inquiry=self.inquiry,deal_type=self.deal_type,
            deal_type_version=self.sale_version)
        preference.districts.set([district])
        from apps.crm.services import range_routing
        range_routing.sync_inquiry_routes(self.inquiry.pk,self.gm)
        route=self.inquiry.range_routes.get(preference=preference,criteria_active=True)
        range_routing.decide_route(route.pk,self.manager,version=route.version,assigned_to_id=self.agent.pk)
        intro=models.Introduction.objects.create(inquiry=self.inquiry,property_file=listing,
            preference=preference,preference_id_snapshot=preference.pk,
            introduced_by=self.agent,buyer_consultant=self.agent,seller_consultant=self.agent)
        StaffProfile.objects.update_or_create(user=self.agent,defaults={'full_name':'مشاور دوم آزمایشی','mobile':'09129999999'})
        return intro

    def test_each_need_has_its_current_advisor_without_global_assignee(self):
        intro = self.add_second_route()
        for item, name in [(self.intro,'مشاور محله آزمایشی'),(intro,'مشاور دوم آزمایشی')]:
            link=create_share(self.inquiry.pk,self.gm,f'need-{item.preference_id_snapshot}',preference=item.preference_id_snapshot)
            response=self.public.get(link_path(link)+'data/')
            self.assertEqual(response.status_code,200)
            data=response.json()
            self.assertEqual(data['advisor']['name'],name)
            self.assertEqual({row['introduction_id'] for row in data['results']},{item.pk})
            self.assertEqual(self.public.get(link_path(link)+'advisor-photo/?introduction=999999').status_code,404)

    def test_route_manager_can_change_request_status_without_global_range(self):
        from apps.crm.services.supply_workflow import change_case_status
        change_case_status(self.inquiry,self.manager,'CLOSED',reason='آزمایشی بررسی مسئول نیاز',payload={'version':self.inquiry.version})
        self.inquiry.refresh_from_db()
        self.assertEqual(self.inquiry.status,'CLOSED')

    def test_manager_title_without_share_permission_cannot_create_link(self):
        from django.contrib.auth.models import Group,Permission
        Group.objects.get(name='RANGE_MANAGER').permissions.remove(Permission.objects.get(content_type__app_label='accounts',codename='inquiry.share'))
        with self.assertRaises(PermissionDenied):create_share(self.inquiry.pk,self.manager,'manager-denied')

    def test_only_still_shareable_introductions_keep_link_and_advisor_visible(self):
        link=create_share(self.inquiry.pk,self.agent2,'unavailable')
        from apps.listings.models import PropertyFile
        PropertyFile.objects.filter(pk=self.listing.pk).update(status='SOLD')
        self.assertEqual(self.public.get(link_path(link)+'data/').status_code,404)

    def test_route_operator_cannot_revoke_or_read_other_route_share(self):
        self.add_second_route()
        other=create_share(self.inquiry.pk,self.agent,'other-route')
        mine=create_share(self.inquiry.pk,self.agent2,'my-route')
        other.refresh_from_db()
        self.assertIsNone(other.revoked_at)
        from apps.crm.services.inquiry_shares import manageable_share_links,revoke_shares
        self.assertFalse(manageable_share_links(self.inquiry,self.agent2).filter(pk=other.pk).exists())
        self.assertTrue(manageable_share_links(self.inquiry,self.agent2).filter(pk=mine.pk).exists())
        revoke_shares(self.inquiry.pk,self.agent2)
        other.refresh_from_db();mine.refresh_from_db()
        self.assertIsNone(other.revoked_at)
        self.assertIsNotNone(mine.revoked_at)

    def test_public_offers_keep_sale_and_rental_on_same_property_separate(self):
        from apps.listings.models import PropertyFile
        self.scope.deal_types.add(self.rent_type)
        rental=PropertyFile.objects.create(property=self.property,deal_type=self.rent_type,
            deal_type_version=self.rent_version,title='اجاره آزمایشی',created_by=self.agent2,
            assigned_to=self.agent2,status='DRAFT',publish_channel='WEBSITE',
            terms={'deposit':100,'monthly_rent':10},deposit=100,monthly_rent=10)
        models.RangeRoute.objects.create(listing=rental,deal_type=self.rent_type,district=self.district,
            sales_range=self.scope,assigned_to=self.agent2,state='ASSIGNED')
        rental.status='ACTIVE';rental.save(update_fields=['status'])
        preference=models.InquiryPreference.objects.create(inquiry=self.inquiry,deal_type=self.rent_type,
            deal_type_version=self.rent_version)
        preference.districts.set([self.district])
        from apps.crm.services import range_routing
        range_routing.sync_inquiry_routes(self.inquiry.pk,self.gm)
        route=self.inquiry.range_routes.get(preference=preference,criteria_active=True)
        range_routing.decide_route(route.pk,self.manager,version=route.version,assigned_to_id=self.agent2.pk)
        other=models.Introduction.objects.create(inquiry=self.inquiry,property_file=rental,
            preference=preference,preference_id_snapshot=preference.pk,
            introduced_by=self.agent2,buyer_consultant=self.agent2,seller_consultant=self.agent2)
        for item, deal_type in [(self.intro,self.deal_type),(other,self.rent_type)]:
            link=create_share(self.inquiry.pk,self.gm,f'public-{item.pk}',preference=item.preference_id_snapshot)
            response=self.public.get(link_path(link)+'data/')
            self.assertEqual(response.status_code,200)
            rows=response.json()['results']
            self.assertEqual({row['introduction_id'] for row in rows},{item.pk})
            self.assertEqual({row['dealTypeId'] for row in rows},{deal_type.pk})

    def test_public_interest_notifies_current_need_advisor_after_reassignment(self):
        import json
        from unittest.mock import patch
        from apps.crm.services import range_routing
        link = create_share(self.inquiry.pk, self.agent2, 'feedback-current-advisor')
        self.route.refresh_from_db()
        range_routing.decide_route(self.route.pk, self.manager, version=self.route.version,
            responsibility_version=self.route.responsibility.version, assigned_to_id=self.agent.pk)
        self.intro.refresh_from_db()
        self.assertEqual(self.intro.introduced_by_id, self.agent2.pk)
        with patch('apps.crm.services.supply_workflow.notify_workflow_event') as notify:
            response = self.public.post(link_path(link) + f'feedback/{self.intro.pk}/',
                json.dumps({'customer_interest': 'INTERESTED', 'version': self.intro.version}),
                content_type='application/json')
        self.assertEqual(response.status_code, 200, response.content)
        public_interest = [call for call in notify.call_args_list if call.kwargs.get('event_kind') == 'public_interest']
        self.assertEqual(len(public_interest), 1)
        self.assertEqual([user.pk for user in public_interest[0].args[0]], [self.agent.pk])
        self.intro.refresh_from_db()
        self.assertEqual(self.intro.customer_interest, 'INTERESTED')
