from django.utils import timezone
from apps.crm import models
from .test_inquiry_workflow import InquiryFlowBase
from . import test_contract_templates as templates


class ContractCancellationTests(InquiryFlowBase):
    ready_deal = templates.ContractTemplateTests.ready_deal
    make_contract = templates.ContractTemplateTests.make_contract

    def cancel(self, contract, user=None, **body):
        self.auth(user or self.gm)
        return self.client.post(f'/crm/api/contracts/{contract.pk}/cancel_draft/', {'reason':'بازنگری مبلغ آزمایشی', 'version':contract.version, **body}, format='json')

    def test_cancel_preserves_history_reopens_same_deal_and_allows_fresh_contract(self):
        contract = self.make_contract()
        old_terms = contract.terms_snapshot
        response = self.cancel(contract)
        self.assertEqual(response.status_code, 200, response.content)
        contract.refresh_from_db()
        contract.deal.refresh_from_db()
        self.assertEqual(contract.status, 'CANCELLED')
        self.assertEqual(contract.cancellation_reason, 'بازنگری مبلغ آزمایشی')
        self.assertEqual(contract.cancelled_by, self.gm)
        self.assertEqual(contract.terms_snapshot, old_terms)
        self.assertEqual(contract.deal.stage, 'NEGOTIATION')
        from apps.crm.services.inquiry_workflow import inquiry_stage
        self.assertEqual(inquiry_stage(contract.deal.inquiry), 'negotiation')
        repeated = self.cancel(contract)
        self.assertEqual(repeated.status_code, 400)
        self.auth(self.gm)
        premature = self.client.post('/crm/api/contracts/', {'deal':contract.deal_id}, format='json')
        self.assertEqual(premature.status_code, 400)
        deal = contract.deal
        agreed = self.client.post(f'/crm/api/deals/{deal.pk}/succeed/', {'version':deal.version}, format='json')
        self.assertEqual(agreed.status_code, 200, agreed.content)
        fresh = self.client.post('/crm/api/contracts/', {'deal':deal.pk}, format='json')
        self.assertEqual(fresh.status_code, 201, fresh.content)
        self.assertNotEqual(fresh.data['id'], contract.pk)
        self.assertEqual(models.Contract.objects.filter(deal=deal).count(), 2)
        retry = self.client.post('/crm/api/contracts/', {'deal':deal.pk}, format='json')
        self.assertEqual(retry.status_code, 200)
        self.assertEqual(retry.data['id'], fresh.data['id'])

    def test_manager_allowed_but_assigned_consultant_finance_and_other_range_denied(self):
        contract = self.make_contract()
        for user in [self.agent2, self.finance]:
            self.assertIn(self.cancel(contract,user).status_code, [403,404])
        from apps.accounts.models import ScopeMembership
        from django.contrib.auth.models import Group, Permission
        Group.objects.get(name='RANGE_MANAGER').permissions.add(*Permission.objects.filter(codename__in=['contract.view','contract.manage']))
        ScopeMembership.objects.filter(user=self.manager).delete()
        self.assertIn(self.cancel(contract,self.manager).status_code, [403,404])
        ScopeMembership.objects.create(scope=self.scope,user=self.manager,membership_role='MANAGER',started_at=timezone.now())
        self.auth(self.manager)
        visible = self.client.get(f'/crm/api/contracts/{contract.pk}/')
        self.assertEqual(visible.status_code,200,visible.content)
        self.assertTrue(visible.data['can_cancel_draft'])
        self.assertIn('parties',visible.data)
        response = self.cancel(contract,self.manager)
        self.assertEqual(response.status_code,200,response.content)
        self.assertIn('parties',response.data)

    def test_signed_status_reason_and_stale_version_are_rejected_without_transition(self):
        contract = self.make_contract()
        for body in [{'reason':''},{'version':None},{'version':contract.version+1}]:
            response=self.cancel(contract,**body)
            self.assertIn(response.status_code,[400,409],response.content)
        signature=contract.parties.first().signature
        signature.status='SIGNED';signature.save()
        self.assertEqual(self.cancel(contract).status_code,400)
        signature.status='PENDING';signature.save()
        for status in ['SIGNING','FINALIZED']:
            contract.status=status;contract.save()
            self.assertEqual(self.cancel(contract).status_code,400)
        contract.deal.refresh_from_db()
        self.assertEqual(contract.deal.stage,'CONTRACT')

    def test_cancelled_contract_rejects_all_content_signature_and_attachment_writes(self):
        contract=self.make_contract()
        self.assertEqual(self.cancel(contract).status_code,200)
        contract.refresh_from_db()
        for action,body in [('save_content',{'subject_text':'تغییر'}),('save_terms',{'terms':{'sale_price':2000000}}),('sign',{'contract_party':contract.parties.first().pk}),('finalize',{}),('parties',{'contact':self.buyer.pk,'party_role':'BUYER'}),('add_attachment',{})]:
            response=self.client.post(f'/crm/api/contracts/{contract.pk}/{action}/',{'version':contract.version,**body},format='json')
            self.assertEqual(response.status_code,400,(action,response.content))

    def test_database_prevents_two_live_contracts_for_one_deal(self):
        from django.db import IntegrityError, transaction
        contract=self.make_contract()
        with self.assertRaises(IntegrityError), transaction.atomic():
            models.Contract.objects.create(deal=contract.deal, contract_number='C-duplicate-test')
        self.assertEqual(models.Contract.objects.filter(deal=contract.deal).count(),1)
