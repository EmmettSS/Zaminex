from datetime import timedelta
from django.test import Client, override_settings
from django.utils import timezone
from apps.crm import models
from apps.crm.services.inquiry_shares import create_share, link_path
from apps.crm.services.inquiry_workflow import update_introduction, schedule_viewing, complete_viewing, create_deal, cancel_viewing, reschedule_viewing
from apps.followups.models import FollowUp
from apps.accounts.models import StaffProfile
from apps.tasks.models import Task
from .test_inquiry_workflow import InquiryFlowBase


@override_settings(PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])
class ViewingFollowUpChainTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        self.inquiry=models.Inquiry.objects.create(contact=self.buyer,created_by=self.agent2,
            lead_status='ACCEPTED',acceptance_status='ACCEPTED',needs_confirmed_at=timezone.now())
        self.route=self.route_inquiry(self.inquiry, user=self.agent2)
        self.intro=models.Introduction.objects.create(inquiry=self.inquiry,property_file=self.listing,preference=self.inquiry.preferences.get(),
            introduced_by=self.agent2,buyer_consultant=self.agent2,seller_consultant=self.agent2)
        StaffProfile.objects.update_or_create(user=self.agent2,defaults={'full_name':'مشاور آزمایشی','mobile':'09121234567'})

    def interested(self,public=False):
        if public:
            link=create_share(self.inquiry.pk,self.agent2,'chain')
            response=Client().post(link_path(link)+f'feedback/{self.intro.pk}/',
                {'customer_interest':'INTERESTED','version':self.intro.version},content_type='application/json')
            self.assertEqual(response.status_code,200,response.content)
            self.intro.refresh_from_db()
        else:
            self.intro=update_introduction(self.intro.pk,self.agent2,{'customer_interest':'INTERESTED','version':self.intro.version})

    def check_chain(self,public=False):
        self.interested(public)
        first=FollowUp.objects.get(introduction=self.intro,purpose='viewing_schedule',status='scheduled')
        self.assertGreater(first.scheduled_at, timezone.now())
        self.assertEqual(first.linked_task.due_at, first.scheduled_at)
        first_due = first.scheduled_at
        self.assertEqual(first.consultant_id,self.agent2.pk)
        self.assertIsNone(self.inquiry.assigned_to_id)
        self.interested(public)
        self.assertEqual(FollowUp.objects.filter(introduction=self.intro,purpose='viewing_schedule').count(),1)
        first.refresh_from_db();self.assertEqual(first.scheduled_at,first_due)
        viewing,_=schedule_viewing(self.agent2,{'introduction':self.intro.pk,'scheduled_at':(timezone.now()+timedelta(days=1)).isoformat()})
        first.refresh_from_db();self.assertEqual(first.status,'completed')
        result=FollowUp.objects.get(introduction=self.intro,purpose='viewing_result',status='scheduled')
        self.assertEqual(result.scheduled_at,viewing.scheduled_at)
        self.assertEqual(result.linked_task.due_at,result.scheduled_at)
        self.assertEqual(result.viewing_id,viewing.pk)
        self.assertEqual(result.linked_task_id,viewing.task_id)
        complete_viewing(viewing.pk,self.agent2,{'result':'INTERESTED'})
        result.refresh_from_db();self.assertEqual(result.status,'completed')
        negotiation=FollowUp.objects.get(introduction=self.intro,purpose='negotiation_start',status='scheduled')
        self.assertGreater(negotiation.scheduled_at,result.completed_at)
        self.assertEqual(negotiation.linked_task.due_at,negotiation.scheduled_at)
        deal,_=create_deal(self.agent2,{'introduction':self.intro.pk,'meeting_at':(timezone.now()+timedelta(days=2)).isoformat(),'meeting_ends_at':(timezone.now()+timedelta(days=2,hours=1)).isoformat()})
        negotiation.refresh_from_db();self.assertEqual(negotiation.status,'completed')
        self.assertEqual(deal.introduction_id,self.intro.pk)
        self.assertFalse(FollowUp.objects.filter(introduction=self.intro,status='scheduled').exists())

    def test_crm_full_chain(self):self.check_chain()
    def test_public_full_chain(self):self.check_chain(True)

    def test_cancel_and_reschedule_preserve_history_and_exact_viewing(self):
        self.interested()
        viewing,_=schedule_viewing(self.agent2,{'introduction':self.intro.pk,'scheduled_at':(timezone.now()+timedelta(days=1)).isoformat()})
        followup=FollowUp.objects.get(viewing=viewing,purpose='viewing_result')
        later=timezone.now()+timedelta(days=2)
        reschedule_viewing(viewing.pk,self.agent2,{'scheduled_at':later.isoformat(),'version':viewing.version})
        followup.refresh_from_db();self.assertEqual(followup.scheduled_at,later)
        viewing.refresh_from_db()
        cancel_viewing(viewing.pk,self.agent2,{'version':viewing.version})
        followup.refresh_from_db();self.assertEqual(followup.status,'cancelled')
        self.assertEqual(FollowUp.objects.filter(introduction=self.intro,purpose='viewing_schedule',status='scheduled').count(),1)

    def test_manual_followup_is_not_settled_by_workflow(self):
        manual=FollowUp.objects.create(inquiry=self.inquiry,introduction=self.intro,consultant=self.agent2,title='آزمایشی دستی',contact_name='آزمایشی')
        self.interested();manual.refresh_from_db();self.assertEqual(manual.status,'scheduled')

    def test_real_action_is_required_to_complete_stage_followup(self):
        from apps.crm.services.followup_workflow import complete_follow_up
        from django.core.exceptions import ValidationError
        self.interested()
        f=FollowUp.objects.get(introduction=self.intro,purpose='viewing_schedule')
        with self.assertRaises(ValidationError):
            complete_follow_up(f.pk,self.agent2,{'version':f.version,'outcome':'انجام شد'})

    def test_unknown_cancels_only_pending_schedule_work(self):
        self.interested()
        f=FollowUp.objects.get(introduction=self.intro,purpose='viewing_schedule')
        self.intro=update_introduction(self.intro.pk,self.agent2,{'customer_interest':'UNKNOWN','version':self.intro.version})
        f.refresh_from_db();self.assertEqual(f.status,'cancelled')

    def test_unpermitted_or_out_of_scope_expert_does_not_gain_work(self):
        from unittest.mock import patch
        from apps.accounts.permissions import has_permission
        with patch('apps.crm.services.introduction_steps.has_permission',side_effect=lambda user,code:False if code=='viewing.manage' else has_permission(user,code)):
            self.interested()
        self.assertFalse(FollowUp.objects.filter(purpose='viewing_schedule').exists())

    def test_route_reassignment_moves_only_pending_step_work(self):
        self.interested()
        old=FollowUp.objects.get(introduction=self.intro,purpose='viewing_schedule')
        from apps.crm.services.range_routing import decide_route
        self.route = decide_route(self.route.pk, self.gm, version=self.route.version,
            responsibility_version=self.route.responsibility.version, assigned_to_id=self.agent.pk)
        old.refresh_from_db();self.assertEqual(old.status,'cancelled')
        current=FollowUp.objects.get(introduction=self.intro,purpose='viewing_schedule',status='scheduled')
        self.assertEqual(current.consultant_id,self.agent.pk)

    def test_public_negative_does_not_cancel_an_existing_viewing(self):
        self.interested(True)
        viewing,_=schedule_viewing(self.agent2,{'introduction':self.intro.pk,'scheduled_at':(timezone.now()+timedelta(days=1)).isoformat()})
        link=self.inquiry.share_links.get()
        self.intro.refresh_from_db()
        response=Client().post(link_path(link)+f'feedback/{self.intro.pk}/',{'customer_interest':'NOT_INTERESTED','version':self.intro.version},content_type='application/json')
        self.assertEqual(response.status_code,200)
        self.assertEqual(FollowUp.objects.get(viewing=viewing).status,'scheduled')
        viewing.refresh_from_db();self.assertEqual(viewing.result,'PENDING')

    def test_pending_step_appears_before_completed_history_in_timeline(self):
        self.interested()
        previous=FollowUp.objects.get(introduction=self.intro,purpose='viewing_schedule')
        viewing,_=schedule_viewing(self.agent2,{'introduction':self.intro.pk,'scheduled_at':(timezone.now()+timedelta(days=1)).isoformat()})
        current=FollowUp.objects.get(viewing=viewing)
        from django.contrib.auth.models import Group, Permission
        Group.objects.get(name='AGENT').permissions.add(*Permission.objects.filter(codename__in=['followup.view','task.view']))
        from apps.accounts.models import User
        self.agent2=User.objects.get(pk=self.agent2.pk)
        self.auth(self.agent2)
        response=self.client.get(f'/crm/api/inquiries/{self.inquiry.pk}/timeline/')
        self.assertEqual(response.status_code,200)
        rows=response.data.get('results',[]) if isinstance(response.data,dict) else response.data
        ids=[row['id'] for row in rows]
        self.assertLess(ids.index(f'followup-{current.pk}'),ids.index(f'followup-{previous.pk}'))
        self.assertTrue(next(row for row in rows if row['id']==f'followup-{current.pk}')['work_open'])

    def test_task_only_stage_keeps_its_deadline_on_repeated_sync(self):
        from apps.crm.services.introduction_steps import sync_introduction_steps
        policy=models.WorkflowSettings.load()
        policy.automatic_followups_enabled=False
        policy.save()
        self.interested()
        task=Task.objects.get(workflow_introduction=self.intro,workflow_purpose='VIEWING_SCHEDULE',status='PENDING')
        original=task.due_at
        sync_introduction_steps(self.intro,self.agent2)
        task.refresh_from_db()
        self.assertEqual(task.due_at,original)

    def test_disabled_automatic_work_is_respected(self):
        settings=models.WorkflowSettings.load()
        settings.automatic_followups_enabled=False;settings.automatic_tasks_enabled=False;settings.save()
        self.interested()
        self.assertFalse(FollowUp.objects.filter(purpose='viewing_schedule').exists())
        self.assertFalse(Task.objects.filter(workflow_purpose='VIEWING_SCHEDULE').exists())

    def test_revoked_route_cancels_step_without_falling_back_to_old_assignee(self):
        from apps.crm.services.introduction_steps import sync_introduction_steps
        self.interested()
        f=FollowUp.objects.get(introduction=self.intro,purpose='viewing_schedule')
        self.inquiry.assigned_to=self.agent2;self.inquiry.save(update_fields=['assigned_to'])
        self.route.criteria_active=False;self.route.save(update_fields=['criteria_active'])
        sync_introduction_steps(self.intro)
        f.refresh_from_db();self.assertEqual(f.status,'cancelled')
        self.assertFalse(FollowUp.objects.filter(introduction=self.intro,purpose='viewing_schedule',status='scheduled').exists())

    def test_archived_schedule_step_completes_without_resurrecting_its_task(self):
        from apps.crm.services.followup_workflow import archive_follow_up
        self.interested()
        f=FollowUp.objects.get(introduction=self.intro,purpose='viewing_schedule')
        archive_follow_up(f.pk,self.agent2,True)
        schedule_viewing(self.agent2,{'introduction':self.intro.pk,'scheduled_at':(timezone.now()+timedelta(days=1)).isoformat()})
        f.refresh_from_db();self.assertEqual(f.status,'completed')
        archive_follow_up(f.pk,self.agent2,False)
        f.refresh_from_db();self.assertEqual(f.linked_task.status,'COMPLETED')

    def test_public_reconsideration_cancels_unstarted_negotiation_not_visit_history(self):
        self.interested(True)
        viewing,_=schedule_viewing(self.agent2,{'introduction':self.intro.pk,'scheduled_at':(timezone.now()+timedelta(days=1)).isoformat()})
        complete_viewing(viewing.pk,self.agent2,{'result':'INTERESTED'})
        f=FollowUp.objects.get(introduction=self.intro,purpose='negotiation_start')
        link=self.inquiry.share_links.get();self.intro.refresh_from_db()
        response=Client().post(link_path(link)+f'feedback/{self.intro.pk}/',{'customer_interest':'NOT_INTERESTED','version':self.intro.version},content_type='application/json')
        self.assertEqual(response.status_code,200)
        f.refresh_from_db();self.assertEqual(f.status,'cancelled')
        viewing.refresh_from_db();self.assertEqual(viewing.result,'INTERESTED')

    def test_configured_stage_copy_and_channel_switches(self):
        policy=models.WorkflowSettings.load()
        policy.automation_preferences={'followup.viewing_schedule':{'enabled':False},'task.viewing_schedule':{'title':'تماس برای #code#','description':'بررسی #listing#'}}
        policy.save()
        self.interested()
        self.assertFalse(FollowUp.objects.filter(introduction=self.intro,purpose='viewing_schedule').exists())
        task=Task.objects.get(workflow_introduction=self.intro,workflow_purpose='VIEWING_SCHEDULE')
        self.assertEqual(task.title,f'تماس برای {self.inquiry.code}')
        policy.automation_preferences={'followup.viewing_schedule':{'title':'ثبت زمان #code#'},'task.viewing_schedule':{'title':'عنوان بعدی'}}
        policy.save()
        self.interested()
        followup=FollowUp.objects.get(introduction=self.intro,purpose='viewing_schedule')
        self.assertEqual(followup.title,f'ثبت زمان {self.inquiry.code}')
        task.refresh_from_db()
        self.assertEqual(task.title,f'تماس برای {self.inquiry.code}')
        self.assertEqual(followup.linked_task_id,task.pk)

    def test_disabled_task_still_creates_stage_followup(self):
        policy=models.WorkflowSettings.load()
        policy.automation_preferences={'task.viewing_schedule':{'enabled':False}}
        policy.save()
        self.interested()
        followup=FollowUp.objects.get(introduction=self.intro,purpose='viewing_schedule')
        self.assertIsNone(followup.linked_task_id)
        self.assertFalse(Task.objects.filter(workflow_introduction=self.intro,workflow_purpose='VIEWING_SCHEDULE').exists())

    def test_route_copy_settings_preserve_existing_work(self):
        from apps.crm.services.range_routing import sync_route_task
        policy=models.WorkflowSettings.load()
        policy.automation_preferences={'followup.inquiry_search':{'title':'معرفی ملک #deal_type# در #district#'},'task.inquiry_search':{'enabled':False}}
        policy.save()
        inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent2,
            lead_status='ACCEPTED', acceptance_status='ACCEPTED', needs_confirmed_at=timezone.now())
        self.route = self.route_inquiry(inquiry, user=self.agent2)
        sync_route_task(self.route,self.agent2)
        followup=FollowUp.objects.get(responsibility=self.route.responsibility,status='scheduled')
        self.assertIn(str(self.deal_type),followup.title)
        self.assertNotIn('ارجاع مستقل',followup.notes)
        self.assertIsNone(followup.linked_task_id)
        policy.automation_preferences={'followup.inquiry_search':{'title':'متن جدید'}};policy.save()
        sync_route_task(self.route,self.agent2)
        followup.refresh_from_db()
        self.assertNotEqual(followup.title,'متن جدید')
        self.assertEqual(FollowUp.objects.filter(responsibility=self.route.responsibility,status='scheduled').count(),1)
        self.assertIsNotNone(followup.linked_task_id)

    def test_response_task_without_followup_completes_on_customer_response(self):
        from apps.crm.services.inquiry_workflow import introduce_listing
        self.intro.delete()
        policy=models.WorkflowSettings.load()
        policy.automation_preferences={'followup.introduction_response':{'enabled':False},'task.introduction_response':{'title':'نظر مشتری #code#'}}
        policy.save()
        self.intro,_=introduce_listing(self.inquiry.pk,self.agent2,{'property_file':self.listing.pk})
        self.assertFalse(FollowUp.objects.filter(introduction=self.intro,purpose='introduction_response').exists())
        task=Task.objects.get(workflow_introduction=self.intro,workflow_purpose='INTRO_RESPONSE')
        self.interested()
        task.refresh_from_db()
        self.assertEqual(task.status,'COMPLETED')

    def test_negotiation_start_requires_meeting_without_partial_work(self):
        from django.core.exceptions import ValidationError
        with self.assertRaises(ValidationError):
            create_deal(self.agent2,{'introduction':self.intro.pk})
        self.assertFalse(models.Deal.objects.filter(introduction=self.intro).exists())

    def test_negotiation_start_saves_meeting_and_retry_keeps_it(self):
        from unittest.mock import patch
        start=timezone.now()+timedelta(days=2);end=start+timedelta(hours=1)
        with patch('apps.crm.services.sms_notifications.queue_negotiation_meeting') as queue:
            deal,created=create_deal(self.agent2,{'introduction':self.intro.pk,'meeting_at':start.isoformat(),'meeting_ends_at':end.isoformat()})
            self.assertTrue(created)
            self.assertEqual(deal.meeting_at,start)
            self.assertEqual(deal.meeting_ends_at,end)
            queue.assert_called_once_with(deal)
            retry,created=create_deal(self.agent2,{'introduction':self.intro.pk})
            self.assertFalse(created);self.assertEqual(retry.pk,deal.pk)
            self.assertEqual(queue.call_count,1)

    def test_negotiation_start_rejects_past_or_reversed_meeting(self):
        from django.core.exceptions import ValidationError
        now=timezone.now()
        for start,end in [(now-timedelta(hours=1),now),(now+timedelta(days=1),now+timedelta(hours=1))]:
            with self.assertRaises(ValidationError):
                create_deal(self.agent2,{'introduction':self.intro.pk,'meeting_at':start.isoformat(),'meeting_ends_at':end.isoformat()})
        self.assertFalse(models.Deal.objects.filter(introduction=self.intro).exists())

    def test_shared_meeting_guard_blocks_overlap_and_allows_adjacent_or_self(self):
        from apps.crm.services.inquiry_workflow import _meeting_window
        from django.core.exceptions import ValidationError
        start=timezone.now()+timedelta(days=3)
        deal=models.Deal.objects.create(inquiry=self.inquiry,introduction=self.intro,property_file=self.listing,
            assigned_to=self.agent2,meeting_at=start,meeting_ends_at=start+timedelta(hours=1))
        overlapping={'meeting_at':(start+timedelta(minutes=30)).isoformat(),'meeting_ends_at':(start+timedelta(hours=2)).isoformat()}
        with self.assertRaises(ValidationError):_meeting_window(overlapping,self.agent2.pk)
        _meeting_window(overlapping,self.agent2.pk,deal.pk)
        _meeting_window({'meeting_at':(start+timedelta(hours=1)).isoformat(),'meeting_ends_at':(start+timedelta(hours=2)).isoformat()},self.agent2.pk)
        _meeting_window(overlapping,self.agent.pk)

    def test_api_starts_negotiation_with_meeting_in_one_request(self):
        from apps.common.testing import CRMAPIClient
        self.client = CRMAPIClient()
        self.client.force_authenticate(self.agent2)
        response=self.client.post('/crm/api/deals/',{'introduction':self.intro.pk},format='json')
        self.assertEqual(response.status_code,400,response.content)
        self.assertFalse(models.Deal.objects.filter(introduction=self.intro).exists())
        start=timezone.now()+timedelta(days=4)
        response=self.client.post('/crm/api/deals/',{'introduction':self.intro.pk,'meeting_at':start.isoformat(),
            'meeting_ends_at':(start+timedelta(hours=1)).isoformat()},format='json')
        self.assertEqual(response.status_code,201,response.content)
        self.assertTrue(response.data['meeting_at'])
        self.assertEqual(models.Deal.objects.get(pk=response.data['id']).meeting_at,start)
