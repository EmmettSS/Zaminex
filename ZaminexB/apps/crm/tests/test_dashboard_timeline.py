from datetime import timedelta
from django.utils import timezone
from apps.crm import models
from apps.tasks.models import Task
from apps.followups.models import FollowUp
from .test_inquiry_workflow import InquiryFlowBase


class DashboardTimelineTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        from django.contrib.auth.models import Group, Permission
        from apps.accounts.permission_catalog import DEFAULT_ROLE_PERMISSIONS
        for role in ('GENERAL_MANAGER', 'RANGE_MANAGER', 'AGENT', 'FINANCE'):
            Group.objects.get(name=role).permissions.add(*Permission.objects.filter(codename__in=DEFAULT_ROLE_PERMISSIONS[role]))

    def inquiry(self, **extra):
        values = dict(contact=self.buyer, created_by=self.agent2, sales_range=self.scope,
                      lead_status='ACCEPTED', acceptance_status='ACCEPTED', assigned_to=self.agent2,
                      needs_confirmed_at=timezone.now())
        values.update(extra)
        return models.Inquiry.objects.create(**values)

    def intro(self, inquiry=None, **extra):
        return models.Introduction.objects.create(inquiry=inquiry or self.inquiry(), property_file=extra.pop('property_file', self.listing),
            introduced_by=self.agent2, buyer_consultant=self.agent2, **extra)

    def feed(self, user=None, query=''):
        self.auth(user or self.agent2)
        r = self.client.get('/crm/api/dashboard/actions/?timeline=1'+query)
        self.assertEqual(r.status_code, 200, r.content)
        return r.data

    def test_future_viewing_and_meeting_have_no_day_horizon(self):
        intro = self.intro()
        viewing = models.Viewing.objects.create(introduction=intro, assigned_to=self.agent2,
                                                scheduled_at=timezone.now()+timedelta(days=45))
        other = self.intro()
        deal = models.Deal.objects.create(inquiry=other.inquiry, introduction=other, property_file=self.listing,
            assigned_to=self.agent2, deal_type_version=self.sale_version,
            meeting_at=timezone.now()+timedelta(days=90))
        by_id = {x['id']:x for x in self.feed()['items']}
        self.assertEqual(by_id[f'viewing-{viewing.pk}']['group'], 'future')
        self.assertEqual(by_id[f'deal-{deal.pk}']['group'], 'future')

    def test_global_order_and_bucket_pagination_do_not_lose_rows(self):
        now = timezone.now()
        for i in range(18):
            Task.objects.create(title=f'آزمایشی {i}', created_by=self.agent2, assigned_to=self.agent2,
                due_date=now.date(), due_at=now+timedelta(days=10, minutes=i))
        first = self.feed(query='&group=future&limit=7')
        second = self.feed(query='&group=future&limit=7&offset=7')
        third = self.feed(query='&group=future&limit=7&offset=14')
        ids = [x['id'] for p in (first, second, third) for x in p['items']]
        self.assertEqual(len(ids), 18)
        self.assertEqual(len(set(ids)), 18)
        self.assertEqual(first['counts']['future'], 18)
        self.assertEqual(set(first['counts']), {'today','future','overdue'})

    def test_needs_stage_without_task_and_main_task_not_duplicated(self):
        inquiry = self.inquiry(needs_confirmed_at=None)
        task = Task.objects.create(title='کار اصلی', inquiry=inquiry, assigned_to=self.agent2,
            created_by=self.agent2, due_date=timezone.localdate(), source='workflow', workflow_purpose='MAIN_INQUIRY')
        data = self.feed()
        row = next(x for x in data['items'] if x['subject_type']=='INQUIRY' and x['subject_id']==inquiry.pk)
        self.assertIn('نیاز', row['title'])
        self.assertNotIn(f'task-{task.pk}', {x['id'] for x in data['items']})
        self.assertEqual(row['group'], 'today')
        self.assertIsNone(row['dueAt'])

    def test_deal_without_meeting_and_contract_without_task(self):
        intro = self.intro()
        deal = models.Deal.objects.create(inquiry=intro.inquiry, introduction=intro, property_file=self.listing,
            assigned_to=self.agent2, deal_type_version=self.sale_version)
        self.assertIn(f'deal-{deal.pk}', {x['id'] for x in self.feed()['items']})
        contract = models.Contract.objects.create(deal=deal, deal_type_version=self.sale_version, created_by=self.gm)
        manager_data = self.feed(self.gm)
        self.assertIn(f'contract-{contract.pk}', {x['id'] for x in manager_data['items']})
        self.assertNotIn(f'deal-{deal.pk}', {x['id'] for x in manager_data['items']})
        self.assertNotIn(f'contract-{contract.pk}', {x['id'] for x in self.feed()['items']})
        contract.status='FINALIZED';contract.save(update_fields=['status'])
        self.assertNotIn(f'contract-{contract.pk}', {x['id'] for x in self.feed(self.gm)['items']})

    def test_structured_followup_hides_only_its_companion_task(self):
        inquiry = self.inquiry()
        intro = self.intro(inquiry)
        task = Task.objects.create(title='همراه', inquiry=inquiry, created_by=self.agent2, assigned_to=self.agent2,
                                   due_date=timezone.localdate())
        f = FollowUp.objects.create(title='نظر معرفی', consultant=self.agent2, inquiry=inquiry,
            introduction=intro, contact_name='آزمایشی', scheduled_at=timezone.now()+timedelta(days=7), linked_task=task)
        ids = {x['id'] for x in self.feed()['items']}
        self.assertIn(f'followup-{f.pk}', ids)
        self.assertNotIn(f'task-{task.pk}', ids)
        self.assertNotIn(f'introduction-{intro.pk}', ids)

    def test_scope_closed_case_and_reminder_mode_unchanged(self):
        inquiry = self.inquiry(needs_confirmed_at=None)
        inquiry.assigned_to=self.agent;inquiry.save(update_fields=['assigned_to'])
        self.assertNotIn(inquiry.pk, {x['subject_id'] for x in self.feed()['items'] if x['subject_type']=='INQUIRY'})
        inquiry.status='CLOSED';inquiry.save(update_fields=['status'])
        self.assertNotIn(inquiry.pk, {x['subject_id'] for x in self.feed(self.gm)['items'] if x['subject_type']=='INQUIRY'})
        self.assertEqual(self.feed(query='&reminders=1&mine=1')['total'], 0)

    def test_invalid_pagination_is_a_client_error(self):
        for query in ('&limit=wrong', '&offset=-1', '&group=wrong', '&group=today&offset=999999999999999999999999'):
            self.auth(self.agent2)
            self.assertEqual(self.client.get('/crm/api/dashboard/actions/?timeline=1'+query).status_code, 400)

    def test_parallel_interest_stays_actionable_and_negative_allows_search(self):
        inquiry=self.inquiry()
        selected=self.intro(inquiry)
        models.Deal.objects.create(inquiry=inquiry, introduction=selected, property_file=self.listing,
            assigned_to=self.agent2, deal_type_version=self.sale_version)
        from apps.listings.models import PropertyFile
        import copy
        prop=copy.copy(self.property);prop.pk=None;prop.internal_code='P-PARALLEL';prop.save(force_insert=True)
        listing=PropertyFile.objects.create(property=prop, deal_type=self.deal_type, deal_type_version=self.sale_version,
            created_by=self.agent2, assigned_to=self.agent2, status='ACTIVE', title='عرضه موازی آزمایشی', sale_price=1000000, terms={'sale_price':1000000})
        parallel=self.intro(inquiry, property_file=listing, customer_interest='INTERESTED')
        self.assertIn(f'introduction-{parallel.pk}', {x['id'] for x in self.feed()['items']})
        other=self.inquiry()
        self.intro(other, customer_interest='NOT_INTERESTED')
        self.assertIn(f'inquiry-{other.pk}', {x['id'] for x in self.feed()['items']})

    def test_finance_and_management_requests_have_real_permissions(self):
        inquiry=self.inquiry()
        req=models.AssignmentRescheduleRequest.objects.create(inquiry=inquiry, requested_by=self.agent2,
            requested_due_at=timezone.now()+timedelta(days=2), reason='آزمایشی')
        manager=self.feed(self.manager)
        self.assertTrue(any('تمدید' in x['title'] for x in manager['items']))
        self.assertFalse(any('تمدید' in x['title'] for x in self.feed()['items']))
        intro=self.intro(inquiry)
        deal=models.Deal.objects.create(inquiry=inquiry, introduction=intro, property_file=self.listing,
            assigned_to=self.agent2, deal_type_version=self.sale_version, stage='FINALIZED')
        commission=models.Commission.objects.create(result_deal=deal, final_amount=100, status='APPROVED',
            due_at=timezone.now()+timedelta(days=30))
        self.assertIn(f'commission-{commission.pk}', {x['id'] for x in self.feed(self.finance)['items']})
        self.assertNotIn(f'commission-{commission.pk}', {x['id'] for x in self.feed()['items']})
        req.status='APPROVED';req.save(update_fields=['status'])
        self.assertFalse(any('تمدید' in x['title'] for x in self.feed(self.manager)['items']))

    def test_property_appraisal_stage_replaces_only_automatic_site_task(self):
        case=models.PropertyRegistrationRequest.objects.create(contact=self.owner, created_by=self.agent2,
            sales_range=self.scope, lead_status='ACCEPTED', acceptance_status='ACCEPTED', assigned_to=self.agent2)
        automatic=Task.objects.create(title='خودکار کارشناسی', property_case=case, created_by=self.agent2,
            assigned_to=self.agent2, due_date=timezone.localdate(), source='workflow', task_type='SITE_VISIT')
        manual=Task.objects.create(title='بازدید دستی', property_case=case, created_by=self.agent2,
            assigned_to=self.agent2, due_date=timezone.localdate(), source='manual', task_type='SITE_VISIT')
        ids={x['id'] for x in self.feed()['items']}
        self.assertIn(f'property_case-{case.pk}', ids)
        self.assertNotIn(f'task-{automatic.pk}', ids)
        self.assertIn(f'task-{manual.pk}', ids)

    def test_equal_deadlines_and_date_only_rows_have_stable_order(self):
        from datetime import datetime
        from unittest.mock import patch
        from zoneinfo import ZoneInfo
        now=datetime(2026,11,20,9,0,tzinfo=ZoneInfo('Asia/Tehran'))
        for i in range(15):
            Task.objects.create(title=f'هم‌موعد {i}', created_by=self.agent2, assigned_to=self.agent2,
                due_date=now.date(), due_at=now+timedelta(hours=1))
        date_only=Task.objects.create(title='فقط تاریخ', created_by=self.agent2, assigned_to=self.agent2, due_date=now.date())
        with patch('apps.crm.services.dashboard_actions.timezone.now', return_value=now):
            first=self.feed(query='&group=today&limit=8')
            second=self.feed(query='&group=today&limit=8&offset=8')
        rows=first['items']+second['items']
        self.assertEqual(len({x['id'] for x in rows}), 16)
        self.assertEqual(rows[-1]['subject_id'], date_only.pk)
        self.assertTrue(rows[-1]['date_only'])
        self.assertEqual([x['subject_id'] for x in rows[:-1]], sorted(x['subject_id'] for x in rows[:-1]))

    def test_delegated_contract_manager_sees_draft_in_scope(self):
        from django.contrib.auth.models import Group, Permission
        Group.objects.get(name='AGENT').permissions.add(*Permission.objects.filter(codename__in=['contract.view','contract.manage']))
        intro=self.intro()
        deal=models.Deal.objects.create(inquiry=intro.inquiry, introduction=intro, property_file=self.listing,
            assigned_to=self.agent2, deal_type_version=self.sale_version)
        contract=models.Contract.objects.create(deal=deal, deal_type_version=self.sale_version, created_by=self.gm)
        self.assertIn(f'contract-{contract.pk}', {x['id'] for x in self.feed()['items']})

    def test_feedback_fallback_when_followup_command_is_denied(self):
        from django.contrib.auth.models import Group, Permission
        Group.objects.get(name='AGENT').permissions.remove(*Permission.objects.filter(codename='followup.manage'))
        intro=self.intro()
        FollowUp.objects.create(title='نظر', consultant=self.agent2, inquiry=intro.inquiry,
            introduction=intro, contact_name='آزمایشی', scheduled_at=timezone.now()+timedelta(days=3))
        self.assertIn(f'introduction-{intro.pk}', {x['id'] for x in self.feed()['items']})

    def test_seller_deal_action_only_promises_permitted_meeting_action(self):
        intro=self.intro(seller_consultant=self.agent)
        deal=models.Deal.objects.create(inquiry=intro.inquiry, introduction=intro, property_file=self.listing,
            assigned_to=self.agent2, deal_type_version=self.sale_version)
        row=next(x for x in self.feed(self.agent)['items'] if x['id']==f'deal-{deal.pk}')
        self.assertEqual(row['action_label'], 'تنظیم جلسه')
        from apps.crm.services.inquiry_workflow import schedule_deal_meeting
        schedule_deal_meeting(deal.pk, self.agent, {'version':deal.version,
            'meeting_at':(timezone.now()+timedelta(days=2)).isoformat(),
            'meeting_ends_at':(timezone.now()+timedelta(days=2,hours=1)).isoformat()})
        self.assertIn(f'deal-{deal.pk}', {x['id'] for x in self.feed(self.agent)['items']})

    def test_manager_appraisal_action_is_supervision_not_appraiser_edit(self):
        case=models.PropertyRegistrationRequest.objects.create(contact=self.owner, created_by=self.agent2,
            sales_range=self.scope, lead_status='ACCEPTED', acceptance_status='ACCEPTED', assigned_to=self.agent2)
        row=next(x for x in self.feed(self.manager)['items'] if x['id']==f'property_case-{case.pk}')
        self.assertIn('مسئول', row['action_label'])
        own=next(x for x in self.feed()['items'] if x['id']==f'property_case-{case.pk}')
        self.assertEqual(own['action_label'], 'تکمیل کارشناسی')

    def test_keep_after_success_still_offers_continued_search(self):
        inquiry=self.inquiry()
        intro=self.intro(inquiry)
        models.Deal.objects.create(inquiry=inquiry, introduction=intro, property_file=self.listing,
            assigned_to=self.agent2, deal_type_version=self.sale_version, stage='FINALIZED', closed_at=timezone.now())
        intro.status='CLOSED';intro.save(update_fields=['status'])
        self.assertIn(f'inquiry-{inquiry.pk}', {x['id'] for x in self.feed()['items']})

    def test_unresolved_automatic_appraisal_task_is_not_hidden_after_review(self):
        case=models.PropertyRegistrationRequest.objects.create(contact=self.owner, created_by=self.agent2,
            sales_range=self.scope, lead_status='ACCEPTED', acceptance_status='ACCEPTED', assigned_to=self.agent2,
            resulting_property=self.property)
        task=Task.objects.create(title='کار قبلی تعیین تکلیف‌نشده', property_case=case, created_by=self.agent2,
            assigned_to=self.agent2, due_date=timezone.localdate(), source='workflow', task_type='SITE_VISIT')
        self.assertIn(f'task-{task.pk}', {x['id'] for x in self.feed()['items']})
