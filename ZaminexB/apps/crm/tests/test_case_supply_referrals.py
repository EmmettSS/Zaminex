from django.test import TestCase
from django.contrib.auth.models import Group, Permission
from apps.accounts.models import User
from apps.common.testing import CRMAPIClient
from apps.common.test_deal_schemas import dynamic_version_fixture
from apps.crm.models import PropertyRegistrationRequest, RangeRoute
from apps.properties.models import Property
from apps.listings.models import PropertyFile
from . import test_range_routing


class CaseSupplyReferralTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        test_range_routing.RangeRoutingTests.setUpTestData.__func__(cls)
        dynamic_version_fixture(cls.buy, 'SALE')
        dynamic_version_fixture(cls.rent, 'RENT')
        Group.objects.get(name='RANGE_MANAGER').permissions.add(*Permission.objects.filter(
            codename__in=['case.view', 'listing.view', 'listing.create', 'property_file.assign']))
        cls.manager = User.objects.create_user(username='case-supply-manager', role='RANGE_MANAGER')
        cls.agent = User.objects.create_user(username='case-supply-agent', role='AGENT')
        cls.outsider = User.objects.create_user(username='case-supply-outsider', role='AGENT')
        cls.r1.managers.add(cls.manager)
        cls.r1.members.add(cls.agent)
        cls.prop = Property.objects.create(title='ملک آزمایشی ارجاع مستقیم', consultant=cls.actor,
            area=100, address='آزمایشی', district=cls.a, review_status='APPROVED',
            status='AVAILABLE', property_type='APARTMENT')
        cls.case = PropertyRegistrationRequest.objects.create(contact=cls.contact, sales_range=cls.r1,
            resulting_property=cls.prop, status='COMPLETED')

    def setUp(self):
        self.client = CRMAPIClient()
        self.authenticate()
        self.url = f'/crm/api/property-cases/{self.case.pk}/supply-referrals/'

    def authenticate(self):
        self.client.force_authenticate(User.objects.get(pk=self.manager.pk))

    def payload(self, **changes):
        return {'deal_type': self.buy.pk, 'sales_range': self.r1.pk, 'assigned_to': self.agent.pk, **changes}

    def test_options_are_transaction_specific_and_return_only_authorized_candidates(self):
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([d['id'] for d in response.data['available']], [self.buy.pk])
        candidates = response.data['available'][0]['ranges'][0]['agents']
        self.assertIn(self.agent.pk, [u['id'] for u in candidates])
        self.assertNotIn(self.outsider.pk, [u['id'] for u in candidates])

    def test_creates_draft_and_changes_agent_without_reopening_or_duplicating(self):
        response = self.client.post(self.url, self.payload(), format='json')
        self.assertEqual(response.status_code, 201, response.data)
        route = RangeRoute.objects.get(pk=response.data['id'])
        listing = route.listing
        self.assertEqual(listing.status, 'DRAFT')
        self.assertEqual(listing.assigned_to_id, self.agent.pk)
        self.assertEqual(route.assigned_to_id, self.agent.pk)
        self.case.refresh_from_db()
        self.assertEqual(self.case.status, 'COMPLETED')
        other = User.objects.create_user(username='case-supply-next', role='AGENT')
        self.r1.members.add(other)
        changed=self.client.post(f'/crm/api/property-files/{route.listing_id}/referral/',
            {'version':route.version, 'assigned_to':other.pk}, format='json')
        self.assertEqual(changed.status_code, 200, changed.data)
        listing.refresh_from_db()
        self.assertEqual(listing.assigned_to_id, other.pk)
        self.assertGreaterEqual(route.events.count(), 2)
        duplicate = self.client.post(self.url, self.payload(), format='json')
        self.assertEqual(duplicate.status_code, 409, duplicate.data)
        self.assertEqual(PropertyFile.objects.filter(property=self.prop).count(), 1)
        listing.refresh_from_db()
        self.assertEqual(listing.assigned_to_id, other.pk)
        options = self.client.get(self.url).data
        self.assertEqual(options['available'], [])
        self.assertEqual(options['routes'][0]['assigned_to'], other.pk)

    def test_wrong_transaction_range_or_agent_cannot_create_supply(self):
        for changes in [{'deal_type':self.rent.pk}, {'sales_range':self.r2.pk}, {'assigned_to':self.outsider.pk}]:
            response = self.client.post(self.url, self.payload(**changes), format='json')
            self.assertIn(response.status_code, [400,403], response.data)
            self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())

    def test_missing_and_revoked_grants_are_not_replaced_by_manager_role(self):
        group = Group.objects.get(name='RANGE_MANAGER')
        for code in ['listing.create','property_file.assign']:
            permission = Permission.objects.get(codename=code)
            group.permissions.remove(permission)
            self.authenticate()
            self.assertEqual(self.client.get(self.url).data['available'], [])
            self.assertEqual(self.client.post(self.url, self.payload(), format='json').status_code,403)
            group.permissions.add(permission)
        group.permissions.remove(Permission.objects.get(codename='listing.view'))
        self.authenticate()
        self.assertEqual(self.client.get(self.url).status_code,403)
        self.assertEqual(self.client.post(self.url, self.payload(), format='json').status_code,403)
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())

    def test_foreign_case_is_not_readable_or_writable(self):
        other = PropertyRegistrationRequest.objects.create(contact=self.contact, sales_range=self.r2,
            resulting_property=None, status='COMPLETED')
        url = f'/crm/api/property-cases/{other.pk}/supply-referrals/'
        self.assertEqual(self.client.get(url).status_code,404)
        self.assertEqual(self.client.post(url,self.payload(),format='json').status_code,404)

    def test_unapproved_property_cannot_start_referrals(self):
        self.prop.review_status='PENDING';self.prop.save()
        self.assertEqual(self.client.get(self.url).data['available'],[])
        self.assertEqual(self.client.post(self.url,self.payload(),format='json').status_code,403)

    def test_assignment_failure_rolls_back_the_new_draft_and_route(self):
        from unittest.mock import patch
        from django.core.exceptions import ValidationError
        with patch('apps.crm.services.case_supply_referrals.decide_route', side_effect=ValidationError('تعارض آزمایشی')):
            response=self.client.post(self.url,self.payload(),format='json')
        self.assertEqual(response.status_code,400,response.data)
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())
        self.assertFalse(RangeRoute.objects.filter(listing__property=self.prop).exists())

    def test_overlapping_ranges_require_explicit_authorized_range(self):
        self.r2.deal_types.add(self.buy)
        self.r2.districts.add(self.a)
        # The second matching range is not this manager's responsibility.
        response=self.client.get(self.url)
        self.assertEqual([r['id'] for r in response.data['available'][0]['ranges']],[self.r1.pk])
        created=self.client.post(self.url,self.payload(),format='json')
        self.assertEqual(created.status_code,201,created.data)
        self.assertEqual(created.data['sales_range'],self.r1.pk)
        self.assertEqual(created.data['assigned_to'],self.agent.pk)

    def test_manager_creates_and_operates_supply_without_being_its_assignee(self):
        from apps.crm.services.supply_access import can_operate_supply
        group=Group.objects.get(name='RANGE_MANAGER')
        group.permissions.add(*Permission.objects.filter(codename__in=['listing.edit','listing.status']))
        self.authenticate()
        body=self.payload();body.pop('assigned_to')
        response=self.client.post(self.url,body,format='json')
        self.assertEqual(response.status_code,201,response.data)
        route=RangeRoute.objects.get(pk=response.data['id'])
        self.assertIsNone(route.assigned_to_id)
        self.assertIsNone(route.listing.assigned_to_id)
        self.assertEqual(route.state,'AWAITING_AGENT')
        for code in ['listing.view','listing.edit','listing.status','property_file.assign']:
            self.assertTrue(can_operate_supply(User.objects.get(pk=self.manager.pk),route.listing,code),code)
        assigned=self.client.post(f'/crm/api/property-files/{route.listing_id}/referral/',
            {'version':route.version,'assigned_to':self.agent.pk},format='json')
        self.assertEqual(assigned.status_code,200,assigned.data)
        route.refresh_from_db()
        updated=self.client.patch(f'/crm/api/listings/{route.listing_id}/',
            {'version':route.listing.version,'description':'ویرایش آزمایشی مدیر بدون ارجاع به خود'},format='json')
        self.assertEqual(updated.status_code,200,updated.data)
        route.listing.refresh_from_db()
        self.assertEqual(route.listing.assigned_to_id,self.agent.pk)
        group.permissions.remove(Permission.objects.get(codename='listing.edit'))
        self.authenticate()
        self.assertFalse(can_operate_supply(User.objects.get(pk=self.manager.pk),route.listing,'listing.edit'))
        denied=self.client.patch(f'/crm/api/listings/{route.listing_id}/',{'description':'آزمایشی'},format='json')
        self.assertEqual(denied.status_code,403)
        self.r1.deal_types.remove(self.buy)
        self.assertFalse(can_operate_supply(User.objects.get(pk=self.manager.pk),route.listing,'listing.status'))

    def test_manager_without_grant_cannot_create_even_when_no_agent_is_requested(self):
        Group.objects.get(name='RANGE_MANAGER').permissions.remove(Permission.objects.get(codename='listing.create'))
        self.authenticate()
        body=self.payload();body.pop('assigned_to')
        self.assertEqual(self.client.post(self.url,body,format='json').status_code,403)
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())

    def test_manager_labels_and_priority_are_viewer_specific_for_new_and_existing_supply(self):
        # Create another manager after the worker: priority must not follow user ids.
        self.manager.first_name='امین'; self.manager.last_name='زارعی'; self.manager.save()
        another = User.objects.create_user(username='other-referral-manager', role='RANGE_MANAGER', first_name='مدیر', last_name='دوم')
        self.r1.managers.add(another)
        def new_options():
            response = self.client.get(self.url)
            self.assertEqual(response.status_code,200,response.data)
            return response.data['available'][0]['ranges'][0]['agents']
        options = new_options()
        self.assertEqual(options[:2], [{'id':self.manager.pk,'name':'خودم'}, {'id':another.pk,'name':'مدیر دوم - مدیر رنج'}])
        self.assertEqual(options[2]['id'],self.agent.pk)
        for role in ['INTERNAL_MANAGER', 'GENERAL_MANAGER', 'ADMIN']:
            viewer = User.objects.create_user(username=f'label-viewer-{role}',role=role)
            group = Group.objects.get(name={'ADMIN':'SYSTEM_MANAGER'}.get(role,role))
            group.permissions.add(*Permission.objects.filter(codename__in=['case.view','listing.view','listing.create','property_file.assign']))
            self.client.force_authenticate(User.objects.get(pk=viewer.pk))
            options=new_options()
            self.assertEqual(options[0],{'id':self.manager.pk,'name':'امین زارعی - مدیر رنج'})
            self.assertEqual(options[1]['id'],another.pk)
            self.assertEqual(options[2]['id'],self.agent.pk)
        self.authenticate()
        created=self.client.post(self.url,self.payload(assigned_to=self.manager.pk),format='json')
        self.assertEqual(created.status_code,201,created.data)
        self.assertEqual(created.data['assigned_to'],self.manager.pk)
        self.assertEqual(created.data['agents'][0],{'id':self.manager.pk,'name':'خودم'})
        route=RangeRoute.objects.get(pk=created.data['id'])
        self.client.force_authenticate(User.objects.get(pk=another.pk))
        options=self.client.get(self.url).data['routes'][0]['agents']
        self.assertEqual(options[0],{'id':another.pk,'name':'خودم'})
        self.assertEqual(options[1],{'id':self.manager.pk,'name':'امین زارعی - مدیر رنج'})
        changed=self.client.post(f'/crm/api/property-files/{route.listing_id}/referral/',
            {'version':route.version,'assigned_to':self.agent.pk},format='json')
        self.assertEqual(changed.status_code,200,changed.data)

    def test_inline_supply_edit_capability_and_price_save_follow_grants_and_scope(self):
        from apps.crm.services.range_routing import route_payload
        created=self.client.post(self.url,self.payload(),format='json')
        self.assertEqual(created.status_code,201,created.data)
        route=RangeRoute.objects.get(pk=created.data['id'])
        permission=Permission.objects.get(codename='listing.edit')
        Group.objects.get(name='RANGE_MANAGER').permissions.add(permission)
        agent_group=Group.objects.get(name='AGENT')
        agent_group.permissions.add(*Permission.objects.filter(codename__in=['listing.view','listing.edit']))
        for user in [self.manager,self.agent]:
            actor=User.objects.get(pk=user.pk)
            self.assertTrue(route_payload(route,actor)['can_edit_supply'])
            self.client.force_authenticate(actor)
            detail=self.client.get(f'/crm/api/listings/{route.listing_id}/')
            self.assertEqual(detail.status_code,200,detail.data)
            self.assertTrue(detail.data['can_edit_supply'])
        self.client.force_authenticate(User.objects.get(pk=self.agent.pk))
        saved=self.client.patch(f'/crm/api/listings/{route.listing_id}/',
            {'version':route.listing.version,'terms':{'sale_price':1250000000},'status':'DRAFT','description':'عرضه آزمایشی مستقیم'},format='json')
        self.assertEqual(saved.status_code,200,saved.data)
        route.listing.refresh_from_db()
        self.assertEqual(route.listing.status,'DRAFT')
        self.assertEqual(route.listing.terms['sale_price'],1250000000)
        self.assertFalse(route_payload(route,User.objects.get(pk=self.outsider.pk))['can_edit_supply'])
        agent_group.permissions.remove(Permission.objects.get(codename='listing.edit'))
        actor=User.objects.get(pk=self.agent.pk)
        self.assertFalse(route_payload(route,actor)['can_edit_supply'])
        self.client.force_authenticate(actor)
        denied=self.client.patch(f'/crm/api/listings/{route.listing_id}/',
            {'version':route.listing.version,'terms':{'sale_price':1},'status':'DRAFT'},format='json')
        self.assertEqual(denied.status_code,403)

    def test_range_only_assignment_transfer_and_worker_handoff_preserve_history(self):
        from apps.followups.models import FollowUp, FollowUpStatus
        from apps.tasks.models import Task
        from apps.notifications.models import Notification
        self.r2.deal_types.add(self.buy)
        self.r2.districts.add(self.a)
        other_manager=User.objects.create_user(username='transfer-manager',role='RANGE_MANAGER')
        other_agent=User.objects.create_user(username='transfer-agent',role='AGENT')
        self.r2.managers.add(other_manager);self.r2.members.add(other_agent)
        # Supply delegation must not depend on the unrelated inquiry assignment grant.
        Group.objects.get(name='RANGE_MANAGER').permissions.remove(*Permission.objects.filter(codename='case.assign'))
        self.client.force_authenticate(self.actor)
        body=self.payload();body.pop('assigned_to')
        created=self.client.post(self.url,body,format='json')
        self.assertEqual(created.status_code,201,created.data)
        route=RangeRoute.objects.get(pk=created.data['id'])
        manager_task=route.task
        self.assertEqual(manager_task.assigned_to_id,self.manager.pk)
        self.assertIn('تعیین کارشناس برای',manager_task.title)
        self.assertIn(self.prop.title,manager_task.title)
        manager_followup=FollowUp.objects.get(range_route=route,status=FollowUpStatus.SCHEDULED)
        self.assertEqual(manager_followup.consultant_id,self.manager.pk)
        self.assertEqual(manager_followup.linked_task_id,manager_task.pk)
        self.assertTrue(Notification.objects.filter(user=self.manager,metadata__event_kind='range_route_range_selected').exists())
        route_url=f'/crm/api/property-files/{route.listing_id}/referral/'
        self.authenticate()
        assigned=self.client.post(route_url,{'version':route.version,'assigned_to':self.agent.pk},format='json')
        self.assertEqual(assigned.status_code,200,assigned.data)
        manager_task.refresh_from_db();manager_followup.refresh_from_db()
        self.assertEqual(manager_task.status,Task.Status.COMPLETED)
        self.assertEqual(manager_followup.status,FollowUpStatus.COMPLETED)
        route.refresh_from_db();worker_task=route.task
        worker_followup=FollowUp.objects.get(range_route=route,status=FollowUpStatus.SCHEDULED)
        self.client.force_authenticate(self.actor)
        moved=self.client.post(route_url,{'version':route.version,'sales_range':self.r2.pk},format='json')
        self.assertEqual(moved.status_code,200,moved.data)
        route.refresh_from_db();route.listing.refresh_from_db()
        self.assertIsNone(route.assigned_to_id);self.assertIsNone(route.listing.assigned_to_id)
        self.assertEqual(route.task.assigned_to_id,other_manager.pk)
        from apps.accounts.presentation import staff_display_name
        self.assertEqual(moved.data['assignment_manager_name'],staff_display_name(other_manager))
        self.assertEqual({item['id'] for item in moved.data['agents']},{other_agent.pk,other_manager.pk})
        worker_task.refresh_from_db();worker_followup.refresh_from_db()
        self.assertEqual(worker_task.status,Task.Status.CANCELLED)
        self.assertEqual(worker_followup.status,FollowUpStatus.CANCELLED)
        self.assertTrue(Notification.objects.filter(user=other_manager,metadata__event_kind='range_route_range_selected').exists())
        stale=self.client.post(route_url,{'version':1,'assigned_to':other_agent.pk},format='json')
        self.assertEqual(stale.status_code,409)
        wrong=self.client.post(route_url,{'version':route.version,'assigned_to':self.agent.pk},format='json')
        self.assertEqual(wrong.status_code,400)
        self.authenticate()
        self.assertEqual(self.client.get(f'/crm/api/property-files/{route.listing_id}/referral/').status_code,404)
        self.client.force_authenticate(other_manager)
        assigned=self.client.post(route_url,{'version':route.version,'assigned_to':other_agent.pk},format='json')
        self.assertEqual(assigned.status_code,200,assigned.data)
        route.refresh_from_db()
        self.assertEqual(route.task.assigned_to_id,other_agent.pk)
        self.assertEqual(FollowUp.objects.filter(range_route=route,status=FollowUpStatus.SCHEDULED).count(),1)
        self.assertEqual(PropertyFile.objects.filter(property=self.prop,deal_type=self.buy).count(),1)

    def test_overlapping_mixed_ranges_create_only_missing_transaction_and_include_image(self):
        from apps.properties.models import PropertyImage
        PropertyImage.objects.create(property=self.prop,image='properties/images/referral-test.jpg')
        self.r1.deal_types.add(self.rent)
        self.r2.deal_types.add(self.buy);self.r2.districts.add(self.a)
        self.client.force_authenticate(self.actor)
        options=self.client.get(self.url)
        self.assertEqual(options.status_code,200,options.data)
        self.assertEqual(options.data['property']['image_url'],'/media/properties/images/referral-test.jpg')
        self.assertEqual({item['id'] for item in options.data['available']},{self.buy.pk,self.rent.pk})
        first=self.client.post(self.url,self.payload(),format='json')
        self.assertEqual(first.status_code,201,first.data)
        options=self.client.get(self.url).data
        self.assertEqual([item['id'] for item in options['available']],[self.rent.pk])
        rent=self.client.post(self.url,{'deal_type':self.rent.pk,'sales_range':self.r2.pk},format='json')
        self.assertEqual(rent.status_code,201,rent.data)
        duplicate=self.client.post(self.url,self.payload(),format='json')
        self.assertEqual(duplicate.status_code,409)
        self.assertEqual(PropertyFile.objects.filter(property=self.prop).count(),2)

    def test_pending_manager_work_is_idempotent_and_respects_grants_and_auto_settings(self):
        from apps.crm.services.range_routing import sync_route_task
        from apps.crm.models import WorkflowSettings
        from apps.followups.models import FollowUp, FollowUpStatus
        from apps.tasks.models import Task
        body=self.payload();body.pop('assigned_to')
        created=self.client.post(self.url,body,format='json')
        route=RangeRoute.objects.get(pk=created.data['id'])
        original=route.task_id
        sync_route_task(route,self.manager);sync_route_task(route,self.manager)
        route.refresh_from_db()
        self.assertEqual(route.task_id,original)
        self.assertEqual(FollowUp.objects.filter(range_route=route,status=FollowUpStatus.SCHEDULED).count(),1)
        Group.objects.get(name='RANGE_MANAGER').permissions.remove(Permission.objects.get(codename='property_file.assign'))
        sync_route_task(route,self.actor)
        self.assertEqual(Task.objects.get(pk=original).status,Task.Status.CANCELLED)
        self.assertFalse(FollowUp.objects.filter(range_route=route,status=FollowUpStatus.SCHEDULED).exists())
        Group.objects.get(name='RANGE_MANAGER').permissions.add(Permission.objects.get(codename='property_file.assign'))
        policy=WorkflowSettings.load();policy.automatic_tasks_enabled=False;policy.automatic_followups_enabled=False;policy.save()
        self.r1.deal_types.add(self.rent)
        self.client.force_authenticate(self.actor)
        second=self.client.post(self.url,{'deal_type':self.rent.pk,'sales_range':self.r1.pk},format='json')
        self.assertEqual(second.status_code,201,second.data)
        second_route=RangeRoute.objects.get(pk=second.data['id'])
        self.assertIsNone(second_route.task_id)
        self.assertFalse(FollowUp.objects.filter(range_route=second_route).exists())

    def test_multiple_managers_have_one_pending_work_and_same_range_is_a_noop(self):
        from apps.crm.services.range_routing import sync_route_task
        from apps.followups.models import FollowUp, FollowUpStatus
        from apps.tasks.models import Task
        another=User.objects.create_user(username='second-pending-manager',role='RANGE_MANAGER')
        self.r1.managers.add(another)
        body=self.payload();body.pop('assigned_to')
        created=self.client.post(self.url,body,format='json')
        self.assertEqual(created.status_code,201,created.data)
        route=RangeRoute.objects.get(pk=created.data['id']);initial_task=route.task
        self.assertEqual(initial_task.assigned_to_id,self.manager.pk)
        unchanged=self.client.post(f'/crm/api/property-files/{route.listing_id}/referral/',
            {'version':route.version,'sales_range':self.r1.pk},format='json')
        self.assertEqual(unchanged.status_code,200,unchanged.data)
        self.assertEqual(unchanged.data['version'],route.version)
        route.refresh_from_db();self.assertEqual(route.task_id,initial_task.pk)
        self.manager.is_active=False;self.manager.save()
        sync_route_task(route,self.actor)
        route.refresh_from_db();initial_task.refresh_from_db()
        self.assertEqual(initial_task.status,Task.Status.CANCELLED)
        self.assertEqual(route.task.assigned_to_id,another.pk)
        self.assertEqual(FollowUp.objects.filter(range_route=route,status=FollowUpStatus.SCHEDULED).count(),1)

    def test_existing_pending_routes_can_be_reconciled_with_explicit_apply_only(self):
        from io import StringIO
        from django.core.management import call_command
        from apps.crm.models import WorkflowSettings
        from apps.followups.models import FollowUp
        policy=WorkflowSettings.load();policy.automatic_tasks_enabled=False;policy.automatic_followups_enabled=False;policy.save()
        body=self.payload();body.pop('assigned_to')
        created=self.client.post(self.url,body,format='json')
        self.assertEqual(created.status_code,201,created.data)
        route=RangeRoute.objects.get(pk=created.data['id'])
        self.assertIsNone(route.task_id)
        policy.automatic_tasks_enabled=True;policy.automatic_followups_enabled=True;policy.save()
        out=StringIO()
        call_command('reconcile_supply_referral_work',route_id=route.pk,stdout=out)
        self.assertIn('dry-run',out.getvalue())
        route.refresh_from_db();self.assertIsNone(route.task_id)
        call_command('reconcile_supply_referral_work',route_id=route.pk,apply=True,stdout=out)
        route.refresh_from_db();first=route.task_id
        self.assertIsNotNone(first)
        call_command('reconcile_supply_referral_work',route_id=route.pk,apply=True,stdout=out)
        route.refresh_from_db();self.assertEqual(route.task_id,first)
        self.assertEqual(FollowUp.objects.filter(range_route=route).count(),1)
        self.assertIsNone(route.assigned_to_id)

    def test_property_details_capability_requires_effective_property_permission(self):
        group=Group.objects.get(name='RANGE_MANAGER');permission=Permission.objects.get(codename='property.view')
        group.permissions.add(permission);self.authenticate()
        response=self.client.get(self.url)
        self.assertEqual(response.status_code,200,response.data)
        self.assertTrue(response.data['property']['can_view_property'])
        group.permissions.remove(permission);self.authenticate()
        response=self.client.get(self.url)
        self.assertEqual(response.status_code,200,response.data)
        self.assertFalse(response.data['property']['can_view_property'])

    def test_transfer_choices_exclude_current_range_and_combined_transfer_validates_agent(self):
        self.r2.deal_types.add(self.buy);self.r2.districts.add(self.a)
        other=User.objects.create_user(username='combined-transfer-agent',role='AGENT');self.r2.members.add(other)
        self.client.force_authenticate(self.actor)
        created=self.client.post(self.url,self.payload(),format='json');self.assertEqual(created.status_code,201,created.data)
        self.assertEqual([r['id'] for r in created.data['transfer_ranges']],[self.r2.pk])
        route=RangeRoute.objects.get(pk=created.data['id']);url=f'/crm/api/property-files/{route.listing_id}/referral/'
        invalid=self.client.post(url,{'version':route.version,'sales_range':self.r2.pk,'assigned_to':self.agent.pk},format='json')
        self.assertEqual(invalid.status_code,400,invalid.data)
        route.refresh_from_db();self.assertEqual(route.sales_range_id,self.r1.pk);self.assertEqual(route.assigned_to_id,self.agent.pk)
        changed=self.client.post(url,{'version':route.version,'sales_range':self.r2.pk,'assigned_to':other.pk},format='json')
        self.assertEqual(changed.status_code,200,changed.data)
        route.refresh_from_db();route.listing.refresh_from_db()
        self.assertEqual(route.sales_range_id,self.r2.pk);self.assertEqual(route.assigned_to_id,other.pk)
        self.assertEqual(route.listing.assigned_to_id,other.pk)

    def test_active_transfer_without_agent_requires_status_grant_and_pauses_supply(self):
        from apps.crm.services.range_routing import decide_route
        from apps.crm.services.supply_workflow import save_listing
        self.r2.deal_types.add(self.buy);self.r2.districts.add(self.a);self.r2.managers.add(self.manager)
        self.client.force_authenticate(self.actor)
        created=self.client.post(self.url,self.payload(),format='json');route=RangeRoute.objects.get(pk=created.data['id'])
        save_listing(self.actor,{'version':route.listing.version,'terms':{'sale_price':1000000},'status':'ACTIVE'},listing_instance=route.listing)
        group=Group.objects.get(name='RANGE_MANAGER');group.permissions.remove(*Permission.objects.filter(codename='listing.status'))
        self.authenticate()
        response=self.client.post(f'/crm/api/property-files/{route.listing_id}/referral/',{'version':route.version,'sales_range':self.r2.pk},format='json')
        self.assertEqual(response.status_code,403,response.data)
        route.refresh_from_db();route.listing.refresh_from_db();self.assertEqual(route.sales_range_id,self.r1.pk);self.assertEqual(route.listing.status,'ACTIVE')
        self.client.force_authenticate(self.actor)
        response=self.client.post(f'/crm/api/property-files/{route.listing_id}/referral/',{'version':route.version,'sales_range':self.r2.pk},format='json')
        self.assertEqual(response.status_code,200,response.data)
        self.assertEqual(response.data['listing_status'],'PAUSED')
        route.refresh_from_db();route.listing.refresh_from_db();self.assertEqual(route.listing.status,'PAUSED');self.assertIsNone(route.listing.assigned_to_id)

    def test_pause_action_needs_its_own_grant_and_current_listing_version(self):
        from apps.crm.services.supply_workflow import save_listing
        self.client.force_authenticate(self.actor)
        created=self.client.post(self.url,self.payload(),format='json');route=RangeRoute.objects.get(pk=created.data['id'])
        listing=save_listing(self.actor,{'version':route.listing.version,'terms':{'sale_price':1000000},'status':'ACTIVE'},listing_instance=route.listing)
        url=f'/crm/api/property-files/{route.listing_id}/pause-supply/'
        stale=self.client.post(url,{'version':listing.version-1},format='json');self.assertEqual(stale.status_code,409,stale.data)
        group=Group.objects.get(name='RANGE_MANAGER');group.permissions.remove(*Permission.objects.filter(codename__in=['listing.edit','listing.status']))
        self.authenticate();denied=self.client.post(url,{'version':listing.version},format='json');self.assertEqual(denied.status_code,403,denied.data)
        group.permissions.add(Permission.objects.get(codename='listing.status'));self.authenticate()
        paused=self.client.post(url,{'version':listing.version},format='json');self.assertEqual(paused.status_code,200,paused.data)
        self.assertEqual(paused.data['listing_status'],'PAUSED')

    def test_activation_rejects_another_active_file_of_the_same_property_and_type(self):
        from django.core.exceptions import ValidationError
        from apps.crm.services.supply_workflow import save_listing
        self.client.force_authenticate(self.actor)
        created=self.client.post(self.url,self.payload(),format='json');route=RangeRoute.objects.get(pk=created.data['id'])
        listing=save_listing(self.actor,{'version':route.listing.version,'terms':{'sale_price':1000000},'status':'ACTIVE'},listing_instance=route.listing)
        archived=PropertyFile.objects.create(property=self.prop,deal_type=self.buy,deal_type_version=listing.deal_type_version,created_by=self.actor,status='ARCHIVED',terms={'sale_price':1000000},assigned_to=self.agent)
        self.r2.deal_types.add(self.buy);self.r2.districts.add(self.a);self.r2.members.add(self.agent)
        RangeRoute.objects.create(listing=archived,deal_type=self.buy,district=self.a,sales_range=self.r2,assigned_to=self.agent,state='ASSIGNED')
        archived.status='ACTIVE'
        with self.assertRaisesMessage(ValidationError,'عرضه دیگری وجود دارد'):
            archived.save()
        listing.status='PAUSED';listing.save(update_fields=['status','updated_at'])
        with self.assertRaisesMessage(ValidationError,'عرضه دیگری وجود دارد'):
            archived.save()

    def test_active_supply_can_transfer_with_valid_agent_without_status_change(self):
        from apps.crm.services.supply_workflow import save_listing
        self.r2.deal_types.add(self.buy);self.r2.districts.add(self.a);self.r2.managers.add(self.manager)
        other=User.objects.create_user(username='active-transfer-agent',role='AGENT');self.r2.members.add(other)
        self.client.force_authenticate(self.actor)
        created=self.client.post(self.url,self.payload(),format='json');route=RangeRoute.objects.get(pk=created.data['id'])
        save_listing(self.actor,{'version':route.listing.version,'terms':{'sale_price':1000000},'status':'ACTIVE'},listing_instance=route.listing)
        Group.objects.get(name='RANGE_MANAGER').permissions.remove(*Permission.objects.filter(codename='listing.status'))
        self.authenticate()
        moved=self.client.post(f'/crm/api/property-files/{route.listing_id}/referral/',{'version':route.version,'sales_range':self.r2.pk,'assigned_to':other.pk},format='json')
        self.assertEqual(moved.status_code,200,moved.data)
        route.refresh_from_db();route.listing.refresh_from_db()
        self.assertEqual(route.sales_range_id,self.r2.pk);self.assertEqual(route.assigned_to_id,other.pk)
        self.assertEqual(route.listing.status,'ACTIVE');self.assertEqual(route.listing.assigned_to_id,other.pk)
        self.assertEqual(moved.data['listing_version'],route.listing.version)

    def test_senior_manager_is_never_labelled_self_or_range_manager(self):
        from apps.crm.services.range_routing import supply_referral_agent_options
        for role,title in [('GENERAL_MANAGER','مدیر کل'),('ADMIN','مدیر سیستم')]:
            senior=User.objects.create_user(username=f'label-senior-{role}',role=role,first_name='مدیر',last_name='آزمایشی')
            # Even simultaneous range management does not erase the senior title.
            senior.groups.add(Group.objects.get(name='RANGE_MANAGER'))
            self.r1.managers.add(senior)
            for viewer in [senior,self.manager,self.actor]:
                options=supply_referral_agent_options(self.r1.pk,viewer)
                label=next(option['name'] for option in options if option['id']==senior.pk)
                self.assertEqual(label,f'مدیر آزمایشی - {title}')
            self.client.force_authenticate(senior)
            response=self.client.get(self.url)
            self.assertEqual(response.status_code,200,response.data)
            options=response.data['available'][0]['ranges'][0]['agents']
            self.assertEqual(next(option['name'] for option in options if option['id']==senior.pk),f'مدیر آزمایشی - {title}')
        options=supply_referral_agent_options(self.r1.pk,self.manager)
        self.assertEqual(options[0],{'id':self.manager.pk,'name':'خودم'})

    def test_internal_manager_is_not_an_expert_candidate_and_cannot_receive_manual_supply_referrals(self):
        senior=User.objects.create_user(username='excluded-internal-manager',role='INTERNAL_MANAGER')
        senior.groups.add(Group.objects.get(name='AGENT'))
        self.r1.managers.add(senior);self.r1.members.add(senior)
        self.r2.deal_types.add(self.buy);self.r2.districts.add(self.a)
        self.r2.managers.add(senior);self.r2.members.add(senior)
        options=self.client.get(self.url).data['available'][0]['ranges'][0]['agents']
        self.assertNotIn(senior.pk,[option['id'] for option in options])
        rejected=self.client.post(self.url,self.payload(assigned_to=senior.pk),format='json')
        self.assertEqual(rejected.status_code,400,rejected.data)
        self.assertFalse(PropertyFile.objects.filter(property=self.prop).exists())
        self.client.force_authenticate(self.actor)
        created=self.client.post(self.url,self.payload(),format='json')
        self.assertEqual(created.status_code,201,created.data)
        self.assertNotIn(senior.pk,[option['id'] for option in created.data['agents']])
        self.assertNotIn(senior.pk,[option['id'] for option in created.data['transfer_ranges'][0]['agents']])
        route=RangeRoute.objects.get(pk=created.data['id']);url=f'/crm/api/property-files/{route.listing_id}/referral/'
        for payload in [{'version':route.version,'assigned_to':senior.pk},{'version':route.version,'sales_range':self.r2.pk,'assigned_to':senior.pk}]:
            rejected=self.client.post(url,payload,format='json')
            self.assertEqual(rejected.status_code,400,rejected.data)
            route.refresh_from_db();self.assertEqual(route.sales_range_id,self.r1.pk);self.assertEqual(route.assigned_to_id,self.agent.pk)
        self.client.force_authenticate(senior)
        response=self.client.get(self.url)
        self.assertEqual(response.status_code,200,response.data)
        self.assertNotIn(senior.pk,[option['id'] for option in response.data['routes'][0]['agents']])


    def test_referral_payload_exposes_the_exact_listing_title_in_case_and_single_listing(self):
        created = self.client.post(self.url, self.payload(), format='json')
        self.assertEqual(created.status_code, 201, created.data)
        listing = RangeRoute.objects.get(pk=created.data['id']).listing
        PropertyFile.objects.filter(pk=listing.pk).update(title='عنوان اختصاصی فایل فروش آزمایشی')
        options = self.client.get(self.url)
        self.assertEqual(options.status_code, 200, options.data)
        self.assertEqual(options.data['routes'][0]['listing_title'], 'عنوان اختصاصی فایل فروش آزمایشی')
        single = self.client.get(f'/crm/api/property-files/{listing.pk}/referral/')
        self.assertEqual(single.status_code, 200, single.data)
        rows = single.data['results'] if isinstance(single.data, dict) else single.data
        self.assertEqual(rows[0]['listing_title'], 'عنوان اختصاصی فایل فروش آزمایشی')
