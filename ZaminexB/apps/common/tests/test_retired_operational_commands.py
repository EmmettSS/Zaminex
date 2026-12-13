"""Obsolete fixture/automatic-supply CLIs must not bypass the current workflow."""
from django.core.management import call_command, get_commands
from django.core.management.base import CommandError
from django.test import SimpleTestCase


class RetiredOperationalCommandTests(SimpleTestCase):
    retired = {
        'assign_appraisal_supply', 'install_sale_source_contract',
        'install_other_source_contracts', 'seed_demo_data', 'seed_crm_demo',
    }

    def setUp(self):
        get_commands.cache_clear()
        self.addCleanup(get_commands.cache_clear)

    def test_removed_command_names_are_not_discovered(self):
        self.assertFalse(self.retired.intersection(get_commands()))
        for name in sorted(self.retired):
            with self.subTest(command=name), self.assertRaisesMessage(CommandError, 'Unknown command'):
                call_command(name)

    def test_supported_setup_and_maintenance_commands_remain_available(self):
        supported = {
            'seed_basics', 'benchmark', 'move_pricing_to_listings',
            'install_company_contracts', 'reconcile_supply_cases',
            'reconcile_supply_referral_work', 'notify_overdue_appraisals',
            'process_sms_notifications', 'pause_contracted_supply',
            'resync_sequences',
        }
        self.assertTrue(supported.issubset(get_commands()))
