from datetime import datetime, timedelta
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.utils import timezone
from apps.tasks.models import Task
from apps.followups.models import FollowUp
from apps.crm import models
from .test_inquiry_workflow import InquiryFlowBase


class DashboardActionTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        from django.contrib.auth.models import Group, Permission
        from apps.accounts.permission_catalog import DEFAULT_ROLE_PERMISSIONS
        for role in ('GENERAL_MANAGER', 'RANGE_MANAGER', 'AGENT', 'FINANCE'):
            Group.objects.get(name=role).permissions.add(*Permission.objects.filter(codename__in=DEFAULT_ROLE_PERMISSIONS[role]))

    def create_accepted_inquiry(self):
        from apps.crm.services import assign_case
        inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent2,
            sales_range=self.scope, lead_status='ACCEPTED')
        assign_case(inquiry, self.gm, self.agent2, timezone.now()+timedelta(days=3), payload={'version':inquiry.version})
        return inquiry

    def feed(self, user=None, query=''):
        self.auth(user or self.agent2)
        response = self.client.get('/crm/api/dashboard/actions/' + query)
        self.assertEqual(response.status_code, 200, response.content)
        return response.data

    def task(self, title, **kwargs):
        return Task.objects.create(title=title, created_by=self.agent2, assigned_to=self.agent2,
                                   due_date=timezone.localdate(), **kwargs)

    def test_open_task_scope_completion_and_followup_dedup(self):
        own = self.task('آزمایشی امروز')
        self.task('آزمایشی بسته', status='COMPLETED')
        foreign = Task.objects.create(title='آزمایشی دیگری', created_by=self.agent, assigned_to=self.agent,
                                      due_date=timezone.localdate())
        linked = self.task('وظیفه پیگیری')
        followup = FollowUp.objects.create(title='پیگیری آزمایشی', contact_name='آزمایشی', consultant=self.agent2,
                                           linked_task=linked, scheduled_at=timezone.now()+timedelta(hours=1))
        archived = self.task('بایگانی')
        FollowUp.objects.create(title='بایگانی', contact_name='آزمایشی', consultant=self.agent2,
                                linked_task=archived, is_archived=True)
        data = self.feed()
        subjects = {(i['subject_type'], i['subject_id']) for i in data['items']}
        self.assertIn(('TASK', own.pk), subjects)
        self.assertIn(('FOLLOWUP', followup.pk), subjects)
        self.assertNotIn(('TASK', linked.pk), subjects)
        self.assertNotIn(('TASK', archived.pk), subjects)
        self.assertNotIn(('TASK', foreign.pk), subjects)
        self.assertEqual(data['total'], sum(data['counts'].values()))
        self.assertIn(('TASK', foreign.pk), {(i['subject_type'], i['subject_id']) for i in self.feed(self.manager)['items']})

    def test_tehran_midnight_date_only_future_and_exact_overdue(self):
        now = datetime(2026,11,15,21,0,tzinfo=ZoneInfo('UTC'))  # 00:30 Tehran tomorrow
        Task.objects.create(title='آزمایشی امروز تهران', created_by=self.agent2, assigned_to=self.agent2,
                            due_date=datetime(2026,11,16).date())
        Task.objects.create(title='آزمایشی آینده', created_by=self.agent2, assigned_to=self.agent2,
                            due_date=datetime(2026,11,17).date())
        self.task('آزمایشی زمان گذشته', due_at=now-timedelta(minutes=1))
        with patch('apps.crm.services.dashboard_actions.timezone.now', return_value=now):
            groups = {i['title']: i['group'] for i in self.feed()['items']}
        self.assertEqual(groups['آزمایشی امروز تهران'], 'today')
        self.assertEqual(groups['آزمایشی آینده'], 'future')
        self.assertEqual(groups['آزمایشی زمان گذشته'], 'overdue')

    def test_interested_introduction_dedup_and_viewing_cancelled_closed(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry, interested=False)
        intro.customer_interest = 'INTERESTED'; intro.save(update_fields=['customer_interest'])
        automatic = FollowUp.objects.filter(contact=inquiry.contact, status='scheduled').first()
        self.assertIsNotNone(automatic)
        manual = FollowUp.objects.create(title='پیگیری دستی مستقل آزمایشی', contact=inquiry.contact,
            inquiry=inquiry, contact_name='آزمایشی', consultant=self.agent2,
            scheduled_at=timezone.now()+timedelta(hours=1))
        data = self.feed()
        self.assertIn(f'followup-{manual.pk}', {i['id'] for i in data['items']})
        interest = next((i for i in data['items'] if i['id'] == f'introduction-{intro.pk}'), None)
        self.assertIsNotNone(interest)
        self.assertEqual(interest['group'], 'interest')
        self.assertIsNotNone(interest['dueAt'])
        self.assertNotIn(f'followup-{automatic.pk}', {i['id'] for i in data['items']})
        viewing = models.Viewing.objects.create(introduction=intro, assigned_to=self.agent2,
                                               scheduled_at=timezone.now()+timedelta(minutes=10))
        ids = {i['id'] for i in self.feed()['items']}
        self.assertIn(f'viewing-{viewing.pk}', ids)
        self.assertNotIn(f'introduction-{intro.pk}', ids)
        viewing.result='CANCELLED'; viewing.save(update_fields=['result'])
        self.assertNotIn(f'viewing-{viewing.pk}', {i['id'] for i in self.feed()['items']})
        inquiry.status='CLOSED'; inquiry.save(update_fields=['status'])
        self.assertNotIn(f'introduction-{intro.pk}', {i['id'] for i in self.feed()['items']})

    def test_reminders_are_personal_and_backlog_does_not_hide_viewings(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        now = timezone.now()
        viewing = models.Viewing.objects.create(introduction=intro, assigned_to=self.agent2,
                                               scheduled_at=now+timedelta(minutes=10))
        deal = models.Deal.objects.create(introduction=intro, inquiry=inquiry, property_file=self.listing,
                                         assigned_to=self.agent2, meeting_at=now+timedelta(minutes=20))
        Task.objects.bulk_create([Task(title=f'آزمایشی عقب افتاده {n}', created_by=self.agent2,
                                      assigned_to=self.agent2, due_date=timezone.localdate()-timedelta(days=1))
                                  for n in range(105)])
        with patch('apps.crm.services.dashboard_actions.timezone.now', return_value=now):
            data = self.feed(self.manager)
            reminders = self.feed(self.manager, '?mine=1&reminders=1')
            personal = self.feed(self.agent2, '?mine=1&reminders=1')
        self.assertGreaterEqual(data['counts']['overdue'], 105)
        self.assertLessEqual(len(data['items']), 84)
        self.assertIn(f'viewing-{viewing.pk}', {i['id'] for i in data['items']})
        self.assertEqual(reminders['items'], [])
        self.assertEqual({i['subject_type'] for i in personal['items']}, {'VIEWING', 'DEAL'})
        self.assertTrue(all(i['mine'] for i in personal['items']))
        self.assertIn(f'deal-{deal.pk}', {i['id'] for i in personal['items']})

    def test_internal_manager_only_operational_data_and_no_permission_scope_expansion(self):
        from apps.accounts.models import User
        from django.contrib.auth.models import Group
        internal = User.objects.create_user(username='actions-internal', password='x', role='INTERNAL_MANAGER')
        group, _ = Group.objects.get_or_create(name='INTERNAL_MANAGER')
        internal.groups.add(group)
        task = self.task('آزمایشی تیم')
        data = self.feed(internal)
        self.assertIn(('TASK', task.pk), {(i['subject_type'], i['subject_id']) for i in data['items']})
        self.assertTrue(all(set(item) == {'id', 'title', 'reason', 'group', 'dueAt', 'subject_type', 'subject_id', 'mine', 'case_target'} for item in data['items']))
        self.assertNotIn('COMMISSION', {i['subject_type'] for i in data['items']})
        denied = User.objects.create_user(username='actions-no-role', password='x')
        self.assertEqual(self.feed(denied)['items'], [])

    def test_missed_viewing_remains_overdue_until_result_and_not_reminder(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        viewing = models.Viewing.objects.create(introduction=intro, assigned_to=self.agent2,
                                               scheduled_at=timezone.now()-timedelta(days=1))
        data = self.feed()
        row = next((i for i in data['items'] if i['id'] == f'viewing-{viewing.pk}'), None)
        self.assertIsNotNone(row)
        self.assertEqual(row['group'], 'overdue')
        self.assertNotIn(f'viewing-{viewing.pk}', {i['id'] for i in self.feed(query='?mine=1&reminders=1')['items']})
        viewing.result='CANCELLED'; viewing.save(update_fields=['result'])
        self.assertNotIn(f'viewing-{viewing.pk}', {i['id'] for i in self.feed()['items']})

    def test_reminders_cross_tehran_midnight_and_rescheduled_cancelled_times(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        now = datetime(2026,11,15,23,45,tzinfo=ZoneInfo('Asia/Tehran'))
        viewing = models.Viewing.objects.create(introduction=intro, assigned_to=self.agent2,
                                               scheduled_at=now+timedelta(minutes=20))
        deal = models.Deal.objects.create(introduction=intro, inquiry=inquiry, property_file=self.listing,
            assigned_to=self.agent2, meeting_at=now+timedelta(minutes=30))
        with patch('apps.crm.services.dashboard_actions.timezone.now', return_value=now):
            ids = {i['id'] for i in self.feed(query='?mine=1&reminders=1')['items']}
            self.assertEqual(ids, {f'viewing-{viewing.pk}', f'deal-{deal.pk}'})
            viewing.scheduled_at=now+timedelta(hours=1); viewing.save(update_fields=['scheduled_at'])
            deal.stage='LOST'; deal.save(update_fields=['stage'])
            self.assertEqual(self.feed(query='?mine=1&reminders=1')['items'], [])

    def test_interest_dedup_when_automatic_tasks_disabled(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        settings = models.WorkflowSettings.load()
        settings.automatic_tasks_enabled = False
        settings.save(update_fields=['automatic_tasks_enabled'])
        intro = self.introduced(inquiry)
        automatic = FollowUp.objects.get(inquiry=inquiry, notes__startswith=f'معرفی {intro.pk} · ')
        self.assertIsNone(automatic.linked_task_id)
        intro.customer_interest='INTERESTED'; intro.save(update_fields=['customer_interest'])
        ids = {i['id'] for i in self.feed()['items']}
        self.assertIn(f'introduction-{intro.pk}', ids)
        self.assertNotIn(f'followup-{automatic.pk}', ids)

    def test_direct_case_target_for_task_followup_and_introduction(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        task = self.task('آزمایشی پرونده مستقیم', inquiry=inquiry)
        followup = FollowUp.objects.create(title='آزمایشی تماس پرونده', consultant=self.agent2,
            inquiry=inquiry, scheduled_at=timezone.now()+timedelta(hours=1))
        data = self.feed()
        rows = {i['id']: i for i in data['items']}
        expected = {'subject_type': 'INQUIRY', 'subject_id': inquiry.pk}
        self.assertEqual(rows[f'task-{task.pk}']['case_target'], expected)
        self.assertEqual(rows[f'followup-{followup.pk}']['case_target'], expected)
        self.assertEqual(rows[f'inquiry-{inquiry.pk}']['case_target'], expected)

    def test_case_target_is_not_exposed_without_case_visibility(self):
        from apps.crm import views
        from apps.crm.services import dashboard_actions as module
        inquiry = self.create_accepted_inquiry()
        task = self.task('آزمایشی دسترسی پرونده', inquiry=inquiry)
        original = module._queryset
        def scoped(view, user):
            qs = original(view, user)
            return qs.none() if view is views.InquiryViewSet else qs
        with patch.object(module, '_queryset', side_effect=scoped):
            row = next(i for i in self.feed()['items'] if i['id'] == f'task-{task.pk}')
        self.assertIsNone(row['case_target'])

    def test_property_case_task_has_direct_supply_case_target_and_standalone_has_none(self):
        inquiry = self.create_accepted_inquiry()
        case = models.PropertyRegistrationRequest.objects.create(contact=inquiry.contact, created_by=self.agent2, assigned_to=self.agent2)
        task = self.task('آزمایشی کارشناسی پرونده', property_case=case)
        standalone = self.task('آزمایشی کار مستقل')
        rows = {i['id']: i for i in self.feed()['items']}
        self.assertEqual(rows[f'task-{task.pk}']['case_target'], {'subject_type': 'PROPERTY_CASE', 'subject_id': case.pk})
        self.assertIsNone(rows[f'task-{standalone.pk}']['case_target'])
