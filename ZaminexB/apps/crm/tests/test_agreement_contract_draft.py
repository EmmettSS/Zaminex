from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth.models import Group, Permission
from django.core.exceptions import PermissionDenied, ValidationError
from django.utils import timezone

from apps.crm import models
from apps.crm.services import inquiry_workflow as workflow
from apps.crm.serializers import DealSerializer
from apps.followups.models import FollowUp
from apps.tasks.models import Task
from .test_inquiry_workflow import InquiryFlowBase


class AgreementContractDraftTests(InquiryFlowBase):
    fixture_listing_status = 'DRAFT'
    def setUp(self):
        super().setUp()
        self.scope.deal_types.add(self.deal_type)
        self.scope.districts.add(self.district)
        models.RangeRoute.objects.create(listing=self.listing,deal_type=self.deal_type,district=self.district,
            sales_range=self.scope,assigned_to=self.agent2,state='ASSIGNED')
        self.listing.status='ACTIVE';self.listing.save(update_fields=['status'])
        self.inquiry=models.Inquiry.objects.create(contact=self.buyer,created_by=self.agent2,
            assigned_to=self.agent2,sales_range=self.scope,lead_status='ACCEPTED',acceptance_status='ACCEPTED',needs_confirmed_at=timezone.now())
        self.route_inquiry(self.inquiry,user=self.agent2)
        self.intro=models.Introduction.objects.create(inquiry=self.inquiry,property_file=self.listing,preference=self.inquiry.preferences.get(),
            introduced_by=self.agent2,buyer_consultant=self.agent2,seller_consultant=self.agent,customer_interest='INTERESTED')
        self.deal=models.Deal.objects.create(inquiry=self.inquiry,introduction=self.intro,property_file=self.listing,
            deal_type_version=self.sale_version,assigned_to=self.agent2)
        from apps.basics.deal_behaviors import policy_for_version
        for role in policy_for_version(self.sale_version)['roles']:
            models.DealParticipant.objects.create(deal=self.deal,contact=self.buyer if role['source']=='inquiry' else self.owner,
                participant_role=role['code'],is_primary=True)
        self.task=Task.objects.create(title='مذاکره آزمایشی',inquiry=self.inquiry,assigned_to=self.agent2,created_by=self.gm,
            source='workflow',workflow_purpose='NEGOTIATION',workflow_deal=self.deal,status='IN_PROGRESS',due_date=timezone.localdate())
        self.followup=FollowUp.objects.create(title='پیگیری مذاکره آزمایشی',consultant=self.agent2,inquiry=self.inquiry,
            linked_task=self.task,origin='automatic',scheduled_at=timezone.now())

    def agree(self,user=None):
        self.deal.refresh_from_db()
        return workflow.succeed_deal(self.deal.pk,user or self.gm,{'version':self.deal.version,'result_only':False,'result_notes':'توافق آزمایشی'})

    def test_consultant_agreement_requires_no_contract_permission_and_creates_no_draft(self):
        _,changed=self.agree(self.agent2)
        self.assertTrue(changed)
        self.deal.refresh_from_db();self.task.refresh_from_db();self.followup.refresh_from_db()
        self.assertEqual(self.deal.stage,'AGREED')
        self.assertFalse(models.Contract.objects.filter(deal=self.deal).exists())
        self.assertEqual(self.task.status,'COMPLETED')
        self.assertEqual(self.followup.status,'completed')
        with self.assertRaises(PermissionDenied):
            workflow.create_contract(self.deal.pk,self.agent2,{})

    def test_repeat_result_does_not_create_contract_or_duplicate_work(self):
        self.agree(self.agent2)
        _,changed=self.agree(self.agent2)
        self.assertFalse(changed)
        self.assertEqual(models.Contract.objects.filter(deal=self.deal).count(),0)

    def test_contract_failure_cannot_undo_saved_result(self):
        self.agree(self.agent2)
        with patch.object(workflow,'create_contract',side_effect=ValidationError('خطای ساخت آزمایشی')):
            with self.assertRaises(ValidationError):workflow.create_contract(self.deal.pk,self.gm,{})
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.stage,'AGREED')

    def test_deal_permission_and_scope_are_still_required(self):
        with self.assertRaises(PermissionDenied):self.agree(self.finance)
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.stage,'NEGOTIATION')

    def test_manager_can_create_single_draft_after_consultant_result(self):
        self.agree(self.agent2)
        draft,created=workflow.create_contract(self.deal.pk,self.gm,{})
        self.assertTrue(created)
        again,created=workflow.create_contract(self.deal.pk,self.gm,{})
        self.assertFalse(created)
        self.assertEqual(draft.pk,again.pk)
        self.assertEqual(draft.status,'DRAFT')
        self.assertFalse(Task.objects.filter(workflow_deal=self.deal,workflow_purpose='CONTRACT_PREP',status__in=['PENDING','IN_PROGRESS']).exists())

    def test_http_consultant_records_result_without_contract_permission(self):
        from apps.common.testing import CRMAPIClient
        client=CRMAPIClient();client.force_authenticate(self.agent2)
        response=client.post(f'/crm/api/deals/{self.deal.pk}/succeed/',{'version':self.deal.version,'result_only':False},format='json')
        self.assertEqual(response.status_code,200,response.data)
        self.assertEqual(response.data['stage'],'AGREED')
        self.assertIsNone(response.data['contract_id'])

    def test_result_only_success_keeps_existing_flow(self):
        models.ContractVersionConfiguration.objects.create(deal_type_version=self.sale_version,result_only=True)
        workflow.succeed_deal(self.deal.pk,self.agent2,{'version':self.deal.version,'result_only':True,'result_notes':'نتیجه آزمایشی'})
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.stage,'FINALIZED')
        self.assertFalse(models.Contract.objects.filter(deal=self.deal).exists())

    def test_manual_followup_on_workflow_task_is_preserved(self):
        self.followup.delete()
        manual=FollowUp.objects.create(title='پیگیری دستی آزمایشی',consultant=self.agent2,inquiry=self.inquiry,
            linked_task=self.task,origin='manual',scheduled_at=timezone.now())
        self.agree(self.agent2);manual.refresh_from_db();self.task.refresh_from_db()
        self.assertEqual(manual.status,'scheduled')
        self.assertEqual(self.task.status,'COMPLETED')

    def test_first_general_manager_creates_one_draft_and_completes_every_shared_copy(self):
        from .test_deal_result_task import DealResultTaskTests
        first=DealResultTaskTests.general_manager(self,'general-first-contract')
        second=DealResultTaskTests.general_manager(self,'general-second-contract')
        self.agree(self.agent2)
        prep=Task.objects.filter(workflow_deal=self.deal,workflow_purpose='CONTRACT_PREP')
        self.assertEqual(set(prep.values_list('assigned_to_id',flat=True)),{first.pk,second.pk})
        draft,created=workflow.create_contract(self.deal.pk,first,{})
        self.assertTrue(created)
        self.assertFalse(prep.filter(status__in=['PENDING','IN_PROGRESS']).exists())
        self.assertEqual(prep.filter(status='COMPLETED').count(),2)
        again,created=workflow.create_contract(self.deal.pk,second,{})
        self.assertFalse(created)
        self.assertEqual(again.pk,draft.pk)

    def test_deal_serializes_exact_contract_number_and_creation_capability(self):
        self.agree(self.agent2)
        self.deal.refresh_from_db()
        request=SimpleNamespace(user=self.gm)
        payload=DealSerializer(self.deal,context={'request':request}).data
        self.assertTrue(payload['can_create_contract'])
        self.assertIsNone(payload['contract_number'])
        draft,_=workflow.create_contract(self.deal.pk,self.gm,{})
        self.deal.refresh_from_db()
        payload=DealSerializer(self.deal,context={'request':request}).data
        self.assertEqual(payload['contract_id'],draft.pk)
        self.assertEqual(payload['contract_number'],draft.contract_number)
        self.assertFalse(payload['can_create_contract'])
        restricted=DealSerializer(self.deal,context={'request':SimpleNamespace(user=self.agent2)}).data
        self.assertIsNone(restricted['contract_id'])
        self.assertIsNone(restricted['contract_number'])
        self.assertFalse(restricted['can_create_contract'])
