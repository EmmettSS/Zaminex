from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase
from rest_framework import serializers
from apps.crm.serializers import ScopedInquiryPreferencesSerializer


class NeedNumberingTests(SimpleTestCase):
    def test_scoped_second_need_retains_original_number_with_one_batch_lookup(self):
        class Child(serializers.Serializer):
            id = serializers.IntegerField(source='pk')
        rows = [SimpleNamespace(pk=42, inquiry_id=8)]
        with patch('apps.crm.serializers.models.InquiryPreference.objects.filter') as lookup:
            lookup.return_value.order_by.return_value.values_list.return_value = [(41, 8), (42, 8)]
            result = ScopedInquiryPreferencesSerializer(child=Child()).to_representation(rows)
        self.assertEqual(result, [{'id': 42, 'need_number': 2}])
        lookup.assert_called_once_with(inquiry_id__in={8})

    def test_numbers_restart_per_inquiry_without_exposing_hidden_needs(self):
        class Child(serializers.Serializer):
            id = serializers.IntegerField(source='pk')
        rows = [SimpleNamespace(pk=42, inquiry_id=8), SimpleNamespace(pk=50, inquiry_id=9)]
        with patch('apps.crm.serializers.models.InquiryPreference.objects.filter') as lookup:
            lookup.return_value.order_by.return_value.values_list.return_value = [(41, 8), (42, 8), (50, 9)]
            result = ScopedInquiryPreferencesSerializer(child=Child()).to_representation(rows)
        self.assertEqual(result, [{'id': 42, 'need_number': 2}, {'id': 50, 'need_number': 1}])
