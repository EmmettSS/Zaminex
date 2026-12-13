from django.db import transaction
from django.utils import timezone
from apps.crm import models
from apps.crm.services.range_routing import sync_inquiry_routes, decide_route
from apps.crm.services.inquiry_workflow import sign_contract, finalize_contract
from apps.crm.services.ownership_transfer import save_transfer_plan
from apps.followups.models import FollowUp
from apps.tasks.models import Task
from .test_inquiry_workflow import InquiryFlowBase
from . import test_owner_buyer_contract as ownership_fixtures


class InquiryWorkFinalizationTests(InquiryFlowBase):
    def test_real_signed_contract_finishes_need_work_cancels_unperformed_work_and_preserves_manual(self):
        fixture = ownership_fixtures.OwnerBuyerContractTests
        contract = fixture.draft(self)
        inquiry = contract.deal.inquiry
        inquiry.lead_status = 'ACCEPTED'; inquiry.acceptance_status = 'ACCEPTED'
        inquiry.needs_confirmed_at = timezone.now(); inquiry.save()
        preference = models.InquiryPreference.objects.create(inquiry=inquiry,
            deal_type=self.deal_type, max_amount=1500000)
        preference.districts.add(self.district)
        sync_inquiry_routes(inquiry.pk, self.gm)
        route = inquiry.range_routes.get()
        decide_route(route.pk, self.gm, version=route.version, assigned_to_id=self.agent2.pk)
        main = inquiry.responsibilities.get(active=True).task
        manual = Task.objects.create(title='آزمایشی قرارداد دستی', inquiry=inquiry,
            task_type='CONTRACT', created_by=self.gm, assigned_to=self.agent2, due_date=timezone.localdate())
        other_intro = models.Introduction.objects.create(inquiry=inquiry, property_file=self.listing,
            status='CLOSED', introduced_by=self.agent2)
        unfinished_task = Task.objects.create(title='آزمایشی دریافت نظر', inquiry=inquiry, source='workflow',
            created_by=self.gm, assigned_to=self.agent2, due_date=timezone.localdate())
        followup = FollowUp.objects.create(title='آزمایشی معرفی دیگر', inquiry=inquiry, introduction=other_intro,
            origin='automatic', purpose='introduction_response', consultant=self.agent2, linked_task=unfinished_task)
        contract = save_transfer_plan(contract.pk, self.gm, fixture.plan(self, contract))
        with transaction.atomic():
            for party in contract.parties.all():
                sign_contract(contract.pk, self.gm, {'version': contract.version, 'contract_party': party.pk})
                contract.refresh_from_db()
        finalize_contract(contract.pk, self.gm, {'version': contract.version})
        inquiry.refresh_from_db(); main.refresh_from_db(); manual.refresh_from_db()
        followup.refresh_from_db(); unfinished_task.refresh_from_db()
        self.assertEqual(inquiry.status, 'COMPLETED')
        self.assertEqual(main.status, 'COMPLETED')
        self.assertEqual(followup.status, 'cancelled')
        self.assertIsNone(followup.completed_at)
        self.assertTrue(followup.cancellation_reason)
        self.assertEqual(unfinished_task.status, 'CANCELLED')
        self.assertIsNone(unfinished_task.completed_at)
        self.assertEqual(manual.status, 'PENDING')
