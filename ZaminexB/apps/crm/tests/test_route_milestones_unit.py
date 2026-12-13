from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import SimpleTestCase

from apps.crm.services import range_work
from apps.followups.models import FollowUpStatus
from apps.tasks.models import Task


class RouteMilestoneUnitTests(SimpleTestCase):
    def records(self):
        followup = SimpleNamespace(status=FollowUpStatus.SCHEDULED, version=2, save=Mock())
        task = SimpleNamespace(status=Task.Status.IN_PROGRESS, save=Mock())
        return followup, task

    def test_completes_followup_and_task_with_actor_result_and_timestamps(self):
        followup, task = self.records()
        actor = object()
        range_work.settle_work_pair(followup, task, actor, success=True, reason='ثبت عرضه انجام شد')
        self.assertEqual(followup.status, FollowUpStatus.COMPLETED)
        self.assertEqual(task.status, Task.Status.COMPLETED)
        self.assertEqual(followup.version, 3)
        self.assertIs(task.resolved_by, actor)
        self.assertEqual(task.resolution_reason, 'ثبت عرضه انجام شد')
        self.assertEqual(followup.completed_at, task.completed_at)

    def test_finished_history_is_not_rewritten_by_repeated_completion(self):
        followup, task = self.records()
        followup.status = FollowUpStatus.COMPLETED
        task.status = Task.Status.CANCELLED
        range_work.settle_work_pair(followup, task, None, success=True)
        followup.save.assert_not_called()
        task.save.assert_not_called()

    def test_draft_and_paused_supply_do_not_finish_registration_work(self):
        for status in ['DRAFT', 'PAUSED']:
            listing = SimpleNamespace(status=status, range_routes=Mock())
            range_work.complete_supply_registration(listing, None)
            listing.range_routes.select_for_update.assert_not_called()

    def test_publication_finishes_only_the_current_active_assignment(self):
        route = object()
        listing = SimpleNamespace(status='ACTIVE', assigned_to_id=7, range_routes=Mock())
        query = listing.range_routes.select_for_update.return_value
        query.filter.return_value.order_by.return_value = [route]
        with patch.object(range_work, 'complete_route_milestone') as finish:
            range_work.complete_supply_registration(listing, 'actor')
        query.filter.assert_called_once_with(criteria_active=True, state='ASSIGNED', assigned_to_id=7)
        finish.assert_called_once_with(route, 'actor', outcome='ثبت و انتشار فایل عرضه انجام شد.')

    def test_registration_completion_records_a_result_without_an_introduction(self):
        followup, task = self.records()
        route = SimpleNamespace(inquiry_id=None, assigned_to_id=7, task_id=13)
        with patch.object(range_work.FollowUp.objects, 'select_for_update') as followups, patch.object(range_work.Task.objects, 'select_for_update') as tasks:
            followups.return_value.filter.return_value.order_by.return_value.first.return_value = followup
            tasks.return_value.filter.return_value.first.return_value = task
            range_work.complete_route_milestone(route, 'actor', outcome='ثبت عرضه انجام شد')
        self.assertEqual(followup.outcome, 'ثبت عرضه انجام شد')
        self.assertEqual(followup.result_source, 'supply_registered')
        self.assertEqual(task.status, Task.Status.COMPLETED)
        tasks.return_value.filter.assert_called_once_with(pk=13, source='workflow', workflow_purpose='SUPPLY_ROUTE', assigned_to_id=7)

    def test_introduction_completion_retains_the_exact_introduction_for_search_cycles(self):
        followup, task = self.records()
        route = SimpleNamespace(inquiry_id=61, assigned_to_id=7, task_id=13)
        intro = object()
        with patch.object(range_work.FollowUp.objects, 'select_for_update') as followups, patch.object(range_work.Task.objects, 'select_for_update') as tasks:
            followups.return_value.filter.return_value.order_by.return_value.first.return_value = followup
            tasks.return_value.filter.return_value.first.return_value = task
            range_work.complete_route_milestone(route, None, outcome='۲ ملک معرفی شد', introduction=intro)
        self.assertIs(task.workflow_introduction, intro)
        self.assertEqual(followup.result_source, 'introduction')
        self.assertEqual(followup.outcome, '۲ ملک معرفی شد')

    def test_introduction_completion_does_not_create_missing_work(self):
        route = SimpleNamespace(inquiry_id=61, assigned_to_id=7, task_id=None)
        with patch.object(range_work.FollowUp.objects, 'select_for_update') as followups, patch.object(range_work.Task.objects, 'select_for_update') as tasks:
            followups.return_value.filter.return_value.order_by.return_value.first.return_value = None
            range_work.complete_route_milestone(route, None, outcome='معرفی ثبت شد', introduction=object())
        tasks.assert_not_called()

    def test_search_does_not_restart_while_a_response_visit_or_deal_is_active(self):
        from apps.crm.models import Introduction, Viewing, Deal
        route = SimpleNamespace(inquiry_id=61, deal_type_id=3, district_id=4)
        for open_intro, visit, deal, expected in [(True, False, False, True), (False, True, False, True), (False, False, True, True), (False, False, False, False)]:
            with self.subTest(open_intro=open_intro, visit=visit, deal=deal):
                with patch.object(Introduction.objects, 'filter') as intros, patch.object(Viewing.objects, 'filter') as visits, patch.object(Deal.objects, 'filter') as deals:
                    intros.return_value.filter.return_value.exclude.return_value.exists.return_value = open_intro
                    visits.return_value.exclude.return_value.exists.return_value = visit
                    deals.return_value.exclude.return_value.exists.return_value = deal
                    self.assertEqual(range_work.route_has_active_introduction(route), expected)

    def test_cancelled_work_does_not_acquire_a_new_success_result(self):
        followup, task = self.records()
        followup.status = FollowUpStatus.COMPLETED
        followup.result_source = 'manual'
        task.status = Task.Status.CANCELLED
        route = SimpleNamespace(inquiry_id=61, assigned_to_id=7, task_id=13)
        with patch.object(range_work.FollowUp.objects, 'select_for_update') as followups, patch.object(range_work.Task.objects, 'select_for_update') as tasks:
            followups.return_value.filter.return_value.order_by.return_value.first.return_value = followup
            tasks.return_value.filter.return_value.first.return_value = task
            range_work.complete_route_milestone(route, None, outcome='معرفی تازه', introduction=object())
        followup.save.assert_not_called()
        task.save.assert_not_called()

