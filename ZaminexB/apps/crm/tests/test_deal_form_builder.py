"""API and concurrency acceptance for centrally built transaction versions."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from decimal import Decimal
from types import SimpleNamespace

from django.core.exceptions import ValidationError
from django.db import close_old_connections
from django.test import SimpleTestCase, TestCase, TransactionTestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.common.test_deal_schemas import behavior_policy_for_test, dynamic_version_fixture, schema_for_family
from apps.accounts.models import User
from apps.basics.models import Attribute, DealType, DealTypeVersion
from apps.crm.serializers import DealTypeVersionSerializer
from apps.crm.views import DealTypeVersionViewSet


class VersionPresentationTests(SimpleTestCase):
    def test_new_supply_api_cannot_omit_type_and_version(self):
        from apps.listings.serializers import PropertyFileSerializer
        from rest_framework.exceptions import ValidationError as APIValidationError
        with self.assertRaises(APIValidationError):
            PropertyFileSerializer(data={}).validate({})

    def test_repeated_seed_preserves_manager_transaction_settings_even_with_force(self):
        from unittest.mock import patch, Mock
        from apps.basics.management.commands.seed_basics import Command
        existing = SimpleNamespace(display_name="عنوان انتخاب‌شده مدیر", save=Mock())
        with patch.object(DealType.all_objects, "filter") as rows:
            rows.return_value.first.return_value = existing
            actual, created = Command()._upsert(DealType, "sale", {"display_name": "فروش"}, True)
        self.assertIs(actual, existing)
        self.assertFalse(created)
        self.assertEqual(actual.display_name, "عنوان انتخاب‌شده مدیر")

    def test_roles_come_from_the_explicit_snapshot(self):
        policy = behavior_policy_for_test("SALE")
        policy['roles'][0]['label'] = "مالک آزمایشی سفارشی"
        policy['roles'][1]['label'] = "متقاضی آزمایشی سفارشی"
        policy['roles'].append({**policy['roles'][1], 'code': 'REPRESENTATIVE',
            'label': 'نماینده اختیاری آزمایشی', 'group': 'independent', 'source': 'manual',
            'minimum': 0, 'locked': False})
        obj = DealTypeVersion(deal_type=DealType(display_name="آزمایشی"), behavior_snapshot=policy)
        roles = DealTypeVersionSerializer(obj).data["role_options"]
        self.assertEqual(roles, [
            {'code': role['code'], 'label': role['label'], 'required': role['minimum'] > 0}
            for role in policy['roles']])

    def test_version_number_and_behavior_snapshot_are_server_authority(self):
        serializer = DealTypeVersionSerializer()
        self.assertTrue(serializer.fields["version_number"].read_only)
        self.assertTrue(serializer.fields["behavior_snapshot"].read_only)
        self.assertNotIn("family", serializer.fields)
        self.assertEqual(serializer.validators, [])

    def test_contract_uses_own_final_snapshot_and_rejects_listing_fields(self):
        from apps.crm.services.inquiry_workflow import contract_terms_schema, _contract_terms
        schema = {"central_fields": True, "fields": [
            {"key": "asking_note", "label": "پیشنهاد عرضه", "type": "text", "required": True, "usage": "listing"},
            {"key": "final_note", "label": "توافق", "type": "text", "required": True, "usage": "final"},
        ]}
        version = SimpleNamespace(terms_schema={"fields": []})
        contract = SimpleNamespace(terms_schema_snapshot=schema, deal_type_version=version)
        self.assertEqual([field["key"] for field in contract_terms_schema(contract)["fields"]], ["final_note"])
        self.assertEqual(_contract_terms(contract, {"terms": {"final_note": "توافق آزمایشی"}}), {"final_note": "توافق آزمایشی"})
        with self.assertRaises(ValidationError):
            _contract_terms(contract, {"terms": {"final_note": "توافق", "asking_note": "عرضه"}})

    def test_contract_decimal_terms_are_not_truncated(self):
        from apps.crm.services.inquiry_workflow import _contract_terms
        schema = {"fields": [{"key": "owner_share", "label": "سهم مالک", "type": "decimal", "unit": "درصد", "required": True}]}
        contract = SimpleNamespace(terms_schema_snapshot=schema, deal_type_version=SimpleNamespace(terms_schema=schema))
        result = _contract_terms(contract, {"terms": {"owner_share": Decimal("12.75")}})
        self.assertEqual(Decimal(str(result["owner_share"])), Decimal("12.75"))


class VersionBuilderAPITests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="form-builder-test", password="test-only", role="ADMIN")
        self.factory = APIRequestFactory()

    def call(self, action, data, pk=None, user=None):
        request = self.factory.post("/", data, format="json")
        force_authenticate(request, user=user or self.user)
        return DealTypeVersionViewSet.as_view({"post": action})(request, **({"pk": pk} if pk else {}))

    def test_explicit_behaviors_create_copy_publish_and_keep_snapshot(self):
        for family in ("SALE", "RENT", "PRE_SALE", "PARTNERSHIP"):
            source_type = DealType.objects.create(name=f"source-{family}", display_name="آزمایشی پایه")
            source = dynamic_version_fixture(source_type, family, policy_overrides={'financial_mapping': {}})
            result = self.call("create_deal_type", {"display_name": f"آزمایشی {family}", "behavior_revision": source.behavior_revision_id,
                "version_number": 999, "behavior_snapshot": {"forged": True}})
            self.assertEqual(result.status_code, 201, result.data)
            version = DealTypeVersion.objects.get(pk=result.data["id"])
            self.assertEqual(version.version_number, 1)
            self.assertEqual(version.behavior_snapshot, source.behavior_snapshot)
            field = Attribute.objects.create(name=f"test_{family.lower()}", display_name="توضیحات آزمایشی", entity="deal_term", data_type="text")
            request = self.factory.patch("/", {"expected_updated_at": version.updated_at.isoformat(), "fields": [{"definition_id": field.pk, "required": True, "usage": "both"}]}, format="json")
            force_authenticate(request, self.user)
            result = DealTypeVersionViewSet.as_view({"patch": "partial_update"})(request, pk=version.pk)
            self.assertEqual(result.status_code, 200, result.data)
            version.refresh_from_db()
            result = self.call("publish", {"expected_updated_at": version.updated_at.isoformat()}, version.pk)
            self.assertEqual(result.status_code, 200, result.data)
            version.refresh_from_db()
            snapshot = deepcopy(version.terms_schema)
            field.display_name = "عنوان تازه آزمایشی"
            field.save()
            version.refresh_from_db()
            self.assertEqual(version.terms_schema, snapshot)
            copied = self.call("copy", {}, version.pk)
            self.assertEqual(copied.status_code, 201, copied.data)
            self.assertEqual(copied.data["terms_schema"], snapshot)
            self.assertEqual(copied.data["version_number"], 2)

    def test_missing_behavior_cannot_create_type(self):
        response = self.call("create_deal_type", {"display_name": "آزمایشی بدون رفتار"})
        self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(DealType.objects.filter(display_name="آزمایشی بدون رفتار").exists())

    def test_ordinary_user_cannot_create_type(self):
        ordinary = User.objects.create_user(username="ordinary-builder-test", password="test-only")
        response = self.call("create_deal_type", {"display_name": "آزمایشی"}, user=ordinary)
        self.assertEqual(response.status_code, 403)


class ConcurrentVersionTests(TransactionTestCase):
    def test_concurrent_auto_numbers_are_unique(self):
        deal_type = DealType.objects.create(name="concurrent-test", display_name="آزمایشی همزمان")

        source = dynamic_version_fixture(deal_type, "SALE")

        def create(_):
            close_old_connections()
            try:
                version = DealTypeVersion.objects.create(deal_type_id=deal_type.pk, behavior_revision=source.behavior_revision, terms_schema=schema_for_family("SALE"))
                return version.version_number
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=4) as pool:
            numbers = list(pool.map(create, range(4)))
        self.assertEqual(sorted(numbers), [2, 3, 4, 5])
