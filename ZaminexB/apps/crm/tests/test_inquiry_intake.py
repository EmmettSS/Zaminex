"""Initial responsibility rules; integration tests require real PostgreSQL."""
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from django.test import SimpleTestCase, TestCase
from django.core.exceptions import PermissionDenied, ValidationError
from apps.crm.services import inquiry_intake as intake


class InquiryIntakePolicyTests(SimpleTestCase):
    def test_referral_options_prioritize_the_viewing_manager_then_other_range_managers(self):
        from apps.crm.services.range_routing import inquiry_referral_agent_options

        def candidate(pk, name):
            return SimpleNamespace(pk=pk, username=name, get_full_name=lambda: name)

        eligible = [candidate(1, 'کارشناس'), candidate(2, 'مدیر اول'), candidate(3, 'مدیر دوم')]
        with patch('apps.crm.services.range_routing.active_memberships') as memberships, \
             patch('apps.crm.services.range_routing.inquiry_referral_candidates', return_value=eligible):
            memberships.return_value.filter.return_value.values_list.return_value = [2, 3, 4]
            for viewer, ids, names in [
                (3, [3, 2, 1], ['خودم', 'مدیر اول - مدیر رنج', 'کارشناس']),
                (1, [2, 3, 1], ['مدیر اول - مدیر رنج', 'مدیر دوم - مدیر رنج', 'کارشناس']),
            ]:
                options = inquiry_referral_agent_options(10, SimpleNamespace(pk=viewer))
                self.assertEqual(options, [dict(id=pk, name=name) for pk, name in zip(ids, names)])
            memberships.return_value.filter.assert_called_with(sales_range_id=10, membership_role='MANAGER')

    def prepare(self, mode='self', *, automatic=True):
        self.actor = SimpleNamespace(pk=7)
        self.route = SimpleNamespace(preference_id=100, deal_type_id=1, district_id=10, sales_range_id=2,
            assigned_to_id=None, state='AWAITING_AGENT', criteria_active=True, version=1)
        self.inquiry = MagicMock()
        self.inquiry.lead_status = 'PENDING'
        districts = MagicMock()
        districts.values_list.return_value = [10, 20]
        self.inquiry.preferences.all.return_value = [SimpleNamespace(pk=100, deal_type_id=1, districts=districts)]
        self.inquiry.responsibilities.filter.return_value.first.return_value = None
        self.inquiry.range_routes.select_for_update.return_value.filter.return_value.order_by.return_value = [self.route]
        options = [{'preference':100, 'deal_type':1, 'district':10, 'ranges':[{'id':2, 'name':'آزمایشی', 'mode':mode, 'agents':[{'id':8,'name':'آزمایشی کارشناس'}] if mode in ('company','manager') else []}]}]
        self.policy = SimpleNamespace(auto_accept_inquiries=automatic)
        self.options = patch.object(intake, 'intake_options', return_value=options)
        self.options.start(); self.addCleanup(self.options.stop)
        self.record = patch('apps.crm.services.range_routing._record').start()
        self.addCleanup(patch.stopall)
        patch('apps.crm.services.range_routing.sync_route_task').start()
        patch('apps.crm.services.range_notifications.notify_route_change').start()
        self.reconcile = patch('apps.crm.services.inquiry_responsibilities.reconcile_responsibilities').start()

    def apply(self, choices=None):
        # Policy unit tests bypass only the transaction wrapper; integration tests cover rollback.
        return intake.apply_initial_responsibilities.__wrapped__(self.inquiry,self.actor,[] if choices is None else choices,self.policy)

    def test_auto_self_responsibility_uses_the_actor_without_assignment_grant(self):
        self.prepare(); self.apply()
        self.assertIs(self.route.assigned_to,self.actor)
        self.assertEqual(self.route.state,'ASSIGNED')
        self.assertEqual(self.inquiry.lead_status,'ACCEPTED')
        self.assertTrue(self.inquiry.lead_auto_accepted)
        self.reconcile.assert_called_once_with(self.inquiry, self.actor, explicit={(100, 2): self.actor.pk})

    def test_manual_self_responsibility_does_not_accept_the_request(self):
        self.prepare(automatic=False); self.apply()
        self.assertEqual(self.inquiry.lead_status,'PENDING')
        self.inquiry.save.assert_not_called()
        self.assertIs(self.route.assigned_to,self.actor)

    def test_self_cannot_choose_another_person(self):
        self.prepare()
        with self.assertRaises(PermissionDenied): self.apply([{'deal_type':1,'district':10,'assigned_to':8}])
        self.record.assert_not_called();self.inquiry.save.assert_not_called()
        self.reconcile.assert_not_called()

    def test_stale_or_out_of_scope_range_is_rejected_before_writes(self):
        self.prepare()
        with self.assertRaises(ValidationError): self.apply([{'deal_type':1,'district':10,'sales_range':99}])
        self.record.assert_not_called();self.inquiry.save.assert_not_called()
        self.reconcile.assert_not_called()

    def test_manager_requires_an_eligible_consultant(self):
        self.prepare('manager')
        for value in [None,99,True]:
            with self.subTest(value=value), self.assertRaises(ValidationError):
                self.apply([{'deal_type':1,'district':10,**({'assigned_to':value} if value is not None else {})}])
        self.record.assert_not_called()

    def test_company_default_does_not_create_a_direct_assignment(self):
        self.prepare('company');self.apply()
        self.assertEqual(self.route.state,'AWAITING_AGENT')
        self.assertIsNone(self.route.assigned_to_id)

    def test_unrelated_or_duplicate_decisions_are_rejected(self):
        self.prepare()
        for choices in [[{'deal_type':1,'district':99}], [{'deal_type':1,'district':10}]*2]:
            with self.subTest(choices=choices), self.assertRaises(ValidationError): self.apply(choices)
        self.record.assert_not_called()

    def test_direct_company_assignment_revalidates_and_uses_the_eligible_person(self):
        self.prepare('company',automatic=False)
        target=SimpleNamespace(pk=8)
        with patch.object(intake.User.objects,'get',return_value=target):
            self.apply([{'deal_type':1,'district':10,'sales_range':2,'assigned_to':8}])
        self.assertIs(self.route.assigned_to,target)
        self.assertEqual(self.inquiry.lead_status,'ACCEPTED')
        self.assertFalse(self.inquiry.lead_auto_accepted)

    def test_invalid_second_section_does_not_mutate_the_valid_first_section(self):
        self.prepare()
        other=SimpleNamespace(preference_id=100,deal_type_id=1,district_id=20,sales_range_id=3,assigned_to_id=None,state='AWAITING_AGENT',criteria_active=True,version=1)
        self.inquiry.range_routes.select_for_update.return_value.filter.return_value.order_by.return_value=[self.route,other]
        with patch.object(intake,'intake_options',return_value=[
            {'preference':100,'deal_type':1,'district':10,'ranges':[{'id':2,'mode':'self','agents':[]}]},
            {'preference':100,'deal_type':1,'district':20,'ranges':[{'id':3,'mode':'self','agents':[]}]}]):
            with self.assertRaises(ValidationError):self.apply([{'deal_type':1,'district':20,'sales_range':99}])
        self.assertEqual(self.route.state,'AWAITING_AGENT')
        self.record.assert_not_called();self.inquiry.save.assert_not_called()
        self.reconcile.assert_not_called()

    def test_pending_reception_is_not_ready_for_matching(self):
        from apps.crm.services.range_routing import inquiry_routing_ready
        inquiry=MagicMock();inquiry.lead_status='PENDING';inquiry.range_routes.exists.return_value=True
        self.assertFalse(inquiry_routing_ready(inquiry))


class InquiryIntakeIntegrationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from .test_range_routing import RangeRoutingTests
        RangeRoutingTests.setUpTestData.__func__(cls)
        from apps.accounts.models import User
        from django.contrib.auth.models import Group,Permission
        cls.agent=User.objects.create_user(username='intake-agent-test',role='AGENT')
        cls.manager=User.objects.create_user(username='intake-range-manager-test',role='RANGE_MANAGER')
        cls.r1.members.add(cls.agent);cls.r2.members.add(cls.agent)
        cls.r1.managers.add(cls.manager)
        for name,codes in [('AGENT',['case.create','inquiry.manage','inquiry.view']),('RANGE_MANAGER',['case.create','case.assign','inquiry.view'])]:
            group=Group.objects.get(name=name);group.permissions.clear()
            group.permissions.add(*Permission.objects.filter(codename__in=codes))
        from apps.common.test_deal_schemas import dynamic_version_fixture
        dynamic_version_fixture(cls.buy,'SALE');dynamic_version_fixture(cls.rent,'RENT')

    def create(self, actor=None, **values):
        from apps.crm.services.inquiry_workflow import create_inquiry
        return create_inquiry(actor or self.agent,{'contact':self.contact.pk,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk]}],'route_choices':[],**values})

    def automatic(self):
        from apps.crm.models import WorkflowSettings
        settings=WorkflowSettings.load();settings.auto_accept_inquiries=True;settings.save()

    def test_multi_range_self_registration_and_work_are_idempotent(self):
        from apps.crm.services.range_routing import sync_inquiry_routes
        self.automatic()
        inquiry=self.create(preferences=[{'deal_type':self.buy.pk,'districts':[self.a.pk]},{'deal_type':self.rent.pk,'districts':[self.b.pk]}])
        routes=list(inquiry.range_routes.order_by('pk'))
        self.assertEqual(len(routes),2)
        self.assertTrue(all(route.assigned_to_id==self.agent.pk and route.state=='ASSIGNED' for route in routes))
        tasks=[route.task_id for route in routes];self.assertTrue(all(tasks))
        sync_inquiry_routes(inquiry.pk,actor=self.agent)
        self.assertEqual(list(inquiry.range_routes.order_by('pk').values_list('task_id',flat=True)),tasks)

    def test_manual_self_assignment_stays_pending_until_manager_approval(self):
        from apps.crm.services.range_routing import decide_route,inquiry_routing_ready
        inquiry=self.create();route=inquiry.range_routes.get()
        self.assertEqual(inquiry.lead_status,'PENDING');self.assertFalse(inquiry_routing_ready(inquiry))
        self.assertNotEqual(getattr(route.task,'assigned_to_id',None),self.agent.pk)
        decide_route(route.pk,self.manager,version=route.version,assigned_to_id=self.agent.pk)
        inquiry.refresh_from_db();route.refresh_from_db()
        self.assertEqual(inquiry.lead_status,'ACCEPTED');self.assertTrue(inquiry_routing_ready(inquiry))
        self.assertEqual(route.task.assigned_to_id,self.agent.pk)

    def test_manager_selects_the_consultant_during_creation(self):
        inquiry=self.create(self.manager,route_choices=[{'deal_type':self.buy.pk,'district':self.a.pk,'sales_range':self.r1.pk,'assigned_to':self.agent.pk}])
        self.assertEqual(inquiry.range_routes.get().assigned_to_id,self.agent.pk)
        self.assertEqual(inquiry.lead_status,'ACCEPTED')

    def test_outside_agent_and_revoked_permission_do_not_save_a_partial_inquiry(self):
        from apps.crm.models import Inquiry
        from django.contrib.auth.models import Group,Permission
        before=Inquiry.objects.count()
        with self.assertRaises(ValidationError): self.create(self.manager,route_choices=[{'deal_type':self.buy.pk,'district':self.a.pk,'assigned_to':self.actor.pk}])
        self.assertEqual(Inquiry.objects.count(),before)
        Group.objects.get(name='RANGE_MANAGER').permissions.remove(Permission.objects.get(codename='case.assign'))
        with self.assertRaises(PermissionDenied): self.create(self.manager,route_choices=[{'deal_type':self.buy.pk,'district':self.a.pk,'assigned_to':self.agent.pk}])
        self.assertEqual(Inquiry.objects.count(),before)

    def test_options_endpoint_requires_effective_create_not_manager_title(self):
        from apps.common.testing import CRMAPIClient
        from django.contrib.auth.models import Group
        client=CRMAPIClient();client.force_authenticate(self.manager)
        Group.objects.get(name='RANGE_MANAGER').permissions.clear()
        response=client.post('/crm/api/inquiries/intake-options/',{'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk]}]},format='json')
        self.assertEqual(response.status_code,403)

    def test_reassignment_cancels_previous_consultant_work_instead_of_completing_it(self):
        from apps.accounts.models import User
        from apps.crm.services.range_routing import decide_route
        from apps.followups.models import FollowUp, FollowUpStatus
        self.automatic()
        inquiry=self.create()
        route=inquiry.range_routes.get()
        old_task=route.task
        old_followup=FollowUp.objects.get(responsibility=route.responsibility,status=FollowUpStatus.SCHEDULED)
        replacement=User.objects.create_user(username='intake-replacement-test',role='AGENT')
        self.r1.members.add(replacement)
        decide_route(route.pk,self.manager,version=route.version,assigned_to_id=replacement.pk)
        old_task.refresh_from_db();old_followup.refresh_from_db()
        self.assertEqual(old_task.status,'CANCELLED')
        self.assertEqual(old_followup.status,FollowUpStatus.CANCELLED)

    def save_overlap_needs(self):
        from apps.crm.services.inquiry_workflow import save_inquiry_needs
        self.automatic();inquiry=self.create()
        self.r2.deal_types.add(self.buy);self.r1.districts.add(self.b)
        inquiry=save_inquiry_needs(inquiry.pk,self.agent,{'version':inquiry.version,'preferences':[{'deal_type':self.buy.pk,'districts':[self.a.pk,self.b.pk]}]})
        return inquiry

    def test_saved_setup_preserves_valid_routes_and_selects_only_new_overlap(self):
        from apps.crm.services.inquiry_intake import saved_needs_routing
        inquiry=self.save_overlap_needs();old_task=inquiry.range_routes.get(district=self.a).task_id
        _,options=saved_needs_routing(inquiry.pk,self.agent,{'version':inquiry.version})
        self.assertEqual([(row['deal_type'],row['district']) for row in options],[(self.buy.pk,self.b.pk)])
        inquiry,_=saved_needs_routing(inquiry.pk,self.agent,{'version':inquiry.version,'route_choices':[{'deal_type':self.buy.pk,'district':self.b.pk,'sales_range':self.r2.pk}]})
        self.assertEqual(inquiry.range_routes.get(district=self.b).assigned_to_id,self.agent.pk)
        self.assertEqual(inquiry.range_routes.get(district=self.a).task_id,old_task)
        _,options=saved_needs_routing(inquiry.pk,self.agent,{'version':inquiry.version})
        self.assertEqual(options,[])

    def test_incomplete_setup_blocks_matching_and_invalid_choice_keeps_saved_needs(self):
        from apps.crm.services.inquiry_intake import saved_needs_routing
        from apps.crm.services.range_routing import inquiry_routing_ready
        inquiry=self.save_overlap_needs();version=inquiry.version
        self.assertFalse(inquiry_routing_ready(inquiry))
        with self.assertRaises(ValidationError):
            saved_needs_routing(inquiry.pk,self.agent,{'version':version,'route_choices':[{'deal_type':self.buy.pk,'district':self.b.pk,'sales_range':99999}]})
        inquiry.refresh_from_db();self.assertEqual(inquiry.version,version)
        self.assertEqual(inquiry.range_routes.count(),2)
        self.assertEqual(inquiry.preferences.get().districts.count(),2)

    def test_setup_needs_explicit_operation_permission_and_correct_parent_scope(self):
        from apps.crm.services.inquiry_intake import saved_needs_routing
        from apps.accounts.models import User
        from django.contrib.auth.models import Group,Permission
        inquiry=self.save_overlap_needs()
        outsider=User.objects.create_user(username='routing-outsider-test',role='AGENT')
        with self.assertRaises(PermissionDenied):saved_needs_routing(inquiry.pk,outsider,{'version':inquiry.version})
        Group.objects.get(name='AGENT').permissions.remove(Permission.objects.get(codename='inquiry.manage'))
        with self.assertRaises(PermissionDenied):saved_needs_routing(inquiry.pk,self.agent,{'version':inquiry.version})

    def test_manager_sees_only_own_neighborhoods_and_must_choose_an_eligible_consultant(self):
        from apps.crm.services.inquiry_intake import saved_needs_routing
        inquiry=self.save_overlap_needs()
        # r2 is not managed by this range manager; only r1 is offered.
        _,options=saved_needs_routing(inquiry.pk,self.manager,{'version':inquiry.version})
        self.assertEqual({scope['id'] for row in options for scope in row['ranges']},{self.r1.pk})
        with self.assertRaises(ValidationError):saved_needs_routing(inquiry.pk,self.manager,{'version':inquiry.version,'route_choices':[{'deal_type':self.buy.pk,'district':self.b.pk,'sales_range':self.r1.pk}]})
        saved_needs_routing(inquiry.pk,self.manager,{'version':inquiry.version,'route_choices':[{'deal_type':self.buy.pk,'district':self.b.pk,'sales_range':self.r1.pk,'assigned_to':self.agent.pk}]})
        self.assertEqual(inquiry.range_routes.get(district=self.b).assigned_to_id,self.agent.pk)

    def test_setup_endpoint_rechecks_version_and_does_not_require_create(self):
        from apps.common.testing import CRMAPIClient
        from django.contrib.auth.models import Group,Permission
        inquiry=self.save_overlap_needs()
        Group.objects.get(name='AGENT').permissions.remove(Permission.objects.get(codename='case.create'))
        client=CRMAPIClient();client.force_authenticate(self.agent)
        path=f'/crm/api/inquiries/{inquiry.pk}/routing-setup/'
        response=client.post(path,{'version':inquiry.version},format='json')
        self.assertEqual(response.status_code,200,response.data)
        response=client.post(path,{'version':inquiry.version-1,'route_choices':[]},format='json')
        self.assertEqual(response.status_code,409,response.data)

    def test_company_managers_have_all_matching_ranges_but_need_operation_permission(self):
        from apps.crm.services.inquiry_intake import saved_needs_routing
        from apps.accounts.models import User
        from django.contrib.auth.models import Group, Permission
        inquiry=self.save_overlap_needs()
        for role in ('GENERAL_MANAGER','INTERNAL_MANAGER'):
            with self.subTest(role=role):
                actor=User.objects.create_user(username=f'routing-{role.lower()}-test',role=role)
                group=Group.objects.get(name=role)
                group.permissions.add(Permission.objects.get(codename='inquiry.view'),Permission.objects.get(codename='case.assign'))
                _,options=saved_needs_routing(inquiry.pk,actor,{})
                self.assertEqual({scope['id'] for row in options for scope in row['ranges']},{self.r1.pk,self.r2.pk})
                self.assertTrue(all(scope['mode']=='company' for row in options for scope in row['ranges']))
                group.permissions.clear()
                with self.assertRaises(PermissionDenied):saved_needs_routing(inquiry.pk,actor,{})

    def test_unconfirmed_routes_stay_out_of_queue_and_do_not_create_work(self):
        from apps.common.testing import CRMAPIClient
        from apps.accounts.models import User
        inquiry = self.save_overlap_needs()
        pending = inquiry.range_routes.filter(assigned_to__isnull=True)
        self.assertTrue(pending.exists())
        self.assertFalse(pending.filter(task__isnull=False).exists())
        client = CRMAPIClient()
        client.force_authenticate(User.objects.create_superuser(username='آزمایشی-صف'))
        response = client.get(f'/crm/api/inquiries/{inquiry.pk}/routing-setup/')
        self.assertEqual(response.status_code, 200, response.data)
        rows = response.data['routes']
        self.assertTrue(rows)
        # The shared management read returns assigned and pending sections.
        expected = set(pending.values_list('preference_id', 'district_id'))
        actual = {(row['preference'], row['district']) for row in rows if row['assigned_to'] is None}
        self.assertEqual(actual, expected)

    def test_incomplete_neighborhood_routing_has_its_own_stage(self):
        from apps.crm.services.inquiry_workflow import inquiry_stage, INQUIRY_STAGE_LABELS
        from apps.crm.services.inquiry_intake import saved_needs_routing
        inquiry=self.save_overlap_needs()
        self.assertEqual(inquiry_stage(inquiry),'routing')
        self.assertEqual(INQUIRY_STAGE_LABELS['routing'],'تکمیل ارجاع نیازها')
        from apps.crm.services.next_steps import inquiry_next_step
        self.assertEqual(inquiry_next_step(inquiry,self.agent)['key'],'routing')
        inquiry,_=saved_needs_routing(inquiry.pk,self.agent,{'version':inquiry.version,'route_choices':[{'deal_type':self.buy.pk,'district':self.b.pk,'sales_range':self.r2.pk}]})
        self.assertEqual(inquiry_stage(inquiry),'matching')
        inquiry.lead_status='PENDING';inquiry.save()
        self.assertEqual(inquiry_stage(inquiry),'reception')

    def test_manager_can_review_pending_expert_choice_and_move_to_another_managed_range(self):
        from apps.crm.services.inquiry_intake import saved_needs_routing
        from apps.accounts.models import User
        inquiry=self.create()  # Expert's self-assignment is still pending reception.
        self.r2.deal_types.add(self.buy);self.r2.districts.add(self.a)
        self.r2.managers.add(self.manager)
        replacement=User.objects.create_user(username='manager-review-destination',role='AGENT')
        self.r2.members.add(replacement)
        _,options=saved_needs_routing(inquiry.pk,self.manager,{})
        self.assertEqual(len(options),1)
        self.assertEqual(options[0]['selected_range'],self.r1.pk)
        self.assertEqual({scope['id'] for scope in options[0]['ranges']},{self.r1.pk,self.r2.pk})
        self.r2.managers.remove(self.manager)
        _,restricted=saved_needs_routing(inquiry.pk,self.manager,{})
        self.assertEqual({scope['id'] for scope in restricted[0]['ranges']},{self.r1.pk})
        with self.assertRaises(ValidationError):
            saved_needs_routing(inquiry.pk,self.manager,{'version':inquiry.version,'route_choices':[{'deal_type':self.buy.pk,'district':self.a.pk,'sales_range':self.r2.pk,'assigned_to':replacement.pk}]})
        self.r2.managers.add(self.manager)
        inquiry,_=saved_needs_routing(inquiry.pk,self.manager,{'version':inquiry.version,'route_choices':[{'deal_type':self.buy.pk,'district':self.a.pk,'sales_range':self.r2.pk,'assigned_to':replacement.pk}]})
        route=inquiry.range_routes.get()
        self.assertEqual(route.sales_range_id,self.r2.pk)
        self.assertEqual(route.assigned_to_id,replacement.pk)
        self.assertEqual(inquiry.lead_status,'ACCEPTED')
        _,options=saved_needs_routing(inquiry.pk,self.manager,{})
        self.assertEqual(options,[])

    def test_range_manager_is_an_eligible_consultant_in_both_assignment_paths(self):
        from apps.crm.services.inquiry_intake import saved_needs_routing, intake_options
        from apps.crm.services.range_routing import route_payload, decide_route, sync_inquiry_routes, inquiry_routing_ready
        from django.contrib.auth.models import Group, Permission
        Group.objects.get(name='RANGE_MANAGER').permissions.add(Permission.objects.get(codename='inquiry.manage'),Permission.objects.get(codename='inquiry.view'))
        inquiry=self.create()
        self.assertIn(self.manager.pk,[agent['id'] for agent in intake_options(self.manager,[{'deal_type':self.buy.pk,'districts':[self.a.pk]}])[0]['ranges'][0]['agents']])
        route=inquiry.range_routes.get()
        self.assertIn(self.manager.pk,[agent['id'] for agent in route_payload(route,self.manager)['agents']])
        self.assertEqual(next(agent['name'] for agent in route_payload(route,self.manager)['agents'] if agent['id']==self.manager.pk),'خودم')
        self.assertEqual(next(agent['name'] for agent in intake_options(self.manager,[{'deal_type':self.buy.pk,'districts':[self.a.pk]}])[0]['ranges'][0]['agents'] if agent['id']==self.manager.pk),'خودم')
        inquiry,_=saved_needs_routing(inquiry.pk,self.manager,{'version':inquiry.version,'route_choices':[{'deal_type':self.buy.pk,'district':self.a.pk,'sales_range':self.r1.pk,'assigned_to':self.manager.pk}]})
        self.assertTrue(inquiry_routing_ready(inquiry))
        sync_inquiry_routes(inquiry.pk,actor=self.manager)
        route.refresh_from_db();self.assertEqual(route.state,'ASSIGNED')
        route=decide_route(route.pk,self.manager,version=route.version,assigned_to_id=self.manager.pk)
        self.assertEqual(route.assigned_to_id,self.manager.pk)

    def test_matching_next_step_does_not_require_permissions_for_future_stages(self):
        from apps.crm.services.next_steps import inquiry_next_step
        from django.contrib.auth.models import Group,Permission
        self.automatic();inquiry=self.create()
        Group.objects.get(name='AGENT').permissions.add(Permission.objects.get(codename='introduction.manage'))
        result=inquiry_next_step(inquiry,self.agent)
        self.assertEqual(result['key'],'matching')
        self.assertTrue(result['canAct'])
        self.assertEqual(result['headline'],'فایل‌های پیشنهادی را بررسی کنید')

    def test_dashboard_responsibility_uses_routes_despite_stale_global_owner(self):
        from apps.crm.models import Inquiry
        from apps.crm.services.dashboard_action_stages import inquiry_responsibility, inquiry_is_mine
        self.automatic(); inquiry = self.create()
        inquiry.assigned_to = self.manager
        inquiry.save(update_fields=['assigned_to'])
        self.assertTrue(Inquiry.objects.filter(inquiry_responsibility(self.agent, mine_only=True), pk=inquiry.pk).exists())
        self.assertFalse(Inquiry.objects.filter(inquiry_responsibility(self.manager, mine_only=True), pk=inquiry.pk).exists())
        self.assertTrue(inquiry_is_mine(inquiry, self.agent))
        self.assertFalse(inquiry_is_mine(inquiry, self.manager))

    def test_next_step_route_owner_ignores_stale_global_owner(self):
        from apps.crm.services.next_steps import inquiry_next_step
        self.automatic(); inquiry = self.create()
        inquiry.assigned_to = self.manager
        inquiry.save(update_fields=['assigned_to'])
        result = inquiry_next_step(inquiry, self.agent)
        self.assertEqual(result['key'], 'matching')
        self.assertEqual(result['owner'], str(self.agent))

    def test_inquiry_list_owner_filter_and_search_use_eligible_routes(self):
        from apps.crm.models import Inquiry
        from apps.crm.views import InquiryViewSet
        from rest_framework.request import Request
        from rest_framework.test import APIRequestFactory
        self.automatic(); inquiry = self.create()
        inquiry.assigned_to = self.manager
        inquiry.save(update_fields=['assigned_to'])
        factory = APIRequestFactory()
        for params, expected in [
            ({'assigned_to': self.agent.pk}, True),
            ({'assigned_to': self.manager.pk}, False),
            ({'search': self.agent.username}, True),
            ({'search': self.manager.username}, False),
        ]:
            view = InquiryViewSet()
            view.request = Request(factory.get('/', params))
            from django.db.models import OuterRef, Subquery
            from apps.crm.models import PersonalCaseName
            annotated = Inquiry.objects.filter(pk=inquiry.pk).annotate(personal_name=Subquery(
                PersonalCaseName.objects.filter(user=self.agent, inquiry_id=OuterRef("pk")).values("name")[:1]))
            queryset = view.apply_list_query(annotated)
            self.assertEqual(queryset.exists(), expected, params)
        view.request = Request(factory.get('/', {'assigned_to': self.agent.pk}))
        self.assertFalse(view.apply_list_query(Inquiry.objects.none()).exists())

    def test_pipeline_inquiry_owner_filters_and_options_ignore_global_owner(self):
        from apps.crm.services.pipeline_board import _filtered_queryset, pipeline_filter_options
        self.automatic(); inquiry = self.create()
        inquiry.assigned_to = self.manager
        inquiry.save(update_fields=['assigned_to'])
        self.assertTrue(_filtered_queryset('inquiries', self.agent, {'assignee': self.agent.pk}).filter(pk=inquiry.pk).exists())
        self.assertFalse(_filtered_queryset('inquiries', self.agent, {'assignee': self.manager.pk}).filter(pk=inquiry.pk).exists())
        options = pipeline_filter_options('inquiries', self.agent, {})
        self.assertIn(self.agent.pk, [row['id'] for row in options['staff']])
        self.assertNotIn(self.manager.pk, [row['id'] for row in options['staff']])
