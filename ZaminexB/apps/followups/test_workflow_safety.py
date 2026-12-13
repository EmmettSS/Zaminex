from datetime import timedelta
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.test import TestCase
from django.utils import timezone
from apps.common.testing import CRMAPIClient as APIClient
from apps.crm.services.followup_workflow import create_follow_up
from apps.followups.models import FollowUp
from apps.tasks.models import Task


class FollowUpSafetyTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.admin = User.objects.create_user(username='safety-admin', role='ADMIN')
        self.agent = User.objects.create_user(username='safety-agent', role='AGENT')
        self.read_group, _ = Group.objects.get_or_create(name='followup-safety-read-tests')
        self.read_group.permissions.add(Permission.objects.get(codename='followup.view'))
        self.agent.groups.add(self.read_group)
        self.client = APIClient()
        self.client.force_authenticate(self.agent)
        self.future = timezone.now() + timedelta(days=3)

    def create(self, actor=None):
        return create_follow_up(actor or self.agent, dict(title='آزمایشی یکسان', consultant=self.agent, scheduled_at=self.future, contact_name='آزمایشی'))[0]

    def test_manage_permission_does_not_imply_followup_read(self):
        followup = self.create()
        self.agent.groups.remove(self.read_group)
        for url in ['/followups/api/followups/', f'/followups/api/followups/{followup.pk}/']:
            response = self.client.get(url)
            self.assertEqual(response.status_code, 403, response.data)

    def test_creator_and_exact_task_are_recorded(self):
        followup = self.create()
        self.assertEqual(followup.created_by_id, self.agent.pk)
        self.assertEqual(followup.linked_task.created_by_id, self.agent.pk)
        self.assertEqual(followup.linked_task.source, Task.Source.WORKFLOW)

    def test_manager_assigned_work_cannot_be_postponed_by_assignee(self):
        followup = self.create(self.admin)
        response = self.client.post(f'/followups/api/followups/{followup.pk}/reschedule/', {'date': (self.future + timedelta(days=1)).isoformat(), 'reason': 'آزمایشی', 'version': followup.version}, format='json')
        self.assertEqual(response.status_code, 403)

    def test_patch_cannot_bypass_date_or_completion_commands(self):
        followup = self.create()
        for payload in [{'date': self.future.isoformat()}, {'status': 'completed', 'outcome': 'آزمایشی'}]:
            response = self.client.patch(f'/followups/api/followups/{followup.pk}/', payload, format='json')
            self.assertEqual(response.status_code, 400)

    def test_completing_one_same_title_does_not_complete_other_task(self):
        first, other = self.create(), self.create()
        task = first.linked_task
        task.status = Task.Status.IN_PROGRESS
        task.save()
        response = self.client.post(f'/followups/api/followups/{first.pk}/complete/', {'outcome': 'آزمایشی', 'version': first.version}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        task.refresh_from_db()
        other.linked_task.refresh_from_db()
        self.assertEqual(task.status, Task.Status.COMPLETED)
        self.assertEqual(other.linked_task.status, Task.Status.PENDING)

    def test_task_cannot_complete_followup_independently(self):
        followup = self.create()
        response = self.client.post(f'/tasks/api/tasks/{followup.linked_task_id}/complete/', {}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_archive_and_restore_preserve_previous_active_task_status(self):
        followup = self.create()
        task = followup.linked_task
        task.status = Task.Status.IN_PROGRESS
        task.save()
        for action, expected in [('archive', Task.Status.CANCELLED), ('unarchive', Task.Status.IN_PROGRESS)]:
            response = self.client.post(f'/followups/api/followups/{followup.pk}/{action}/', {}, format='json')
            self.assertEqual(response.status_code, 200)
            task.refresh_from_db()
            self.assertEqual(task.status, expected)

    def test_legacy_creator_is_unknown(self):
        followup = FollowUp.objects.create(title='آزمایشی قدیمی', consultant=self.agent, contact_name='آزمایشی')
        response = self.client.get(f'/followups/api/followups/{followup.pk}/')
        self.assertEqual(response.data['origin'], 'unknown')
        self.assertFalse(response.data['canReschedule'])

    def test_self_reschedule_changes_only_exact_task(self):
        first, other = self.create(), self.create()
        response = self.client.post(f'/followups/api/followups/{first.pk}/reschedule/', {'date': (self.future + timedelta(days=2)).isoformat(), 'reason': 'آزمایشی', 'version': first.version}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        first.refresh_from_db()
        first.linked_task.refresh_from_db()
        other.linked_task.refresh_from_db()
        self.assertEqual(first.reschedule_history[-1]['by'], self.agent.pk)
        self.assertNotEqual(first.linked_task.due_date, other.linked_task.due_date)

    def test_origin_filters_do_not_classify_legacy_as_self(self):
        own = self.create()
        assigned = self.create(self.admin)
        legacy = FollowUp.objects.create(title='آزمایشی قدیمی', consultant=self.agent, contact_name='آزمایشی')
        for origin, expected in [('self', own.pk), ('assigned', assigned.pk), ('unknown', legacy.pk)]:
            response = self.client.get('/followups/api/followups/', {'origin': origin})
            self.assertEqual(response.status_code, 200)
            self.assertEqual([item['id'] for item in response.data['results']], [expected])

    def test_archive_does_not_reopen_completed_task(self):
        followup = self.create()
        task = followup.linked_task
        task.mark_completed()
        for action in ['archive', 'unarchive']:
            response = self.client.post(f'/followups/api/followups/{followup.pk}/{action}/', {}, format='json')
            self.assertEqual(response.status_code, 200)
        task.refresh_from_db()
        self.assertEqual(task.status, Task.Status.COMPLETED)

    def test_linked_lifecycle_cannot_be_severed_by_deletion(self):
        followup = self.create()
        for url in [f'/followups/api/followups/{followup.pk}/', f'/tasks/api/tasks/{followup.linked_task_id}/']:
            response = self.client.delete(url)
            self.assertEqual(response.status_code, 400, response.data)
        self.assertTrue(FollowUp.objects.filter(pk=followup.pk).exists())
        self.assertTrue(Task.objects.filter(pk=followup.linked_task_id).exists())

    def test_work_status_uses_tehran_day_and_excludes_completed_or_archived(self):
        from datetime import datetime
        from unittest.mock import patch
        from zoneinfo import ZoneInfo
        now = datetime(2026, 11, 7, 21, 0, tzinfo=ZoneInfo('UTC'))  # Tehran Nov 8 00:30.
        rows = {}
        for key, at, status, archived in [
            ('overdue', now - timedelta(hours=1), 'scheduled', False),
            ('today', now + timedelta(hours=1), 'scheduled', False),
            ('upcoming', now + timedelta(days=1), 'scheduled', False),
            ('completed', now - timedelta(hours=1), 'completed', False),
            ('archived', now + timedelta(hours=1), 'scheduled', True),
        ]:
            rows[key] = FollowUp.objects.create(title='آزمایشی '+key, consultant=self.agent, contact_name='آزمایشی', scheduled_at=at, status=status, is_archived=archived).pk
        with patch('apps.followups.views.timezone.now', return_value=now):
            for bucket, expected in [('overdue', ['overdue']), ('today', ['today']), ('upcoming', ['upcoming']), ('open', ['overdue', 'today', 'upcoming']), ('completed', ['completed'])]:
                response = self.client.get('/followups/api/followups/', {'workStatus': bucket})
                self.assertEqual(response.status_code, 200)
                self.assertEqual({item['id'] for item in response.data['results']}, {rows[key] for key in expected})

    def test_next_action_must_have_future_deadline(self):
        followup = self.create()
        response = self.client.post(f'/followups/api/followups/{followup.pk}/complete/', {'outcome': 'آزمایشی', 'version': followup.version, 'next_action': 'آزمایشی بعدی', 'next_action_at': (timezone.now() - timedelta(minutes=1)).isoformat()}, format='json')
        self.assertEqual(response.status_code, 400, response.data)
        followup.refresh_from_db()
        self.assertEqual(followup.status, 'scheduled')

    def test_metadata_title_edit_syncs_only_exact_linked_task(self):
        followup, other = self.create(), self.create()
        response = self.client.patch(f'/followups/api/followups/{followup.pk}/', {'title': 'آزمایشی ویرایش'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        followup.linked_task.refresh_from_db()
        other.linked_task.refresh_from_db()
        self.assertEqual(followup.linked_task.title, 'پیگیری: آزمایشی ویرایش')
        self.assertNotEqual(other.linked_task.title, followup.linked_task.title)

    def test_linked_followup_assignee_cannot_be_changed(self):
        followup = self.create()
        response = self.client.patch(f'/followups/api/followups/{followup.pk}/', {'consultantId': self.admin.pk}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_team_view_origin_is_record_provenance_not_viewer(self):
        followup = self.create()
        self.client.force_authenticate(self.admin)
        response = self.client.get('/followups/api/followups/', {'origin': 'self'})
        self.assertIn(followup.pk, [item['id'] for item in response.data['results']])
        detail = self.client.get(f'/followups/api/followups/{followup.pk}/')
        self.assertEqual(detail.data['origin'], 'self')

    def test_metadata_edit_increments_version(self):
        followup = self.create()
        response = self.client.patch(f'/followups/api/followups/{followup.pk}/', {'title': 'آزمایشی نسخه', 'version': followup.version}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['version'], followup.version + 1)

    def test_task_due_date_uses_tehran_day_on_create_and_reschedule(self):
        from datetime import datetime
        from zoneinfo import ZoneInfo
        initial = datetime(2030, 1, 1, 21, 0, tzinfo=ZoneInfo('UTC'))
        followup = create_follow_up(self.agent, dict(title='آزمایشی مرز روز', consultant=self.agent, scheduled_at=initial, contact_name='آزمایشی'))[0]
        self.assertEqual(followup.linked_task.due_date.isoformat(), '2030-01-02')
        response = self.client.post(f'/followups/api/followups/{followup.pk}/reschedule/', {'scheduled_at': '2030-01-02T21:00:00Z', 'reason': 'آزمایشی', 'version': followup.version}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        followup.linked_task.refresh_from_db()
        self.assertEqual(followup.linked_task.due_date.isoformat(), '2030-01-03')

    def test_contact_selection_is_scoped_and_continues_to_next_action(self):
        from apps.crm.models import Contact
        contact = Contact.objects.create(full_name='آزمایشی شخص من', created_by=self.agent)
        hidden = Contact.objects.create(full_name='آزمایشی شخص دیگر', created_by=self.admin)
        payload = {'title': 'آزمایشی ارتباط شخص', 'type': 'Call', 'contact': contact.full_name, 'contactId': contact.pk, 'consultantId': self.agent.pk, 'date': self.future.isoformat()}
        response = self.client.post('/followups/api/followups/', payload, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['contactId'], contact.pk)
        followup = FollowUp.objects.get(pk=response.data['id'])
        response = self.client.post(f'/followups/api/followups/{followup.pk}/complete/', {'outcome': 'آزمایشی', 'next_action': 'آزمایشی بعدی', 'next_action_at': (self.future + timedelta(days=1)).isoformat()}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['next_follow_up']['contactId'], contact.pk)
        payload['contactId'] = hidden.pk
        response = self.client.post('/followups/api/followups/', payload, format='json')
        self.assertEqual(response.status_code, 400, response.data)

    def test_contact_cannot_change_after_creation(self):
        from apps.crm.models import Contact
        first = Contact.objects.create(full_name='آزمایشی اول', created_by=self.agent)
        other = Contact.objects.create(full_name='آزمایشی دوم', created_by=self.agent)
        followup = create_follow_up(self.agent, dict(title='آزمایشی', consultant=self.agent, contact=first, scheduled_at=self.future))[0]
        response = self.client.patch(f'/followups/api/followups/{followup.pk}/', {'contactId': other.pk}, format='json')
        self.assertEqual(response.status_code, 400, response.data)
        followup.refresh_from_db()
        self.assertEqual(followup.contact_id, first.pk)

    def test_subject_contact_is_inferred_and_explicit_mismatch_rejected(self):
        from django.core.exceptions import ValidationError
        from apps.crm.models import Contact, Inquiry
        contact = Contact.objects.create(full_name='آزمایشی متقاضی', created_by=self.admin)
        other = Contact.objects.create(full_name='آزمایشی نامرتبط', created_by=self.admin)
        inquiry = Inquiry.objects.create(code='آزمایشی-contact-safety', contact=contact, created_by=self.admin, assigned_to=self.admin)
        payload = dict(title='آزمایشی مرتبط', consultant=self.admin, inquiry=inquiry, scheduled_at=self.future)
        followup = create_follow_up(self.admin, payload)[0]
        self.assertEqual(followup.contact_id, contact.pk)
        self.assertEqual(followup.contact_name, contact.full_name)
        payload['contact'] = other
        with self.assertRaises(ValidationError):
            create_follow_up(self.admin, payload)
