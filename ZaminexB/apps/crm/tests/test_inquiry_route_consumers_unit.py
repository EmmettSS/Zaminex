"""Responsibility consumers must never resurrect the obsolete inquiry assignee."""
from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.core.exceptions import ValidationError
from django.test import SimpleTestCase

from apps.crm.services import inquiry_workflow as workflow, inquiry_work_tasks as work
from apps.crm.services import followup_workflow as followups


class InquiryRouteConsumerUnitTests(SimpleTestCase):
    def inquiry(self):
        routes = Mock()
        routes.exists.return_value = False
        routes.select_related.return_value = []
        return SimpleNamespace(pk=12, assigned_to_id=7, assigned_to=SimpleNamespace(username='obsolete', get_full_name=lambda: ''),
            sales_range_id=None, created_by_id=99, lead_status='ACCEPTED', acceptance_status='ACCEPTED',
            range_routes=routes, status='ACTIVE', needs_confirmed_at=None)

    def test_stage_responsible_without_routes_never_names_obsolete_assignee(self):
        self.assertNotIn('obsolete', workflow.inquiry_stage_responsible(self.inquiry(), 'matching'))

    def test_accepted_owner_without_routes_is_rejected(self):
        with self.assertRaises(ValidationError):
            workflow._accepted_owner(self.inquiry())

    @patch('apps.crm.services.range_routing.inquiry_route_scope')
    @patch.object(workflow.models.Inquiry.objects, 'filter')
    @patch.object(workflow, 'user_is_general_manager', return_value=False)
    def test_global_assignee_is_not_owner(self, manager, query, scope):
        query.return_value.filter.return_value.exists.return_value = False
        self.assertFalse(workflow.can_manage_inquiry(SimpleNamespace(pk=7), self.inquiry()))

    @patch.object(workflow, 'inquiry_stage', return_value='matching')
    @patch.object(work.Task.objects, 'filter')
    @patch('apps.crm.services.make_task')
    def test_no_route_does_not_create_global_main_task(self, make_task, query, stage):
        self.assertIsNone(work.sync_main_inquiry_task(self.inquiry(), SimpleNamespace(pk=1)))
        make_task.assert_not_called()

    @patch.object(followups, 'user_is_general_manager', return_value=False)
    def test_unrelated_global_assignee_cannot_complete_followup(self, manager):
        followup = SimpleNamespace(consultant_id=8, inquiry=self.inquiry(), inquiry_id=12,
            range_route_id=None, introduction_id=None)
        self.assertFalse(followups._can_complete_followup(SimpleNamespace(pk=7), followup))
