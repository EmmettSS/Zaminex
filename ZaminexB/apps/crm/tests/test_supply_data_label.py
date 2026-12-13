from types import SimpleNamespace
from django.test import SimpleTestCase
from apps.crm.services.range_routing import has_supply_data


class SupplyDataLabelTests(SimpleTestCase):
    def test_blank_terms_and_description_are_empty(self):
        for terms in ({}, {"price": None}, {"price": "  "}, {"options": []}):
            with self.subTest(terms=terms):
                self.assertFalse(has_supply_data(SimpleNamespace(terms=terms, description="  ")))

    def test_saved_values_including_zero_and_false_are_existing_data(self):
        for terms in ({"price": 100}, {"price": 0}, {"enabled": False}):
            with self.subTest(terms=terms):
                self.assertTrue(has_supply_data(SimpleNamespace(terms=terms, description="")))
        self.assertTrue(has_supply_data(SimpleNamespace(terms={}, description="شرایط ثبت‌شده")))
