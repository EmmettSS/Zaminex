from decimal import Decimal
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase
from apps.crm.services import commission_policy


class DynamicCommissionAllocationTests(SimpleTestCase):
    def allocate(self, debtors, parties, amount=101):
        return commission_policy.allocate_debtors(debtors, parties, Decimal(amount))

    def test_equal_split_preserves_every_toman_and_shared_contacts_aggregate(self):
        rows = self.allocate([
            {'role': 'a', 'percent': '50', 'split': 'equal'},
            {'role': 'b', 'percent': '50', 'split': 'equal'},
        ], [{'id': 1, 'contact': 10, 'role': 'a'}, {'id': 2, 'contact': 20, 'role': 'a'},
            {'id': 3, 'contact': 10, 'role': 'b'}])
        self.assertEqual(sum(Decimal(row['amount']) for row in rows), 101)
        shared = next(row for row in rows if row['contact'] == 10)
        self.assertEqual(len(shared['sources']), 2)
        self.assertEqual({source['role'] for source in shared['sources']}, {'a', 'b'})
        self.assertGreater(Decimal(next(row['amount'] for row in rows if row['contact'] == 20)), 0)

    def test_explicit_distribution_uses_every_partys_percent(self):
        rows = self.allocate([{'role': 'a', 'percent': '100', 'split': 'explicit'}], [
            {'id': 1, 'contact': 10, 'role': 'a', 'percent': '25'},
            {'id': 2, 'contact': 20, 'role': 'a', 'percent': '75'},
        ], 1000)
        self.assertEqual({r['contact']: r['amount'] for r in rows}, {10: '250', 20: '750'})

    def test_missing_or_invalid_allocation_never_falls_back_to_first_party(self):
        for parties in [[], [{'id': 1, 'contact': 1, 'role': 'a', 'percent': '99'}],
                        [{'id': 1, 'contact': 1, 'role': 'a', 'percent': 'NaN'}]]:
            with self.subTest(parties=parties), self.assertRaises(ValidationError):
                self.allocate([{'role': 'a', 'percent': '100', 'split': 'explicit'}], parties)

    def test_duplicate_assignment_and_nonfinite_amount_rejected(self):
        row = {'id': 1, 'contact': 1, 'role': 'a'}
        with self.assertRaises(ValidationError):
            self.allocate([{'role': 'a', 'percent': '100', 'split': 'equal'}], [row, row])
        with self.assertRaises(ValidationError):
            self.allocate([{'role': 'a', 'percent': '100', 'split': 'equal'}], [row], 'Infinity')


class PerRoleCommissionTests(SimpleTestCase):
    def test_each_role_receives_full_policy_amount_and_equal_members_split(self):
        rows = commission_policy.allocate_debtors([
            {'role': 'seller', 'split': 'equal'}, {'role': 'buyer', 'split': 'equal'}
        ], [{'id': 1, 'contact': 10, 'role': 'seller'},
            {'id': 2, 'contact': 20, 'role': 'buyer'}, {'id': 3, 'contact': 30, 'role': 'buyer'}],
            Decimal(101), mode='per_role')
        self.assertEqual({r['contact']: r['amount'] for r in rows}, {10: '101', 20: '51', 30: '50'})

    def test_full_per_person_and_shared_contact_keep_all_origins(self):
        rows = commission_policy.allocate_debtors([
            {'role': 'seller', 'split': 'full'}, {'role': 'buyer', 'split': 'equal'}
        ], [{'id': 1, 'contact': 10, 'role': 'seller'}, {'id': 2, 'contact': 20, 'role': 'seller'},
            {'id': 3, 'contact': 10, 'role': 'buyer'}], Decimal(100), mode='per_role')
        self.assertEqual({r['contact']: r['amount'] for r in rows}, {10: '200', 20: '100'})
        self.assertEqual(len(rows[0]['sources']), 2)

    def test_per_role_rejects_obsolete_role_percent(self):
        with self.assertRaises(ValidationError):
            commission_policy.allocate_debtors([{'role':'a','percent':'50','split':'equal'}],
                [{'id':1,'contact':1,'role':'a'}], Decimal(100), mode='per_role')


class DynamicCommissionBaseTests(SimpleTestCase):
    def test_base_comes_only_from_explicit_mapping(self):
        from types import SimpleNamespace
        from apps.basics.tests.test_deal_behaviors import sample
        from apps.crm.services.finance_workflow import contract_base_amount
        policy = sample()
        policy['financial_mapping'] = {'commission_base': 'custom_amount'}
        version = SimpleNamespace(behavior_snapshot=policy, terms_schema={'fields': [
            {'key': 'custom_amount', 'type': 'integer', 'unit': 'تومان'}]})
        contract = SimpleNamespace(deal_type_version=version, deal_type_version_id=1,
            terms_snapshot={'custom_amount': '2500'}, sale_price=999999, deposit=None, monthly_rent=None)
        self.assertEqual(contract_base_amount(contract), Decimal('2500'))
        policy['financial_mapping'] = {}
        self.assertIsNone(contract_base_amount(contract))


class FrozenFinanceReadTests(SimpleTestCase):
    def test_frozen_read_is_independent_and_never_uses_current_policy(self):
        from types import SimpleNamespace
        from apps.crm.services import finance_workflow
        event = {'action': 'frozen_finance', 'enabled': True,
                 'policy': {'parameters': {'percent': '4'}}, 'allocations': [{'contact': 2, 'amount': '40'}]}
        contract = SimpleNamespace(content_history=[event])
        frozen = finance_workflow.frozen_contract_finance(contract)
        self.assertEqual(frozen['policy']['parameters']['percent'], '4')
        frozen['policy']['parameters']['percent'] = '99'
        self.assertEqual(event['policy']['parameters']['percent'], '4')


class FlatCommissionTests(SimpleTestCase):
    def test_flat_commission_does_not_require_invented_base_amount(self):
        from types import SimpleNamespace
        from apps.crm.services.finance_workflow import calculate_commission
        policy = SimpleNamespace(status='PUBLISHED', calculation_method='FLAT', parameters={'flat_amount': '2500'})
        self.assertEqual(calculate_commission(policy, None), Decimal('2500'))


from django.test import TestCase


class DynamicCommissionDatabaseTests(TestCase):
    def setUp(self):
        from apps.accounts.models import User
        from apps.basics.models import Attribute, DealBehavior, DealBehaviorRevision, DealPartyRole, DealType, DealTypeVersion
        from apps.basics.tests.test_deal_behaviors import sample
        from apps.crm import models
        from apps.listings.models import PropertyFile
        from apps.properties.models import Property
        self.user = User.objects.create_user(username='dynamic_finance_test', password='test')
        deal_type = DealType.objects.create(name='dynamic_finance_test', display_name='آزمایشی رفتار مالی')
        self.policy = models.CommissionPolicyVersion.objects.create(name='آزمایشی سیاست', deal_type=deal_type,
            version_number=1, calculation_method='PERCENT', parameters={'percent': '10'}, status='PUBLISHED')
        policy = sample()
        for role in policy['roles']:
            definition = DealPartyRole.objects.create(display_name=role['label'])
            role['code'] = definition.code
        self.roles = [r['code'] for r in policy['roles']]
        policy['financial_mapping'] = {'commission_base': 'custom_amount'}
        policy['commission'] = {'enabled': True, 'policy_version': self.policy.pk, 'due_days': 14,
            'debtors': [{'role': self.roles[0], 'percent': '40', 'split': 'equal'},
                        {'role': self.roles[1], 'percent': '60', 'split': 'equal'}]}
        Attribute.objects.create(name='custom_amount', display_name='آزمایشی مبلغ', entity='deal_term', data_type='integer', unit='تومان')
        behavior = DealBehavior.objects.create(display_name='آزمایشی پایه مالی')
        revision = DealBehaviorRevision.objects.create(behavior=behavior, policy=policy, status='PUBLISHED')
        version = DealTypeVersion.objects.create(deal_type=deal_type, behavior_revision=revision,
            status='PUBLISHED', terms_schema={'fields': [{'key': 'custom_amount', 'type': 'integer',
            'label': 'آزمایشی مبلغ', 'unit': 'تومان', 'required': True}]})
        prop = Property.objects.create(title='آزمایشی ملک', internal_code='DYNFIN1', consultant=self.user,
            property_type='APARTMENT', area=100, address='آزمایشی نشانی')
        file = PropertyFile.objects.create(property=prop, title='آزمایشی عرضه', deal_type=deal_type,
            deal_type_version=version, created_by=self.user, status='DRAFT', terms={'custom_amount': '10000'})
        self.contacts = [models.Contact.objects.create(full_name=f'آزمایشی مخاطب {i}') for i in range(2)]
        models.PropertyParty.objects.create(property=prop, contact=self.contacts[0], role='OWNER', share_percent=100, is_primary=True)
        inquiry = models.Inquiry.objects.create(contact=self.contacts[1])
        introduction = models.Introduction.objects.create(inquiry=inquiry, property_file=file)
        deal = models.Deal.objects.create(inquiry=inquiry, introduction=introduction, property_file=file, deal_type_version=version)
        self.contract = models.Contract.objects.create(deal=deal, deal_type_version=version,
            terms_snapshot={'custom_amount': '10000'})
        self.parties = [models.ContractParty.objects.create(contract=self.contract, contact=c, party_role=role)
                        for c, role in zip(self.contacts, self.roles)]

    def test_first_signature_finance_survives_policy_edit_and_creates_both_claims_once(self):
        from apps.crm import models
        from apps.crm.services.finance_workflow import freeze_contract_finance, auto_create_commissions
        frozen = freeze_contract_finance(self.contract, self.user)
        self.assertEqual(frozen['amount'], '1000')
        models.ContractSignature.objects.create(contract_party=self.parties[0], status='SIGNED')
        self.policy.parameters = {'percent': '99'}
        self.policy.save()
        again = freeze_contract_finance(self.contract, self.user)
        self.assertEqual(again['amount'], '1000')
        self.contract.status = 'FINALIZED'
        self.contract.save(update_fields=['status'])
        claims = auto_create_commissions(self.contract, self.user)
        self.assertEqual({c.debtor_contact_id: c.final_amount for c in claims},
                         {self.contacts[0].pk: Decimal(400), self.contacts[1].pk: Decimal(600)})
        self.assertEqual(len(auto_create_commissions(self.contract, self.user)), 2)
        self.assertEqual(self.contract.commissions.count(), 2)

    def test_changed_terms_after_signature_do_not_silently_requote(self):
        from apps.crm import models
        from apps.crm.services.finance_workflow import freeze_contract_finance
        freeze_contract_finance(self.contract, self.user)
        models.ContractSignature.objects.create(contract_party=self.parties[0], status='SIGNED')
        self.contract.terms_snapshot = {'custom_amount': '20000'}
        with self.assertRaises(ValidationError):
            freeze_contract_finance(self.contract, self.user)
        self.assertFalse(self.contract.commissions.exists())


    def test_zero_rounded_debt_is_rejected_in_manual_claim_api(self):
        from django.contrib.auth.models import Group
        from apps.crm.services.finance_workflow import freeze_contract_finance, create_commission
        self.user.groups.add(Group.objects.get_or_create(name='GENERAL_MANAGER')[0])
        self.policy.calculation_method = 'FLAT'
        self.policy.parameters = {'flat_amount': '1'}
        self.policy.save()
        frozen = freeze_contract_finance(self.contract, self.user)
        self.assertEqual(frozen['allocations'][0]['amount'], '0')
        self.contract.status = 'FINALIZED'
        self.contract.save(update_fields=['status'])
        with self.assertRaises(ValidationError):
            create_commission(self.contract, self.contacts[0], self.user, {})


class LiveCommissionDatabaseTests(DynamicCommissionDatabaseTests):
    def live(self, **patch):
        base = self.contract.deal_type_version.behavior_revision.behavior
        base.commission_config = {'enabled': True, 'allocation_mode': 'per_role',
            'policy_version': self.policy.pk, 'due_days': 7,
            'debtors': [{'role': role, 'split': 'equal'} for role in self.roles[:2]], **patch}
        base.save()
        return base

    def test_live_config_after_attachment_keeps_snapshot_and_freezes_each_role(self):
        from copy import deepcopy
        from apps.crm.services.finance_workflow import freeze_contract_finance, auto_create_commissions
        from apps.crm import models
        before = deepcopy(self.contract.deal_type_version.behavior_snapshot)
        base = self.live()
        frozen = freeze_contract_finance(self.contract, self.user)
        self.assertEqual([r['amount'] for r in frozen['allocations']], ['1000', '1000'])
        models.ContractSignature.objects.create(contract_party=self.parties[0], status='SIGNED')
        base.commission_config = {'enabled':False, 'debtors':[]}
        base.save()
        self.assertEqual(freeze_contract_finance(self.contract, self.user), frozen)
        self.assertEqual(len(auto_create_commissions(self.contract, self.user)), 2)
        self.contract.deal_type_version.refresh_from_db()
        self.assertEqual(self.contract.deal_type_version.behavior_snapshot, before)

    def test_preexisting_signature_without_financial_event_uses_old_snapshot(self):
        from apps.crm.services.finance_workflow import freeze_contract_finance
        from apps.crm import models
        models.ContractSignature.objects.create(contract_party=self.parties[0],status='SIGNED')
        self.live()
        frozen = freeze_contract_finance(self.contract,self.user)
        self.assertEqual([row['amount'] for row in frozen['allocations']],['400','600'])

    def test_disabled_live_config_stays_disabled_after_signature(self):
        from apps.crm.services.finance_workflow import freeze_contract_finance, auto_create_commissions
        from apps.crm import models
        self.live(enabled=False)
        frozen = freeze_contract_finance(self.contract, self.user)
        self.assertFalse(frozen['enabled'])
        models.ContractSignature.objects.create(contract_party=self.parties[0], status='SIGNED')
        self.live()
        self.assertEqual(auto_create_commissions(self.contract, self.user), [])

    def test_invalid_or_other_type_config_rejected(self):
        from apps.crm import models
        from apps.basics.models import DealType
        kind = DealType.objects.create(display_name='آزمایشی نوع دیگر')
        other = models.CommissionPolicyVersion.objects.create(name='آزمایشی سیاست دیگر',deal_type=kind,
            version_number=1,calculation_method='PERCENT',parameters={'percent':'1'},status='PUBLISHED')
        for patch in [{'debtors':[{'role':'missing','split':'equal'}]}, {'policy_version':other.pk},
                      {'debtors':[{'role':self.roles[0],'split':'equal','percent':'100'}]}]:
            with self.subTest(patch=patch), self.assertRaises(ValidationError):
                self.live(**patch)

    def test_bulk_live_write_cannot_bypass_validation(self):
        from apps.basics.models import DealBehavior
        with self.assertRaises(ValidationError):
            DealBehavior.objects.all().update(commission_config={'enabled':False})
