from datetime import timedelta
from django.contrib.auth.models import Group, Permission
from django.utils import timezone
from django.test import override_settings
from apps.accounts.models import User, StaffProfile
from apps.accounts.permission_catalog import DEFAULT_ROLE_PERMISSIONS
from apps.tasks.models import Task
from apps.crm import models
from .test_inquiry_workflow import InquiryFlowBase


@override_settings(PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])
class DashboardAudienceTests(InquiryFlowBase):
    fixture_listing_status = 'DRAFT'
    def setUp(self):
        super().setUp()
        StaffProfile.objects.update_or_create(user=self.agent2, defaults={'full_name': 'کارشناس آزمایشی'})
        for role in ('GENERAL_MANAGER', 'RANGE_MANAGER', 'AGENT'):
            Group.objects.get(name=role).permissions.add(*Permission.objects.filter(codename__in=set(DEFAULT_ROLE_PERMISSIONS[role]) | {'task.view', 'followup.view'}))

    def feed(self, user, audience=None, extra=''):
        self.auth(user)
        query = f'&audience={audience}' if audience else ''
        response = self.client.get('/crm/api/dashboard/actions/?timeline=1'+query+extra)
        self.assertEqual(response.status_code, 200, response.content)
        return response.data

    def task(self, user, index=0):
        return Task.objects.create(title=f'کار آزمایشی {index}', created_by=user, assigned_to=user,
            due_date=timezone.localdate(), due_at=timezone.now()+timedelta(days=8, minutes=index))

    def test_disjoint_counts_and_pagination_before_limit(self):
        own = self.task(self.gm)
        others = [self.task(self.agent2, i+1) for i in range(15)]
        mine = self.feed(self.gm, 'mine')
        team = self.feed(self.gm, 'team', '&group=future&limit=7')
        self.assertEqual({x['id'] for x in mine['items']}, {f'task-{own.pk}'})
        self.assertEqual(mine['total'], 1)
        self.assertEqual(team['total'], 15)
        self.assertEqual(team['audience_counts'], {'mine':1,'team':15})
        pages = [team] + [self.feed(self.gm, 'team', f'&group=future&limit=7&offset={offset}') for offset in (7,14)]
        rows = [x for page in pages for x in page['items']]
        self.assertEqual({x['id'] for x in rows}, {f'task-{t.pk}' for t in others})
        self.assertEqual(len(rows), 15)
        self.assertTrue(all(not x['mine'] for x in rows))
        self.assertTrue(all(x['responsible_names'] == ['کارشناس آزمایشی'] for x in rows))

    def test_scope_and_revoked_permission_are_not_bypassed_by_audience(self):
        own = self.task(self.agent2)
        other = self.task(self.agent)
        stranger = User.objects.create_user(username='outside-audience', password='x')
        hidden = self.task(stranger)
        for audience in ('mine','team'):
            ids = {x['id'] for x in self.feed(self.agent2, audience)['items']}
            self.assertNotIn(f'task-{hidden.pk}', ids)
            self.assertNotIn(f'task-{other.pk}', ids)
        self.assertIn(f'task-{own.pk}', {x['id'] for x in self.feed(self.agent2,'mine')['items']})
        group = Group.objects.get(name='AGENT')
        group.permissions.remove(*Permission.objects.filter(codename__in=['task.manage','task.view']))
        self.agent2 = User.objects.get(pk=self.agent2.pk)
        for audience in ('mine','team'):
            self.assertEqual(self.feed(self.agent2,audience)['total'], 0)

    def test_managerial_decision_is_my_work_even_if_case_is_unassigned(self):
        case = models.PropertyRegistrationRequest.objects.create(contact=self.owner, created_by=self.agent2,
            sales_range=self.scope, lead_status='PENDING')
        mine = self.feed(self.manager, 'mine')
        self.assertIn(case.pk, {x['subject_id'] for x in mine['items'] if x['subject_type']=='PROPERTY_CASE'})
        self.assertNotIn(case.pk, {x['subject_id'] for x in self.feed(self.manager,'team')['items'] if x['subject_type']=='PROPERTY_CASE'})
        Group.objects.get(name='RANGE_MANAGER').permissions.clear()
        self.manager = User.objects.get(pk=self.manager.pk)
        self.assertEqual(self.feed(self.manager,'mine')['total'], 0)
        self.assertEqual(self.feed(self.manager,'team')['total'], 0)

    def test_invalid_audience_is_rejected(self):
        self.auth(self.gm)
        self.assertEqual(self.client.get('/crm/api/dashboard/actions/?timeline=1&audience=everyone').status_code,400)

    def test_current_operator_wins_over_creator_and_participation(self):
        self.scope.deal_types.add(self.deal_type)
        self.scope.districts.add(self.district)
        models.RangeRoute.objects.create(listing=self.listing, deal_type=self.deal_type, district=self.district,
            sales_range=self.scope, assigned_to=self.agent2, state='ASSIGNED')
        self.listing.status='ACTIVE'; self.listing.save(update_fields=['status'])
        inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.gm,
            lead_status='ACCEPTED', acceptance_status='ACCEPTED', needs_confirmed_at=timezone.now())
        models.RangeRoute.objects.create(inquiry=inquiry, deal_type=self.deal_type, district=self.district,
            sales_range=self.scope, assigned_to=self.agent2, state='ASSIGNED')
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=self.listing,
            introduced_by=self.gm, buyer_consultant=self.gm, seller_consultant=self.agent2)
        viewing = models.Viewing.objects.create(introduction=intro, assigned_to=self.agent2,
            scheduled_at=timezone.now()+timedelta(days=6))
        deal = models.Deal.objects.create(inquiry=inquiry, introduction=intro, property_file=self.listing,
            assigned_to=self.agent2, deal_type_version=self.sale_version,
            meeting_at=timezone.now()+timedelta(days=9))
        from apps.followups.models import FollowUp
        followup = FollowUp.objects.create(title='پیگیری آزمایشی', consultant=self.agent2,
            contact_name='آزمایشی', inquiry=inquiry, scheduled_at=timezone.now()+timedelta(days=5))
        ids = {f'viewing-{viewing.pk}', f'deal-{deal.pk}', f'followup-{followup.pk}'}
        mine = self.feed(self.gm, 'mine')
        team = self.feed(self.gm, 'team')
        self.assertTrue(ids.isdisjoint({x['id'] for x in mine['items']}))
        self.assertTrue(ids.issubset({x['id'] for x in team['items']}))
        self.assertTrue(all(x['responsible_names']==['کارشناس آزمایشی'] for x in team['items'] if x['id'] in ids))

    def test_range_and_internal_managers_see_only_authorized_colleagues(self):
        own = self.task(self.manager)
        teammate = self.task(self.agent2)
        outsider = User.objects.create_user(username='outside-team',password='x')
        hidden = self.task(outsider)
        for actor in (self.manager,):
            mine = {x['id'] for x in self.feed(actor,'mine')['items']}
            team = {x['id'] for x in self.feed(actor,'team')['items']}
            self.assertIn(f'task-{own.pk}', mine)
            self.assertNotIn(f'task-{own.pk}', team)
            self.assertIn(f'task-{teammate.pk}', team)
            self.assertNotIn(f'task-{hidden.pk}', team)
        internal = User.objects.create_user(username='internal-audience',password='x',role='INTERNAL_MANAGER')
        group = Group.objects.get(name='INTERNAL_MANAGER')
        group.permissions.add(*Permission.objects.filter(codename__in=['task.view','task.manage']))
        own_internal = self.task(internal)
        self.assertIn(f'task-{own_internal.pk}', {x['id'] for x in self.feed(internal,'mine')['items']})
        self.assertNotIn(f'task-{own_internal.pk}', {x['id'] for x in self.feed(internal,'team')['items']})
        group.permissions.clear()
        internal = User.objects.get(pk=internal.pk)
        self.assertEqual(self.feed(internal,'mine')['total'], 0)
        self.assertEqual(self.feed(internal,'team')['total'], 0)

    def test_inquiry_team_names_do_not_expand_into_other_ranges(self):
        from apps.accounts.models import ManagementScope, ScopeMembership
        other_range = ManagementScope.objects.create(name='رنج دیگر آزمایشی')
        outsider = User.objects.create_user(username='hidden-route-owner',password='x',role='AGENT')
        ScopeMembership.objects.create(scope=other_range,user=outsider,membership_role='MEMBER',started_at=timezone.now())
        for scope in (self.scope, other_range):
            scope.deal_types.add(self.deal_type)
            scope.districts.add(self.district)
        inquiry = models.Inquiry.objects.create(contact=self.buyer,created_by=self.agent2,
            lead_status='ACCEPTED',needs_confirmed_at=None)
        from apps.basics.models import District
        other_district = District.objects.create(name='other-audience-district', display_name='محله دیگر آزمایشی',city=self.district.city)
        other_range.districts.add(other_district)
        for scope, agent, district in ((self.scope,self.agent2,self.district),(other_range,outsider,other_district)):
            models.RangeRoute.objects.create(inquiry=inquiry,deal_type=self.deal_type,district=district,
                sales_range=scope,assigned_to=agent,state='ASSIGNED')
        team = self.feed(self.manager,'team')
        row = next(x for x in team['items'] if x['subject_type']=='INQUIRY' and x['subject_id']==inquiry.pk)
        self.assertEqual(row['responsible_names'],['کارشناس آزمایشی'])

    def test_general_manager_without_operation_permission_gets_no_work(self):
        manager = User.objects.create_user(username='general-audience',password='x',role='GENERAL_MANAGER')
        self.task(manager)
        self.task(self.agent2)
        Group.objects.get(name='GENERAL_MANAGER').permissions.clear()
        manager = User.objects.get(pk=manager.pk)
        self.assertEqual(self.feed(manager,'mine')['total'],0)
        self.assertEqual(self.feed(manager,'team')['total'],0)

    def test_audience_does_not_override_legacy_mine_filter(self):
        own = self.task(self.gm)
        self.task(self.agent2)
        self.auth(self.gm)
        response = self.client.get('/crm/api/dashboard/actions/?mine=1&audience=team')
        self.assertEqual(response.status_code,200)
        self.assertEqual({x['id'] for x in response.data['items']},{f'task-{own.pk}'})
