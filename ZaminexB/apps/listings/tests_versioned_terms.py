from apps.common.test_deal_schemas import behavior_policy_for_test
"""Own-version supply validation, independent of mutable central definitions."""
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase, TestCase
from apps.basics.models import DealTypeVersion
from apps.listings.models import PropertyFile
from apps.listings.serializers import PropertyFileSerializer


class SupplyTermsValidationTests(SimpleTestCase):
    def listing(self, terms, status='ACTIVE'):
        version = DealTypeVersion(id=42, deal_type_id=9, status='PUBLISHED', behavior_snapshot=behavior_policy_for_test('SALE'), terms_schema={
            'financial_mapping': {'sale_price': 'sale_price'}, 'central_fields': True, 'fields': [
                {'key':'sale_price','label':'ثمن','type':'integer','unit':'تومان','required':True,'usage':'both'},
                {'key':'handover','label':'تحویل نهایی','type':'date','unit':'','required':True,'usage':'final'},
                {'key':'installment_allowed','label':'اقساط','type':'boolean','unit':'','required':False,'usage':'listing'},
            ]})
        return PropertyFile(deal_type_id=9, deal_type_version=version, terms=terms, status=status)

    def test_supply_does_not_require_final_only_fields(self):
        self.listing({'sale_price':100,'installment_allowed':False}).validate_terms()

    def test_active_empty_terms_does_not_bypass_required_fields(self):
        with self.assertRaises(ValidationError):
            self.listing({}).validate_terms()

    def test_draft_allows_missing_values_but_not_unknown_or_invalid_values(self):
        self.listing({}, 'DRAFT').validate_terms()
        self.listing({'installment_allowed':False}, 'DRAFT').validate_terms()
        for terms in ({'unknown':1}, {'installment_allowed':'yes'}, {'sale_price':'oops'}, {'handover':'2026-11-12'}):
            with self.subTest(terms=terms), self.assertRaises(ValidationError):
                self.listing(terms, 'DRAFT').validate_terms()

    def test_response_uses_own_snapshot_and_only_supply_fields(self):
        schema = PropertyFileSerializer().get_termsSchema(self.listing({'sale_price':100}))
        self.assertEqual([field['key'] for field in schema['fields']], ['sale_price','installment_allowed'])

    def test_all_current_families_validate_their_own_supply_fields(self):
        examples = {
            'SALE': ('sale_price', 'integer', 1200),
            'RENT': ('monthly_rent', 'integer', 20),
            'PRE_SALE': ('installments', 'text', 'شش قسط'),
            'PARTNERSHIP': ('owner_share', 'decimal', '40.5'),
        }
        for family, (key, field_type, value) in examples.items():
            with self.subTest(family=family):
                row = self.listing({key:value})
                row.deal_type_version.behavior_snapshot = behavior_policy_for_test(family)
                row.deal_type_version.terms_schema['fields'] = [
                    {'key':key,'label':'شرط عرضه','type':field_type,'unit':'','required':True,'usage':'listing'},
                    {'key':'final_day','label':'تاریخ نهایی','type':'date','unit':'','required':True,'usage':'final'},
                ]
                row.validate_terms()
                row.terms = {'unrecognized':value}
                with self.assertRaises(ValidationError):
                    row.validate_terms()

    def test_mismatched_or_unpublished_version_is_rejected(self):
        row = self.listing({'sale_price':100})
        row.deal_type_version.deal_type_id = 10
        with self.assertRaises(ValidationError):
            row.validate_terms()
        row.deal_type_version.deal_type_id = row.deal_type_id
        row.deal_type_version.status = 'DRAFT'
        with self.assertRaises(ValidationError):
            row.validate_terms()

    def test_legacy_money_only_version_switch_preserves_existing_meaning(self):
        from .terms_policy import validate_version_change
        from types import SimpleNamespace
        for field in ('sale_price', 'deposit', 'monthly_rent', 'price_details', 'terms'):
            row = dict(deal_type_id=9, deal_type_version_id=42, sale_price=None, deposit=None, monthly_rent=None, terms={}, price_details={})
            row[field] = {'note':'پیشنهاد'} if field in ('terms', 'price_details') else 100
            with self.subTest(field=field):
                validate_version_change(row, 9, 42)
                for previous in (row, SimpleNamespace(**row)):
                    with self.assertRaises(ValidationError):
                        validate_version_change(previous, 9, 43)

    def test_undefined_historical_snapshot_allows_only_unchanged_metadata(self):
        from .terms_policy import validate_legacy_schema_write
        row = self.listing({})
        row.deal_type_version.terms_schema = {}
        row.deal_type_version.behavior_snapshot = {}
        with self.assertRaises(ValidationError):
            row.validate_terms()
        row.id = 10
        row.validate_terms()
        validate_legacy_schema_write(row.deal_type_version, row, {'title':'عنوان اصلاح‌شده'})
        with self.assertRaises(ValidationError):
            validate_legacy_schema_write(row.deal_type_version, row, {'sale_price':123})
        with self.assertRaises(ValidationError):
            validate_legacy_schema_write(row.deal_type_version, row, publishing=True)

    def test_financial_mapping_derives_filter_columns_from_terms(self):
        from .terms_policy import normalize_supply_financials
        from decimal import Decimal
        schema = self.listing({}).deal_type_version.terms_schema
        terms, scalars = normalize_supply_financials(schema, {'sale_price':'9007199254740993'}, {'sale_price':100}, (), True)
        self.assertEqual(terms['sale_price'], '9007199254740993')
        self.assertEqual(scalars['sale_price'], Decimal('9007199254740993'))
        self.assertIsNone(scalars['deposit'])

    def test_scalar_only_update_updates_corresponding_version_term(self):
        from .terms_policy import normalize_supply_financials
        from decimal import Decimal
        schema = self.listing({}).deal_type_version.terms_schema
        terms, scalars = normalize_supply_financials(schema, {'sale_price':100}, {'sale_price':Decimal('200')}, {'sale_price'}, False)
        self.assertEqual(terms['sale_price'], '200')
        self.assertEqual(scalars['sale_price'], Decimal('200'))

    def test_explicit_conflicting_financial_inputs_are_rejected(self):
        from .terms_policy import normalize_supply_financials
        schema = self.listing({}).deal_type_version.terms_schema
        for value in (200, None):
            with self.subTest(value=value), self.assertRaises(ValidationError):
                normalize_supply_financials(schema, {'sale_price':100}, {'sale_price':value}, {'sale_price'}, True)
        with self.assertRaises(ValidationError):
            normalize_supply_financials(schema, {}, {'deposit':200}, {'deposit'}, False)

    def test_matching_dual_financial_input_is_compared_as_decimal(self):
        from .terms_policy import normalize_supply_financials
        from decimal import Decimal
        schema = self.listing({}).deal_type_version.terms_schema
        terms, scalars = normalize_supply_financials(schema, {'sale_price':'100'}, {'sale_price':Decimal('100')}, {'sale_price'}, True)
        self.assertEqual(terms, {'sale_price':'100'})
        self.assertEqual(scalars['sale_price'], Decimal('100'))



class HistoricalMoneyMetadataTests(TestCase):
    def test_metadata_patch_does_not_clear_legacy_money_only_columns(self):
        # Legacy scalar-only files have no dynamic version. Verify preservation
        # at the model boundary, not in a normalizer that requires a mapping.
        from decimal import Decimal
        from apps.accounts.models import User
        from apps.properties.models import Property
        user = User.objects.create_user(username='historical-money-test', role='AGENT')
        prop = Property.objects.create(title='ملک آزمایشی تاریخی', consultant=user, area=90, address='آزمایشی')
        listing = PropertyFile.objects.create(property=prop, title='فایل آزمایشی تاریخی',
                                              created_by=user, assigned_to=user, sale_price=Decimal('100'))
        listing.title = 'عنوان اصلاح‌شده آزمایشی'
        listing.save(update_fields=['title'])
        listing.refresh_from_db()
        self.assertEqual(listing.title, 'عنوان اصلاح‌شده آزمایشی')
        self.assertEqual(listing.sale_price, Decimal('100'))
        self.assertEqual(listing.terms, {})
        self.assertIsNone(listing.deal_type_version_id)
