import io
from unittest.mock import patch
from django.test import TestCase, SimpleTestCase
from django.core.management import call_command, CommandError
from apps.basics.models import DealType


class DynamicSeedCatalogueTests(TestCase):
    def test_new_starter_name_has_no_hidden_behavior_family(self):
        with patch('apps.basics.management.commands.seed_basics.DEAL_TYPES', [('dynamic_seed_test', 'آزمایشی پایه', 10)]):
            call_command('seed_basics', stdout=io.StringIO())
        row = DealType.objects.get(name='dynamic_seed_test')
        self.assertEqual(row.display_name, 'آزمایشی پایه')
        self.assertFalse(row.versions.exists())


class ExplicitLegacyAmountTargetTests(SimpleTestCase):
    def test_legacy_amount_command_requires_explicit_version(self):
        from apps.basics.management.commands.move_pricing_to_listings import Command
        parser = Command().create_parser('manage.py', 'move_pricing_to_listings')
        with self.assertRaises(CommandError):
            parser.parse_args([])




