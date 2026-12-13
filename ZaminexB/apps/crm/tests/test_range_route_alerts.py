from django.test import TestCase
from django.db import transaction
from django.contrib.auth.models import Group, Permission

from apps.accounts.models import User
from apps.common.testing import CRMAPIClient
from apps.crm.models import WorkflowSettings, RangeRoute
from apps.crm.services import range_routing
from apps.followups.models import FollowUp, FollowUpStatus
from apps.notifications.models import Notification
from . import test_range_routing as routing_fixture


class RangeRouteAlertTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        routing_fixture.RangeRoutingTests.setUpTestData.__func__(cls)
        cls.manager = User.objects.create_user(username='alert-range-manager-test', role='RANGE_MANAGER')
        cls.agent = User.objects.create_user(username='alert-range-agent-test', role='AGENT')
        cls.other_agent = User.objects.create_user(username='alert-range-other-test', role='AGENT')
        Group.objects.get(name='RANGE_MANAGER').permissions.add(*Permission.objects.filter(codename='listing.view'))
        Group.objects.get(name='AGENT').permissions.add(*Permission.objects.filter(codename__in=['inquiry.view','listing.view']))
        cls.r1.managers.add(cls.manager)
        cls.r1.members.add(cls.agent, cls.other_agent)

    def route(self):
        return routing_fixture.RangeRoutingTests.make_route(self)

    def assign(self, route=None, agent=None):
        route = route or self.route()
        return range_routing.decide_route(route.pk, self.manager, version=route.version, assigned_to_id=(agent or self.agent).pk)

    def notes(self, kind):
        return Notification.objects.filter(metadata__event_kind=kind)

    def test_settings_catalog_has_independent_range_events_and_saves_them(self):
        client=CRMAPIClient(); client.force_authenticate(self.actor)
        response=client.get('/crm/api/workflow-settings/notifications/')
        keys={item['key'] for item in response.data['notification_catalog']}
        expected={f'event.range_route_{name}' for name in ('no_match','choose_range','range_selected','assigned','reassigned','review')}
        self.assertTrue(expected <= keys)
        prefs={key:False for key in expected}
        saved=client.patch('/crm/api/workflow-settings/notifications/',{'notification_preferences':prefs},format='json')
        self.assertEqual(saved.status_code,200,saved.data)
        self.assertTrue(all(saved.data['notification_preferences'][key] is False for key in expected))

    def test_assignment_creates_one_notification_followup_and_linked_task(self):
        route=self.route(); Notification.objects.all().delete()
        chosen=self.assign(route)
        self.assertEqual(self.notes('range_route_assigned').count(),1)
        note=self.notes('range_route_assigned').get()
        self.assertEqual(note.user_id,self.agent.pk)
        self.assertEqual(note.metadata['actor_id'],self.manager.pk)
        self.assertEqual(note.metadata['inquiry_responsibility_id'],chosen.responsibility_id)
        self.assertEqual(note.metadata['preference_id'],chosen.preference_id)
        followup=FollowUp.objects.get(responsibility=route.responsibility,status=FollowUpStatus.SCHEDULED)
        self.assertEqual(FollowUp.objects.filter(responsibility=route.responsibility,status=FollowUpStatus.CANCELLED).count(),1)
        self.assertEqual(followup.consultant_id,self.agent.pk)
        self.assertEqual(followup.linked_task_id,chosen.task_id)
        self.assertEqual(followup.scheduled_at,chosen.task.due_at)
        self.assign(chosen)
        range_routing.sync_inquiry_routes(route.inquiry_id,actor=self.actor)
        self.assertEqual(self.notes('range_route_assigned').count(),1)
        self.assertEqual(FollowUp.objects.filter(responsibility=route.responsibility,status=FollowUpStatus.SCHEDULED).count(),1)
        self.assertEqual(FollowUp.objects.filter(responsibility=route.responsibility).count(),2)

    def test_initial_queue_notification_goes_to_the_actual_decision_maker(self):
        route=self.route()
        selected=self.notes('range_route_range_selected')
        self.assertEqual(set(selected.values_list('user_id',flat=True)),{self.manager.pk})
        missing=self.notes('range_route_no_match')
        self.assertTrue(missing.filter(user=self.actor).exists())
        self.assertFalse(missing.filter(user=self.agent).exists())
        self.assertFalse(missing.filter(metadata__range_route_id=route.pk).exists())

    def test_overlap_alert_only_company_decision_makers(self):
        self.r2.deal_types.add(self.buy);self.r2.districts.add(self.a)
        route=self.route()
        notes=self.notes('range_route_choose_range').filter(metadata__preference_id=route.preference_id)
        self.assertEqual(set(notes.values_list('user_id',flat=True)),{self.actor.pk})
        selected = range_routing.decide_route(route.pk,self.actor,version=route.version,sales_range_id=self.r1.pk)
        self.assertTrue(self.notes('range_route_range_selected').filter(user=self.manager,
            metadata__inquiry_responsibility_id=selected.responsibility_id, metadata__preference_id=selected.preference_id).exists())

    def test_disabling_notification_does_not_disable_work_records(self):
        route=self.route();Notification.objects.all().delete()
        settings=WorkflowSettings.load();settings.notification_preferences={'event.range_route_assigned':False};settings.save()
        chosen=self.assign(route)
        self.assertFalse(self.notes('range_route_assigned').exists())
        self.assertTrue(self.notes('range_route_no_match').exists())
        self.assertIsNotNone(chosen.task_id)
        self.assertTrue(FollowUp.objects.filter(responsibility=route.responsibility).exists())

    def test_automation_switches_are_independent_of_notifications(self):
        for tasks,followups in ((False,True),(True,False),(False,False)):
            with self.subTest(tasks=tasks,followups=followups):
                settings=WorkflowSettings.load();settings.automatic_tasks_enabled=tasks;settings.automatic_followups_enabled=followups;settings.save()
                route=self.route();Notification.objects.all().delete()
                chosen=self.assign(route)
                self.assertEqual(chosen.task_id is not None,tasks)
                self.assertEqual(FollowUp.objects.filter(responsibility=route.responsibility).exists(),followups)
                self.assertTrue(self.notes('range_route_assigned').exists())

    def test_reassignment_cancels_old_work_without_touching_other_district(self):
        chosen=self.assign();old_task=chosen.task
        old_followup=FollowUp.objects.get(responsibility=chosen.responsibility, status=FollowUpStatus.SCHEDULED)
        self.r2.deal_types.add(self.buy);self.r2.managers.add(self.manager);self.r2.members.add(self.agent)
        range_routing.sync_inquiry_routes(chosen.inquiry_id,self.actor)
        second=RangeRoute.objects.get(inquiry_id=chosen.inquiry_id,district=self.b)
        second=self.assign(second)
        other_task_id=second.task_id
        changed=self.assign(chosen,self.other_agent)
        old_task.refresh_from_db();old_followup.refresh_from_db();second.refresh_from_db()
        self.assertEqual(old_task.status,'CANCELLED')
        self.assertEqual(old_followup.status,FollowUpStatus.CANCELLED)
        self.assertNotEqual(changed.task_id,old_task.pk)
        self.assertEqual(second.task_id,other_task_id)
        self.assertEqual(self.notes('range_route_reassigned').filter(user=self.other_agent).count(),1)

    def test_review_cancels_pending_work_and_is_not_repeated(self):
        chosen=self.assign()
        current_followup=FollowUp.objects.get(responsibility=chosen.responsibility,status=FollowUpStatus.SCHEDULED)
        previous_task = chosen.task
        self.r1.deal_types.clear()
        range_routing.revalidate_existing_routes(self.actor)
        chosen.refresh_from_db()
        previous_task.refresh_from_db()
        self.assertEqual(previous_task.status,'CANCELLED')
        self.assertIsNone(chosen.task_id)
        current_followup.refresh_from_db()
        self.assertEqual(current_followup.status,FollowUpStatus.CANCELLED)
        count=self.notes('range_route_review').count()
        self.assertGreater(count,0)
        range_routing.revalidate_existing_routes(self.actor)
        self.assertEqual(self.notes('range_route_review').count(),count)

    def test_outer_rollback_removes_assignment_notification_and_work(self):
        route=self.route();Notification.objects.all().delete()
        previous_followups=list(FollowUp.objects.filter(inquiry_id=route.inquiry_id).values_list('pk','status'))
        previous_task_id=route.task_id
        try:
            with transaction.atomic():
                self.assign(route)
                raise RuntimeError('rollback آزمایشی')
        except RuntimeError:
            pass
        route.refresh_from_db()
        self.assertEqual(route.state,'AWAITING_AGENT')
        self.assertFalse(Notification.objects.exists())
        self.assertEqual(list(FollowUp.objects.filter(inquiry_id=route.inquiry_id).values_list('pk','status')),previous_followups)
        self.assertEqual(route.task_id,previous_task_id)

    def test_successful_inquiry_closure_completes_both_linked_records(self):
        from apps.crm.services.inquiry_work_tasks import settle_inquiry_work
        chosen=self.assign()
        current = FollowUp.objects.get(responsibility=chosen.responsibility, status=FollowUpStatus.SCHEDULED)
        previous = list(FollowUp.objects.filter(responsibility=chosen.responsibility).exclude(pk=current.pk).values_list('pk', 'status'))
        self.assertEqual(len(previous), 1)
        self.assertEqual(previous[0][1], FollowUpStatus.CANCELLED)
        settle_inquiry_work(chosen.inquiry,self.actor,success=True)
        current.refresh_from_db()
        self.assertEqual(current.status, FollowUpStatus.COMPLETED)
        self.assertEqual(list(FollowUp.objects.filter(pk__in=[pk for pk, _ in previous]).values_list('pk', 'status')), previous)
        chosen.task.refresh_from_db();self.assertEqual(chosen.task.status,'COMPLETED')

    def test_completed_work_is_not_recreated_by_sync(self):
        chosen=self.assign()
        followup=FollowUp.objects.get(responsibility=chosen.responsibility, status=FollowUpStatus.SCHEDULED)
        initial_count=FollowUp.objects.filter(responsibility=chosen.responsibility).count()
        followup.status=FollowUpStatus.COMPLETED;followup.save()
        chosen.task.status='COMPLETED';chosen.task.save()
        range_routing.sync_inquiry_routes(chosen.inquiry_id,self.actor)
        self.assertEqual(FollowUp.objects.filter(responsibility=chosen.responsibility).count(),initial_count)
        chosen.refresh_from_db();self.assertEqual(chosen.task.status,'COMPLETED')

    def test_supply_assignment_links_followup_and_task_and_closure_cancels_them(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.properties.models import Property
        from apps.listings.models import PropertyFile
        version=dynamic_version_fixture(self.buy,'SALE')
        prop=Property.objects.create(title='ملک آزمایشی اعلان',consultant=self.actor,area=100,address='آزمایشی',district=self.a,review_status='APPROVED',status='AVAILABLE',property_type='APARTMENT')
        listing=PropertyFile.objects.create(property=prop,deal_type=self.buy,deal_type_version=version,title='عرضه آزمایشی اعلان',created_by=self.actor,status='DRAFT',sale_price=1000000,terms={'sale_price':1000000})
        range_routing.sync_listing_routes(listing.pk,self.actor)
        Group.objects.get(name='RANGE_MANAGER').permissions.add(*Permission.objects.filter(codename='property_file.assign'))
        route=listing.range_routes.get();chosen=self.assign(route)
        listing.refresh_from_db()
        self.assertEqual(listing.assigned_to_id, self.agent.pk)
        listing.status='ACTIVE'
        listing.save(update_fields=['status'])
        followup=FollowUp.objects.get(range_route=chosen, status=FollowUpStatus.SCHEDULED)
        self.assertEqual(followup.property_id,prop.pk)
        self.assertEqual(followup.linked_task_id,chosen.task_id)
        self.assertEqual(chosen.task.workflow_purpose,'SUPPLY_ROUTE')
        with self.captureOnCommitCallbacks(execute=True):
            listing.refresh_from_db();listing.status='SOLD';listing.save()
        followup.refresh_from_db();chosen.task.refresh_from_db()
        self.assertEqual(followup.status,FollowUpStatus.CANCELLED)
        self.assertEqual(chosen.task.status,'CANCELLED')

    def test_recipients_without_read_permission_are_excluded(self):
        chosen=self.assign()
        Notification.objects.all().delete()
        with self.captureOnCommitCallbacks(execute=True):
            Group.objects.get(name='AGENT').permissions.remove(*Permission.objects.filter(codename='inquiry.view'))
        chosen.refresh_from_db()
        self.assertEqual(chosen.state, RangeRoute.State.REVIEW)
        self.assertFalse(Notification.objects.filter(user=self.agent).exists())
        self.assertFalse(FollowUp.objects.filter(responsibility=chosen.responsibility, status=FollowUpStatus.SCHEDULED).exists())

    def test_next_action_stays_in_route_and_is_cancelled_on_reassignment(self):
        from django.utils import timezone
        from apps.crm.services.followup_workflow import complete_follow_up
        Group.objects.get(name='AGENT').permissions.add(*Permission.objects.filter(codename='followup.manage'))
        chosen=self.assign()
        original=FollowUp.objects.get(responsibility=chosen.responsibility,status=FollowUpStatus.SCHEDULED)
        _,_,next_followup=complete_follow_up(original.pk,self.agent,{'version':original.version,'outcome':'تماس آزمایشی','next_action':'تماس بعدی آزمایشی','next_action_at':(timezone.now()+timezone.timedelta(days=2)).isoformat()})
        self.assertEqual(next_followup.responsibility_id,chosen.responsibility_id)
        next_task=next_followup.linked_task
        self.assign(chosen,self.other_agent)
        next_followup.refresh_from_db();next_task.refresh_from_db()
        self.assertEqual(next_followup.status,FollowUpStatus.CANCELLED)
        self.assertEqual(next_task.status,'CANCELLED')


    def test_revoked_agent_permission_invalidates_route_and_settles_work_after_commit(self):
        from apps.tasks.models import Task

        route = self.route()
        route.inquiry.preferences.get().districts.set([self.a])
        range_routing.sync_inquiry_routes(route.inquiry_id, self.actor)
        route = self.assign(route)
        task = route.task
        self.assertTrue(range_routing.inquiry_routing_ready(route.inquiry))
        with self.captureOnCommitCallbacks(execute=True):
            Group.objects.get(name="AGENT").permissions.remove(
                *Permission.objects.filter(codename="inquiry.manage"),
            )
            self.assertFalse(range_routing.inquiry_routing_ready(route.inquiry))
        route.refresh_from_db()
        task.refresh_from_db()
        self.assertEqual(route.state, RangeRoute.State.REVIEW)
        self.assertEqual(route.assigned_to_id, self.agent.pk)
        self.assertEqual(task.status, Task.Status.CANCELLED)
        self.assertFalse(FollowUp.objects.filter(responsibility=route.responsibility, status=FollowUpStatus.SCHEDULED).exists())
