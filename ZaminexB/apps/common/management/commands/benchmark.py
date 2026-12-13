"""Measure existing API data without legacy seeding or cleanup."""
import json
import time
from pathlib import Path
from urllib.parse import quote

import django
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient


def _percentile(values, pct):
    if not values:
        return None
    ordered = sorted(values)
    index = max(0, min(len(ordered) - 1, int(round(pct / 100 * (len(ordered) - 1)))))
    return round(ordered[index], 2)


class Command(BaseCommand):
    help = "Measure existing API data as one explicit user; never seed or delete business data."

    def add_arguments(self, parser):
        parser.add_argument("--user-id", type=int, required=True, help="Existing active user whose actual permissions are measured.")
        parser.add_argument("--runs", type=int, default=5)
        parser.add_argument("--skip-seed", action="store_true", help="Compatibility flag; benchmarking is always read-only.")
        parser.add_argument("--props", type=int, help="Removed legacy seed option; rejected without database access.")
        parser.add_argument("--keep-data", action="store_true", help="Removed legacy seed option; rejected without database access.")
        parser.add_argument("--out", type=str, default=None)
        parser.add_argument("--deep-pages", type=str, default="")

    def _time_request(self, client, url):
        connection.queries_log.clear()
        with CaptureQueriesContext(connection) as ctx:
            t0 = time.perf_counter()
            response = client.get(url)
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return {
            "status": response.status_code,
            "ms": elapsed_ms,
            "bytes": len(response.content),
            "queries": len(ctx.captured_queries),
            "db_ms": round(sum(float(q["time"]) for q in ctx.captured_queries) * 1000.0, 2),
        }


    def _time_request_loop(self, client, first_url, page_size=100, max_pages=50):
        connection.queries_log.clear()
        with CaptureQueriesContext(connection) as ctx:
            t0 = time.perf_counter()
            total_bytes = 0
            status = None
            page = 1
            while page <= max_pages:
                url = first_url if page == 1 else f"{first_url}&page={page}"
                response = client.get(url)
                total_bytes += len(response.content)
                status = response.status_code
                try:
                    data = response.json()
                except Exception:
                    break
                if not isinstance(data, dict):
                    break
                rows = data.get("results") or []
                if len(rows) < page_size:
                    break
                page += 1
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return {
            "status": status,
            "ms": elapsed_ms,
            "bytes": total_bytes,
            "queries": len(ctx.captured_queries),
            "db_ms": round(sum(float(q["time"]) for q in ctx.captured_queries) * 1000.0, 2),
        }


    def _aggregate(self, samples):
        latencies = [s["ms"] for s in samples]
        return {
            "status": samples[0]["status"],
            "p50_ms": _percentile(latencies, 50),
            "p95_ms": _percentile(latencies, 95),
            "max_ms": round(max(latencies), 2),
            "mean_ms": round(sum(latencies) / len(latencies), 2),
            "payload_bytes_mean": round(sum(s["bytes"] for s in samples) / len(samples)),
            "payload_bytes_max": max(s["bytes"] for s in samples),
            "queries_mean": round(sum(s["queries"] for s in samples) / len(samples), 1),
            "queries_max": max(s["queries"] for s in samples),
            "db_ms_mean": round(sum(s["db_ms"] for s in samples) / len(samples), 2),
        }


    def _measure_existing(self, user_id, runs, deep_pages):
        from apps.accounts.models import CRMEntrySettings, User
        from apps.followups.models import FollowUp
        from apps.listings.models import PropertyFile
        from apps.properties.models import Property
        from apps.tasks.models import Task

        user = User.objects.filter(pk=user_id, is_active=True).first()
        if user is None:
            raise CommandError("An existing active --user-id is required; no account was created.")
        detail = Property.objects.filter(property_files__isnull=False).order_by("id").first()
        if detail is None:
            detail = Property.objects.order_by("id").first()
        if detail is None:
            raise CommandError("No properties exist to measure; prepare test data separately.")
        dataset = {
            "properties": Property.objects.count(),
            "listings": PropertyFile.objects.count(),
            "tasks": Task.objects.count(),
            "followups": FollowUp.objects.count(),
            "source": "existing",
        }
        query = quote("آپارتمان")
        paths = {
            "properties-list-p1000": "/properties/api/properties/?page_size=1000",
            "properties-list-page1-p20": "/properties/api/properties/?page=1&page_size=20",
            "properties-list-page50-p20": "/properties/api/properties/?page=50&page_size=20",
            "properties-search-p20": f"/properties/api/properties/?q={query}&page_size=20",
            "properties-detail": f"/properties/api/properties/{detail.pk}/",
            "listings-list-p1000": "/listings/api/listings/?page_size=1000",
            "listings-list-page1-p20": "/listings/api/listings/?page=1&page_size=20",
            "listings-search-p20": f"/listings/api/listings/?q={query}&page_size=20",
            "dashboard-analytics": "/common/api/analytics/dashboard/",
            "property-report": f"/api/reports/properties/{detail.pk}/",
        }
        for page in deep_pages:
            paths[f"properties-list-page{page}-p20"] = f"/properties/api/properties/?page={page}&page_size=20"
        loops = {"properties-list-all-100loop": "/properties/api/properties/?page_size=100"}
        # In-memory DRF authentication avoids writing a login session or last_login.
        # Every endpoint still evaluates this user's effective permissions and scope.
        client = APIClient(SERVER_NAME="localhost")
        client.force_authenticate(user=user)
        entry = client.get('/' + CRMEntrySettings.get_solo().path + '/')
        if entry.status_code != 302 or entry.get('Location') != '/accounts/login/':
            raise CommandError("The configured CRM entrance could not be opened; no measurements were taken.")
        results = {}
        for name, url in {**paths, **loops}.items():
            request = self._time_request_loop if name in loops else self._time_request
            request(client, url)
            results[name] = self._aggregate([request(client, url) for _ in range(runs)])
            if results[name]["status"] != 200:
                self.stderr.write(f"warning: {name} returned {results[name]['status']}")
        return dataset, results

    def handle(self, *args, **opts):
        if opts.get("props") is not None or opts.get("keep_data"):
            raise CommandError("Legacy benchmark seeding/cleanup was removed. Use existing data and --user-id; no data was changed.")
        user_id, runs = opts.get("user_id"), opts.get("runs", 5)
        if user_id is None or user_id < 1 or runs < 1:
            raise CommandError("--user-id and --runs must be positive; no data was changed.")
        raw_pages = [value.strip() for value in opts.get("deep_pages", "").split(",") if value.strip()]
        if any(not value.isdecimal() or int(value) < 1 for value in raw_pages):
            raise CommandError("--deep-pages must contain positive page numbers; no data was changed.")
        # Read endpoints can have incidental logging/cache writes. Roll back the
        # default DB transaction so a benchmark cannot leave business/history edits.
        with transaction.atomic():
            dataset, results = self._measure_existing(user_id, runs, [int(value) for value in raw_pages])
            transaction.set_rollback(True)
        report = {
            "meta": {
                "benchmark": "zaminex-existing-data-read-only",
                "generated_at": timezone.now().isoformat(),
                "django": django.get_version(),
                "dataset": dataset,
                "user_id": user_id,
                "runs": runs,
                "method": "In-memory authenticated DRF client; one discarded warm-up per path; default DB transaction rolled back.",
            },
            "results": results,
        }
        self.stdout.write(f"{'path':<28}{'p50 ms':>9}{'p95 ms':>9}{'max ms':>9}{'KB':>8}{'queries':>9}")
        for name, result in results.items():
            self.stdout.write(
                f"{name:<28}{result['p50_ms']:>9}{result['p95_ms']:>9}{result['max_ms']:>9}"
                f"{result['payload_bytes_mean'] / 1024:>8.1f}{result['queries_mean']:>9}"
            )
        destination = Path(opts.get("out") or Path(settings.BASE_DIR).parent / "benchmarks" / "reports" / "latest.json")
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        self.stdout.write(self.style.SUCCESS(f"report written: {destination}"))
