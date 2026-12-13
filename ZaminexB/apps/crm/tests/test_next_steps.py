from datetime import timedelta
from types import SimpleNamespace
from django.test import SimpleTestCase
from django.utils import timezone
from apps.crm.services.next_steps import describe_deal, choose_step


class DealNextStepTests(SimpleTestCase):
    def setUp(self):
        self.now = timezone.now()
        self.deal = SimpleNamespace(pk=12, stage='NEGOTIATION', closed_at=None,
            meeting_at=None, meeting_ends_at=None, assigned_to=None,
            inquiry=SimpleNamespace(status='ACTIVE'))

    def describe(self, **kwargs):
        return describe_deal(self.deal, can_manage=True, result_only=False,
            contract=None, can_contract=True, contract_known=True, now=self.now, **kwargs)

    def test_no_session_suggests_scheduling_without_mutation(self):
        result = self.describe()
        self.assertEqual(result['key'], 'schedule_meeting')
        self.assertEqual(result['target'], {'page': 'crm-deals', 'id': 12})
        self.assertIsNone(self.deal.meeting_at)

    def test_future_session_is_waiting(self):
        self.deal.meeting_at = self.now + timedelta(hours=1)
        self.deal.meeting_ends_at = self.now + timedelta(hours=2)
        self.assertEqual(self.describe()['state'], 'waiting')

    def test_started_but_not_finished_does_not_request_result(self):
        self.deal.meeting_at = self.now - timedelta(minutes=10)
        self.deal.meeting_ends_at = self.now + timedelta(minutes=50)
        self.assertEqual(self.describe()['key'], 'meeting_in_progress')

    def test_finished_session_requests_result(self):
        self.deal.meeting_at = self.now - timedelta(hours=2)
        self.deal.meeting_ends_at = self.now - timedelta(hours=1)
        self.assertEqual(self.describe()['key'], 'deal_result')

    def test_missing_end_is_unknown(self):
        self.deal.meeting_at = self.now - timedelta(hours=2)
        self.assertEqual(self.describe()['state'], 'unknown')

    def test_result_only_agreement_never_suggests_contract(self):
        self.deal.stage = 'AGREED'
        result = describe_deal(self.deal, can_manage=True, result_only=True,
            contract=None, can_contract=True, contract_known=True, now=self.now)
        self.assertEqual(result['key'], 'deal_result')

    def test_contract_read_denied_does_not_claim_no_contract(self):
        self.deal.stage = 'AGREED'
        result = describe_deal(self.deal, can_manage=True, result_only=False,
            contract=None, can_contract=False, contract_known=False, now=self.now)
        self.assertEqual(result['state'], 'unknown')
        self.assertIsNone(result['target'])

    def test_viewer_is_not_told_to_perform_command(self):
        result = describe_deal(self.deal, can_manage=False, result_only=False,
            contract=None, can_contract=False, contract_known=True, now=self.now)
        self.assertFalse(result['canAct'])
        self.assertEqual(result['state'], 'waiting')
        self.assertIsNone(result['target'])

    def test_finalized_and_closed_have_distinct_copy(self):
        self.deal.stage = 'FINALIZED'
        self.assertEqual(self.describe()['key'], 'completed')
        self.deal.stage = 'LOST'
        self.assertEqual(self.describe()['key'], 'lost')

    def test_existing_contract_is_opened_instead_of_recreated(self):
        self.deal.stage = 'AGREED'
        contract = SimpleNamespace(pk=99, status='SIGNING')
        result = describe_deal(self.deal, can_manage=True, result_only=False,
            contract=contract, can_contract=True, contract_known=True, now=self.now)
        self.assertEqual(result['key'], 'contract_signing')
        self.assertEqual(result['target']['id'], 99)
        self.assertEqual(result['owner'], 'مسئول مجاز قرارداد')

    def test_overdue_other_cycle_wins_over_future_meeting(self):
        self.deal.meeting_at = self.now + timedelta(hours=1)
        self.deal.meeting_ends_at = self.now + timedelta(hours=2)
        future = self.describe()
        overdue = dict(future, key='viewing_result', state='action', canAct=True,
            dueAt=(self.now-timedelta(hours=1)).isoformat())
        self.assertEqual(choose_step([future, overdue], self.now)['key'], 'viewing_result')

from django.contrib.auth.models import Group, Permission
from rest_framework.test import APIRequestFactory
from apps.crm.tests.test_inquiry_workflow import InquiryFlowBase
from apps.crm import models
from apps.crm.serializers import InquirySerializer, DealSerializer
from apps.crm.services.next_steps import inquiry_next_step, deal_next_step


class NextStepIntegrationTests(InquiryFlowBase):
    fixture_listing_status = 'DRAFT'

    def activate_listing(self, listing):
        from apps.crm.services import range_routing
        range_routing.sync_listing_routes(listing.pk, self.gm)
        route = listing.range_routes.get()
        range_routing.decide_route(route.pk, self.gm, version=route.version, assigned_to_id=self.agent2.pk)
        listing.refresh_from_db()
        listing.status = 'ACTIVE'
        listing.save(update_fields=['status'])

    def setUp(self):
        super().setUp()
        self.scope.deal_types.add(self.deal_type)
        self.scope.districts.add(self.district)
        self.activate_listing(self.listing)
        self.inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.gm,
            assigned_to=self.gm, scope=self.scope, status='ACTIVE', lead_status='ACCEPTED',
            acceptance_status='ACCEPTED', needs_confirmed_at=timezone.now())
        self.preference = models.InquiryPreference.objects.create(inquiry=self.inquiry,
            deal_type=self.deal_type, deal_type_version=self.sale_version)
        self.preference.districts.add(self.district)
        from apps.crm.services import range_routing
        range_routing.sync_inquiry_routes(self.inquiry.pk, self.gm)
        route = self.inquiry.range_routes.get()
        range_routing.decide_route(route.pk, self.gm, version=route.version,
            responsibility_version=route.responsibility.version, assigned_to_id=self.agent2.pk)
        self.inquiry.refresh_from_db()
        self.intro = models.Introduction.objects.create(inquiry=self.inquiry, property_file=self.listing,
            preference=self.preference, preference_id_snapshot=self.preference.pk,
            introduced_by=self.gm, buyer_consultant=self.gm, seller_consultant=self.agent2,
            customer_interest='INTERESTED')
        self.factory = APIRequestFactory()

    def test_completed_is_not_generic_closed(self):
        self.inquiry.status = 'COMPLETED'
        self.assertEqual(inquiry_next_step(self.inquiry, self.gm)['key'], 'completed')

    def test_interested_intro_keeps_both_paths_optional(self):
        result = inquiry_next_step(self.inquiry, self.gm)
        self.assertEqual(result['key'], 'choose_next')
        self.assertIn('مذاکره مستقیم', result['body'])

    def test_denied_relation_waits_without_claiming_it_does_not_exist(self):
        self.agent.groups.clear()
        result = inquiry_next_step(self.inquiry, self.agent)
        self.assertEqual(result['state'], 'waiting')
        self.assertFalse(result['canAct'])
        self.assertIsNone(result['target'])

    def test_overdue_viewing_in_another_cycle_is_not_hidden_by_meeting(self):
        deal = models.Deal.objects.create(inquiry=self.inquiry, introduction=self.intro,
            property_file=self.listing, assigned_to=self.gm, deal_type_version=self.sale_version,
            meeting_at=timezone.now()+timedelta(hours=2), meeting_ends_at=timezone.now()+timedelta(hours=3))
        other_property = self.property
        other_property.pk = None
        other_property.internal_code = 'P-STEP-2'
        other_property.save()
        listing = self.listing
        listing.pk = None
        listing.property = other_property
        listing.status = 'DRAFT'
        listing.save()
        self.activate_listing(listing)
        intro = models.Introduction.objects.create(inquiry=self.inquiry, property_file=listing,
                preference=self.preference, preference_id_snapshot=self.preference.pk,
            introduced_by=self.gm, buyer_consultant=self.gm, customer_interest='INTERESTED')
        viewing = models.Viewing.objects.create(introduction=intro, assigned_to=self.gm,
            scheduled_at=timezone.now()-timedelta(days=1))
        result = inquiry_next_step(self.inquiry, self.gm)
        self.assertEqual(result['key'], 'viewing_result')
        self.assertEqual(result['target'], {'page': 'crm-viewings', 'id': viewing.pk})
        self.assertEqual(models.Deal.objects.filter(pk=deal.pk).count(), 1)

    def test_serializer_exposes_summary_and_read_does_not_write(self):
        request = self.factory.get('/')
        request.user = self.gm
        before = self.inquiry.version
        data = InquirySerializer(self.inquiry, context={'request':request}).data
        self.assertEqual(data['next_step']['key'], 'choose_next')
        self.inquiry.refresh_from_db()
        self.assertEqual(before, self.inquiry.version)

    def test_out_of_scope_viewer_is_not_given_deal_action(self):
        deal = models.Deal.objects.create(inquiry=self.inquiry, introduction=self.intro,
            property_file=self.listing, assigned_to=self.gm, deal_type_version=self.sale_version)
        self.agent.groups.clear()
        group = Group.objects.create(name='آزمایشی-next-step-manage')
        group.permissions.add(Permission.objects.get(codename='deal.manage'))
        self.agent.groups.add(group)
        self.assertFalse(deal_next_step(deal, self.agent)['canAct'])

    def test_same_cycle_with_hidden_deal_does_not_offer_duplicate(self):
        models.Deal.objects.create(inquiry=self.inquiry, introduction=self.intro,
            property_file=self.listing, assigned_to=self.gm, deal_type_version=self.sale_version)
        from unittest.mock import patch
        from apps.crm.views import DealViewSet
        from apps.crm.services.next_steps import visible as real_visible
        def filtered(view, user, permission):
            return view.queryset.none() if view is DealViewSet else real_visible(view, user, permission)
        with patch('apps.crm.services.next_steps.visible', side_effect=filtered):
            result = inquiry_next_step(self.inquiry, self.gm)
        self.assertFalse(result['canAct'])
        self.assertNotIn(result['key'], ('choose_next', 'matching', 'start_deal'))

    def test_assigned_viewing_owner_can_record_result(self):
        viewing = models.Viewing.objects.create(introduction=self.intro, assigned_to=self.agent,
            scheduled_at=timezone.now()-timedelta(days=1))
        self.agent.groups.clear()
        group = Group.objects.create(name='آزمایشی-next-step-viewing-owner')
        for code in ['inquiry.view','introduction.view','viewing.view','viewing.manage','deal.view']:
            group.permissions.add(Permission.objects.get(codename=code))
        self.agent.groups.add(group)
        result = inquiry_next_step(self.inquiry, self.agent)
        self.assertEqual(result['key'], 'viewing_result')
        self.assertTrue(result['canAct'])
        self.assertEqual(result['target']['id'], viewing.pk)

    def test_more_introductions_do_not_add_queries_per_cycle(self):
        from copy import copy
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        with CaptureQueriesContext(connection) as one:
            inquiry_next_step(self.inquiry, self.gm)
        for number in range(101):
            prop = copy(self.property)
            prop.pk = None
            prop.internal_code = f'P-STEP-BATCH-{number}'
            prop.save()
            listing = copy(self.listing)
            listing.pk = None
            listing.property = prop
            listing.status = 'DRAFT'
            listing.save()
            self.activate_listing(listing)
            models.Introduction.objects.create(inquiry=self.inquiry, property_file=listing,
                preference=self.preference, preference_id_snapshot=self.preference.pk,
                introduced_by=self.gm, buyer_consultant=self.gm, customer_interest='INTERESTED')
        with CaptureQueriesContext(connection) as many:
            inquiry_next_step(self.inquiry, self.gm)
        self.assertLessEqual(len(many), len(one)+3)

    def test_legacy_pending_review_targets_appraiser_completion(self):
        from apps.crm.services.next_steps import supply_next_step
        self.property.review_status = 'PENDING'
        self.property.save(update_fields=['review_status'])
        case = models.PropertyRegistrationRequest.objects.create(contact=self.owner, created_by=self.gm,
            assigned_to=self.agent2, case_owner=self.gm, scope=self.scope,
            lead_status='ACCEPTED', acceptance_status='ACCEPTED',
            due_at=timezone.now()+timedelta(days=1), resulting_property=self.property)
        result = supply_next_step(case, self.agent2, {'can_finalize':True})
        self.assertTrue(result['canAct'])
        self.assertEqual(result['key'], 'complete_legacy_appraisal')

    def test_overdue_followup_is_opened_and_uses_its_own_owner(self):
        from apps.followups.models import FollowUp
        self.inquiry.assigned_to = self.agent2
        self.inquiry.save(update_fields=['assigned_to'])
        group = Group.objects.create(name='آزمایشی-next-step-followup-reader')
        for code in ['inquiry.view', 'introduction.view', 'viewing.view', 'deal.view', 'followup.view', 'followup.manage']:
            group.permissions.add(Permission.objects.get(codename=code))
        self.agent2.groups.add(group)
        self.intro.customer_interest = 'UNKNOWN'
        self.intro.save(update_fields=['customer_interest'])
        followup = FollowUp.objects.create(introduction=self.intro, inquiry=self.inquiry,
            consultant=self.agent2, created_by=self.gm, contact_name='آزمایشی',
            title='نظر متقاضی آزمایشی', scheduled_at=timezone.now()-timedelta(days=1))
        result = inquiry_next_step(self.inquiry, self.agent2)
        self.assertEqual(result['key'], 'followup')
        self.assertEqual(result['state'], 'action')
        self.assertEqual(result['owner'], str(self.agent2))
        self.assertEqual(result['target'], {'page':'follow-ups', 'id':followup.pk, 'query':'followup'})

    def test_hidden_viewing_waits_instead_of_a_new_viewing_offer(self):
        from unittest.mock import patch
        from apps.crm.views import ViewingViewSet
        from apps.crm.services.next_steps import visible as real_visible
        models.Viewing.objects.create(introduction=self.intro, assigned_to=self.gm,
            scheduled_at=timezone.now()+timedelta(days=1))
        def filtered(view, user, permission):
            return view.queryset.none() if view is ViewingViewSet else real_visible(view,user,permission)
        with patch('apps.crm.services.next_steps.visible',side_effect=filtered):
            result = inquiry_next_step(self.inquiry,self.gm)
        self.assertEqual(result['state'],'waiting')
        self.assertIsNone(result['target'])

    def test_participation_in_another_cycle_is_not_command_authority(self):
        from copy import copy
        from unittest.mock import patch
        from apps.crm.views import IntroductionViewSet
        from apps.crm.services.next_steps import visible as real_visible
        self.intro.introduced_by = self.agent
        self.intro.customer_interest = 'NOT_INTERESTED'
        self.intro.save(update_fields=['introduced_by','customer_interest'])
        prop = copy(self.property); prop.pk = None; prop.internal_code='P-STEP-OTHER'; prop.save()
        listing = copy(self.listing); listing.pk=None; listing.property=prop; listing.status='DRAFT'; listing.save()
        self.activate_listing(listing)
        models.Introduction.objects.create(inquiry=self.inquiry,property_file=listing,
            preference=self.preference, preference_id_snapshot=self.preference.pk,
            introduced_by=self.gm,buyer_consultant=self.gm,customer_interest='INTERESTED')
        group=Group.objects.create(name='آزمایشی-next-step-cycle-read')
        for code in ['inquiry.view','introduction.view','viewing.view','deal.view','deal.manage','viewing.manage']:
            group.permissions.add(Permission.objects.get(codename=code))
        self.agent.groups.add(group)
        def read_scope(view,user,permission):
            return real_visible(view,self.gm if view is IntroductionViewSet else user,permission)
        with patch('apps.crm.services.next_steps.visible',side_effect=read_scope):
            result=inquiry_next_step(self.inquiry,self.agent)
        self.assertFalse(result['canAct'])
        self.assertIsNone(result['target'])
