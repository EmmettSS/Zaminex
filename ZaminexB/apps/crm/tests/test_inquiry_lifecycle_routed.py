"""Exercise the current need/range graph through the real workflow services."""
from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from apps.crm import models
from apps.crm.services import inquiry_workflow as workflow
from apps.crm.services.next_steps import inquiry_next_step
from apps.followups.models import FollowUp
from . import test_same_type_needs_workflow as fixtures


class RoutedLifecycleTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        fixtures.SameTypeNeedsWorkflowTests.setUpTestData.__func__(cls)

    make = fixtures.SameTypeNeedsWorkflowTests.make
    listing = fixtures.SameTypeNeedsWorkflowTests.listing

    def start(self, *, viewing=False, result_only=False):
        inquiry, prefs = self.make(count=1)
        listing = self.listing()
        owner = models.Contact.objects.create(full_name='مالک آزمایشی چرخه')
        models.PropertyParty.objects.create(property=listing.property,contact=owner,role='OWNER',is_primary=True,share_percent=100)
        if result_only:
            models.ContractVersionConfiguration.objects.create(deal_type_version=self.version,result_only=True)
        intro,created = workflow.introduce_listing(inquiry.pk,self.actor,{'listing_id':listing.pk,'preference':prefs[0].pk})
        self.assertTrue(created)
        intro=workflow.update_introduction(intro.pk,self.actor,{'version':intro.version,'customer_interest':'INTERESTED'})
        basis={'introduction':intro.pk}
        if viewing:
            visit,created=workflow.schedule_viewing(self.actor,{'introduction':intro.pk,'scheduled_at':(timezone.now()+timedelta(days=1)).isoformat()})
            self.assertTrue(created)
            workflow.complete_viewing(visit.pk,self.actor,{'version':visit.version,'result':'INTERESTED'})
            visit.refresh_from_db()
            self.assertIsNotNone(visit.completed_at)
            basis={'viewing':visit.pk}
        deal,created=workflow.create_deal(self.actor,{**basis,'meeting_at':(timezone.now()+timedelta(days=2)).isoformat(),
            'meeting_ends_at':(timezone.now()+timedelta(days=2,hours=1)).isoformat()})
        self.assertTrue(created)
        self.assertEqual(deal.introduction.preference_id_snapshot,prefs[0].pk)
        return inquiry,intro,deal

    def test_viewing_to_agreement_contract_signature_and_finalization(self):
        inquiry,intro,deal=self.start(viewing=True)
        workflow.succeed_deal(deal.pk,self.actor,{'version':deal.version})
        deal.refresh_from_db();self.assertEqual(deal.stage,'CONTRACT')
        contract,created=workflow.create_contract(deal.pk,self.actor,{})
        self.assertFalse(created)
        self.assertEqual(models.Contract.objects.filter(deal=deal).count(),1)
        contract=workflow.save_contract_terms(contract.pk,self.actor,{'version':contract.version,'terms':{'sale_price':1000000}})
        from apps.crm.services.ownership_transfer import save_transfer_plan
        contract=save_transfer_plan(contract.pk,self.actor,{'version':contract.version,'transfers':[{
            'from_party':contract.parties.get(party_role='SELLER').pk,
            'to_party':contract.parties.get(party_role='BUYER').pk,'share_percent':'100'}]})
        for party in contract.parties.all():
            contract=workflow.sign_contract(contract.pk,self.actor,{'version':contract.version,'contract_party':party.pk})
        contract,changed=workflow.finalize_contract(contract.pk,self.actor,{'version':contract.version})
        self.assertTrue(changed)
        self.assertEqual(contract.status,'FINALIZED')
        inquiry.refresh_from_db();deal.refresh_from_db()
        self.assertEqual(deal.stage,'FINALIZED')
        self.assertEqual(inquiry.status,'COMPLETED')
        self.assertEqual(inquiry_next_step(inquiry,self.actor)['key'],'completed')
        self.assertFalse(FollowUp.objects.filter(introduction=intro,status='scheduled').exists())

    def test_direct_result_only_success_finishes_without_contract(self):
        inquiry,intro,deal=self.start(result_only=True)
        workflow.succeed_deal(deal.pk,self.actor,{'version':deal.version,'result_notes':'نتیجه موفق آزمایشی'})
        inquiry.refresh_from_db();deal.refresh_from_db()
        self.assertEqual(deal.stage,'FINALIZED')
        self.assertEqual(inquiry.status,'COMPLETED')
        self.assertFalse(models.Contract.objects.filter(deal=deal).exists())
        self.assertEqual(models.Commission.objects.filter(result_deal=deal).count(),1)

    def test_unsuccessful_negotiation_continues_search_once(self):
        inquiry,intro,deal=self.start()
        workflow.close_deal(deal.pk,self.actor,{'version':deal.version,'closure_reason':'عدم توافق آزمایشی',
            'next_action':'CONTINUE_SEARCH','followup_at':(timezone.now()+timedelta(days=3)).isoformat()})
        inquiry.refresh_from_db();deal.refresh_from_db()
        self.assertEqual(deal.stage,'LOST')
        self.assertEqual(inquiry.status,'ACTIVE')
        self.assertEqual(FollowUp.objects.filter(linked_task__workflow_deal=deal,purpose=FollowUp.Purpose.CONTINUE_SEARCH,status='scheduled').count(),1)
        self.assertFalse(models.Contract.objects.filter(deal=deal).exists())
