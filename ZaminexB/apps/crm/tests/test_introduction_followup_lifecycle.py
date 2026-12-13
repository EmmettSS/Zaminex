from .test_inquiry_workflow import meeting_payload
from django.test import Client
from django.utils import timezone
from apps.crm import models
from apps.accounts.models import StaffProfile
from apps.crm.services.inquiry_shares import create_share, link_path
from apps.crm.services.followup_workflow import archive_follow_up, create_follow_up
from apps.followups.models import FollowUp
from apps.tasks.models import Task
from .test_inquiry_workflow import InquiryFlowBase
from apps.crm.services.inquiry_workflow import update_introduction


class IntroductionFollowUpLifecycleTests(InquiryFlowBase):
    def prepare(self):
        self.auth(self.agent2)
        inquiry = models.Inquiry.objects.create(contact=self.buyer, assigned_to=self.agent2,
            created_by=self.agent2, lead_status='ACCEPTED', acceptance_status='ACCEPTED',
            needs_confirmed_at=timezone.now())
        self.route_inquiry(inquiry, user=self.agent2)
        from apps.crm.services.inquiry_workflow import introduce_listing
        intro, _ = introduce_listing(inquiry.pk, self.agent2, {'listing_id': self.listing.pk})
        return inquiry, intro, FollowUp.objects.get(inquiry=inquiry, purpose='introduction_response')

    def prepare_distinct_seller(self):
        from apps.crm.services import range_routing
        route=self.listing.range_routes.get()
        range_routing.decide_route(route.pk,self.gm,version=route.version,assigned_to_id=self.agent.pk)
        self.listing.refresh_from_db()
        return self.prepare()

    def test_no_viewing_coordination_before_positive_feedback(self):
        inquiry,intro,followup=self.prepare_distinct_seller()
        self.assertEqual(intro.seller_consultant_id,self.agent.pk)
        self.assertEqual(followup.status,'scheduled')
        self.assertFalse(Task.objects.filter(workflow_introduction=intro,workflow_purpose='INTRO_COORDINATION').exists())
        update_introduction(intro.pk,self.agent2,{'customer_interest':'UNKNOWN','version':intro.version})
        self.assertFalse(Task.objects.filter(workflow_introduction=intro,workflow_purpose='INTRO_COORDINATION').exists())

    def test_positive_feedback_creates_coordination_once_with_next_stage_deadline(self):
        inquiry,intro,followup=self.prepare_distinct_seller()
        intro=update_introduction(intro.pk,self.agent2,{'customer_interest':'INTERESTED','version':intro.version})
        followup.refresh_from_db();self.assertEqual(followup.status,'completed')
        coordination=Task.objects.get(workflow_introduction=intro,workflow_purpose='INTRO_COORDINATION',status='PENDING')
        schedule=FollowUp.objects.get(introduction=intro,purpose='viewing_schedule',status='scheduled')
        self.assertEqual(coordination.assigned_to_id,self.agent.pk)
        self.assertEqual(coordination.due_at,schedule.scheduled_at)
        intro=update_introduction(intro.pk,self.agent2,{'customer_interest':'INTERESTED','version':intro.version})
        self.assertEqual(Task.objects.filter(workflow_introduction=intro,workflow_purpose='INTRO_COORDINATION').count(),1)

    def test_public_positive_creates_coordination_only_after_response(self):
        inquiry,intro,followup=self.prepare_distinct_seller()
        self.assertFalse(Task.objects.filter(workflow_introduction=intro,workflow_purpose='INTRO_COORDINATION').exists())
        StaffProfile.objects.update_or_create(user=self.agent2,defaults={'mobile':'09121234567'})
        link=create_share(inquiry.pk,self.agent2,'coordination-test')
        response=Client().post(link_path(link)+f'feedback/{intro.pk}/',{'customer_interest':'INTERESTED','version':intro.version},content_type='application/json')
        self.assertEqual(response.status_code,200,response.content)
        self.assertEqual(Task.objects.filter(workflow_introduction=intro,workflow_purpose='INTRO_COORDINATION',status='PENDING').count(),1)

    def test_response_followup_and_task_share_exact_stage_deadline(self):
        inquiry, intro, followup = self.prepare()
        self.assertEqual(followup.scheduled_at, followup.linked_task.due_at)

    def test_crm_response_completes_exact_automatic_followup_but_not_manual(self):
        inquiry, intro, followup = self.prepare()
        manual, _ = create_follow_up(self.agent2, {'introductionId': intro.pk,
            'scheduled_at': timezone.now().isoformat(), 'title': 'آزمایشی'})
        update_introduction(intro.pk, self.agent2, {'customer_interest': 'INTERESTED', 'version': intro.version})
        followup.refresh_from_db(); manual.refresh_from_db()
        self.assertEqual(followup.status, 'completed')
        self.assertEqual(followup.introduction_id, intro.pk)
        self.assertEqual(manual.introduction_id, intro.pk)
        self.assertEqual(manual.status, 'scheduled')
        self.assertEqual(followup.result_source, 'crm')
        self.assertEqual(followup.resolved_by_id, self.agent2.pk)
        self.assertEqual(followup.linked_task.status, Task.Status.COMPLETED)

    def test_public_negative_completes_followup_without_fabricated_actor(self):
        inquiry, intro, followup = self.prepare()
        StaffProfile.objects.update_or_create(user=self.agent2, defaults={'mobile': '09121234567'})
        link = create_share(inquiry.pk, self.agent2, 'lifecycle-test')
        response = Client().post(link_path(link) + f'feedback/{intro.pk}/',
            {'customer_interest': 'NOT_INTERESTED', 'version': intro.version}, content_type='application/json')
        self.assertEqual(response.status_code, 200, response.content)
        followup.refresh_from_db()
        self.assertEqual(followup.status, 'completed')
        self.assertEqual(followup.result_source, 'public')
        self.assertIsNone(followup.resolved_by_id)
        self.assertIsNotNone(followup.resolved_at)

    def test_unknown_keeps_response_open(self):
        inquiry, intro, followup = self.prepare()
        update_introduction(intro.pk, self.agent2, {'customer_interest': 'UNKNOWN', 'version': intro.version})
        followup.refresh_from_db()
        self.assertEqual(followup.status, 'scheduled')

    def test_archived_response_is_settled_and_unarchive_does_not_reopen_task(self):
        inquiry, intro, followup = self.prepare()
        archive_follow_up(followup.pk, self.agent2, True)
        update_introduction(intro.pk, self.agent2, {'customer_interest': 'INTERESTED', 'version': intro.version})
        followup.refresh_from_db()
        self.assertEqual(followup.status, 'completed')
        archive_follow_up(followup.pk, self.agent2, False)
        followup.refresh_from_db()
        self.assertEqual(followup.linked_task.status, Task.Status.COMPLETED)

    def test_negotiation_cancels_unanswered_work_without_touching_parallel_or_manual(self):
        from apps.crm.services.inquiry_workflow import create_deal
        inquiry, intro, followup = self.prepare()
        parallel = models.Introduction.objects.create(inquiry=inquiry, property_file=self.listing,
            status='CLOSED', introduced_by=self.agent2, buyer_consultant=self.agent2)
        other = FollowUp.objects.create(inquiry=inquiry, introduction=parallel,
            origin='automatic', purpose='introduction_response', title='آزمایشی موازی',
            consultant=self.agent2, contact_name='آزمایشی')
        manual, _ = create_follow_up(self.agent2, {'introductionId': intro.pk,
            'scheduled_at': timezone.now().isoformat(), 'title': 'آزمایشی دستی'})
        create_deal(self.agent2, {'introduction': intro.pk, **meeting_payload()})
        followup.refresh_from_db(); other.refresh_from_db(); manual.refresh_from_db()
        self.assertEqual(followup.status, 'cancelled')
        self.assertIsNone(followup.completed_at)
        self.assertTrue(followup.cancellation_reason)
        self.assertEqual(followup.linked_task.status, Task.Status.CANCELLED)
        self.assertEqual(other.status, 'scheduled')
        self.assertEqual(manual.status, 'scheduled')

    def test_viewing_is_independent_and_coordination_targets_exact_introduction(self):
        from apps.crm.services.inquiry_workflow import schedule_viewing, update_introduction
        inquiry, intro, followup = self.prepare_distinct_seller()
        update_introduction(intro.pk, self.agent2, {'customer_interest': 'INTERESTED', 'version': intro.version})
        coordination = Task.objects.get(workflow_introduction=intro, workflow_purpose='INTRO_COORDINATION', status='PENDING')
        self.assertEqual(coordination.status, Task.Status.PENDING)
        viewing, _ = schedule_viewing(self.agent2, {'introduction': intro.pk,
            'scheduled_at': (timezone.now() + timezone.timedelta(days=1)).isoformat()})
        coordination.refresh_from_db()
        self.assertEqual(coordination.status, Task.Status.COMPLETED)
        self.assertEqual(viewing.task.status, Task.Status.PENDING)
        self.assertIsNone(viewing.completed_at)

    def test_public_repeat_preserves_original_resolution_and_does_not_cancel_viewing(self):
        from apps.crm.services.inquiry_workflow import schedule_viewing
        inquiry, intro, followup = self.prepare()
        update_introduction(intro.pk, self.agent2, {'customer_interest': 'INTERESTED', 'version': intro.version})
        viewing, _ = schedule_viewing(self.agent2, {'introduction': intro.pk,
            'scheduled_at': (timezone.now() + timezone.timedelta(days=1)).isoformat()})
        StaffProfile.objects.update_or_create(user=self.agent2, defaults={'mobile': '09121234567'})
        link = create_share(inquiry.pk, self.agent2, 'lifecycle-repeat')
        intro.refresh_from_db(); followup.refresh_from_db()
        resolved = followup.resolved_at
        path = link_path(link) + f'feedback/{intro.pk}/'
        client = Client()
        response = client.post(path, {'customer_interest': 'NOT_INTERESTED', 'version': intro.version}, content_type='application/json')
        self.assertEqual(response.status_code, 200, response.content)
        repeat = client.post(path, {'customer_interest': 'NOT_INTERESTED', 'version': response.json()['version']}, content_type='application/json')
        self.assertEqual(repeat.status_code, 200, repeat.content)
        followup.refresh_from_db(); viewing.refresh_from_db()
        self.assertEqual(followup.resolved_at, resolved)
        self.assertEqual(followup.result_source, 'crm')
        self.assertEqual(viewing.result, 'PENDING')
        self.assertEqual(viewing.task.status, Task.Status.PENDING)
        self.assertEqual(FollowUp.objects.filter(introduction=intro, purpose='introduction_response').count(), 1)

    def test_archived_unanswered_cancelled_work_cannot_be_resurrected(self):
        from apps.crm.services.introduction_followups import cancel_automatic_followups
        from django.db import transaction
        inquiry, intro, followup = self.prepare()
        archive_follow_up(followup.pk, self.agent2, True)
        with transaction.atomic():
            models.Inquiry.objects.select_for_update().get(pk=inquiry.pk)
            cancel_automatic_followups(inquiry, actor=self.agent2, reason='آزمایشی: پایان درخواست')
        archive_follow_up(followup.pk, self.agent2, False)
        followup.refresh_from_db()
        self.assertEqual(followup.status, 'cancelled')
        self.assertEqual(followup.linked_task.status, Task.Status.CANCELLED)
        self.assertIsNone(followup.completed_at)
        self.assertIsNone(followup.linked_task.completed_at)
