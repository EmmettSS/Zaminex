from django.core.exceptions import ValidationError
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from apps.crm.tests.test_dynamic_commission import DynamicCommissionDatabaseTests


class DynamicSupplyPeriodTests(TestCase):
    setUp = DynamicCommissionDatabaseTests.setUp

    def test_explicit_period_end_without_transfer_blocks_old_file_but_allows_fresh_file(self):
        from apps.listings.models import PropertyFile
        from apps.listings.supply import complete_property_supply, assert_current_supply, completed_sales
        file = self.contract.deal.property_file
        self.contract.status = 'FINALIZED'
        self.contract.finalized_at = timezone.now()
        self.contract.save(update_fields=['status', 'finalized_at'])
        complete_property_supply(file.property_id, self.contract.finalized_at, contract=self.contract)
        self.assertFalse(completed_sales().filter(pk=self.contract.pk).exists())
        file.refresh_from_db()
        self.assertEqual(file.status, 'ARCHIVED')
        with self.assertRaises(ValidationError):
            assert_current_supply(file)
        fresh = PropertyFile.objects.create(property=file.property, title='آزمایشی عرضه تازه',
            deal_type=file.deal_type, deal_type_version=file.deal_type_version,
            terms=file.terms, created_by=self.user, status='DRAFT')
        assert_current_supply(fresh)

    def test_keep_supply_policy_does_not_leave_finalized_deal_holding_all_files(self):
        from apps.listings.supply import supply_hold_reason
        self.contract.deal.stage = 'FINALIZED'
        self.contract.deal.save(update_fields=['stage'])
        self.contract.status = 'FINALIZED'
        self.contract.finalized_at = timezone.now()
        self.contract.save(update_fields=['status', 'finalized_at'])
        self.assertEqual(supply_hold_reason(self.contract.deal.property_file), '')

    def test_price_presentation_reads_the_listing_field_snapshot(self):
        from apps.listings.serializers import PublicPropertyFileSerializer
        data = PublicPropertyFileSerializer(self.contract.deal.property_file).data
        self.assertEqual(data.get('financialValues'), [{'key': 'custom_amount', 'label': 'آزمایشی مبلغ', 'value': '10000', 'unit': 'تومان'}])

    def test_retired_role_blocks_new_supply_but_existing_cycle_keeps_snapshot(self):
        from apps.basics.models import DealPartyRole
        from apps.listings.terms_policy import validate_legacy_schema_write
        version = self.contract.deal_type_version
        DealPartyRole.objects.filter(code=self.roles[0]).update(is_active=False)
        with self.assertRaises(ValidationError):
            validate_legacy_schema_write(version)
        validate_legacy_schema_write(version, previous=self.contract.deal.property_file)
        from apps.basics.deal_behaviors import policy_for_version
        self.assertEqual(policy_for_version(version)['roles'][0]['code'], self.roles[0])


class DynamicBudgetMappingTests(SimpleTestCase):
    def check(self, mapping, *, total=100, deposit=10, minimum=None, maximum=None, maximum_deposit=None):
        from types import SimpleNamespace
        from apps.basics.tests.test_deal_behaviors import sample
        from apps.crm.services.inquiry_workflow import _budget_result
        policy = sample()
        policy['financial_mapping'] = mapping
        file = SimpleNamespace(deal_type_version=SimpleNamespace(behavior_snapshot=policy, status='DRAFT'), sale_price=total, deposit=deposit, monthly_rent=None)
        pref = SimpleNamespace(min_amount=minimum, max_amount=maximum, max_deposit=maximum_deposit, max_monthly_rent=None)
        return _budget_result(pref, file)[0]

    def test_total_and_deposit_constraints_apply_independently(self):
        self.assertFalse(self.check({'sale_price':'custom_total','deposit':'custom_security'}, total=300, maximum=200, maximum_deposit=50))
        self.assertFalse(self.check({'sale_price':'custom_total','deposit':'custom_security'}, deposit=70, maximum=200, maximum_deposit=50))
        self.assertTrue(self.check({'sale_price':'custom_total','deposit':'custom_security'}, minimum=80, maximum=200, maximum_deposit=50))

    def test_minimum_only_and_field_free_versions(self):
        self.assertFalse(self.check({'sale_price':'custom_total'}, minimum=200))
        self.assertTrue(self.check({}, total=None, maximum=200))


class DynamicSearchRangeTests(TestCase):
    setUp = DynamicCommissionDatabaseTests.setUp

    def test_custom_field_flows_from_supply_terms_to_type_scoped_amount_range(self):
        from copy import deepcopy
        from django.contrib.auth.models import Group
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.basics.models import Attribute, DealBehaviorRevision, DealType, DealTypeVersion
        from apps.listings.models import PropertyFile
        from apps.listings.views import PropertyFileViewSet
        self.user.groups.add(Group.objects.get_or_create(name='GENERAL_MANAGER')[0])
        Attribute.objects.create(name='custom_total', display_name='آزمایشی ثمن سفارشی', entity='deal_term', data_type='integer', unit='تومان')
        policy = deepcopy(self.contract.deal_type_version.behavior_snapshot)
        policy['commission'] = {'enabled':False,'debtors':[]}
        policy['financial_mapping'] = {'sale_price':'custom_total'}
        kind = DealType.objects.create(name='misleading_rent_name', display_name='اجاره با نام دلخواه آزمایشی')
        revision = DealBehaviorRevision.objects.create(behavior=self.contract.deal_type_version.behavior_revision.behavior, policy=policy, status='PUBLISHED')
        version = DealTypeVersion.objects.create(deal_type=kind, behavior_revision=revision, status='PUBLISHED', terms_schema={'fields':[{'key':'custom_total','label':'ثمن سفارشی','type':'integer','unit':'تومان','required':True}]})
        file = PropertyFile.objects.create(property=self.contract.deal.property_file.property, deal_type=kind, deal_type_version=version, terms={'custom_total':'2500'}, title='آزمایشی عرضه سفارشی', created_by=self.user)
        file.refresh_from_db()
        self.assertEqual(str(file.sale_price), '2500')
        self.assertIsNone(file.deposit)
        factory = APIRequestFactory()
        def search(params):
            request = factory.get('/', {'dealType':kind.pk, **params})
            force_authenticate(request,self.user)
            return PropertyFileViewSet.as_view({'get':'list'})(request)
        response = search({'saleMin':'2000','saleMax':'3000'})
        self.assertEqual(response.status_code,200)
        self.assertEqual([row['id'] for row in response.data['results']],[file.pk])
        self.assertEqual(search({'saleMin':'2600'}).data['count'],0)
        self.assertEqual(search({'depositMax':'3000'}).data['count'],0)

    def test_private_search_does_not_use_deposit_as_total_and_validates_reversed_range(self):
        from django.contrib.auth.models import Group
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.listings.models import PropertyFile
        from apps.listings.views import PropertyFileViewSet
        self.user.groups.add(Group.objects.get_or_create(name='GENERAL_MANAGER')[0])
        PropertyFile.objects.filter(pk=self.contract.deal.property_file_id).update(sale_price=1000, deposit=10)
        factory = APIRequestFactory()
        def request(params):
            req = factory.get('/', params)
            force_authenticate(req, self.user)
            return PropertyFileViewSet.as_view({'get': 'list'})(req)
        response = request({'saleMax': '100'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], 0)
        invalid = request({'saleMin': '200', 'saleMax': '100'})
        self.assertEqual(invalid.status_code, 400)


class DynamicFinalizationSupplyEffectsTests(TestCase):
    def setUp(self):
        from apps.crm.tests.test_dynamic_deal_workflow import DynamicFinalizationTests
        DynamicFinalizationTests.setUp(self)

    def verify_effect(self, effect, expected):
        from copy import deepcopy
        from apps.basics.models import DealBehaviorRevision, DealType, DealTypeVersion
        from apps.crm.models import ContractSignature
        from apps.listings.models import PropertyFile
        from apps.crm.services.inquiry_workflow import finalize_contract
        from apps.crm.services.finance_workflow import freeze_contract_finance
        old = self.contract.deal_type_version
        policy = deepcopy(old.behavior_snapshot)
        policy['supply'] = effect
        policy['commission'] = {'enabled':False,'debtors':[]}
        revision = DealBehaviorRevision.objects.create(behavior=old.behavior_revision.behavior, policy=policy, status='PUBLISHED')
        version = DealTypeVersion.objects.create(deal_type=old.deal_type, behavior_revision=revision, terms_schema=deepcopy(old.terms_schema), status='PUBLISHED')
        self.contract.deal_type_version = version
        self.contract.content_history = []
        self.contract.save(update_fields=['deal_type_version', 'content_history'])
        file = self.contract.deal.property_file
        PropertyFile.objects.filter(pk=file.pk).update(deal_type_version=version)
        other_type = DealType.objects.create(name='parallel_effect_test', display_name='آزمایشی نوع موازی')
        other_version = DealTypeVersion.objects.create(deal_type=other_type, behavior_revision=revision, terms_schema=deepcopy(old.terms_schema), status='PUBLISHED')
        other = PropertyFile.objects.create(property=file.property, title='آزمایشی عرضه موازی', deal_type=other_type,
            deal_type_version=other_version, terms=deepcopy(file.terms), created_by=self.user, status='DRAFT')
        PropertyFile.objects.filter(pk=other.pk).update(status='ACTIVE')
        ContractSignature.objects.filter(contract_party__contract=self.contract).update(status='PENDING')
        freeze_contract_finance(self.contract, self.user)
        ContractSignature.objects.filter(contract_party__contract=self.contract).update(status='SIGNED')
        finalize_contract(self.contract.pk, self.user, {'version':self.contract.version})
        file.refresh_from_db(); other.refresh_from_db()
        self.assertEqual((file.status,other.status),expected)

    def test_keep(self):
        self.verify_effect('keep', ('ACTIVE','ACTIVE'))

    def test_stop_linked(self):
        self.verify_effect('stop_linked', ('PAUSED','ACTIVE'))

    def test_stop_all(self):
        self.verify_effect('stop_all', ('PAUSED','PAUSED'))

    def test_end_period(self):
        self.verify_effect('end_period', ('ARCHIVED','ARCHIVED'))
