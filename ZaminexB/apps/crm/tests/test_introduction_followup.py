from datetime import timedelta
from unittest.mock import patch

from django.test import Client
from django.utils import timezone

from apps.accounts.models import StaffProfile
from apps.crm import models
from apps.crm.services.inquiry_shares import create_share, link_path
from apps.followups.models import FollowUp
from apps.notifications.models import Notification
from apps.tasks.models import Task
from .test_inquiry_workflow import InquiryFlowBase


class CurrentInquiryFixture:
    def create_accepted_inquiry(self):
        self.auth(self.agent2)
        return models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent2,
            assigned_to=self.agent2, lead_status='ACCEPTED', acceptance_status='ACCEPTED',
            due_at=timezone.now() + timedelta(days=3))


class IntroductionAutomaticFollowUpTests(CurrentInquiryFixture, InquiryFlowBase):
    def prepare(self):
        inquiry = self.create_accepted_inquiry()
        self.assertEqual(self.save_needs(inquiry).status_code, 200)
        return inquiry

    def test_introducer_gets_followup_even_when_also_seller(self):
        inquiry = self.prepare()
        before = timezone.now()
        intro = self.introduced(inquiry, interested=False)
        followup = FollowUp.objects.get(inquiry=inquiry)
        self.assertEqual(followup.consultant_id, self.agent2.pk)
        self.assertEqual(followup.created_by_id, self.agent2.pk)
        self.assertEqual(followup.contact_id, self.buyer.pk)
        self.assertEqual(followup.property_id, self.property.pk)
        self.assertIn(str(intro.pk), followup.notes)
        self.assertEqual(followup.title, f'پیگیری نتیجه معرفی فایل {self.listing.title}')
        self.assertGreaterEqual(followup.scheduled_at, before + timedelta(days=2))
        self.assertEqual(followup.linked_task.assigned_to_id, self.agent2.pk)
        self.assertEqual(followup.linked_task.task_type, Task.TaskType.FOLLOW_UP)
        self.assertFalse(Notification.objects.filter(user=self.agent2, title='پیگیری جدید').exists())

    def test_repeat_introduction_does_not_duplicate_followup(self):
        inquiry = self.prepare()
        intro = self.introduced(inquiry, interested=False)
        self.client.post(f'/crm/api/inquiries/{inquiry.pk}/introduce/', {'listing_id': self.listing.pk}, format='json')
        self.assertEqual(FollowUp.objects.filter(inquiry=inquiry).count(), 1)
        intro.status = models.Introduction.Status.CLOSED
        intro.save(update_fields=['status'])
        self.client.post(f'/crm/api/inquiries/{inquiry.pk}/introduce/', {'listing_id': self.listing.pk}, format='json')
        self.assertEqual(FollowUp.objects.filter(inquiry=inquiry).count(), 2)

    def test_followup_result_required_and_closes_linked_task(self):
        inquiry = self.prepare()
        self.introduced(inquiry, interested=False)
        followup = FollowUp.objects.get(inquiry=inquiry)
        path = f'/followups/api/followups/{followup.pk}/complete/'
        self.assertEqual(self.client.post(path, {'version': followup.version}, format='json').status_code, 400)
        response = self.client.post(path, {'version': followup.version, 'outcome': 'آزمایشی: متقاضی منصرف شد'}, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        followup.refresh_from_db()
        self.assertEqual(followup.status, 'completed')
        self.assertEqual(followup.linked_task.status, Task.Status.COMPLETED)

    def test_manager_introduction_tracks_introducer_not_assignee_and_preserves_seller_task(self):
        inquiry = self.prepare()
        self.auth(self.gm)
        response = self.client.post(f'/crm/api/inquiries/{inquiry.pk}/introduce/', {'listing_id': self.listing.pk}, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        followup = FollowUp.objects.get(inquiry=inquiry)
        self.assertEqual(followup.consultant_id, self.gm.pk)
        self.assertTrue(Task.objects.filter(inquiry=inquiry, task_type=Task.TaskType.VIEWING, assigned_to=self.agent2).exists())

    def test_task_failure_rolls_back_introduction_and_followup(self):
        from apps.crm.services.inquiry_workflow import introduce_listing
        inquiry = self.prepare()
        with patch('apps.crm.services.inquiry_workflow.make_task', side_effect=RuntimeError('test rollback')):
            with self.assertRaises(RuntimeError):
                introduce_listing(inquiry.pk, self.agent2, {'listing_id': self.listing.pk})
        self.assertFalse(models.Introduction.objects.filter(inquiry=inquiry).exists())
        self.assertFalse(FollowUp.objects.filter(inquiry=inquiry).exists())


class PublicInterestNotificationTests(CurrentInquiryFixture, InquiryFlowBase):
    def setUp(self):
        super().setUp()
        self.inquiry = self.create_accepted_inquiry()
        self.assertEqual(self.save_needs(self.inquiry).status_code, 200)
        self.intro = self.introduced(self.inquiry)
        StaffProfile.objects.update_or_create(user=self.agent2, defaults={'full_name': 'مشاور آزمایشی', 'mobile': '09121234567'})
        self.public = Client()

    def test_interest_notifies_original_introducer_once_per_change(self):
        self.intro.introduced_by = self.agent
        self.intro.customer_interest = 'UNKNOWN'
        self.intro.save(update_fields=['introduced_by', 'customer_interest'])
        link = create_share(self.inquiry.pk, self.agent2, 'interest-notification')
        path = link_path(link) + f'feedback/{self.intro.pk}/'
        payload = {'customer_interest': 'INTERESTED', 'version': self.intro.version}
        response = self.public.post(path, payload, content_type='application/json')
        self.assertEqual(response.status_code, 200, response.content)
        notifications = Notification.objects.filter(title='علاقه‌مندی متقاضی به ملک')
        self.assertEqual(list(notifications.values_list('user_id', flat=True)), [self.agent.pk])
        self.assertEqual(notifications.get().metadata['subject_id'], self.intro.pk)
        payload['version'] = response.json()['version']
        self.assertEqual(self.public.post(path, payload, content_type='application/json').status_code, 200)
        self.assertEqual(notifications.count(), 1)
        payload['customer_interest'] = 'NOT_INTERESTED'
        response = self.public.post(path, payload, content_type='application/json')
        payload.update(customer_interest='INTERESTED', version=response.json()['version'])
        self.assertEqual(self.public.post(path, payload, content_type='application/json').status_code, 200)
        self.assertEqual(notifications.count(), 2)

    def test_inactive_introducer_does_not_notify_current_assignee(self):
        self.agent.is_active = False
        self.agent.save(update_fields=['is_active'])
        self.intro.introduced_by = self.agent
        self.intro.customer_interest = 'UNKNOWN'
        self.intro.save(update_fields=['introduced_by', 'customer_interest'])
        link = create_share(self.inquiry.pk, self.agent2, 'inactive-introducer')
        path = link_path(link) + f'feedback/{self.intro.pk}/'
        response = self.public.post(path, {'customer_interest': 'INTERESTED', 'version': self.intro.version}, content_type='application/json')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertFalse(Notification.objects.filter(title='علاقه‌مندی متقاضی به ملک').exists())
