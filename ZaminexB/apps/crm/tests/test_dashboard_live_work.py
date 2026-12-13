"""Real endpoint coverage without unrelated listing/publication fixtures."""
from datetime import timedelta
import time
from django.contrib.auth.models import Group, Permission
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from apps.accounts.models import User, StaffProfile, SalesRange
from apps.accounts.permission_catalog import DEFAULT_ROLE_PERMISSIONS
from apps.common.testing import CRMAPIClient
from apps.tasks.models import Task


class DashboardLiveWorkTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.users = {}
        for key, role in [('expert','AGENT'), ('internal','INTERNAL_MANAGER'), ('general','GENERAL_MANAGER'), ('range','RANGE_MANAGER')]:
            user = User.objects.create_user(username=f'dashboard-{key}-آزمایشی', role=role)
            Group.objects.get(name=role).permissions.add(*Permission.objects.filter(codename__in=set(DEFAULT_ROLE_PERMISSIONS[role]) | {"task.view", "followup.view"}))
            StaffProfile.objects.create(user=user, full_name=f'کارمند آزمایشی {key}')
            cls.users[key] = user
        cls.sales_range = SalesRange.objects.create(name='رنج آزمایشی داشبورد')
        cls.sales_range.members.add(cls.users['expert'])
        cls.sales_range.managers.add(cls.users['range'])
        for index in range(2):
            Task.objects.create(title=f'کار آزمایشی {index}', created_by=cls.users['general'], assigned_to=cls.users['expert'], due_date=timezone.localdate(), due_at=timezone.now()+timedelta(hours=1))

    def feed(self, user, audience):
        client = CRMAPIClient()
        client.force_authenticate(user=user)
        start = time.monotonic()
        with CaptureQueriesContext(connection) as captured:
            response = client.get('/crm/api/dashboard/actions/', {'timeline':'1','audience':audience})
        self.assertEqual(response.status_code, 200, response.content)
        print(f'FEED role={user.role} audience={audience} queries={len(captured)} seconds={time.monotonic()-start:.3f}')
        self.assertLessEqual(len(captured), 120, 'One feed must reuse its permission snapshot')
        return response.data

    def test_expert_and_company_managers_get_the_same_two_tasks(self):
        expert = self.feed(self.users['expert'], 'mine')
        self.assertEqual(expert['total'], 2)
        self.assertEqual(len(expert['items']), 2)
        for key in ('internal','general','range'):
            with self.subTest(role=key):
                team = self.feed(self.users[key], 'team')
                self.assertEqual(team['total'], 2)
                self.assertEqual(len(team['items']), 2)
                self.assertEqual(team['audience_counts'], {'mine':0,'team':2})
                self.assertEqual({row['id'] for row in team['items']}, {row['id'] for row in expert['items']})

    def create_appraisal_cases(self):
        from apps.crm import models
        expert = self.users['expert']
        contact = models.Contact.objects.create(full_name='مخاطب آزمایشی', created_by=expert)
        cases = []
        for index in range(2):
            case = models.PropertyRegistrationRequest.objects.create(contact=contact, created_by=self.users['internal'], assigned_to=expert, case_owner=expert, sales_range=self.sales_range, lead_status='ACCEPTED', acceptance_status='ACCEPTED', due_at=timezone.now()+timedelta(days=1))
            cases.append(case)
            Task.objects.create(title=f'کارشناسی آزمایشی {index}', assigned_to=expert, created_by=self.users['internal'], property_case=case, source='workflow', task_type='SITE_VISIT', due_date=timezone.localdate()+timedelta(days=1), due_at=case.due_at)
        return cases

    def test_managers_never_lose_appraisal_tasks_without_legacy_assignment_grant(self):
        cases = self.create_appraisal_cases()
        for key in ('internal', 'general', 'range'):
            group = Group.objects.get(name=self.users[key].role)
            group.permissions.remove(Permission.objects.get(codename='case.assign'))
            feed = self.feed(User.objects.get(pk=self.users[key].pk), 'team')
            represented = {row['case_target']['subject_id'] for row in feed['items'] if row['case_target'] and row['case_target']['subject_type']=='PROPERTY_CASE'}
            self.assertEqual(represented, {case.pk for case in cases})

    def test_company_scope_is_not_reduced_to_the_managers_own_assignments(self):
        cases = self.create_appraisal_cases()
        for key in ('internal', 'general', 'range'):
            with self.subTest(role=key):
                feed = self.feed(User.objects.get(pk=self.users[key].pk), 'team')
                self.assertEqual({row['subject_id'] for row in feed['items'] if row['subject_type']=='PROPERTY_CASE'}, {case.pk for case in cases})
                self.assertFalse(any(row['subject_type']=='TASK' and row['case_target'] for row in feed['items']))
