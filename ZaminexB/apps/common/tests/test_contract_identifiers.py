from django.test import SimpleTestCase
from apps.common.models import CompanySettings
from apps.common.serializers import CompanySettingsSerializer


class ContractIdentifierSerializerTests(SimpleTestCase):
    def test_identifiers_stay_distinct_and_preserve_leading_zeroes(self):
        obj = CompanySettings(license_number="LICENSE-42", guild_id="0012345678", real_estate_id="0099")
        data = CompanySettingsSerializer(obj).data
        self.assertEqual(data["licenseNumber"], "LICENSE-42")
        self.assertEqual(data["guildId"], "0012345678")
        self.assertEqual(data["realEstateId"], "0099")

    def test_update_maps_to_separate_fields_and_can_clear(self):
        for value in ("0012345678", ""):
            serializer = CompanySettingsSerializer(CompanySettings(), data={"guildId": value, "realEstateId": value}, partial=True)
            self.assertTrue(serializer.is_valid(), serializer.errors)
            self.assertEqual(serializer.validated_data, {"guild_id": value, "real_estate_id": value})

    def test_identifiers_reject_more_than_50_characters(self):
        for key in ("guildId", "realEstateId"):
            serializer = CompanySettingsSerializer(CompanySettings(), data={key: "1" * 51}, partial=True)
            self.assertFalse(serializer.is_valid())
            self.assertIn(key, serializer.errors)

    def test_office_manager_and_city_are_separate_settings(self):
        serializer = CompanySettingsSerializer(CompanySettings(), data={"officeManagerName": "مسئول آزمایشی", "city": "شهر آزمایشی"}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertEqual(serializer.validated_data, {"office_manager_name": "مسئول آزمایشی", "city": "شهر آزمایشی"})
        obj = CompanySettings(office_manager_name="مسئول آزمایشی", city="شهر آزمایشی")
        self.assertEqual(CompanySettingsSerializer(obj).data["officeManagerName"], "مسئول آزمایشی")
        self.assertEqual(CompanySettingsSerializer(obj).data["city"], "شهر آزمایشی")

    def test_office_settings_allow_clearing_and_validate_lengths(self):
        serializer = CompanySettingsSerializer(CompanySettings(), data={"officeManagerName": "", "city": ""}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        for key, limit in (("officeManagerName", 255), ("city", 100)):
            serializer = CompanySettingsSerializer(CompanySettings(), data={key: "x" * (limit + 1)}, partial=True)
            self.assertFalse(serializer.is_valid())
            self.assertIn(key, serializer.errors)

    def test_legacy_real_estate_value_is_displayed_when_license_is_empty(self):
        self.assertEqual(CompanySettingsSerializer(CompanySettings(license_number="", real_estate_id="OLD-42")).data["licenseNumber"], "OLD-42")

    def test_primary_license_wins_over_legacy_value(self):
        self.assertEqual(CompanySettingsSerializer(CompanySettings(license_number="NEW-42", real_estate_id="OLD-42")).data["licenseNumber"], "NEW-42")

    def test_license_update_and_clear_keep_legacy_fallback_consistent(self):
        from unittest.mock import patch
        for value in ("NEW-42", ""):
            obj = CompanySettings(license_number="OLD-42", real_estate_id="OLD-42")
            serializer = CompanySettingsSerializer(obj, data={"licenseNumber": value}, partial=True)
            self.assertTrue(serializer.is_valid(), serializer.errors)
            with patch.object(obj, "save"):
                serializer.save()
            self.assertEqual(obj.real_estate_id, value)
            self.assertEqual(serializer.data["licenseNumber"], value)
