"""Real contract/ownership boundaries, with a disposable PostgreSQL test DB."""
from copy import deepcopy
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from apps.common.test_deal_schemas import dynamic_version_fixture
from apps.crm import models
from apps.crm.serializers import ContractSerializer
from apps.crm.services.ownership_transfer import save_transfer_plan, prepare_transfer, reopen_transfer_plan
from apps.crm.services.inquiry_workflow import sign_contract, finalize_contract
from apps.crm.services.finance_workflow import freeze_contract_finance
from .test_inquiry_workflow import InquiryFlowBase


class OwnerBuyerContractTests(InquiryFlowBase):
    def draft(self, *, commission=False):
        if commission:
            policy = models.CommissionPolicyVersion.objects.create(name='سیاست آزمایشی', deal_type=self.deal_type,
                version_number=1, calculation_method='PERCENT', parameters={'percent': '2'}, status='PUBLISHED')
            self.sale_version = dynamic_version_fixture(self.deal_type, 'SALE', policy_overrides={
                'financial_mapping': {'sale_price': 'sale_price', 'commission_base': 'sale_price'},
                'commission': {'enabled': True, 'policy_version': policy.pk, 'debtors': [
                    {'role': 'SELLER', 'percent': 50, 'split': 'equal'}, {'role': 'BUYER', 'percent': 50, 'split': 'equal'}]}})
            from apps.listings.models import PropertyFile
            self.listing.delete()
            self.listing = PropertyFile.objects.create(property=self.property, deal_type=self.deal_type,
                deal_type_version=self.sale_version, title='عرضه آزمایشی', created_by=self.agent2,
                assigned_to=self.agent2, status='ACTIVE', sale_price=1000000, terms={'sale_price': 1000000})
        models.PropertyParty.objects.filter(property=self.property, contact=self.owner).update(share_percent=60)
        models.PropertyParty.objects.create(property=self.property, contact=self.buyer, role='OWNER', share_percent=40)
        inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.gm, assigned_to=self.agent2, sales_range=self.scope)
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=self.listing, introduced_by=self.gm)
        deal = models.Deal.objects.create(inquiry=inquiry, introduction=intro, property_file=self.listing,
            deal_type_version=self.sale_version, assigned_to=self.agent2, stage='CONTRACT')
        contract = models.Contract.objects.create(deal=deal, created_by=self.gm, deal_type_version=self.sale_version,
            terms_snapshot={'sale_price': 1000000}, terms_schema_snapshot={'fields': []},
            details_schema_snapshot={'sections': [], 'party_fields': [], 'layout': {'sections': []}})
        for contact, role in [(self.owner, 'SELLER'), (self.buyer, 'SELLER'), (self.buyer, 'BUYER')]:
            party = models.ContractParty.objects.create(contract=contract, contact=contact, party_role=role,
                identity_snapshot={'full_name': contact.full_name})
            models.ContractSignature.objects.create(contract_party=party)
        return contract

    def plan(self, contract):
        return {'version': contract.version, 'transfers': [{
            'from_party': contract.parties.get(contact=self.owner, party_role='SELLER').pk,
            'to_party': contract.parties.get(contact=self.buyer, party_role='BUYER').pk, 'share_percent': '60'}]}

    def test_buyout_removes_false_seller_and_needs_only_real_signatures(self):
        contract = self.draft()
        removed = contract.parties.get(contact=self.buyer, party_role='SELLER')
        contract = save_transfer_plan(contract.pk, self.gm, self.plan(contract))
        self.assertFalse(contract.parties.filter(pk=removed.pk).exists())
        event = contract.content_history[-1]
        self.assertEqual(event['removed_parties'][0]['id'], removed.pk)
        self.assertEqual(event['removed_parties'][0]['identity'], removed.identity_snapshot)
        self.assertEqual(len(ContractSerializer(contract).data['parties']), 2)
        with transaction.atomic():
            for party in contract.parties.all():
                sign_contract(contract.pk, self.gm, {'version': contract.version, 'contract_party': party.pk})
                contract.refresh_from_db()
        self.assertTrue(ContractSerializer(contract).data['signatures_complete'])
        finalize_contract(contract.pk, self.gm, {'version': contract.version})
        self.assertEqual(dict(models.PropertyParty.objects.filter(property=self.property, role='OWNER', ended_at__isnull=True)
            .values_list('contact_id', 'share_percent')), {self.buyer.pk: Decimal('100')})

    def test_untouched_owner_is_removed_only_from_contract(self):
        contract = self.draft()
        third = models.Contact.objects.create(full_name='مالک بی‌طرف آزمایشی', created_by=self.gm)
        models.PropertyParty.objects.filter(property=self.property, contact=self.buyer).update(share_percent=20)
        models.PropertyParty.objects.create(property=self.property, contact=third, role='OWNER', share_percent=20)
        party = models.ContractParty.objects.create(contract=contract, contact=third, party_role='SELLER')
        models.ContractSignature.objects.create(contract_party=party)
        contract = save_transfer_plan(contract.pk, self.gm, self.plan(contract))
        self.assertFalse(contract.parties.filter(contact=third).exists())
        self.assertEqual(models.PropertyParty.objects.get(property=self.property, contact=third).share_percent, 20)

    def test_commission_uses_actual_seller_not_buyers_old_ownership(self):
        contract = self.draft(commission=True)
        contract = save_transfer_plan(contract.pk, self.gm, self.plan(contract))
        with transaction.atomic():
            frozen = freeze_contract_finance(contract, self.gm)
        debts = {row['contact']: row for row in frozen['allocations']}
        self.assertEqual(Decimal(debts[self.owner.pk]['amount']), Decimal('10000'))
        self.assertEqual(Decimal(debts[self.buyer.pk]['amount']), Decimal('10000'))
        self.assertEqual({row['role'] for row in debts[self.buyer.pk]['sources']}, {'BUYER'})

    def test_readding_current_owner_is_possible_without_creating_person(self):
        contract = self.draft()
        contract = save_transfer_plan(contract.pk, self.gm, self.plan(contract))
        self.auth(self.gm)
        response = self.client.post(f'/crm/api/contracts/{contract.pk}/parties/',
            {'version': contract.version, 'contact': self.buyer.pk, 'party_role': 'SELLER'}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        contract.refresh_from_db()
        self.assertTrue(contract.parties.filter(contact=self.buyer, party_role='SELLER').exists())
        with self.assertRaises(ValidationError):
            prepare_transfer(contract)

    def test_unused_source_cannot_silently_drop_representation(self):
        contract = self.draft()
        source = contract.parties.get(contact=self.buyer, party_role='SELLER')
        target = contract.parties.get(contact=self.buyer, party_role='BUYER')
        link = models.ContractRepresentation.objects.create(principal=source, representative=target, authority='اختیار آزمایشی')
        before = deepcopy(contract.content_history)
        with self.assertRaises(ValidationError), transaction.atomic():
            save_transfer_plan(contract.pk, self.gm, self.plan(contract))
        contract.refresh_from_db()
        self.assertEqual(contract.content_history, before)
        self.assertTrue(models.ContractRepresentation.objects.filter(pk=link.pk).exists())

    def test_signed_legacy_extra_seller_requires_explicit_reopen(self):
        contract = self.draft()
        data = self.plan(contract)
        contract.content_history = [{'action': 'ownership_plan', 'transfers': data['transfers']}]
        contract.status = 'SIGNING'
        contract.save()
        models.ContractSignature.objects.filter(contract_party__contract=contract).update(status='SIGNED')
        with self.assertRaises(ValidationError):
            prepare_transfer(contract)
        with self.assertRaises(ValidationError), transaction.atomic():
            save_transfer_plan(contract.pk, self.gm, data)
        contract = reopen_transfer_plan(contract.pk, self.gm, {'version': contract.version, 'reason': 'اصلاح فروشنده اضافی آزمایشی'})
        contract = save_transfer_plan(contract.pk, self.gm, self.plan(contract))
        self.assertEqual(contract.parties.count(), 2)
        self.assertFalse(contract.parties.filter(signature__status='SIGNED').exists())

    def test_same_national_identity_cannot_transfer_between_duplicate_contacts(self):
        contract = self.draft()
        self.owner.national_code = '0012345678'; self.owner.save(update_fields=['national_code'])
        self.buyer.national_code = '۰۰۱۲۳۴۵۶۷۸'; self.buyer.save(update_fields=['national_code'])
        with self.assertRaises(ValidationError), transaction.atomic():
            save_transfer_plan(contract.pk, self.gm, self.plan(contract))

    def test_adding_nonowner_as_locked_source_is_rejected(self):
        contract = self.draft()
        stranger = models.Contact.objects.create(full_name='غیرمالک آزمایشی', created_by=self.gm)
        self.auth(self.gm)
        response = self.client.post(f'/crm/api/contracts/{contract.pk}/parties/',
            {'version': contract.version, 'contact': stranger.pk, 'party_role': 'SELLER'}, format='json')
        self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(contract.parties.filter(contact=stranger).exists())

    def test_real_buy_and_sell_assignments_are_both_preserved(self):
        contract = self.draft()
        third = models.Contact.objects.create(full_name='خریدار سوم آزمایشی', created_by=self.gm)
        target = models.ContractParty.objects.create(contract=contract, contact=third, party_role='BUYER', identity_snapshot={'full_name': third.full_name})
        models.ContractSignature.objects.create(contract_party=target)
        data = self.plan(contract)
        data['transfers'].append({'from_party': contract.parties.get(contact=self.buyer, party_role='SELLER').pk,
            'to_party': target.pk, 'share_percent': '20'})
        contract = save_transfer_plan(contract.pk, self.gm, data)
        self.assertEqual(contract.parties.count(), 4)
        self.assertEqual(contract.content_history[-1]['removed_parties'], [])
        self.assertEqual({row['contact']: row['share_percent'] for row in prepare_transfer(contract)['after']},
            {self.buyer.pk: '80', third.pk: '20'})

    def test_invalid_plan_never_removes_extra_sellers(self):
        contract = self.draft()
        data = self.plan(contract)
        data['transfers'][0]['share_percent'] = '61'
        with self.assertRaises(ValidationError), transaction.atomic():
            save_transfer_plan(contract.pk, self.gm, data)
        contract.refresh_from_db()
        self.assertEqual(contract.parties.count(), 3)
        self.assertEqual(contract.content_history, [])

    def test_readding_source_requires_fresh_version_and_manager(self):
        contract = self.draft()
        contract = save_transfer_plan(contract.pk, self.gm, self.plan(contract))
        self.auth(self.gm)
        response = self.client.post(f'/crm/api/contracts/{contract.pk}/parties/',
            {'version': contract.version-1, 'contact': self.buyer.pk, 'party_role': 'SELLER'}, format='json')
        self.assertEqual(response.status_code, 409, response.data)
        self.auth(self.agent2)
        response = self.client.post(f'/crm/api/contracts/{contract.pk}/parties/',
            {'version': contract.version, 'contact': self.buyer.pk, 'party_role': 'SELLER'}, format='json')
        self.assertIn(response.status_code, (403, 404))
        self.assertFalse(contract.parties.filter(contact=self.buyer, party_role='SELLER').exists())
