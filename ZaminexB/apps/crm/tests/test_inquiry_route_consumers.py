from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import User
from apps.crm import models
from apps.crm.services import inquiry_workflow, inquiry_work_tasks, followup_workflow
from apps.followups.models import FollowUp
from apps.tasks.models import Task
from . import test_range_routing as fixtures
from . import test_route_milestones as milestone_fixtures


class InquiryRouteConsumerTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        fixtures.RangeRoutingTests.setUpTestData.__func__(cls)

    def test_draft_creation_does_not_assign_global_owner_or_create_reception_work(self):
        from apps.crm.models import WorkflowSettings
        settings, _ = WorkflowSettings.objects.get_or_create(pk=1)
        settings.auto_accept_inquiries = True
        settings.save()
        inquiry = inquiry_workflow.create_inquiry(self.actor, {'contact': self.contact.pk})
        self.assertIsNone(inquiry.assigned_to_id)
        self.assertIsNone(inquiry.sales_range_id)
        self.assertEqual(inquiry.lead_status, 'PENDING')
        self.assertFalse(inquiry.range_routes.exists())
        self.assertFalse(Task.objects.filter(inquiry=inquiry).exists())

    def test_global_assignment_payload_is_rejected_for_draft(self):
        with self.assertRaises(ValidationError):
            inquiry_workflow.create_inquiry(self.actor, {'contact': self.contact.pk, 'assigned_to': self.actor.pk,
                'due_at': (timezone.now() + timezone.timedelta(days=1)).isoformat()})

    def test_old_single_owner_task_is_cancelled_and_not_recreated(self):
        inquiry = models.Inquiry.objects.create(contact=self.contact, assigned_to=self.actor,
            lead_status='ACCEPTED', acceptance_status='ACCEPTED')
        task = Task.objects.create(inquiry=inquiry, assigned_to=self.actor, created_by=self.actor, title='آزمایشی قدیمی',
            source=Task.Source.WORKFLOW, workflow_purpose=Task.WorkflowPurpose.MAIN_INQUIRY,
            due_date=timezone.localdate())
        inquiry_work_tasks.sync_main_inquiry_task(inquiry, self.actor)
        task.refresh_from_db()
        self.assertEqual(task.status, Task.Status.CANCELLED)
        self.assertEqual(Task.objects.filter(inquiry=inquiry).count(), 1)

    def test_followup_authority_is_limited_to_its_exact_route(self):
        inquiry, listing, intro = milestone_fixtures.RouteMilestoneDatabaseTests.prepare(self)
        route = inquiry.range_routes.get(district=self.a)
        unrelated = User.objects.create_user(username='unrelated-obsolete-test', role='AGENT')
        inquiry.assigned_to = unrelated
        inquiry.save(update_fields=['assigned_to'])
        followup = FollowUp.objects.get(inquiry=inquiry, responsibility=route.responsibility, status='scheduled')
        followup.consultant = unrelated
        followup.save(update_fields=['consultant'])
        with patch.object(followup_workflow, 'user_is_general_manager', return_value=False):
            self.assertTrue(followup_workflow._can_complete_followup(self.actor, followup))
            self.assertFalse(followup_workflow._can_complete_followup(unrelated, followup))
            outside = User.objects.create_user(username='outside-route-test', role='AGENT')
            self.r2.members.add(outside)
            self.assertFalse(followup_workflow._can_complete_followup(outside, followup))
        self.assertNotIn(unrelated.username, inquiry_workflow.inquiry_stage_responsible(inquiry, 'matching'))
        route.responsibility.active = False
        route.responsibility.save(update_fields=['active'])
        with patch.object(followup_workflow, 'user_is_general_manager', return_value=False):
            self.assertFalse(followup_workflow._can_complete_followup(self.actor, followup))

    def test_close_reviewers_use_matching_route_and_effective_permission(self):
        inquiry, listing, intro = milestone_fixtures.RouteMilestoneDatabaseTests.prepare(self)
        allowed = User.objects.create_user(username='closing-route-manager', role='RANGE_MANAGER')
        unrelated = User.objects.create_user(username='closing-other-manager', role='RANGE_MANAGER')
        self.r1.managers.add(allowed)
        self.r2.managers.add(unrelated)
        self.assertEqual(inquiry_workflow._inquiry_close_reviewers(inquiry, listing, inquiry.preferences.get().pk), [allowed])
        with patch.object(inquiry_workflow, 'has_permission', return_value=False):
            self.assertEqual(inquiry_workflow._inquiry_close_reviewers(inquiry, listing, inquiry.preferences.get().pk), [])

    def test_responsibility_followup_continuation_keeps_exact_need_and_task(self):
        inquiry, listing, intro = milestone_fixtures.RouteMilestoneDatabaseTests.prepare(self)
        route = inquiry.range_routes.get(district=self.a)
        followup = FollowUp.objects.get(responsibility=route.responsibility, status='scheduled')
        previous_task = followup.linked_task
        unrelated = User.objects.create_user(username='stale-continuation-owner-test', role='AGENT')
        followup.consultant = unrelated
        followup.save(update_fields=['consultant'])
        completed, changed, continuation = followup_workflow.complete_follow_up(
            followup.pk, self.actor, {'version': followup.version, 'outcome': 'تماس آزمایشی',
                'next_action': 'جست‌وجوی مجدد آزمایشی',
                'next_action_at': (timezone.now() + timezone.timedelta(days=2)).isoformat()})
        self.assertTrue(changed)
        self.assertEqual(completed.status, 'completed')
        self.assertEqual(continuation.responsibility_id, route.responsibility_id)
        self.assertEqual(continuation.purpose, FollowUp.Purpose.RANGE_ROUTE)
        self.assertEqual(continuation.origin, FollowUp.Origin.AUTOMATIC)
        self.assertIsNotNone(continuation.linked_task_id)
        self.assertNotEqual(continuation.linked_task_id, previous_task.pk)
        self.assertEqual(continuation.consultant_id, self.actor.pk)
        self.assertEqual(continuation.linked_task.assigned_to_id, self.actor.pk)
        route.responsibility.refresh_from_db(); route.refresh_from_db(); previous_task.refresh_from_db()
        self.assertEqual(previous_task.status, Task.Status.COMPLETED)
        self.assertEqual(route.responsibility.task_id, continuation.linked_task_id)
        self.assertEqual(route.task_id, continuation.linked_task_id)
        self.assertEqual(continuation.linked_task.workflow_purpose, Task.WorkflowPurpose.INQUIRY_ROUTE)
