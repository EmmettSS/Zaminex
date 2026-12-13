from decimal import Decimal

from django.core.exceptions import ValidationError
from django.test import SimpleTestCase, TestCase


class OwnershipPlanTests(SimpleTestCase):
    @staticmethod
    def version():
        from types import SimpleNamespace
        from apps.basics.tests.test_deal_behaviors import sample
        policy = sample()
        policy['ownership'] = {'enabled': True, 'from_roles': ['role_a'], 'to_roles': ['role_b'], 'require_positive': True}
        return SimpleNamespace(behavior_snapshot=policy, terms_schema={'fields': []})

    def calculate(self, rows=None, owners=None, parties=None):
        from apps.crm.services.ownership_transfer import calculate_transfer
        # Assign an ID to each role, including separate IDs for a shared person.
        parties = parties if parties is not None else [{'contact': 1, 'role': 'SELLER'}, {'contact': 2, 'role': 'BUYER'}]
        role_codes = {'SELLER': 'role_a', 'BUYER': 'role_b', 'REPRESENTATIVE': 'role_c'}
        assignments = [{**party, 'id': index + 100, 'role': role_codes[party['role']]} for index, party in enumerate(parties)]
        rows = rows if rows is not None else [{'seller': 1, 'buyer': 2, 'share_percent': '50'}]
        if isinstance(rows, list):
            mapped = []
            for row in rows:
                converted = {k: v for k, v in row.items() if k not in ('seller', 'buyer')}
                for key, field, role in [('seller', 'from_party', 'role_a'), ('buyer', 'to_party', 'role_b')]:
                    value = row.get(key)
                    converted[field] = next((p['id'] for p in assignments if type(value) is int and p['contact'] == value and p['role'] == role), -1)
                mapped.append(converted)
            rows = mapped
        return calculate_transfer(
            owners if owners is not None else [{'contact': 1, 'name': 'مالک آزمایشی', 'share_percent': '100'}],
            assignments, rows, self.version().behavior_snapshot['ownership'],
        )

    def test_partial_sale_preserves_remaining_owner_and_uses_percent_of_whole_property(self):
        result = self.calculate()
        self.assertEqual(result["after"], [{"contact": 1, "share_percent": "50"}, {"contact": 2, "share_percent": "50"}])
        self.assertEqual(result["before"][0]["share_percent"], "100")

    def test_full_sale_removes_zero_share_from_current_owners(self):
        result = self.calculate([{"seller": 1, "buyer": 2, "share_percent": "100"}])
        self.assertEqual(result["after"], [{"contact": 2, "share_percent": "100"}])

    def test_multiple_sellers_and_buyers_preserve_untouched_owner(self):
        result = self.calculate(
            [{"seller": 1, "buyer": 4, "share_percent": "20"}, {"seller": 2, "buyer": 4, "share_percent": "10"}, {"seller": 2, "buyer": 5, "share_percent": "15.25"}],
            [{"contact": 1, "share_percent": "50"}, {"contact": 2, "share_percent": "30"}, {"contact": 3, "share_percent": "20"}],
            [{"contact": i, "role": role} for i, role in [(1, "SELLER"), (2, "SELLER"), (4, "BUYER"), (5, "BUYER")]],
        )
        self.assertEqual({r["contact"]: r["share_percent"] for r in result["after"]}, {1: "30", 2: "4.75", 3: "20", 4: "30", 5: "15.25"})
        self.assertEqual(sum(Decimal(r["share_percent"]) for r in result["after"]), 100)

    def test_existing_coowner_can_buy_and_accumulate_share(self):
        result = self.calculate(owners=[{"contact": 1, "share_percent": "60"}, {"contact": 2, "share_percent": "40"}])
        self.assertEqual(result["after"], [{"contact": 1, "share_percent": "10"}, {"contact": 2, "share_percent": "90"}])

    def test_persian_digits_are_normalized_exactly(self):
        result = self.calculate([{"seller": 1, "buyer": 2, "share_percent": "۲۵٫۵۰"}])
        self.assertEqual(result["transfers"][0]["share_percent"], "25.5")

    def test_bad_percentages_are_rejected(self):
        for value in (None, "", "0", "-1", "101", "NaN", "Infinity", "0.001", "1e2", "50%", True, {}, [50]):
            with self.subTest(value=value), self.assertRaises(ValidationError):
                self.calculate([{"seller": 1, "buyer": 2, "share_percent": value}])

    def test_overdraw_across_rows_is_rejected(self):
        with self.assertRaises(ValidationError):
            self.calculate([{ "seller": 1, "buyer": 2, "share_percent": "60"}, {"seller": 1, "buyer": 3, "share_percent": "50"}], parties=[{"contact": 1, "role": "SELLER"}, {"contact": 2, "role": "BUYER"}, {"contact": 3, "role": "BUYER"}])

    def test_unknown_or_incomplete_current_ownership_is_never_guessed(self):
        for owners in ([], [{"contact": 1, "share_percent": None}], [{"contact": 1, "share_percent": "60"}], [{"contact": 1, "share_percent": "101"}], [{"contact": 1, "share_percent": "50"}, {"contact": 1, "share_percent": "50"}]):
            with self.subTest(owners=owners), self.assertRaises(ValidationError):
                self.calculate(owners=owners)

    def test_person_ids_roles_self_transfer_duplicates_and_extra_fields_are_rejected(self):
        for rows in ([], {}, [{"seller": True, "buyer": 2, "share_percent": "50"}], [{"seller": 1, "buyer": "2", "share_percent": "50"}], [{"seller": 3, "buyer": 2, "share_percent": "50"}], [{"seller": 1, "buyer": 1, "share_percent": "50"}], [{"seller": 1, "buyer": 2, "share_percent": "50", "admin": True}], [{"seller": 1, "buyer": 2, "share_percent": "20"}] * 2):
            with self.subTest(rows=rows), self.assertRaises(ValidationError):
                self.calculate(rows)
        with self.assertRaises(ValidationError):
            self.calculate(parties=[{"contact": 1, "role": "REPRESENTATIVE"}, {"contact": 2, "role": "BUYER"}])

    def test_every_buyer_has_an_explicit_positive_allocation(self):
        with self.assertRaises(ValidationError):
            self.calculate(parties=[{"contact": 1, "role": "SELLER"}, {"contact": 2, "role": "BUYER"}, {"contact": 3, "role": "BUYER"}])

    def test_an_unrelated_owner_is_not_required_to_sell_their_share(self):
        result = self.calculate(owners=[{"contact": 1,"share_percent":"60"},{"contact":3,"share_percent":"40"}])
        self.assertEqual(next(r["share_percent"] for r in result["after"] if r["contact"]==3),"40")

    def test_recorded_history_uses_snapshot_without_reading_current_owners(self):
        from types import SimpleNamespace
        from apps.crm.services.ownership_transfer import ownership_summary
        event={"action":"ownership_transfer","before":[{"contact":1,"name":"نام قدیمی آزمایشی","share_percent":"100"}],"after":[{"contact":2,"name":"خریدار قدیمی آزمایشی","share_percent":"100"}],"transfers":[{"seller":1,"buyer":2,"share_percent":"100"}]}
        contract=SimpleNamespace(deal_type_version_id=1,deal_type_version=self.version(),content_history=[event])
        result=ownership_summary(contract)
        self.assertTrue(result["applied"])
        self.assertEqual(result["before"],event["before"])

    def test_changed_owners_or_participants_invalidate_the_signed_plan(self):
        from types import SimpleNamespace
        from unittest.mock import Mock, patch
        from apps.crm.services.ownership_transfer import prepare_transfer
        parties=[SimpleNamespace(pk=100,contact_id=1,party_role="role_a",identity_snapshot={},contact=SimpleNamespace(full_name="مالک",national_code="")),SimpleNamespace(pk=101,contact_id=2,party_role="role_b",identity_snapshot={},contact=SimpleNamespace(full_name="خریدار",national_code=""))]
        contract=SimpleNamespace(deal_type_version=self.version(),deal=SimpleNamespace(property_file=SimpleNamespace(property_id=7)),parties=Mock(),content_history=[{"action":"ownership_plan","transfers":[{"from_party":100,"to_party":101,"share_percent":"50"}],"owners":[{"contact":1,"share_percent":"80"}]}])
        contract.parties.select_related.return_value=parties
        with patch('apps.crm.services.ownership_transfer.models.PropertyParty.objects.filter') as owners:
            owners.return_value.order_by.return_value.values.return_value=[{"contact_id":1,"contact__full_name":"مالک","share_percent":100}]
            with self.assertRaises(ValidationError) as error:
                prepare_transfer(contract)
            self.assertIn("پس از تنظیم انتقال تغییر کرده‌اند", error.exception.messages[0])

    def test_supply_queries_compile_with_correlated_ownership_period_and_history_is_readonly(self):
        from apps.listings.supply import available_supply
        from apps.listings.models import PropertyFile
        from apps.crm.serializers import ContractSerializer
        from apps.properties.serializers import PropertySerializer, PropertyListSerializer
        query=str(available_supply(PropertyFile.objects.all()).query)
        self.assertIn("ownership_transfer",query)
        self.assertIn("finalized_at",query)
        self.assertTrue(ContractSerializer().fields["ownership"].read_only)
        self.assertTrue(PropertySerializer().fields["ownershipHistory"].read_only)
        self.assertNotIn("ownershipHistory",PropertyListSerializer().fields)

    def test_a_coowner_can_sell_to_one_person_and_buy_from_another(self):
        result=self.calculate([{ "seller":1,"buyer":2,"share_percent":"20"},{"seller":2,"buyer":3,"share_percent":"10"}],owners=[{"contact":1,"share_percent":"60"},{"contact":2,"share_percent":"40"}],parties=[{"contact":1,"role":"SELLER"},{"contact":2,"role":"SELLER"},{"contact":2,"role":"BUYER"},{"contact":3,"role":"BUYER"}])
        self.assertEqual(result["after"],[{"contact":1,"share_percent":"40"},{"contact":2,"share_percent":"50"},{"contact":3,"share_percent":"10"}])

    def test_historical_contract_without_event_never_uses_current_owners(self):
        from types import SimpleNamespace
        from apps.crm.services.ownership_transfer import ownership_summary
        contract=SimpleNamespace(deal_type_version_id=1,deal_type_version=self.version(),status="FINALIZED",content_history=[])
        result=ownership_summary(contract)
        self.assertEqual(result["before"],[])
        self.assertFalse(result["applied"])

    def test_stale_owner_form_is_rejected_after_a_sale(self):
        from unittest.mock import patch
        from apps.crm.services.ownership_transfer import check_ownership_version
        with patch('apps.crm.services.ownership_transfer.ownership_version',return_value=15):
            for token in (None,0,14,True,"15"):
                with self.subTest(token=token),self.assertRaises(ValidationError):
                    check_ownership_version(7,token)
            check_ownership_version(7,15)

class OwnershipReopenTests(TestCase):
    version = staticmethod(OwnershipPlanTests.version)

    def test_reopen_preserves_old_signatures_and_requires_a_new_plan(self):
        from contextlib import ExitStack
        from types import SimpleNamespace
        from unittest.mock import Mock, patch
        from django.utils import timezone
        from apps.crm.services.ownership_transfer import reopen_transfer_plan
        contract=SimpleNamespace(pk=9,version=3,status="SIGNING",signed_at=timezone.now(),deal_type_version_id=1,deal_type_version=self.version(),content_history=[],save=Mock(),parties=Mock())
        contract.parties.all.return_value=[SimpleNamespace(pk=10,contact_id=1,party_role="SELLER",identity_snapshot={"full_name":"نام قدیمی"})]
        signature=SimpleNamespace(pk=5,contract_party_id=10,status="SIGNED",signed_at=timezone.now(),recorded_by_id=4)
        with ExitStack() as stack:
            stack.enter_context(patch('apps.crm.services.access.require_contract_management'))
            for name in ('require_permission','user_is_general_manager','record_transition'):
                target='apps.crm.services.'+name if name=='record_transition' else 'apps.crm.services.ownership_transfer.'+name
                stack.enter_context(patch(target,return_value=True))
            get=stack.enter_context(patch('apps.crm.services.ownership_transfer.models.Contract.objects.select_for_update'))
            get.return_value.get.return_value=contract
            signatures=stack.enter_context(patch('apps.crm.services.ownership_transfer.models.ContractSignature.objects.select_for_update'))
            signatures.return_value.filter.return_value=[signature]
            stack.enter_context(patch('apps.crm.services.ownership_transfer.models.ContractSignature.objects.filter'))
            result=reopen_transfer_plan(9,SimpleNamespace(pk=4),{"version":3,"reason":"بازبینی آزمایشی"})
        self.assertEqual(result.status,"DRAFT")
        self.assertEqual(result.version,4)
        self.assertEqual(result.content_history[0]["signatures"][0]["status"],"SIGNED")
        self.assertEqual(result.content_history[-1]["transfers"],[])
