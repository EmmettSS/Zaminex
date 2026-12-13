from .test_inquiry_workflow import meeting_payload
from copy import deepcopy
from decimal import Decimal
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase, TestCase
from apps.basics.tests.test_deal_behaviors import sample
from apps.crm.services.ownership_transfer import calculate_transfer


class DynamicOwnershipTests(SimpleTestCase):
    def setUp(self):
        self.policy = {'enabled': True, 'from_roles': ['giver', 'partner'], 'to_roles': ['receiver'], 'require_positive': True}
        self.owners = [{'contact': 1, 'share_percent': '60'}, {'contact': 2, 'share_percent': '40'}]
        self.parties = [{'id': 10, 'contact': 1, 'role': 'giver'}, {'id': 11, 'contact': 1, 'role': 'partner'}, {'id': 12, 'contact': 2, 'role': 'receiver'}]

    def test_shared_source_contact_cannot_double_its_balance(self):
        with self.assertRaises(ValidationError):
            calculate_transfer(self.owners, self.parties, [{'from_party': 10, 'to_party': 12, 'share_percent': '40'}, {'from_party': 11, 'to_party': 12, 'share_percent': '30'}], self.policy)

    def test_partner_buys_share_and_total_stays_one_hundred(self):
        result = calculate_transfer(self.owners, self.parties, [{'from_party': 10, 'to_party': 12, 'share_percent': '20'}], self.policy)
        self.assertEqual(result['after'], [{'contact': 1, 'share_percent': '40'}, {'contact': 2, 'share_percent': '60'}])
        self.assertEqual(sum(Decimal(r['share_percent']) for r in result['after']), 100)

    def test_contact_identifier_cannot_impersonate_assignment(self):
        with self.assertRaises(ValidationError):
            calculate_transfer(self.owners, self.parties, [{'from_party': 1, 'to_party': 2, 'share_percent': '20'}], self.policy)


class DynamicSignatureTests(TestCase):
    def setUp(self):
        from apps.crm.tests.test_dynamic_commission import DynamicCommissionDatabaseTests
        DynamicCommissionDatabaseTests.setUp(self)
        from apps.crm import models
        self.models = models
        # Use an additional no-signature witness role and one representative for both principals.
        snapshot = deepcopy(self.contract.deal_type_version.behavior_snapshot)
        snapshot['commission'] = {'enabled': False, 'debtors': []}
        witness = snapshot['roles'][2]['code']
        snapshot['roles'][2]['signature'] = False
        self.contract.deal_type_version.behavior_snapshot = snapshot
        self.contract.deal_type_version_id = self.contract.deal_type_version.pk
        contact = models.Contact.objects.create(full_name='آزمایشی نماینده مشترک')
        self.rep = models.ContractParty.objects.create(contract=self.contract, contact=contact, party_role=witness)

    def test_no_signature_witness_does_not_block(self):
        from apps.crm.services.deal_policy import signatures_complete
        for party in self.parties:
            self.models.ContractSignature.objects.create(contract_party=party, status='SIGNED')
        self.assertTrue(signatures_complete(self.contract))

    def test_one_representative_satisfies_multiple_independent_principals(self):
        from apps.crm.services.deal_policy import signatures_complete
        for principal in self.parties:
            self.models.ContractRepresentation.objects.create(principal=principal, representative=self.rep, authority='آزمایشی اختیار معتبر', signature_policy='representative')
        self.assertFalse(signatures_complete(self.contract))
        self.models.ContractSignature.objects.create(contract_party=self.rep, status='SIGNED')
        self.assertTrue(signatures_complete(self.contract))
        link = self.models.ContractRepresentation.objects.get(principal=self.parties[1])
        link.signature_policy = 'both'
        link.save()
        self.assertFalse(signatures_complete(self.contract))
        self.models.ContractSignature.objects.create(contract_party=self.parties[1], status='SIGNED')
        self.assertTrue(signatures_complete(self.contract))

class DynamicFinalizationTests(TestCase):
    def setUp(self):
        from apps.crm.tests.test_dynamic_commission import DynamicCommissionDatabaseTests
        DynamicCommissionDatabaseTests.setUp(self)
        from django.contrib.auth.models import Group
        from apps.accounts.permissions import GROUP_GENERAL_MANAGER
        from apps.crm import models
        from apps.listings.models import PropertyFile
        self.user.groups.add(Group.objects.get_or_create(name=GROUP_GENERAL_MANAGER)[0])
        prop = self.contract.deal.property_file.property
        prop.review_status = 'APPROVED'
        prop.save(update_fields=['review_status'])
        PropertyFile.objects.filter(pk=self.contract.deal.property_file_id).update(status='ACTIVE')
        self.contract.deal.stage = 'CONTRACT'
        self.contract.deal.save(update_fields=['stage'])
        for party in self.parties:
            models.ContractSignature.objects.create(contract_party=party, status='SIGNED')
        from apps.crm.services.finance_workflow import freeze_contract_finance
        # No signatures existed at the finance boundary in the actual flow.
        models.ContractSignature.objects.filter(contract_party__contract=self.contract).update(status='PENDING')
        freeze_contract_finance(self.contract, self.user)
        models.ContractSignature.objects.filter(contract_party__contract=self.contract).update(status='SIGNED')

    def test_arbitrary_base_finalizes_keep_supply_and_creates_distributed_debt(self):
        from apps.crm.services.inquiry_workflow import finalize_contract
        from apps.crm import models
        contract, changed = finalize_contract(self.contract.pk, self.user, {'version': self.contract.version})
        self.assertTrue(changed)
        self.assertEqual(contract.status, 'FINALIZED')
        self.assertEqual(contract.commissions.count(), 2)
        self.assertEqual(sum(contract.commissions.values_list('final_amount', flat=True)), Decimal(1000))
        file = contract.deal.property_file
        file.refresh_from_db()
        self.assertEqual(file.status, 'ACTIVE')
        contract.deal.inquiry.refresh_from_db()
        self.assertNotEqual(contract.deal.inquiry.status, models.CaseStatus.COMPLETED)

    def test_failed_finance_rolls_back_finalization_and_supply(self):
        from unittest.mock import patch
        from apps.crm.services.inquiry_workflow import finalize_contract
        from apps.crm import models
        with patch('apps.crm.services.finance_workflow.auto_create_commissions', side_effect=ValidationError('آزمایشی شکست مالی')):
            with self.assertRaises(ValidationError):
                finalize_contract(self.contract.pk, self.user, {'version': self.contract.version})
        self.contract.refresh_from_db()
        self.assertEqual(self.contract.status, 'DRAFT')
        self.assertFalse(self.contract.commissions.exists())
        self.assertEqual(models.Deal.objects.get(pk=self.contract.deal_id).stage, 'CONTRACT')

class DynamicSigningBoundaryTests(TestCase):
    setUp = DynamicFinalizationTests.setUp
    def test_inactive_parallel_deal_cannot_gain_signature(self):
        from apps.crm.services.inquiry_workflow import sign_contract
        from apps.crm import models
        models.ContractSignature.objects.filter(contract_party__contract=self.contract).update(status='PENDING')
        self.contract.deal.stage = 'LOST'
        self.contract.deal.save(update_fields=['stage'])
        with self.assertRaises(ValidationError):
            sign_contract(self.contract.pk, self.user, {'contract_party': self.parties[0].pk, 'version': self.contract.version})
        self.assertFalse(self.contract.parties.filter(signature__status='SIGNED').exists())

    def test_locked_owner_role_rejects_nonowner_even_without_transfer(self):
        from apps.crm.services.deal_policy import validate_parties
        self.parties[0].contact = self.contacts[1]
        self.parties[0].save(update_fields=['contact'])
        with self.assertRaises(ValidationError):
            validate_parties(self.contract, 'signature')


class DynamicNegotiationLifecycleTests(TestCase):
    def setUp(self):
        from apps.crm.tests.test_dynamic_deal_workflow import DynamicFinalizationTests
        DynamicFinalizationTests.setUp(self)
        from apps.crm import models
        self.file = self.contract.deal.property_file
        self.version = self.contract.deal_type_version
        self.contract.deal.stage = 'LOST'
        self.contract.deal.save(update_fields=['stage'])
        self.contract.status = 'CANCELLED'
        self.contract.save(update_fields=['status'])
        from django.utils import timezone
        self.inquiry = models.Inquiry.objects.create(
            contact=self.contacts[1], created_by=self.user, assigned_to=self.user,
            lead_status=models.LeadStatus.ACCEPTED,
            acceptance_status=models.AcceptanceStatus.ACCEPTED,
            needs_confirmed_at=timezone.now(),
        )
        self.introduction = models.Introduction.objects.create(inquiry=self.inquiry, property_file=self.file)

    def test_new_role_sources_survive_retirement_through_negotiation_contract_and_signature(self):
        from django.db import transaction
        from apps.basics.models import DealPartyRole
        from apps.crm.services.inquiry_workflow import create_deal, create_contract, sign_contract, finalize_contract, save_contract_terms
        # The started supply cycle owns its snapshot, even after a role retires.
        DealPartyRole.objects.filter(code=self.roles[0]).update(is_active=False)
        with transaction.atomic():
            deal, changed = create_deal(self.user, {'introduction': self.introduction.pk, **meeting_payload()})
            self.assertTrue(changed)
            self.assertEqual(dict(deal.participants.values_list('participant_role', 'contact_id')),
                             {self.roles[0]: self.contacts[0].pk, self.roles[1]: self.contacts[1].pk})
            deal.stage = 'AGREED'
            deal.save(update_fields=['stage'])
            contract, changed = create_contract(deal.pk, self.user, {})
            self.assertTrue(changed)
            self.assertEqual(contract.deal_type_version_id, self.version.pk)
            self.assertEqual(set(contract.parties.values_list('party_role', flat=True)), set(self.roles[:2]))
            contract = save_contract_terms(contract.pk, self.user,
                {'version': contract.version, 'terms': {'custom_amount': '10000'}})
            for party in contract.parties.all():
                sign_contract(contract.pk, self.user, {'contract_party': party.pk, 'version': contract.version})
                contract.refresh_from_db()
            contract, changed = finalize_contract(contract.pk, self.user, {'version': contract.version})
        self.assertTrue(changed)
        self.assertEqual(contract.status, 'FINALIZED')
        self.assertEqual(contract.commissions.count(), 2)
        self.file.refresh_from_db()
        self.assertEqual(self.file.status, 'ACTIVE')


class LiveConflictFinalizationTests(DynamicFinalizationTests):
    def check_current_groups(self, groups, expected):
        from apps.basics.models import DealBehaviorRevision, DealTypeVersion
        from apps.crm import models
        from apps.listings.models import PropertyFile
        from apps.crm.services.inquiry_workflow import finalize_contract
        old = self.contract.deal_type_version
        policy = deepcopy(old.behavior_snapshot)
        policy['parallel'] = 'incompatible'
        policy['conflict_groups'] = ['آزمایشی دستهٔ قدیمی']
        policy['commission'] = {'enabled': False, 'debtors': []}
        revision = DealBehaviorRevision.objects.create(behavior=old.behavior_revision.behavior, policy=policy, status='PUBLISHED')
        version = DealTypeVersion.objects.create(deal_type=old.deal_type, behavior_revision=revision, terms_schema=deepcopy(old.terms_schema), status='PUBLISHED')
        self.contract.deal_type_version = version
        self.contract.save(update_fields=['deal_type_version'])
        PropertyFile.objects.filter(pk=self.contract.deal.property_file_id).update(deal_type_version=version)
        models.Deal.objects.filter(pk=self.contract.deal_id).update(deal_type_version=version)
        other_inquiry = models.Inquiry.objects.create(contact=self.contacts[1])
        introduction = models.Introduction.objects.create(inquiry=other_inquiry, property_file=self.contract.deal.property_file)
        sibling = models.Deal.objects.create(inquiry=other_inquiry, introduction=introduction, property_file=self.contract.deal.property_file, deal_type_version=version, stage='NEGOTIATION')
        base = revision.behavior
        base.conflict_groups = groups
        base.save()
        sibling.refresh_from_db()
        self.assertEqual(sibling.stage, 'NEGOTIATION')
        version.refresh_from_db()
        self.assertEqual(version.behavior_snapshot['conflict_groups'], ['آزمایشی دستهٔ قدیمی'])
        finalize_contract(self.contract.pk, self.user, {'version': self.contract.version})
        sibling.refresh_from_db()
        self.assertEqual(sibling.stage, expected)

    def test_new_live_group_closes_existing_negotiation(self):
        self.check_current_groups(['آزمایشی تعارض زنده'], 'LOST')

    def test_empty_live_groups_override_legacy_snapshot_and_keep_negotiation(self):
        self.check_current_groups([], 'NEGOTIATION')
