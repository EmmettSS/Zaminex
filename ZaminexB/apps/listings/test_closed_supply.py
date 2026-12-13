from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase
from django.core.exceptions import ValidationError
from django.utils import timezone
from apps.listings import supply


class ClosedSupplyPresentationTests(SimpleTestCase):
    def test_annotation_avoids_per_row_queries_and_preserves_false(self):
        for closed in (True, False):
            with self.subTest(closed=closed), patch.object(supply, 'completed_supply_periods') as periods:
                self.assertEqual(supply.supply_period_ended(SimpleNamespace(_supply_period_ended=closed)), closed)
                periods.assert_not_called()

    def test_fallback_uses_same_property_and_created_at_cutoff_as_guard(self):
        created = timezone.now()
        file = SimpleNamespace(property_id=8, created_at=created)
        with patch.object(supply, 'completed_supply_periods') as periods:
            periods.return_value.filter.return_value.exists.return_value = True
            self.assertTrue(supply.supply_period_ended(file))
            periods.return_value.filter.assert_called_once_with(deal__property_file__property_id=8, finalized_at__gte=created)
            with self.assertRaises(ValidationError):
                supply.assert_current_supply(file)

    def test_unpersisted_file_has_no_closed_period(self):
        with patch.object(supply, 'completed_supply_periods') as periods:
            self.assertFalse(supply.supply_period_ended(SimpleNamespace(created_at=None)))
            periods.assert_not_called()

    def test_both_private_serializers_expose_boolean_without_writable_input(self):
        from apps.listings.serializers import PropertyFileSerializer, PropertyFileListSerializer
        for serializer in (PropertyFileSerializer, PropertyFileListSerializer):
            for ended in (True, False):
                with self.subTest(serializer=serializer.__name__, ended=ended):
                    file = SimpleNamespace(_supply_period_ended=ended)
                    with patch('rest_framework.serializers.ModelSerializer.to_representation', return_value={'id': 1}), patch.object(supply, 'supply_hold_reason', return_value=''):
                        self.assertIs(serializer().to_representation(file)['supply_period_ended'], ended)
                    self.assertNotIn('supply_period_ended', serializer().fields)
