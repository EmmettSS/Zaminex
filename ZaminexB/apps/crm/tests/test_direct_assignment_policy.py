from datetime import timedelta
from zoneinfo import ZoneInfo
from unittest.mock import patch, Mock, PropertyMock
from django.test import SimpleTestCase
from django.utils import timezone
from django.core.exceptions import PermissionDenied, ValidationError
from apps.crm.services.supply_workflow import CaseVersionConflict
from apps.crm import models, services


class DirectAssignmentPolicyTests(SimpleTestCase):
    def test_expert_cannot_request_property_extension(self):
        subject = models.PropertyRegistrationRequest(assigned_to_id=7, sales_range_id=3, acceptance_status='ACCEPTED', due_at=timezone.now()-timedelta(days=1))
        with patch.object(services, 'can_manage_sales_range', return_value=False), patch.object(services, 'user_is_general_manager', return_value=False):
            with self.assertRaises(PermissionDenied):
                services.request_extension(subject, type('Actor', (), {'pk': 7})(), timezone.now()+timedelta(days=2), 'آزمایشی')

    def test_inquiry_global_extension_is_retired_even_for_a_system_manager(self):
        from apps.accounts.models import User
        actor = User(pk=8, is_active=True, is_superuser=True)
        subject = models.Inquiry(pk=1, assigned_to_id=7, sales_range_id=3, lead_status='ACCEPTED', status='ACTIVE', version=5)
        with patch.object(models.Inquiry, 'save') as save, patch.object(models.AssignmentRescheduleRequest.objects, 'create') as create:
            with self.assertRaisesMessage(ValidationError, 'هر محله'):
                services.request_extension(subject, actor, timezone.now()+timedelta(days=2), 'آزمایشی', {'version':5})
            save.assert_not_called(); create.assert_not_called()

    def test_manager_deadline_is_final_and_updates_linked_task(self):
        for model in (models.PropertyRegistrationRequest,):
            with self.subTest(model=model.__name__):
                actor = Mock(pk=8)
                expert = Mock(pk=7)
                old_due = timezone.now() - timedelta(days=1)
                due = timezone.now() + timedelta(days=2)
                subject = model(pk=1, assigned_to_id=7, sales_range_id=3, acceptance_status='ACCEPTED',
                                lead_status='ACCEPTED', status='ACTIVE', due_at=old_due, version=5, code='آزمایشی')
                # ORM persistence and notification are external boundaries; exercise the real policy.
                manager = Mock()
                with patch.object(services, 'user_is_general_manager', return_value=False), \
                     patch.object(services, 'can_manage_sales_range', return_value=True), \
                     patch.object(model, 'save'), \
                     patch.object(model, 'assigned_to', new_callable=PropertyMock, return_value=expert), \
                     patch.object(model, 'reschedule_requests', new_callable=PropertyMock, return_value=manager), \
                     patch.object(models.AssignmentRescheduleRequest.objects, 'create', side_effect=lambda **kwargs: models.AssignmentRescheduleRequest(**{k:v for k,v in kwargs.items() if k not in ('requested_by','decided_by')})) as create, \
                     patch.object(services.Task.objects, 'filter') as tasks, \
                     patch.object(models.AppraisalCycle.objects, 'filter'), \
                     patch.object(services, 'history') as history, \
                     patch.object(services, 'notify_workflow_event') as notify:
                    row = services.request_extension(subject, actor, due, 'آزمایشی', {'version':5})
                    self.assertEqual(row.status, 'APPROVED')
                    self.assertEqual(subject.due_at, due)
                    self.assertEqual(subject.version, 6)
                    self.assertEqual(create.call_args.kwargs['decided_by'], actor)
                    tasks.return_value.filter.assert_called_once_with(assigned_to_id=7, status__in=[services.Task.Status.PENDING, services.Task.Status.IN_PROGRESS])
                    update = tasks.return_value.filter.return_value.update
                    update.assert_called_once()
                    self.assertEqual(update.call_args.kwargs['due_date'], timezone.localtime(due, ZoneInfo("Asia/Tehran")).date())
                    self.assertEqual(update.call_args.kwargs['due_at'], due)
                    self.assertIsNotNone(update.call_args.kwargs['updated_at'])
                    history.assert_called_once_with(subject, models.AssignmentHistory.Action.EXTENSION_APPROVED, actor,
                                                    reason='آزمایشی', old_due_at=old_due, new_due_at=due)
                    notify.assert_called_once()

    def test_stale_version_and_invalid_dates_do_not_write(self):
        subject = models.PropertyRegistrationRequest(pk=1, assigned_to_id=7, lead_status='ACCEPTED', status='ACTIVE', version=5)
        with patch.object(services, 'user_is_general_manager', return_value=True), patch.object(models.PropertyRegistrationRequest, 'save') as save:
            with self.assertRaises(CaseVersionConflict):
                services.request_extension(subject, Mock(pk=8), timezone.now()+timedelta(days=1), '', {'version':4})
            for value in ('', 'invalid', timezone.now()-timedelta(days=1)):
                with self.assertRaises(ValidationError):
                    services.request_extension(subject, Mock(pk=8), value, '', {'version':5})
            subject.status = 'CLOSED'
            with self.assertRaises(ValidationError):
                services.request_extension(subject, Mock(pk=8), timezone.now()+timedelta(days=1), '', {'version':5})
            save.assert_not_called()

    def test_legacy_pending_inquiry_has_no_acceptance_stage(self):
        from apps.crm.services.stages import pipeline_stage
        subject = models.Inquiry(pk=1, assigned_to_id=7, lead_status='ACCEPTED', acceptance_status='PENDING', status='ACTIVE')
        with patch.object(models.Inquiry, 'deals', new_callable=PropertyMock) as deals, patch.object(models.Inquiry, 'introductions', new_callable=PropertyMock) as introductions:
            deals.return_value.filter.return_value.exists.return_value = False
            introductions.return_value.filter.return_value.exists.return_value = False
            self.assertEqual(pipeline_stage(subject), 'NEEDS')

    def test_neither_subject_can_create_a_withdrawal_request(self):
        for model in (models.PropertyRegistrationRequest, models.Inquiry):
            with self.subTest(model=model.__name__):
                subject = model(pk=1, assigned_to_id=7, acceptance_status='ACCEPTED')
                manager = Mock()
                manager.filter.return_value.exists.return_value = False
                with patch.object(model, 'withdrawal_requests', new_callable=PropertyMock, return_value=manager), patch.object(models.ConsultantWithdrawalRequest.objects, 'create', side_effect=AssertionError('A withdrawal request must never be created')):
                    with self.assertRaises(PermissionDenied):
                        services.request_withdrawal(subject, Mock(pk=7), 'آزمایشی')

    def test_obsolete_decision_settings_are_absent_from_api_and_admin(self):
        from apps.crm.serializers import WorkflowSettingsSerializer
        from apps.crm.admin import WorkflowSettingsAdmin
        for name in ('assignment_waiting_hours', 'extension_decision_note_required', 'withdrawal_decision_note_required'):
            self.assertNotIn(name, WorkflowSettingsSerializer().fields)
            self.assertIn(name, WorkflowSettingsAdmin.exclude)
