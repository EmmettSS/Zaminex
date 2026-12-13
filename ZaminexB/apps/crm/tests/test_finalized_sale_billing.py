"""Billing validates the recorded ownership period, not today's owners."""
from copy import deepcopy
from django.core.exceptions import ValidationError
from django.db import transaction
from django.test import tag
from apps.common.test_deal_schemas import behavior_policy_for_test, dynamic_version_fixture
from apps.crm import models
from apps.crm.services.inquiry_workflow import finalize_contract, sign_contract
from apps.crm.services.ownership_transfer import save_transfer_plan
from apps.crm.services.finance_workflow import create_commission
from apps.listings.models import PropertyFile
from .test_inquiry_workflow import InquiryFlowBase


class FinalizedSaleBillingTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        roles = behavior_policy_for_test('SALE')['roles']
        for role in roles:
            role['allow_multiple_groups'] = True
        self.sale_version = dynamic_version_fixture(self.deal_type, 'SALE', policy_overrides={'roles': roles})

    def draft(self, listing, seller, buyer, extra_seller=None):
        inquiry = models.Inquiry.objects.create(contact=buyer, created_by=self.agent2, assigned_to=self.agent2, sales_range=self.scope)
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=listing, introduced_by=self.agent2)
        deal = models.Deal.objects.create(introduction=intro, inquiry=inquiry, property_file=listing, assigned_to=self.agent2, deal_type_version=self.sale_version, stage='CONTRACT')
        contract = models.Contract.objects.create(deal=deal, created_by=self.gm, deal_type_version=self.sale_version, terms_snapshot={'sale_price': 1000000}, terms_schema_snapshot={'fields': []}, details_schema_snapshot={'sections': [], 'party_fields': [], 'layout': {'sections': []}})
        for contact, role in [(seller, 'SELLER'), (buyer, 'BUYER')] + ([(extra_seller, 'SELLER')] if extra_seller else []):
            party = models.ContractParty.objects.create(contract=contract, contact=contact, party_role=role, identity_snapshot={'full_name': contact.full_name})
            models.ContractSignature.objects.create(contract_party=party)
        return contract

    def finish(self, contract, seller, buyer, share):
        with transaction.atomic():
            contract = save_transfer_plan(contract.pk, self.gm, {'version': contract.version, 'transfers': [{'from_party': contract.parties.get(contact=seller, party_role='SELLER').pk, 'to_party': contract.parties.get(contact=buyer, party_role='BUYER').pk, 'share_percent': share}]})
            for party in contract.parties.all():
                sign_contract(contract.pk, self.gm, {'version': contract.version, 'contract_party': party.pk})
                contract.refresh_from_db()
            finalize_contract(contract.pk, self.gm, {'version': contract.version})
        contract.refresh_from_db()
        self.assertEqual(contract.status, 'FINALIZED')
        return contract

    def buyout(self):
        models.PropertyParty.objects.filter(property=self.property, role='OWNER').update(share_percent=50)
        models.PropertyParty.objects.create(property=self.property, contact=self.buyer, role='OWNER', share_percent=50)
        contract = self.draft(self.listing, self.owner, self.buyer, extra_seller=self.buyer)
        return self.finish(contract, self.owner, self.buyer, '50')

    def claim(self, contract):
        models.CommissionPolicyVersion.objects.get_or_create(deal_type=self.deal_type, version_number=1, defaults={'name': 'سیاست آزمایشی', 'calculation_method': 'PERCENT', 'parameters': {'percent': '1'}, 'status': 'PUBLISHED'})
        return create_commission(contract, self.buyer, self.gm, {'base_amount': '1000000'})

    def test_coowner_buyout_remains_billable_after_a_subsequent_sale(self):
        contract = self.buyout()
        third = models.Contact.objects.create(full_name='خریدار بعدی آزمایشی', created_by=self.gm)
        fresh = PropertyFile.objects.create(property=self.property, deal_type=self.deal_type, deal_type_version=self.sale_version, title='فروش دوره بعد آزمایشی', status='ACTIVE', created_by=self.agent, assigned_to=self.agent, sale_price=2000000, terms={"sale_price": 2000000})
        self.finish(self.draft(fresh, self.buyer, third), self.buyer, third, '100')
        self.assertFalse(models.PropertyParty.objects.filter(property=self.property, contact=self.buyer, role='OWNER', ended_at__isnull=True).exists())
        before = deepcopy(contract.content_history)
        claim = self.claim(contract)
        self.assertEqual(claim.contract_id, contract.pk)
        contract.refresh_from_db()
        self.assertEqual(contract.content_history, before)

    @tag("legacy_data")
    def test_corrupted_legacy_recorded_self_transfer_cannot_be_billed(self):
        contract = self.buyout()
        history = deepcopy(contract.content_history)
        event = next(row for row in history if row.get('action') == 'ownership_transfer')
        # Historical contact-key rows are outside the current assignment-ID format.
        event['transfers'] = [{'seller': self.buyer.pk, 'buyer': self.buyer.pk, 'share_percent': '50'}]
        models.Contract.objects.filter(pk=contract.pk).update(content_history=history)
        contract.refresh_from_db()
        with self.assertRaises(ValidationError):
            self.claim(contract)
        self.assertFalse(models.Commission.objects.filter(contract=contract).exists())

    def test_current_plan_rejects_coowner_self_transfer_without_changing_ownership(self):
        models.PropertyParty.objects.filter(property=self.property, role='OWNER').update(share_percent=50)
        models.PropertyParty.objects.create(property=self.property, contact=self.buyer, role='OWNER', share_percent=50)
        contract = self.draft(self.listing, self.owner, self.buyer, extra_seller=self.buyer)
        before = list(models.PropertyParty.objects.filter(property=self.property).order_by('pk').values())
        with self.assertRaises(ValidationError), transaction.atomic():
            save_transfer_plan(contract.pk, self.gm, {'version': contract.version, 'transfers': [{
                'from_party': contract.parties.get(contact=self.buyer, party_role='SELLER').pk,
                'to_party': contract.parties.get(contact=self.buyer, party_role='BUYER').pk,
                'share_percent': '50'}]})
        contract.refresh_from_db()
        self.assertEqual(contract.version, 1)
        self.assertEqual(contract.content_history, [])
        self.assertEqual(list(models.PropertyParty.objects.filter(property=self.property).order_by('pk').values()), before)
        self.assertFalse(models.Commission.objects.filter(contract=contract).exists())

    def test_finalized_contract_without_overlapping_sides_remains_billable(self):
        contract = self.draft(self.listing, self.owner, self.buyer)
        models.Contract.objects.filter(pk=contract.pk).update(status='FINALIZED')
        contract.refresh_from_db()
        self.assertEqual(self.claim(contract).contract_id, contract.pk)
