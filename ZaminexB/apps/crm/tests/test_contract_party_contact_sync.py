from apps.crm import models
from . import test_contract_templates


class ContractPartyContactSyncTests(test_contract_templates.ContractTemplateTests):
    def change_buyer(self, contract, identity):
        self.auth(self.gm)
        buyer = contract.parties.get(party_role='BUYER')
        response = self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/', {
            'version': contract.version, 'party_details': [{'id': buyer.pk, 'identity': identity}],
        }, format='json')
        return response, buyer

    def test_changing_contract_person_creates_independent_contact_and_keeps_negotiation(self):
        contract = self.make_contract()
        old_buyer = contract.parties.get(party_role='BUYER').contact_id
        response, buyer = self.change_buyer(contract, {'full_name': 'خریدار جدید آزمایشی', 'national_code': '1234567890', 'phone': '09123333333'})
        self.assertEqual(response.status_code, 200, response.content)
        buyer.refresh_from_db()
        self.assertNotEqual(buyer.contact_id, old_buyer)
        self.assertEqual(buyer.contact.full_name, 'خریدار جدید آزمایشی')
        self.assertEqual(buyer.contact.national_code, '1234567890')
        self.assertEqual(contract.deal.inquiry.contact_id, old_buyer)
        self.assertTrue(contract.deal.participants.filter(contact_id=old_buyer, participant_role='BUYER').exists())
        self.assertEqual(models.Contact.objects.get(pk=old_buyer).full_name, 'متقاضی آزمون')

    def test_existing_person_is_reused_by_national_code_and_same_code_name_correction_keeps_id(self):
        contract = self.make_contract()
        existing = models.Contact.objects.create(full_name='شخص موجود آزمایشی', national_code='1234567890', created_by=self.gm)
        response, buyer = self.change_buyer(contract, {'full_name':'شخص موجود آزمایشی', 'national_code':'۱۲۳۴۵۶۷۸۹۰'})
        self.assertEqual(response.status_code, 200, response.content)
        buyer.refresh_from_db()
        self.assertEqual(buyer.contact_id, existing.pk)
        contract.refresh_from_db()
        response, buyer = self.change_buyer(contract, {'full_name':'نام اصلاح‌شده قراردادی', 'national_code':'1234567890'})
        self.assertEqual(response.status_code, 200, response.content)
        buyer.refresh_from_db()
        self.assertEqual(buyer.contact_id, existing.pk)
        self.auth(self.gm)
        detail = self.client.get(f'/crm/api/finance/contracts/{contract.pk}/')
        self.assertIn('نام اصلاح‌شده قراردادی', next(row['label'] for row in detail.data['debtor_options'] if row['contact']==existing.pk))

    def test_owner_buyer_draft_cannot_save_a_self_transfer_or_remove_other_buyer(self):
        contract = self.make_contract()
        seller = contract.parties.get(party_role='SELLER')
        old_buyer = contract.parties.get(party_role='BUYER')
        self.auth(self.gm)
        result = self.client.post(f'/crm/api/contracts/{contract.pk}/parties/', {
            'party_role':'BUYER', 'contact':seller.contact_id,
        }, format='json')
        self.assertEqual(result.status_code, 201, result.content)
        contract.refresh_from_db()
        before_version = contract.version
        before_history = list(contract.content_history)
        from decimal import Decimal
        models.PropertyParty.objects.filter(property=contract.deal.property_file.property, contact=seller.contact, role='OWNER', ended_at__isnull=True).update(share_percent=Decimal('100'))
        rejected = self.client.post(f'/crm/api/contracts/{contract.pk}/ownership-plan/', {
            'version': contract.version,
            'transfers': [{'from_party': seller.pk, 'to_party': result.data['id'], 'share_percent': '100'}],
        }, format='json')
        self.assertEqual(rejected.status_code, 400, rejected.content)
        contract.refresh_from_db()
        self.assertEqual(contract.version, before_version)
        self.assertEqual(contract.content_history, before_history)
        self.assertTrue(contract.parties.filter(pk=old_buyer.pk).exists())

    def test_automatic_commission_uses_contract_buyer_not_negotiation_buyer(self):
        from apps.crm.services.inquiry_workflow import _create_commission
        self.enable_automatic_commission_fixture()
        contract = self.make_contract()
        self.auth(self.gm)
        saved = self.client.post(f'/crm/api/contracts/{contract.pk}/save_terms/', {'terms': {'sale_price': 900000}, 'version': contract.version}, format='json')
        self.assertEqual(saved.status_code, 200, saved.content)
        contract.refresh_from_db()
        response, buyer = self.change_buyer(contract, {'full_name':'خریدار مستقل آزمایشی', 'national_code':'1234567890'})
        self.assertEqual(response.status_code, 200, response.content)
        buyer.refresh_from_db()
        models.Contract.objects.filter(pk=contract.pk).update(status='FINALIZED')
        contract.refresh_from_db()
        claims = _create_commission(contract, contract.deal, self.gm)
        self.assertEqual(len(claims), 1)
        claim = claims[0]
        self.assertEqual(claim.debtor_contact_id, buyer.contact_id)
        self.assertNotEqual(claim.debtor_contact_id, contract.deal.inquiry.contact_id)
        self.assertEqual(claim.final_amount, 18000)
        replayed = _create_commission(contract, contract.deal, self.gm)
        self.assertEqual([row.pk for row in replayed], [claim.pk])
        self.assertEqual(models.Commission.objects.filter(contract=contract).count(), 1)

    def test_legacy_reference_repair_keeps_signed_snapshot_and_signatures(self):
        import json
        from django.db import transaction
        from apps.crm.services.contract_party_contacts import sync_party_contact
        from apps.crm.services.contract_details import schema_for
        contract = self.make_contract()
        buyer = contract.parties.get(party_role='BUYER')
        seller = contract.parties.get(party_role='SELLER')
        buyer.contact = seller.contact
        buyer.identity_snapshot = {**buyer.identity_snapshot, 'full_name':'شخص مستقل در سند امضاشده', 'national_code':'1234567890'}
        buyer.save()
        models.ContractSignature.objects.filter(contract_party=buyer).update(status='SIGNED')
        models.Contract.objects.filter(pk=contract.pk).update(status='FINALIZED')
        before_identity = json.dumps(buyer.identity_snapshot, sort_keys=True)
        before_signatures = list(models.ContractSignature.objects.filter(contract_party=buyer).values())
        with transaction.atomic():
            changed = sync_party_contact(buyer, buyer.identity_snapshot, self.gm, fixed_roles=schema_for(contract)['fixed_roles'])
        self.assertTrue(changed)
        buyer.refresh_from_db()
        self.assertNotEqual(buyer.contact_id, seller.contact_id)
        self.assertEqual(json.dumps(buyer.identity_snapshot, sort_keys=True), before_identity)
        self.assertEqual(list(models.ContractSignature.objects.filter(contract_party=buyer).values()), before_signatures)
        self.assertFalse(sync_party_contact(buyer, buyer.identity_snapshot, self.gm, fixed_roles=schema_for(contract)['fixed_roles']))

    def test_inconsistent_sides_cannot_be_signed_or_billed(self):
        contract = self.make_contract()
        buyer = contract.parties.get(party_role='BUYER')
        seller = contract.parties.get(party_role='SELLER')
        models.ContractParty.objects.filter(pk=buyer.pk).update(contact=seller.contact)
        self.auth(self.gm)
        result = self.client.post(f'/crm/api/contracts/{contract.pk}/sign/', {'contract_party':buyer.pk}, format='json')
        self.assertEqual(result.status_code, 400, result.content)
        models.Contract.objects.filter(pk=contract.pk).update(status='FINALIZED')
        models.CommissionPolicyVersion.objects.create(name='سیاست آزمایشی', deal_type=self.deal_type, version_number=1, calculation_method='PERCENT', parameters={'percent':'1'}, status='PUBLISHED')
        result = self.client.post('/crm/api/commissions/create_from_contract/', {'contract':contract.pk,'debtor_contact':seller.contact_id}, format='json')
        self.assertEqual(result.status_code, 400, result.content)
        self.assertFalse(models.Commission.objects.filter(contract=contract).exists())
