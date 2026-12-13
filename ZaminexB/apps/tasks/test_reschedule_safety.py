from datetime import timedelta
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from apps.common.testing import CRMAPIClient as APIClient
from .models import Task


class TaskRescheduleSafetyTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.agent = User.objects.create_user(username='task-safety-agent', role='AGENT')
        self.admin = User.objects.create_user(username='task-safety-admin', role='ADMIN')
        self.client = APIClient()
        self.client.force_authenticate(self.agent)
        self.task = Task.objects.create(title='آزمایشی شخصی', task_type=Task.TaskType.ADMINISTRATIVE, created_by=self.agent, assigned_to=self.agent, due_date=timezone.localdate())

    def test_self_created_task_can_be_postponed_with_audit(self):
        target = timezone.now() + timedelta(days=3)
        response = self.client.post(f'/tasks/api/tasks/{self.task.pk}/reschedule/', {'due_at': target.isoformat(), 'reason': 'آزمایشی', 'expected_updated_at': self.task.updated_at.isoformat()}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.task.refresh_from_db()
        self.assertEqual(self.task.due_at, target)
        self.assertEqual(self.task.reschedule_history[-1]['reason'], 'آزمایشی')

    def test_assignee_cannot_postpone_manager_task(self):
        self.task.created_by = self.admin
        self.task.save()
        response = self.client.post(f'/tasks/api/tasks/{self.task.pk}/reschedule/', {'due_at': (timezone.now() + timedelta(days=3)).isoformat(), 'reason': 'آزمایشی'}, format='json')
        self.assertEqual(response.status_code, 403)

    def test_patch_due_date_rejected(self):
        response = self.client.patch(f'/tasks/api/tasks/{self.task.pk}/', {'due_date': '2030-01-01'}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_reschedule_requires_reason_and_future_date(self):
        response = self.client.post(f'/tasks/api/tasks/{self.task.pk}/reschedule/', {'due_date': timezone.localdate().isoformat(), 'reason': ''}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_work_status_uses_tehran_date_and_excludes_closed_tasks(self):
        from datetime import datetime
        from unittest.mock import patch
        from zoneinfo import ZoneInfo
        now = datetime(2026, 11, 7, 21, 0, tzinfo=ZoneInfo('UTC'))
        self.task.delete()
        rows = {}
        for key, due, state in [('overdue', '2026-11-07', 'PENDING'), ('today', '2026-11-08', 'IN_PROGRESS'), ('upcoming', '2026-11-09', 'PENDING'), ('completed', '2026-11-08', 'COMPLETED'), ('cancelled', '2026-11-08', 'CANCELLED')]:
            rows[key] = Task.objects.create(title='آزمایشی '+key, created_by=self.agent, assigned_to=self.agent, due_date=due, status=state).pk
        with patch('apps.tasks.views.timezone.now', return_value=now):
            for bucket, expected in [('overdue', ['overdue']), ('today', ['today']), ('upcoming', ['upcoming']), ('open', ['overdue', 'today', 'upcoming']), ('completed', ['completed']), ('all', list(rows))]:
                response = self.client.get('/tasks/api/tasks/', {'workStatus': bucket})
                self.assertEqual(response.status_code, 200)
                self.assertEqual({item['id'] for item in response.data['results']}, {rows[key] for key in expected})

    def test_generated_type_cannot_be_changed_to_bypass_deadline_policy(self):
        self.task.task_type = Task.TaskType.VIEWING
        self.task.save()
        response = self.client.patch(f'/tasks/api/tasks/{self.task.pk}/', {'task_type': Task.TaskType.ADMINISTRATIVE}, format='json')
        self.assertEqual(response.status_code, 400, response.data)
        self.task.refresh_from_db()
        self.assertEqual(self.task.task_type, Task.TaskType.VIEWING)

    def test_explicit_manual_viewing_task_can_be_postponed(self):
        self.task.task_type = Task.TaskType.VIEWING
        self.task.source = 'manual'
        self.task.save()
        response = self.client.post(f'/tasks/api/tasks/{self.task.pk}/reschedule/', {'due_at': (timezone.now() + timedelta(days=3)).isoformat(), 'reason': 'آزمایشی'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)

    def test_workflow_source_cannot_be_detached_to_enable_postponement(self):
        self.task.source = 'workflow'
        self.task.save()
        response = self.client.patch(f'/tasks/api/tasks/{self.task.pk}/', {'source': 'manual', 'task_type': Task.TaskType.DOCUMENT}, format='json')
        self.assertEqual(response.status_code, 400, response.data)
        response = self.client.post(f'/tasks/api/tasks/{self.task.pk}/reschedule/', {'due_at': (timezone.now() + timedelta(days=3)).isoformat(), 'reason': 'آزمایشی'}, format='json')
        self.assertEqual(response.status_code, 403)

    def test_api_create_records_manual_source_and_ignores_source_input(self):
        response = self.client.post('/tasks/api/tasks/', {'title': 'آزمایشی دستی', 'assigned_to': self.agent.pk, 'dueAt': (timezone.now() + timedelta(days=2)).isoformat(), 'task_type': Task.TaskType.VIEWING, 'source': 'workflow'}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        task = Task.objects.get(pk=response.data['id'])
        self.assertEqual(task.source, Task.Source.MANUAL)
        self.assertTrue(response.data['canReschedule'])

    def test_today_elapsed_hour_is_overdue_in_list_and_summary(self):
        from datetime import datetime
        from zoneinfo import ZoneInfo
        from unittest.mock import patch
        now = datetime(2030, 1, 1, 3, 30, tzinfo=ZoneInfo('UTC'))
        self.task.due_date = now.date()
        self.task.due_at = now - timedelta(hours=1)
        self.task.status = 'IN_PROGRESS'
        self.task.save()
        with patch('django.utils.timezone.now', return_value=now):
            response = self.client.get('/tasks/api/tasks/', {'workStatus':'overdue'})
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual([row['id'] for row in response.data['results']], [self.task.pk])
            self.assertTrue(response.data['results'][0]['isOverdue'])
            self.assertIsNotNone(response.data['results'][0]['dueAt'])
            summary = self.client.get('/tasks/api/tasks/summary/')
            self.assertEqual(summary.status_code, 200)
            self.assertEqual(summary.data['overdue'], 1)

    def test_create_requires_hour_and_preserves_exact_instant(self):
        base = {'title':'آزمایشی ساعت', 'assigned_to':self.agent.pk, 'task_type':'ADMINISTRATIVE'}
        missing = self.client.post('/tasks/api/tasks/', {**base, 'due_date':'2030-01-01'}, format='json')
        self.assertEqual(missing.status_code, 400)
        response = self.client.post('/tasks/api/tasks/', {**base, 'dueAt':'2030-01-01T02:30:00Z'}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        row = Task.objects.get(pk=response.data['id'])
        self.assertEqual(row.due_at.hour, 2)
        self.assertEqual(row.due_at.minute, 30)

    def test_reschedule_later_in_same_day_is_allowed(self):
        self.task.due_at = timezone.now() + timedelta(minutes=10)
        self.task.due_date = timezone.localdate()
        self.task.save()
        target = self.task.due_at + timedelta(minutes=10)
        response = self.client.post(f'/tasks/api/tasks/{self.task.pk}/reschedule/', {'due_at':target.isoformat(), 'reason':'آزمایشی زمان دقیق'},format='json')
        self.assertEqual(response.status_code,200,response.data)
        self.task.refresh_from_db()
        self.assertEqual(self.task.due_at,target)
