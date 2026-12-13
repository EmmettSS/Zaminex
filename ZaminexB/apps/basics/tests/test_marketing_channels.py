from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase, TestCase
from rest_framework import serializers
from rest_framework.test import APIRequestFactory, force_authenticate
from apps.basics.channels import validate_channel, channel_label, default_channel
from apps.basics.models import MarketingChannel
from apps.basics.channel_api import MarketingChannelViewSet, MarketingChannelSerializer
from apps.listings.serializers import PropertyFileSerializer
from apps.crm.serializers import PropertyCaseSerializer


class MarketingChannelUnitTests(SimpleTestCase):
    def test_dynamic_codes_are_accepted_and_normalized(self):
        with patch("apps.basics.channels.MarketingChannel.objects") as manager:
            manager.filter.return_value.exists.return_value = True
            self.assertEqual(validate_channel("incoming", " ch_123 "), "CH_123")
            manager.filter.assert_called_once_with(kind="incoming", code="CH_123", is_active=True)

    def test_automatic_default_falls_back_to_an_active_choice(self):
        with patch("apps.basics.channels.MarketingChannel.objects") as manager:
            choices = manager.filter.return_value
            choices.filter.return_value.values_list.return_value.first.return_value = None
            choices.values_list.return_value.first.return_value = "CH_NEW"
            self.assertEqual(default_channel("publish"), "CH_NEW")

    def test_automatic_default_explains_empty_catalog(self):
        with patch("apps.basics.channels.MarketingChannel.objects") as manager:
            choices = manager.filter.return_value
            choices.filter.return_value.values_list.return_value.first.return_value = None
            choices.values_list.return_value.first.return_value = None
            with self.assertRaises(serializers.ValidationError):
                default_channel("publish")

    def test_retired_choice_cannot_be_newly_selected(self):
        with patch("apps.basics.channels.MarketingChannel.objects") as manager:
            manager.filter.return_value.exists.return_value = False
            with self.assertRaises(serializers.ValidationError):
                validate_channel("publish", "CH_OLD")

    def test_unchanged_historical_choice_survives(self):
        self.assertEqual(validate_channel("publish", "OLD", "OLD"), "OLD")

    def test_historical_label_uses_deleted_rows(self):
        with patch("apps.basics.channels.MarketingChannel.all_objects") as manager:
            manager.filter.return_value.values_list.return_value.first.return_value = "شیپور آزمایشی"
            self.assertEqual(channel_label("publish", "CH_123"), "شیپور آزمایشی")

    def test_listing_serializer_calls_dynamic_validator(self):
        instance = SimpleNamespace(publish_channel="OLD")
        with patch("apps.basics.channels.validate_channel", return_value="CH_NEW") as validate:
            self.assertEqual(PropertyFileSerializer(instance).validate_publishChannel("CH_NEW"), "CH_NEW")
            validate.assert_called_once_with("publish", "CH_NEW", "OLD")

    def test_case_serializer_calls_dynamic_validator(self):
        instance = SimpleNamespace(lead_source="OLD")
        with patch("apps.basics.channels.validate_channel", return_value="CH_NEW") as validate:
            self.assertEqual(PropertyCaseSerializer(instance).validate_lead_source("CH_NEW"), "CH_NEW")
            validate.assert_called_once_with("incoming", "CH_NEW", "OLD")

    def test_write_without_basics_permission_is_denied(self):
        request = APIRequestFactory().post("/", {"kind": "publish", "label": "آزمایشی"})
        force_authenticate(request, user=SimpleNamespace(is_authenticated=True))
        with patch("apps.basics.views.has_permission", return_value=False):
            response = MarketingChannelViewSet.as_view({"post": "create"})(request)
        self.assertEqual(response.status_code, 403)

    def test_code_is_read_only_and_kind_cannot_change(self):
        serializer = MarketingChannelSerializer(instance=SimpleNamespace(kind="publish"))
        self.assertTrue(serializer.fields["code"].read_only)
        with self.assertRaises(serializers.ValidationError):
            serializer.validate_kind("incoming")


class MarketingChannelDatabaseTests(TestCase):
    def test_seed_defaults_and_dynamic_code(self):
        self.assertTrue(MarketingChannel.objects.filter(kind="incoming", code="SHEYPOOR").exists())
        serializer = MarketingChannelSerializer(data={"kind": "publish", "label": "کانال آزمایشی"})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        row = serializer.save()
        self.assertEqual(validate_channel("publish", row.code), row.code)

    def test_delete_preserves_label_and_rejects_new_selection(self):
        row = MarketingChannel.objects.create(kind="publish", code="TEST_CHANNEL", label="کانال آزمایشی")
        row.delete()
        self.assertEqual(channel_label("publish", row.code), row.label)
        with self.assertRaises(serializers.ValidationError):
            validate_channel("publish", row.code)
        self.assertEqual(validate_channel("publish", row.code, row.code), row.code)
