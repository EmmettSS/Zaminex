from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from apps.crm import models
from apps.crm.tests.phase4_support import Phase4FixtureMixin
from apps.tasks.models import Task


class InsightsTests(Phase4FixtureMixin, TestCase):
    def setUp(self):
        super().setUp()
        self.case = self.make_approved_case()
        self.listing = self.make_listing(self.case)
        self.inquiry = self.make_assigned_inquiry()
        today = timezone.localdate()
        self.range_query = f"?from={(today - timedelta(days=30)).isoformat()}&to={today.isoformat()}"

    def test_dashboard_requires_explicit_range(self):
        self.auth(self.admin)
        missing = self.client.get("/crm/api/dashboard/summary/")
        self.assertEqual(missing.status_code, 400, missing.content)
        invalid = self.client.get("/crm/api/dashboard/summary/?from=2026-10-30&to=2026-10-01")
        self.assertEqual(invalid.status_code, 400)
        ok = self.client.get(f"/crm/api/dashboard/summary/{self.range_query}")
        self.assertEqual(ok.status_code, 200, ok.content)
        self.assertEqual(ok.data["role"], "admin")
        keys = [metric["key"] for metric in ok.data["metrics"]]
        self.assertIn("active_listings", keys)
        self.assertIn("pending_reviews", keys)
        self.assertIn("finance", ok.data)
        self.assertNotEqual(ok.data["finance"].get("claimed"), None)

    def test_consultant_dashboard_is_priority_ordered_and_hides_team_totals(self):
        self.auth(self.agent)
        response = self.client.get(f"/crm/api/dashboard/summary/{self.range_query}")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data["role"], "consultant")
        self.assertEqual(response.data["team"], [])
        self.assertEqual(response.data["finance"], {})
        self.assertEqual(response.data["metrics"][0]["key"], "today_tasks")

    def test_range_manager_dashboard_exposes_team_table(self):
        self.auth(self.manager)
        response = self.client.get(f"/crm/api/dashboard/summary/{self.range_query}")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data["role"], "range_manager")
        names = [row["name"] for row in response.data["team"]]
        self.assertTrue(response.data["team"])
        self.assertIn(self.agent.get_full_name() or self.agent.username, names)
        row = response.data["team"][0]
        for column in ("active_listings", "new_leads", "overdue_followups", "calls", "viewings", "open_deals", "won_deals"):
            self.assertIn(column, row)

    def test_overdue_report_matches_authorized_task_list_for_all_roles(self):
        from apps.crm.services.access import scoped_task_queryset
        yesterday = timezone.now().date() - timedelta(days=1)
        for assignee, creator, status in (
            (self.agent, self.manager, Task.Status.IN_PROGRESS),
            (self.manager, self.admin, Task.Status.PENDING),
            (self.agent, self.manager, Task.Status.COMPLETED),
            (self.agent, self.manager, Task.Status.CANCELLED),
        ):
            Task.objects.create(title="آزمایشی تطبیق گزارش", assigned_to=assignee,
                                created_by=creator, due_date=yesterday, status=status)
        for user in (self.admin, self.manager, self.agent):
            with self.subTest(role=user.role):
                self.auth(user)
                response = self.client.get(f"/crm/api/dashboard/summary/{self.range_query}")
                self.assertEqual(response.status_code, 200, response.content)
                personal = response.data["role"] == "consultant"
                listed = self.client.get("/tasks/api/tasks/?page_size=1000" + ("&scope=mine" if personal else ""))
                self.assertEqual(listed.status_code, 200, listed.content)
                expected = sum(row["status"] in ("PENDING", "IN_PROGRESS") and row["due"] is not None and row["due"] < timezone.now().date().isoformat() for row in listed.data["results"])
                key = "overdue_tasks" if personal else "overdue_followups"
                metric = next(row for row in response.data["metrics"] if row["key"] == key)
                self.assertEqual(metric["value"], expected)
                all_rows = self.client.get("/tasks/api/tasks/?page_size=1000").data["results"]
                self.assertEqual(set(scoped_task_queryset(user).values_list("id", flat=True)),
                                 {row["id"] for row in all_rows})

    def test_reports_are_scoped_and_separate_finance_from_deal_value(self):
        self.auth(self.agent)
        self.assertEqual(self.client.get(f"/crm/api/reports/{self.range_query}").status_code, 403)
        self.auth(self.admin)
        response = self.client.get(f"/crm/api/reports/{self.range_query}")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertIn("funnel", response.data)
        self.assertIn("finance", response.data)
        self.assertEqual(response.data["deals"]["value_mixed"], False)
        self.assertEqual(response.data["funnel"]["contracts"], 0)
        self.assertEqual(response.data["finance"]["claimed"], "0")

    def test_pipelines_cover_five_boards_and_reject_unknown_kind(self):
        self.auth(self.admin)
        listing = self.client.get("/crm/api/pipelines/")
        self.assertEqual(listing.status_code, 200, listing.content)
        kinds = [item["kind"] for item in listing.data["available"]]
        self.assertEqual(kinds, ["leads", "listings", "inquiries", "deals", "contracts"])
        board = self.client.get("/crm/api/pipelines/listings/")
        self.assertEqual(board.status_code, 200, board.content)
        active = next(column for column in board.data["stages"] if column["code"] == "ACTIVE")
        self.assertEqual(active["count"], 1)
        card = active["cards"][0]
        self.assertIn("financials", card)
        self.assertEqual(card["transitions"][0]["to"], "PAUSED")
        self.assertEqual(self.client.get("/crm/api/pipelines/unknown/").status_code, 400)

    def test_stage_age_is_read_from_stage_history(self):
        entry = models.StageTransitionHistory.objects.create(
            subject_type="listing",
            subject_id=self.listing.pk,
            from_stage="DRAFT",
            to_stage="ACTIVE",
        )
        models.StageTransitionHistory.objects.filter(pk=entry.pk).update(
            changed_at=timezone.now() - timedelta(days=12)
        )
        self.auth(self.admin)
        board = self.client.get("/crm/api/pipelines/listings/")
        card = next(
            card
            for column in board.data["stages"]
            for card in column["cards"]
            if card["id"] == self.listing.pk
        )
        self.assertGreaterEqual(card["days_in_stage"], 11)

    def test_stall_threshold_comes_from_workflow_settings(self):
        settings_obj = models.WorkflowSettings.load()
        settings_obj.stall_threshold_days = 0
        settings_obj.save()
        self.auth(self.admin)
        board = self.client.get("/crm/api/pipelines/listings/")
        self.assertEqual(board.data["stall_threshold_days"], 0)
        active = next(column for column in board.data["stages"] if column["code"] == "ACTIVE")
        self.assertTrue(active["cards"][0]["stalled"])

    def test_duplicate_task_pipeline_is_retired_for_managers(self):
        self.auth(self.manager)
        self.assertEqual(self.client.get("/crm/api/pipelines/tasks/").status_code, 400)
        self.assertEqual(self.client.get("/tasks/api/tasks/?scope=mine").status_code, 200)

    def test_finance_does_not_enter_management_pipeline(self):
        self.auth(self.finance)
        self.assertEqual(self.client.get("/crm/api/pipelines/").status_code, 403)
        self.assertEqual(self.client.get("/crm/api/pipelines/contracts/").status_code, 403)

    def test_range_manager_can_monitor_authorized_cases(self):
        self.auth(self.manager)
        board = self.client.get("/crm/api/pipelines/listings/")
        self.assertEqual(board.status_code, 200, board.content)
        self.assertEqual(board.data["kind"], "listings")

    def test_manager_without_membership_cannot_see_another_ranges_listing(self):
        from apps.accounts.models import User
        other_manager = User.objects.create_user(username="isolated-manager-p4", role="RANGE_MANAGER")
        self.auth(other_manager)
        board = self.client.get("/crm/api/pipelines/listings/")
        self.assertEqual(board.status_code, 200, board.content)
        ids = {card["id"] for column in board.data["stages"] for card in column["cards"]}
        self.assertNotIn(self.listing.pk, ids)


class ConsultantPipelineTests(Phase4FixtureMixin, TestCase):
    def test_consultant_cannot_enter_pipeline_even_by_direct_api(self):
        self.auth(self.agent)
        self.assertEqual(self.client.get("/crm/api/pipelines/").status_code, 403)
        for kind in ("leads", "listings", "inquiries", "deals", "contracts", "tasks"):
            with self.subTest(kind=kind):
                self.assertEqual(self.client.get(f"/crm/api/pipelines/{kind}/").status_code, 403)
        self.assertEqual(self.client.get("/tasks/api/tasks/?scope=mine").status_code, 200)
