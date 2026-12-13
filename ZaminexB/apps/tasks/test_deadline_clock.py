from datetime import timedelta
from unittest.mock import patch
from django.test import SimpleTestCase
from django.utils import timezone
from .models import Task

class DeadlineClockTests(SimpleTestCase):
    def test_today_six_am_is_overdue_after_six(self):
        now = timezone.now()
        task = Task(status='IN_PROGRESS', due_date=now.date())
        task.due_at = now - timedelta(hours=1)
        with patch('django.utils.timezone.now', return_value=now):
            self.assertTrue(task.is_overdue())

    def test_completed_task_never_overdue(self):
        task = Task(status='COMPLETED', due_date=timezone.localdate())
        task.due_at = timezone.now() - timedelta(hours=1)
        self.assertFalse(task.is_overdue())

    def test_create_requires_clock_and_keeps_tehran_time(self):
        from .serializers import TaskSerializer
        missing = TaskSerializer(data={'title':'آزمایشی', 'due_date':'2030-01-01'})
        self.assertFalse(missing.is_valid())
        self.assertIn('due_at', missing.errors)
        value = TaskSerializer(data={'title':'آزمایشی', 'dueAt':'2030-01-01T06:00:00+03:30'})
        self.assertTrue(value.is_valid(), value.errors)
        self.assertEqual(value.validated_data['due_at'].hour, 2)
        self.assertEqual(value.validated_data['due_at'].minute, 30)

    def test_date_without_hour_does_not_silently_become_midnight(self):
        from .serializers import TaskSerializer
        value = TaskSerializer(data={'title':'آزمایشی','dueAt':'2030-01-01'})
        self.assertFalse(value.is_valid())

    def test_serializer_returns_stored_hour(self):
        from .serializers import TaskSerializer
        deadline = timezone.now()
        task = Task(due_at=deadline, due_date=deadline.date())
        self.assertEqual(TaskSerializer().get_dueAt(task), deadline.isoformat())

    def test_legacy_followup_uses_its_real_time(self):
        from apps.followups.models import FollowUp
        from .deadlines import exact_deadline
        task = Task(pk=1, due_date=timezone.localdate())
        followup = FollowUp(pk=1, linked_task=task, scheduled_at=timezone.now())
        self.assertEqual(exact_deadline(task), followup.scheduled_at)

    def test_query_compiles_with_same_day_overdue_filter(self):
        from .deadlines import with_deadline, overdue_condition
        query = with_deadline(Task.objects.all()).filter(overdue_condition()).query
        self.assertIn('COALESCE', str(query))

    def test_personal_task_can_move_later_within_same_day(self):
        from unittest.mock import Mock
        from .services import reschedule_task
        now = timezone.now()
        task = Task(pk=9, status='PENDING', due_date=timezone.localdate(), due_at=now + timedelta(minutes=10))
        task.save = Mock()
        target = now + timedelta(minutes=20)
        with patch('apps.tasks.services.Task.objects.select_for_update') as query, patch('apps.tasks.services.can_reschedule_task', return_value=True), patch('django.utils.timezone.now', return_value=now):
            query.return_value.get.return_value = task
            result = reschedule_task.__wrapped__(9, Mock(pk=1), {'due_at':target.isoformat(), 'reason':'آزمایشی'})
        self.assertEqual(result.due_at,target)
        from django.utils.dateparse import parse_datetime
        self.assertEqual(parse_datetime(result.reschedule_history[-1]['to']),target)
        self.assertIn('due_at',task.save.call_args.kwargs['update_fields'])

    def test_workflow_task_creation_keeps_supplied_hour(self):
        from unittest.mock import Mock
        from apps.crm.services import make_task
        target = timezone.now() + timedelta(hours=2)
        with patch('apps.crm.services.Task.objects.create') as create, patch('apps.crm.models.WorkflowSettings.load') as settings:
            settings.return_value.automatic_tasks_enabled = True
            make_task('آزمایشی', Mock(is_active=True), Mock(), target)
        self.assertEqual(create.call_args.kwargs['due_at'], target)
