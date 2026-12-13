from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import SimpleTestCase
from rest_framework.exceptions import PermissionDenied

from apps.properties.title_policy import can_override_title, resolve_title, resolve_property_title


class TitlePolicyTests(SimpleTestCase):
    def setUp(self):
        self.user = SimpleNamespace(pk=7, is_authenticated=True, is_active=True, is_superuser=False)
        self.prop = SimpleNamespace(title="آپارتمان آزمایشی", consultant_id=7, registration_case=None,
                                    property_type="APARTMENT", property_type_ref=None, area=120,
                                    district=None, neighborhood="محله آزمایشی")

    def groups(self, *names):
        return patch("apps.accounts.permissions.user_group_names", return_value=set(names))

    def test_agent_cannot_override_even_with_general_edit_grants(self):
        with self.groups("AGENT"), patch("apps.properties.title_policy.user_is_range_manager", return_value=False):
            with self.assertRaises(PermissionDenied):
                resolve_title(self.user, {"title": "عنوان دستکاری‌شده"}, current=self.prop.title,
                              automatic="خودکار", prop=self.prop)

    def test_agent_can_save_other_fields_without_supplying_title(self):
        self.assertEqual(resolve_title(self.user, {}, current=self.prop.title, automatic="خودکار"), self.prop.title)
        self.assertEqual(resolve_title(self.user, {"title": self.prop.title}, current=self.prop.title, automatic="خودکار"), self.prop.title)

    def test_creation_without_title_uses_automatic_and_caps_length(self):
        self.assertEqual(resolve_title(self.user, {}, automatic="فروش آپارتمان آزمایشی"), "فروش آپارتمان آزمایشی")
        self.assertEqual(len(resolve_title(self.user, {}, automatic="م" * 300)), 255)

    def test_general_internal_and_system_managers_may_override(self):
        for role in ("GENERAL_MANAGER", "INTERNAL_MANAGER", "SYSTEM_MANAGER"):
            with self.subTest(role=role), self.groups(role):
                self.assertEqual(resolve_title(self.user, {"title": "عنوان مدیر"}, automatic="خودکار", prop=self.prop), "عنوان مدیر")

    def test_range_manager_is_limited_to_the_case_range(self):
        self.prop.registration_case = SimpleNamespace(sales_range_id=2)
        for allowed in (True, False):
            with self.subTest(allowed=allowed), self.groups("RANGE_MANAGER"), patch("apps.crm.services.can_manage_sales_range", return_value=allowed):
                self.assertEqual(can_override_title(self.user, self.prop), allowed)

    def test_range_manager_without_case_still_needs_scope(self):
        for allowed in (True, False):
            with self.subTest(allowed=allowed), self.groups("RANGE_MANAGER"), patch("apps.properties.title_policy.user_is_range_manager", return_value=True), patch("apps.properties.title_policy.user_in_scope", return_value=allowed):
                self.assertEqual(can_override_title(self.user, self.prop), allowed)

    def test_finance_and_custom_roles_do_not_gain_title_from_edit_permission(self):
        for role in ("FINANCE", "CUSTOM", "AGENT"):
            with self.subTest(role=role), self.groups(role), patch("apps.properties.title_policy.user_is_range_manager", return_value=False):
                self.assertFalse(can_override_title(self.user, self.prop))

    def test_inactive_manager_cannot_override(self):
        self.user.is_active = False
        with self.groups("GENERAL_MANAGER"):
            self.assertFalse(can_override_title(self.user, self.prop))

    def test_property_creation_uses_same_type_area_and_location_pattern(self):
        self.assertEqual(resolve_property_title(self.user, {"property_type":"APARTMENT", "area":120,
            "district":SimpleNamespace(display_name="محله آزمایشی")}), "آپارتمان 120 متری در محله آزمایشی")

    def test_property_update_rejects_manual_title_but_keeps_other_edits(self):
        with self.groups("AGENT"), patch("apps.properties.title_policy.user_is_range_manager", return_value=False):
            with self.assertRaises(PermissionDenied):
                resolve_property_title(self.user, {"title":"دستکاری عنوان"}, self.prop)
            self.assertEqual(resolve_property_title(self.user, {"area":121}, self.prop), self.prop.title)

    def test_real_property_serializer_denies_title_before_persistence(self):
        from apps.properties.serializers import PropertySerializer
        serializer = PropertySerializer(context={"request":SimpleNamespace(user=self.user)})
        with self.groups("AGENT"), patch("apps.properties.title_policy.user_is_range_manager", return_value=False), patch("apps.crm.services.supply_workflow.guard_property_appraisal"), patch("rest_framework.serializers.ModelSerializer.update") as persist:
            with self.assertRaises(PermissionDenied):
                PropertySerializer.update.__wrapped__(serializer, self.prop, {"title":"دستکاری آزمایشی"})
            persist.assert_not_called()

    def test_manager_property_update_synchronizes_case_title_and_version(self):
        from apps.properties.serializers import PropertySerializer
        serializer = PropertySerializer(context={"request":SimpleNamespace(user=self.user)})
        self.prop.status = "DRAFT"
        case = SimpleNamespace(property_title=self.prop.title, version=3, save=Mock())
        def persist(instance, data):
            instance.title = data["title"]
            return instance
        with self.groups("INTERNAL_MANAGER"), patch("apps.crm.services.supply_workflow.guard_property_appraisal"), patch("rest_framework.serializers.ModelSerializer.update", side_effect=persist), patch.object(serializer, "_pop_attribute_payload", return_value=None), patch.object(serializer, "_unify_feature_values"), patch("apps.crm.models.PropertyRegistrationRequest.objects.select_for_update") as cases:
            cases.return_value.filter.return_value.first.return_value = case
            PropertySerializer.update.__wrapped__(serializer, self.prop, {"title":"عنوان مدیر آزمایشی"})
        self.assertEqual(self.prop.title, "عنوان مدیر آزمایشی")
        self.assertEqual(case.property_title, self.prop.title)
        self.assertEqual(case.version, 4)
        case.save.assert_called_once()

    def test_private_serializers_accept_omitted_title_for_automatic_creation(self):
        from apps.properties.serializers import PropertySerializer
        from apps.listings.serializers import PropertyFileSerializer
        for kind in (PropertySerializer, PropertyFileSerializer):
            with self.subTest(serializer=kind.__name__):
                self.assertFalse(kind().fields["title"].required)
