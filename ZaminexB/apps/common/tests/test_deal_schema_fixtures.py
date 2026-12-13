from django.test import SimpleTestCase
from django.core.exceptions import ValidationError

from apps.basics.terms import validate_terms, validate_terms_schema
from apps.common.test_deal_schemas import schema_for_family, terms_for_family


class ExplicitDealSchemaFixtureTests(SimpleTestCase):
    def test_supported_fixtures_are_valid_and_each_call_is_independent(self):
        for family in ('SALE', 'RENT', 'PRE_SALE', 'PARTNERSHIP'):
            snapshot = schema_for_family(family)
            self.assertEqual(validate_terms_schema(snapshot), snapshot)
            snapshot['fields'][0]['label'] = 'عنوان آزمایشی تغییرکرده'
            self.assertNotEqual(schema_for_family(family)['fields'][0]['label'], snapshot['fields'][0]['label'])

    def test_retired_families_are_not_available_as_runtime_workflow_fixtures(self):
        for family in ('FULL_MORTGAGE', 'EXCHANGE'):
            with self.assertRaises(KeyError):
                schema_for_family(family)

    def test_fixture_terms_satisfy_required_form_and_preserve_explicit_prices(self):
        for family in ('SALE', 'RENT', 'PRE_SALE', 'PARTNERSHIP'):
            terms = terms_for_family(family, sale_price=1200000, deposit=300000)
            self.assertEqual(validate_terms(schema_for_family(family), terms), terms)
        self.assertEqual(terms_for_family('SALE', sale_price=1200000), {'sale_price': 1200000})
        self.assertEqual(terms_for_family('RENT', deposit=300000)['deposit'], 300000)

    def test_decimal_fixture_values_are_json_serializable_without_rounding(self):
        import json
        from decimal import Decimal
        price = Decimal('20000000000')
        terms = terms_for_family('SALE', sale_price=price)
        self.assertEqual(json.loads(json.dumps(terms)), {'sale_price': 20000000000})
        ownership = terms_for_family('PARTNERSHIP', owner_share=Decimal('55.25'))
        self.assertEqual(Decimal(str(json.loads(json.dumps(ownership))['owner_share'])), Decimal('55.25'))
        with self.assertRaises(ValidationError):
            validate_terms(schema_for_family('SALE'), terms_for_family('SALE', sale_price=Decimal('1.5')))
