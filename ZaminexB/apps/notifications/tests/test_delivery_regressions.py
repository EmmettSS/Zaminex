from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import User
from apps.common.testing import CRMAPIClient
from apps.notifications.models import Notification
from apps.notifications.services import notify_users


class DeliveryRegressionTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user(username='delivery-admin', role='ADMIN')
        self.agent = User.objects.create_user(username='delivery-agent', role='AGENT')
        self.client = CRMAPIClient()

    def test_new_delivery_invalidates_an_already_cached_poll(self):
        self.client.force_authenticate(self.agent)
        self.assertEqual(self.client.get('/common/api/notifications/').data['unreadCount'], 0)
        notify_users([self.agent], notification_type='task_assigned', title='آزمایشی', message='')
        response = self.client.get('/common/api/notifications/')
        self.assertEqual(response.data['unreadCount'], 1)
        self.assertEqual(response.data['notifications'][0]['title'], 'آزمایشی')

    def test_manual_assignment_notifies_assignee_once_but_not_on_unrelated_edit(self):
        self.client.force_authenticate(self.admin)
        response = self.client.post('/tasks/api/tasks/', {
            'title': 'آزمایشی ارجاع', 'assigned_to': self.agent.pk,
            'due_at': (timezone.now() + timezone.timedelta(days=2)).isoformat(), 'task_type': 'ADMINISTRATIVE',
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        note = Notification.objects.get(user=self.agent)
        self.assertEqual(note.metadata['subject_type'], 'TASK')
        self.assertEqual(note.metadata['actor_id'], self.admin.pk)
        self.assertEqual(note.metadata['subject_id'], response.data['id'])
        changed = self.client.patch(f"/tasks/api/tasks/{response.data['id']}/", {'description': 'آزمایشی ویرایش'}, format='json')
        self.assertEqual(changed.status_code, 200, changed.data)
        self.assertEqual(Notification.objects.filter(user=self.agent).count(), 1)

    def test_followup_delivery_refreshes_poll_and_has_exact_link(self):
        from apps.crm.services.followup_workflow import create_follow_up
        from django.contrib.auth.models import Group, Permission
        read_group = Group.objects.create(name="آزمایشی خواندن پیگیری اعلان")
        read_group.permissions.add(Permission.objects.get(codename="followup.view"))
        self.agent.groups.add(read_group)
        from datetime import timedelta
        self.client.force_authenticate(self.agent)
        self.client.get('/common/api/notifications/')
        followup, _ = create_follow_up(self.admin, {
            'title': 'آزمایشی پیگیری', 'consultant': self.agent,
            'scheduled_at': timezone.now() + timedelta(days=2), 'contact_name': 'آزمایشی',
        })
        response = self.client.get('/common/api/notifications/')
        self.assertEqual(response.data['unreadCount'], 1)
        self.assertEqual(response.data['notifications'][0]['metadata']['subject_id'], followup.pk)
        self.assertEqual(response.data['notifications'][0]['metadata']['subject_type'], 'FOLLOWUP')
        self.assertEqual(response.data['notifications'][0]['metadata']['actor_id'], self.admin.pk)

    def test_reassignment_notifies_only_new_assignee(self):
        from apps.tasks.models import Task
        other = User.objects.create_user(username='delivery-other', role='AGENT')
        task = Task.objects.create(title='آزمایشی تغییر مسئول', assigned_to=self.agent,
            created_by=self.admin, source='manual', due_date=timezone.localdate(),
            due_at=timezone.now() + timezone.timedelta(days=2))
        self.client.force_authenticate(self.admin)
        response = self.client.patch(f'/tasks/api/tasks/{task.pk}/', {'assigned_to': other.pk}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(list(Notification.objects.values_list('user_id', flat=True)), [other.pk])

    def test_self_assignment_is_silent(self):
        self.client.force_authenticate(self.agent)
        response = self.client.post('/tasks/api/tasks/', {
            'title': 'آزمایشی شخصی', 'assigned_to': self.agent.pk,
            'due_at': (timezone.now() + timezone.timedelta(days=2)).isoformat(),
            'task_type': 'ADMINISTRATIVE',
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertFalse(Notification.objects.exists())

    def test_disabled_assignment_notification_does_not_block_task_creation(self):
        from apps.crm.models import WorkflowSettings
        settings = WorkflowSettings.load()
        settings.notification_preferences = {'task_assigned': False}
        settings.save()
        self.client.force_authenticate(self.admin)
        response = self.client.post('/tasks/api/tasks/', {
            'title': 'آزمایشی خاموش', 'assigned_to': self.agent.pk,
            'due_at': (timezone.now() + timezone.timedelta(days=2)).isoformat(),
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertFalse(Notification.objects.exists())

    def test_workflow_task_does_not_duplicate_its_subject_notification(self):
        from apps.tasks.models import Task
        from apps.tasks.services import notify_manual_assignment
        task = Task.objects.create(title='آزمایشی گردش کار', assigned_to=self.agent,
            created_by=self.admin, source='workflow', due_date=timezone.localdate())
        notify_manual_assignment(task, self.admin)
        self.assertFalse(Notification.objects.exists())
