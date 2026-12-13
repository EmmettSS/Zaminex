from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import SalesRange, User
from apps.common.testing import CRMAPIClient
from apps.followups.models import FollowUp
from apps.notifications.models import Notification
from apps.tasks.models import Task


class RoleAssignmentRegressionTests(TestCase):
    def setUp(self):
        cache.clear()
        self.users = {role: User.objects.create_user(username='assignment-' + role.lower(), role=role)
                      for role in ['GENERAL_MANAGER', 'INTERNAL_MANAGER', 'RANGE_MANAGER', 'AGENT']}
        self.other_range = User.objects.create_user(username='assignment-other-range', role='RANGE_MANAGER')
        self.outsider = User.objects.create_user(username='assignment-outsider', role='AGENT')
        team = SalesRange.objects.create(name='آزمایشی رنج واگذاری')
        team.managers.add(self.users['RANGE_MANAGER'], self.other_range)
        team.members.add(self.users['AGENT'])
        self.client = CRMAPIClient()
        self.future = (timezone.now() + timezone.timedelta(days=3)).isoformat()

    def task(self, actor, recipient):
        self.client.force_authenticate(actor)
        return self.client.post('/tasks/api/tasks/', {'title': 'آزمایشی واگذاری',
            'assigned_to': recipient.pk, 'task_type': 'ADMINISTRATIVE', 'due_at': self.future}, format='json')

    def test_managers_followup_preserves_agent_task_and_notification(self):
        agent = self.users['AGENT']
        for role in ['GENERAL_MANAGER', 'INTERNAL_MANAGER']:
            with self.subTest(role=role):
                actor = self.users[role]
                self.client.force_authenticate(actor)
                response = self.client.post('/followups/api/followups/', {
                    'title': 'آزمایشی پیگیری ' + role, 'consultantId': agent.pk,
                    'date': self.future, 'contact': 'آزمایشی مخاطب', 'type': 'Call'}, format='json')
                self.assertEqual(response.status_code, 201, response.data)
                followup = FollowUp.objects.get(pk=response.data['id'])
                self.assertEqual(followup.consultant_id, agent.pk)
                self.assertEqual(followup.linked_task.assigned_to_id, agent.pk)
                note = Notification.objects.get(metadata__subject_type='FOLLOWUP', metadata__subject_id=followup.pk)
                self.assertEqual(note.user_id, agent.pk)
                self.assertEqual(note.metadata['actor_id'], actor.pk)
                self.client.force_authenticate(agent)
                self.assertEqual(self.client.get(f'/followups/api/followups/{followup.pk}/').status_code, 200)

    def test_general_and_internal_can_assign_task_to_range_manager(self):
        recipient = self.users['RANGE_MANAGER']
        for role in ['GENERAL_MANAGER', 'INTERNAL_MANAGER']:
            with self.subTest(role=role):
                response = self.task(self.users[role], recipient)
                self.assertEqual(response.status_code, 201, response.data)
                task = Task.objects.get(pk=response.data['id'])
                self.assertEqual(task.assigned_to_id, recipient.pk)
                note = Notification.objects.get(metadata__subject_type='TASK', metadata__subject_id=task.pk)
                self.assertEqual(note.user_id, recipient.pk)

    def test_range_manager_can_assign_self_or_team_agent(self):
        actor = self.users['RANGE_MANAGER']
        for recipient in [actor, self.users['AGENT']]:
            with self.subTest(recipient=recipient.role):
                self.assertEqual(self.task(actor, recipient).status_code, 201)

    def test_lower_or_peer_cannot_assign_to_range_manager(self):
        for actor in [self.users['AGENT'], self.other_range]:
            with self.subTest(actor=actor.role):
                response = self.task(actor, self.users['RANGE_MANAGER'])
                self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(Task.objects.exists())

    def test_range_manager_cannot_assign_outside_team(self):
        response = self.task(self.users['RANGE_MANAGER'], self.outsider)
        self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(Task.objects.exists())

    def test_recipient_with_both_staff_groups_is_not_duplicated(self):
        from django.contrib.auth.models import Group
        recipient = self.users['RANGE_MANAGER']
        recipient.groups.add(Group.objects.get(name='AGENT'))
        response = self.task(self.users['GENERAL_MANAGER'], recipient)
        self.assertEqual(response.status_code, 201, response.data)
