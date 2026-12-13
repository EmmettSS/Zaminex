from .test_inquiry_workflow import meeting_payload
from types import SimpleNamespace

from django.core.exceptions import ValidationError
from django.utils import timezone

from apps.crm import models
from apps.crm.serializers import InquirySerializer
from apps.crm.services import inquiry_workflow as workflow
from apps.crm.tests.test_inquiry_workflow import InquiryFlowBase


class InquiryOperationTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        from django.contrib.auth.models import Permission
        self.manager.groups.get(name='RANGE_MANAGER').permissions.add(
            *Permission.objects.filter(codename__in=['case.assign', 'introduction.manage', 'viewing.manage', 'deal.manage']))
        self.inquiry = models.Inquiry.objects.create(
            contact=self.buyer, created_by=self.agent2, assigned_to=self.agent2, sales_range=self.scope,
            lead_status=models.LeadStatus.ACCEPTED,
            acceptance_status=models.AcceptanceStatus.ACCEPTED,
            needs_confirmed_at=timezone.now(),
        )
        self.route_inquiry(self.inquiry, user=self.agent2)
        self.intro = models.Introduction.objects.create(
            inquiry=self.inquiry, property_file=self.listing, preference=self.inquiry.preferences.get(), introduced_by=self.agent2,
            buyer_consultant=self.agent2, seller_consultant=self.agent,
            customer_interest=models.Introduction.Interest.INTERESTED,
        )
        self.deal = models.Deal.objects.create(
            inquiry=self.inquiry, property_file=self.listing, introduction=self.intro,
            assigned_to=self.agent2, deal_type_version=self.sale_version,
        )

    def capabilities(self, user=None):
        serializer = InquirySerializer(context={'request': SimpleNamespace(user=user or self.agent2)})
        return {name: getattr(serializer, 'get_' + name)(self.inquiry) for name in (
            'can_create_introduction', 'can_schedule_viewing', 'can_create_deal')}

    def test_finalized_history_is_not_an_operational_stage(self):
        self.deal.stage = models.Deal.Stage.FINALIZED
        self.deal.save(update_fields=['stage'])
        self.assertEqual(workflow.inquiry_stage(self.inquiry), 'matching')
        self.assertTrue(all(self.capabilities().values()))

    def test_agreed_and_contract_are_operational_negotiation(self):
        for stage in (models.Deal.Stage.AGREED, models.Deal.Stage.CONTRACT):
            self.deal.stage = stage
            self.deal.save(update_fields=['stage'])
            self.assertEqual(workflow.inquiry_stage(self.inquiry), 'negotiation')

    def test_unconfirmed_needs_take_priority_over_old_relations(self):
        self.inquiry.needs_confirmed_at = None
        self.assertEqual(workflow.inquiry_stage(self.inquiry), 'needs')
        self.assertFalse(any(self.capabilities().values()))

    def test_closed_and_completed_are_separate_from_contract(self):
        for status in (models.CaseStatus.CLOSED, models.CaseStatus.COMPLETED):
            self.inquiry.status = status
            self.assertEqual(workflow.inquiry_stage(self.inquiry), 'closed')
            self.assertFalse(any(self.capabilities().values()))

    def test_unrelated_staff_has_no_capabilities(self):
        self.assertFalse(any(self.capabilities(self.finance).values()))

    def test_existing_participant_can_schedule_or_start_negotiation(self):
        caps = self.capabilities(self.agent)
        self.assertFalse(caps['can_create_introduction'])
        self.assertTrue(caps['can_schedule_viewing'])
        self.assertTrue(caps['can_create_deal'])

    def test_closed_inquiry_rejects_result_and_contract_mutations(self):
        self.inquiry.status = models.CaseStatus.CLOSED
        self.inquiry.save(update_fields=['status'])
        for operation, user in ((workflow.succeed_deal, self.agent2), (workflow.close_deal, self.agent2), (workflow.create_contract, self.gm)):
            with self.subTest(operation=operation.__name__), self.assertRaises(ValidationError):
                operation(self.deal.pk, user, {'reason': 'آزمایشی', 'version': self.deal.version})
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.stage, models.Deal.Stage.NEGOTIATION)

    def test_draft_contract_must_be_resolved_before_losing_deal(self):
        self.deal.stage = models.Deal.Stage.CONTRACT
        self.deal.save(update_fields=['stage'])
        contract = models.Contract.objects.create(deal=self.deal, created_by=self.gm, deal_type_version=self.sale_version)
        with self.assertRaises(ValidationError) as error:
            workflow.close_deal(self.deal.pk, self.agent2, {'reason': 'آزمایشی', 'next_action': 'REQUEST_CLOSE', 'version': self.deal.version})
        self.assertIn('contract', error.exception.message_dict)
        self.deal.refresh_from_db()
        contract.refresh_from_db()
        self.assertEqual(self.deal.stage, models.Deal.Stage.CONTRACT)
        self.assertEqual(contract.status, models.Contract.Status.DRAFT)

    def test_whitespace_reason_rejected_without_mutation(self):
        with self.assertRaises(ValidationError):
            workflow.close_deal(self.deal.pk, self.agent2, {'reason': '  \n ', 'version': self.deal.version})
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.stage, models.Deal.Stage.NEGOTIATION)

    def test_result_requires_explicit_next_action_and_future_due(self):
        for payload in ({'reason': 'آزمایشی'}, {'reason': 'آزمایشی', 'next_action': 'CONTINUE_SEARCH'}, {'reason': 'آزمایشی', 'next_action': 'CONTINUE_SEARCH', 'followup_at': (timezone.now() - timezone.timedelta(days=1)).isoformat()}):
            with self.subTest(payload=payload), self.assertRaises(ValidationError):
                workflow.close_deal(self.deal.pk, self.agent2, payload)
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.stage, models.Deal.Stage.NEGOTIATION)

    def test_continue_search_creates_one_linked_followup_and_keeps_inquiry_active(self):
        from apps.followups.models import FollowUp
        payload = {'reason': 'آزمایشی', 'next_action': 'CONTINUE_SEARCH', 'followup_at': (timezone.now() + timezone.timedelta(days=1)).isoformat()}
        workflow.close_deal(self.deal.pk, self.agent2, payload)
        workflow.close_deal(self.deal.pk, self.agent2, payload)
        followup = FollowUp.objects.get(inquiry=self.inquiry, purpose=FollowUp.Purpose.CONTINUE_SEARCH)
        self.assertIsNotNone(followup.linked_task_id)
        self.inquiry.refresh_from_db()
        self.assertEqual(self.inquiry.status, models.CaseStatus.ACTIVE)

    def test_request_closure_creates_manager_decision_only(self):
        from apps.tasks.models import Task
        workflow.close_deal(self.deal.pk, self.agent2, {'reason': 'آزمایشی', 'next_action': 'REQUEST_CLOSE'})
        self.assertTrue(Task.objects.filter(inquiry=self.inquiry, assigned_to=self.manager).exists())
        self.inquiry.refresh_from_db()
        self.assertEqual(self.inquiry.status, models.CaseStatus.ACTIVE)

    def test_cancelled_contract_does_not_block_losing_deal(self):
        models.Contract.objects.create(deal=self.deal, created_by=self.gm, deal_type_version=self.sale_version, status=models.Contract.Status.CANCELLED)
        workflow.close_deal(self.deal.pk, self.agent2, {'reason': 'آزمایشی', 'next_action': 'REQUEST_CLOSE'})
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.stage, models.Deal.Stage.LOST)

    def test_direct_introduction_deal_does_not_require_a_viewing(self):
        self.deal.delete()
        deal, created = workflow.create_deal(self.agent2, {'introduction': self.intro.pk, **meeting_payload()})
        self.assertTrue(created)
        self.assertIsNone(deal.viewing_id)
        self.assertEqual(deal.introduction_id, self.intro.pk)

    def test_manager_capability_is_scoped_to_inquiry(self):
        self.assertTrue(all(self.capabilities(self.manager).values()))
        from apps.accounts.models import ScopeMembership
        ScopeMembership.objects.filter(sales_range=self.scope, user=self.manager).update(ended_at=timezone.now())
        self.assertFalse(any(self.capabilities(self.manager).values()))

    def test_closed_state_overrides_owner_and_general_manager(self):
        self.inquiry.status = models.CaseStatus.CLOSED
        for user in (self.agent2, self.manager, self.gm):
            with self.subTest(user=user.pk):
                self.assertFalse(any(self.capabilities(user).values()))

    def test_signed_contract_protects_deal_and_contract(self):
        contract = models.Contract.objects.create(deal=self.deal, created_by=self.gm, deal_type_version=self.sale_version)
        party = models.ContractParty.objects.create(contract=contract, contact=self.buyer, party_role='BUYER')
        models.ContractSignature.objects.create(contract_party=party, status=models.ContractSignature.Status.SIGNED)
        with self.assertRaises(ValidationError) as error:
            workflow.close_deal(self.deal.pk, self.gm, {'reason': 'آزمایشی', 'next_action': 'REQUEST_CLOSE'})
        self.assertIn('contract', error.exception.message_dict)
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.stage, models.Deal.Stage.NEGOTIATION)

    def test_followup_creation_failure_rolls_back_result(self):
        from unittest.mock import patch
        with patch('apps.followups.models.FollowUp.objects.create', side_effect=RuntimeError('آزمایشی')):
            with self.assertRaises(RuntimeError):
                workflow.close_deal(self.deal.pk, self.agent2, {'reason': 'آزمایشی', 'next_action': 'CONTINUE_SEARCH', 'followup_at': (timezone.now() + timezone.timedelta(days=1)).isoformat()})
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.stage, models.Deal.Stage.NEGOTIATION)

    def test_operation_capabilities_require_actual_permission(self):
        self.agent2.groups.clear()
        self.assertFalse(any(self.capabilities().values()))

    def test_unconfirmed_needs_rejected_by_mutation_services(self):
        self.inquiry.needs_confirmed_at = None
        self.inquiry.save(update_fields=['needs_confirmed_at'])
        self.deal.delete()
        for operation, args in (
            (workflow.introduce_listing, (self.inquiry.pk, self.agent2, {'listing_id': self.listing.pk})),
            (workflow.schedule_viewing, (self.agent2, {'introduction': self.intro.pk, 'scheduled_at': (timezone.now() + timezone.timedelta(days=1)).isoformat()})),
            (workflow.create_deal, (self.agent2, {'introduction': self.intro.pk, **meeting_payload()})),
        ):
            with self.subTest(operation=operation.__name__):
                with self.assertRaises(ValidationError) as error:
                    operation(*args)
                self.assertIn('needs_confirmed_at', error.exception.message_dict)

    def test_serializer_exposes_capabilities_and_closed_reasons(self):
        self.inquiry.status = models.CaseStatus.CLOSED
        data = InquirySerializer(self.inquiry, context={'request': SimpleNamespace(user=self.gm)}).data
        self.assertEqual(data['stage'], 'closed')
        for name in ('can_create_introduction', 'can_schedule_viewing', 'can_create_deal'):
            self.assertFalse(data[name])
            self.assertTrue(data['action_blocked_reasons'][name])
        self.assertFalse(data['can_edit_needs'])

    def test_result_does_not_complete_other_pending_work(self):
        from apps.tasks.models import Task
        other = Task.objects.create(title='آزمایشی مستقل', inquiry=self.inquiry, assigned_to=self.agent, created_by=self.agent, due_date=timezone.localdate())
        workflow.close_deal(self.deal.pk, self.agent2, {'reason': 'آزمایشی', 'next_action': 'REQUEST_CLOSE'})
        other.refresh_from_db()
        self.assertEqual(other.status, Task.Status.PENDING)
