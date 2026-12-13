"""The benchmark CLI must never recreate its retired operational-data fixture."""
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

from django.core.management.base import CommandError
from django.test import SimpleTestCase

from apps.common.management.commands.benchmark import Command


class ReadOnlyBenchmarkTests(SimpleTestCase):
    def command(self):
        command = Command()
        command.stdout = io.StringIO()
        command.stderr = io.StringIO()
        return command

    def test_retired_seed_options_fail_before_any_database_work(self):
        for options in ({"props": 0}, {"props": 10}, {"keep_data": True}):
            with self.subTest(options=options), patch(
                "apps.common.management.commands.benchmark.transaction.atomic"
            ) as atomic:
                command = self.command()
                with patch.object(command, "_measure_existing") as measure:
                    with self.assertRaisesMessage(CommandError, "seeding/cleanup was removed"):
                        command.handle(user_id=1, runs=1, **options)
                    measure.assert_not_called()
                    atomic.assert_not_called()

    def test_invalid_identity_or_run_count_is_rejected_without_database_access(self):
        for options in ({"user_id": None, "runs": 1}, {"user_id": 0, "runs": 1}, {"user_id": 1, "runs": 0}):
            with self.subTest(options=options), patch(
                "apps.common.management.commands.benchmark.transaction.atomic"
            ) as atomic:
                with self.assertRaises(CommandError):
                    self.command().handle(**options)
                atomic.assert_not_called()

    def test_existing_data_measurement_rolls_back_incidental_database_changes(self):
        command = self.command()
        sample = {"status": 200, "p50_ms": 1, "p95_ms": 1, "max_ms": 1, "payload_bytes_mean": 12, "queries_mean": 1}
        with TemporaryDirectory() as temporary, patch(
            "apps.common.management.commands.benchmark.transaction.atomic"
        ) as atomic, patch(
            "apps.common.management.commands.benchmark.transaction.set_rollback"
        ) as rollback, patch.object(command, "_measure_existing", return_value=({"source": "existing"}, {"list": sample})) as measure:
            output = Path(temporary) / "benchmark.json"
            command.handle(user_id=7, runs=2, skip_seed=True, deep_pages="2, 4", out=str(output))
            measure.assert_called_once_with(7, 2, [2, 4])
            atomic.assert_called_once_with()
            rollback.assert_called_once_with(True)
            report = json.loads(output.read_text())
            self.assertEqual(report["meta"]["dataset"]["source"], "existing")
            self.assertEqual(report["meta"]["user_id"], 7)
            self.assertNotIn("seeded", report["meta"])
        for retired in ("_seed", "_cleanup", "_pre_cleanup", "_delete_bench_data"):
            self.assertFalse(hasattr(command, retired))

    def test_cli_requires_explicit_existing_identity_and_keeps_skip_seed_alias(self):
        parser = self.command().create_parser("manage.py", "benchmark")
        options = parser.parse_args(["--user-id", "7", "--skip-seed"])
        self.assertEqual(options.user_id, 7)
        self.assertTrue(options.skip_seed)
        self.assertIsNone(options.props)

    def test_api_reads_use_only_the_explicit_identity_without_creating_a_login(self):
        command = self.command()
        user = Mock(pk=7)
        detail = Mock(pk=19)
        sample = {"status": 200, "ms": 1, "bytes": 12, "queries": 1, "db_ms": 0.1}
        with patch("apps.accounts.models.User.objects.filter") as users, patch(
            "apps.properties.models.Property.objects.filter"
        ) as properties, patch("apps.accounts.models.CRMEntrySettings.get_solo") as entry_config, patch("apps.properties.models.Property.objects.count", return_value=2), patch(
            "apps.listings.models.PropertyFile.objects.count", return_value=2
        ), patch("apps.tasks.models.Task.objects.count", return_value=0), patch(
            "apps.followups.models.FollowUp.objects.count", return_value=0
        ), patch("apps.common.management.commands.benchmark.APIClient") as client_class, patch.object(
            command, "_time_request", return_value=sample
        ) as request, patch.object(command, "_time_request_loop", return_value=sample):
            users.return_value.first.return_value = user
            properties.return_value.order_by.return_value.first.return_value = detail
            entry_config.return_value.path = "unit-test-entry"
            client_class.return_value.get.return_value.status_code = 302
            client_class.return_value.get.return_value.get.return_value = "/accounts/login/"
            dataset, results = command._measure_existing(7, 1, [])
            users.assert_called_once_with(pk=7, is_active=True)
            client_class.return_value.force_authenticate.assert_called_once_with(user=user)
            client_class.return_value.force_login.assert_not_called()
            client_class.return_value.get.assert_called_once_with('/unit-test-entry/')
            self.assertEqual(dataset["source"], "existing")
            self.assertEqual(results["properties-detail"]["status"], 200)
            self.assertIn("/properties/api/properties/19/", [call.args[1] for call in request.call_args_list])

    def test_missing_identity_stops_before_property_or_endpoint_access(self):
        command = self.command()
        with patch("apps.accounts.models.User.objects.filter") as users, patch(
            "apps.properties.models.Property.objects.filter"
        ) as properties, patch("apps.common.management.commands.benchmark.APIClient") as client:
            users.return_value.first.return_value = None
            with self.assertRaisesMessage(CommandError, "existing active --user-id"):
                command._measure_existing(999, 1, [])
            properties.assert_not_called()
            client.assert_not_called()
