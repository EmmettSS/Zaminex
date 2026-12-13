"""Persisted need IDs isolate same-deal search, coverage and responsibility."""
from django.core.exceptions import PermissionDenied, ValidationError
from django.test import TestCase
from apps.crm.models import InquiryPreference
from apps.crm.services import range_routing
from apps.followups.models import FollowUp, FollowUpStatus
from apps.tasks.models import Task
from . import test_inquiry_responsibilities as responsibility_fixtures


class SameTypeNeedResponsibilityTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        responsibility_fixtures.InquiryResponsibilityTests.setUpTestData.__func__(cls)

    make_inquiry = responsibility_fixtures.InquiryResponsibilityTests.make_inquiry
    responsibilities = responsibility_fixtures.InquiryResponsibilityTests.responsibilities
    assign = responsibility_fixtures.InquiryResponsibilityTests.assign
    assert_one_work = responsibility_fixtures.InquiryResponsibilityTests.assert_one_work

    def make_two_needs(self):
        inquiry, first = self.make_inquiry([self.districts[0]])
        first.min_amount = 1000000
        first.max_amount = 2000000
        first.save()
        second = InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.buy,
            min_amount=3000000, max_amount=4000000)
        second.districts.set([self.districts[0]])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        return inquiry, first, second

    def test_two_sale_needs_in_same_district_persist_as_independent_responsibilities(self):
        inquiry, first, second = self.make_two_needs()
        self.assertNotEqual(first.pk, second.pk)
        self.assertEqual(self.responsibilities(inquiry).count(), 2)
        self.assertEqual(set(inquiry.range_routes.filter(criteria_active=True).values_list('preference_id', flat=True)), {first.pk, second.pk})

    def test_decisions_create_separate_work_pairs_and_notifications(self):
        from unittest.mock import patch
        inquiry, first, second = self.make_two_needs()
        first_route = inquiry.range_routes.get(preference=first, criteria_active=True)
        second_route = inquiry.range_routes.get(preference=second, criteria_active=True)
        second_before = (second_route.responsibility.assigned_to_id, second_route.responsibility.version)
        with patch('apps.crm.services.range_notifications.notify_users') as notify, \
             patch('apps.crm.services.sms_notifications.queue_inquiry_responsibility_assignment') as queue:
            self.assign(first_route, self.agent)
            self.assertEqual(queue.call_count, 1)
            self.assertEqual(queue.call_args.args[0].preference_id, first.pk)
            notified_ids = {call.kwargs['metadata']['preference_id'] for call in notify.call_args_list
                            if 'inquiry_responsibility_id' in call.kwargs.get('metadata', {})}
            self.assertEqual(notified_ids, {first.pk})
        second_route.refresh_from_db()
        self.assertEqual((second_route.responsibility.assigned_to_id, second_route.responsibility.version), second_before)
        self.assign(second_route, self.other)
        first_resp = self.responsibilities(inquiry).get(preference=first)
        second_resp = self.responsibilities(inquiry).get(preference=second)
        self.assertEqual(first_resp.assigned_to_id, self.agent.pk)
        self.assertEqual(second_resp.assigned_to_id, self.other.pk)
        self.assertNotEqual(first_resp.task_id, second_resp.task_id)
        self.assert_one_work(first_resp)
        self.assert_one_work(second_resp)

    def test_grouped_intake_keys_decisions_by_exact_need_identity(self):
        from apps.crm.services import inquiry_intake, workflow_settings
        inquiry, first, second = self.make_two_needs()
        inquiry_intake.apply_initial_responsibilities(inquiry, self.actor, [
            {'preference': first.pk, 'sales_range': self.r1.pk, 'districts': [self.districts[0].pk], 'assigned_to': self.agent.pk},
            {'preference': second.pk, 'sales_range': self.r1.pk, 'districts': [self.districts[0].pk], 'assigned_to': self.other.pk},
        ], workflow_settings())
        self.assertEqual(self.responsibilities(inquiry).get(preference=first).assigned_to_id, self.agent.pk)
        self.assertEqual(self.responsibilities(inquiry).get(preference=second).assigned_to_id, self.other.pk)
        self.assertEqual(inquiry.range_routes.get(preference=first).assigned_to_id, self.agent.pk)
        self.assertEqual(inquiry.range_routes.get(preference=second).assigned_to_id, self.other.pk)

    def test_removing_first_need_preserves_second_assignment_work_and_version(self):
        inquiry, first, second = self.make_two_needs()
        self.assign(inquiry.range_routes.get(preference=first), self.agent)
        self.assign(inquiry.range_routes.get(preference=second), self.other)
        first_resp = self.responsibilities(inquiry).get(preference=first)
        second_resp = self.responsibilities(inquiry).get(preference=second)
        original = (second_resp.assigned_to_id, second_resp.task_id, second_resp.version, second_resp.events.count())
        first.districts.remove(self.districts[0])
        # Removing the saved need, rather than an empty district list, ends only
        # that need's responsibility and leaves the other saved need unchanged.
        first.delete()
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        first_resp.refresh_from_db(); second_resp.refresh_from_db()
        self.assertFalse(first_resp.active)
        self.assertIsNone(first_resp.preference_id)
        self.assertEqual((second_resp.assigned_to_id, second_resp.task_id, second_resp.version, second_resp.events.count()), original)
        self.assert_one_work(second_resp)
        self.assertEqual(Task.objects.get(pk=first_resp.task_id).status, Task.Status.CANCELLED)

    def test_changing_first_need_coverage_does_not_overwrite_second_need(self):
        inquiry, first, second = self.make_two_needs()
        self.assign(inquiry.range_routes.get(preference=first), self.agent)
        self.assign(inquiry.range_routes.get(preference=second), self.other)
        second_resp = self.responsibilities(inquiry).get(preference=second)
        before = (second_resp.assigned_to_id, second_resp.task_id, second_resp.version)
        first.districts.add(self.districts[1])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        second_resp.refresh_from_db()
        self.assertEqual((second_resp.assigned_to_id, second_resp.task_id, second_resp.version), before)
        self.assertEqual(set(inquiry.range_routes.filter(preference=first, criteria_active=True).values_list('district_id', flat=True)), {self.districts[0].pk, self.districts[1].pk})
        self.assertEqual(set(inquiry.range_routes.filter(preference=second, criteria_active=True).values_list('district_id', flat=True)), {self.districts[0].pk})

    def test_foreign_preference_and_repeated_district_are_rejected_atomically(self):
        from apps.crm.services import inquiry_intake, workflow_settings
        inquiry, first, second = self.make_two_needs()
        _, foreign = self.make_inquiry([self.districts[0]])
        before = list(inquiry.range_routes.order_by('pk').values_list('pk', 'assigned_to_id', 'version'))
        for preference, districts in [(foreign, [self.districts[0].pk]), (first, [self.districts[0].pk] * 2)]:
            with self.subTest(preference=preference.pk, districts=districts), self.assertRaises(ValidationError):
                inquiry_intake.apply_initial_responsibilities(inquiry, self.actor, [
                    {'preference': preference.pk, 'sales_range': self.r1.pk, 'districts': districts, 'assigned_to': self.agent.pk},
                ], workflow_settings())
        self.assertEqual(list(inquiry.range_routes.order_by('pk').values_list('pk', 'assigned_to_id', 'version')), before)

    def test_same_need_duplicate_route_constraint_still_rejects_duplicate_coverage(self):
        from django.db import IntegrityError, transaction
        from apps.crm.models import RangeRoute
        inquiry, first, _ = self.make_two_needs()
        with self.assertRaises(IntegrityError), transaction.atomic():
            RangeRoute.objects.create(inquiry=inquiry, preference=first, deal_type=self.buy, district=self.districts[0])

    def test_effective_permission_and_membership_are_required_for_each_same_type_need(self):
        from django.contrib.auth.models import Group, Permission
        from apps.accounts.models import User
        inquiry, first, second = self.make_two_needs()
        Group.objects.get(name='RANGE_MANAGER').permissions.remove(Permission.objects.get(codename='case.assign'))
        for pref in (first, second):
            route = inquiry.range_routes.get(preference=pref)
            with self.subTest(preference=pref.pk), self.assertRaises(PermissionDenied):
                range_routing.decide_route(route.pk, User.objects.get(pk=self.manager.pk),
                    version=route.version, responsibility_version=route.responsibility.version, assigned_to_id=self.agent.pk)
        self.assertFalse(self.responsibilities(inquiry).filter(assigned_to__isnull=False).exists())

    def test_same_deal_foreign_range_does_not_expand_manager_scope(self):
        inquiry, first, second = self.make_two_needs()
        second.districts.set([self.districts[50]])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        self.r2.managers.remove(self.manager)
        visible = range_routing.visible_routes(self.manager).filter(inquiry=inquiry, criteria_active=True)
        self.assertEqual(set(visible.values_list('preference_id', flat=True)), {first.pk})
        foreign = inquiry.range_routes.get(preference=second, criteria_active=True)
        with self.assertRaises(PermissionDenied):
            range_routing.decide_route(foreign.pk, self.manager, version=foreign.version,
                responsibility_version=foreign.responsibility.version, assigned_to_id=self.agent.pk)
        foreign.refresh_from_db()
        self.assertIsNone(foreign.assigned_to_id)

    def test_saved_grouped_two_district_choices_expand_once_per_need(self):
        from django.utils import timezone
        from apps.crm.services.inquiry_intake import saved_needs_routing
        inquiry, first, second = self.make_two_needs()
        for pref in (first, second):
            pref.districts.add(self.districts[1])
        inquiry.needs_confirmed_at = timezone.now()
        inquiry.save(update_fields=['needs_confirmed_at'])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        grouped = [
            {'preference': first.pk, 'sales_range': self.r1.pk, 'districts': [self.districts[0].pk, self.districts[1].pk], 'assigned_to': self.agent.pk},
            {'preference': second.pk, 'sales_range': self.r1.pk, 'districts': [self.districts[0].pk, self.districts[1].pk], 'assigned_to': self.other.pk},
        ]
        inquiry, remaining = saved_needs_routing(inquiry.pk, self.manager, {'version': inquiry.version, 'route_choices': grouped})
        self.assertEqual(remaining, [])
        self.assertEqual(inquiry.range_routes.filter(criteria_active=True).count(), 4)
        for pref, owner in ((first, self.agent), (second, self.other)):
            responsibility = self.responsibilities(inquiry).get(preference=pref)
            self.assertEqual(responsibility.assigned_to_id, owner.pk)
            self.assertEqual(inquiry.range_routes.filter(preference=pref, criteria_active=True, assigned_to=owner).count(), 2)
            self.assert_one_work(responsibility)
        tasks = list(self.responsibilities(inquiry).order_by('pk').values_list('task_id', flat=True))
        _, options = saved_needs_routing(inquiry.pk, self.manager, {})
        self.assertEqual(options, [])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.manager)
        self.assertEqual(list(self.responsibilities(inquiry).order_by('pk').values_list('task_id', flat=True)), tasks)


class SameTypeNeedMigrationIdentityTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        responsibility_fixtures.InquiryResponsibilityTests.setUpTestData.__func__(cls)

    def legacy_introduction(self, *, ambiguous=False):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.models import Inquiry, Introduction
        from apps.listings.models import PropertyFile
        from apps.properties.models import Property
        version = dynamic_version_fixture(self.buy, 'SALE')
        inquiry = Inquiry.objects.create(contact=self.contact, created_by=self.actor, lead_status='ACCEPTED')
        pref = InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.buy)
        if ambiguous:
            InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.buy)
        prop = Property.objects.create(title='ملک آزمایشی انتقال هویت نیاز', consultant=self.actor,
            area=100, address='آزمایشی', district=self.districts[0], review_status='APPROVED',
            status='AVAILABLE', property_type='APARTMENT')
        listing = PropertyFile.objects.create(property=prop, deal_type=self.buy, deal_type_version=version,
            title='عرضه آزمایشی انتقال نیاز', created_by=self.actor, status='DRAFT', sale_price=1000000, terms={'sale_price': 1000000})
        intro = Introduction.objects.create(inquiry=inquiry, property_file=listing,
            introduced_by=self.actor, buyer_consultant=self.agent)
        return inquiry, pref, intro

    def run_backfill(self):
        import importlib
        from django.db import connection
        from django.db.migrations.executor import MigrationExecutor
        name = '0055_remove_inquirypreference_uq_inquiry_preference_deal_type_and_more'
        # This helper exercises the data function on the runner's current schema;
        # older dependency states can still contain subsequently retired columns.
        registry = MigrationExecutor(connection).loader.project_state().apps
        migration = importlib.import_module(f'apps.crm.migrations.{name}')
        with connection.schema_editor(atomic=False) as schema_editor:
            migration.backfill_introduction_needs(registry, schema_editor)

    def test_unambiguous_legacy_introduction_keeps_identity_work_and_history(self):
        from django.utils import timezone
        inquiry, pref, intro = self.legacy_introduction()
        task = Task.objects.create(title='کار دستی آزمایشی سابقه', inquiry=inquiry,
            assigned_to=self.agent, created_by=self.actor, due_date=timezone.localdate(), source=Task.Source.MANUAL)
        followup = FollowUp.objects.create(title='پیگیری دستی آزمایشی سابقه', inquiry=inquiry,
            introduction=intro, consultant=self.agent, created_by=self.actor, linked_task=task)
        original = (intro.pk, intro.buyer_consultant_id, task.status, followup.version)
        self.run_backfill()
        intro.refresh_from_db(); task.refresh_from_db(); followup.refresh_from_db()
        self.assertEqual((intro.pk, intro.buyer_consultant_id, task.status, followup.version), original)
        self.assertEqual((intro.preference_id, intro.preference_id_snapshot), (pref.pk, pref.pk))
        self.assertEqual(followup.introduction_id, intro.pk)
        snapshot = pref.pk
        pref.delete()
        intro.refresh_from_db()
        self.assertIsNone(intro.preference_id)
        self.assertEqual(intro.preference_id_snapshot, snapshot)
        self.assertTrue(Task.objects.filter(pk=task.pk).exists())
        self.assertTrue(FollowUp.objects.filter(pk=followup.pk).exists())

    def test_ambiguous_legacy_introduction_does_not_guess_one_of_same_type_needs(self):
        _, _, intro = self.legacy_introduction(ambiguous=True)
        self.run_backfill()
        intro.refresh_from_db()
        self.assertIsNone(intro.preference_id)
        self.assertIsNone(intro.preference_id_snapshot)


class SameTypeNeedIntroductionIsolationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        responsibility_fixtures.InquiryResponsibilityTests.setUpTestData.__func__(cls)

    make_inquiry = responsibility_fixtures.InquiryResponsibilityTests.make_inquiry
    responsibilities = responsibility_fixtures.InquiryResponsibilityTests.responsibilities
    assign = responsibility_fixtures.InquiryResponsibilityTests.assign
    make_two_needs = SameTypeNeedResponsibilityTests.make_two_needs

    def same_listing_introductions(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.models import Introduction
        from apps.listings.models import PropertyFile
        from apps.properties.models import Property
        inquiry, first, second = self.make_two_needs()
        self.assign(inquiry.range_routes.get(preference=first), self.agent)
        self.assign(inquiry.range_routes.get(preference=second), self.other)
        version = dynamic_version_fixture(self.buy, 'SALE')
        prop = Property.objects.create(title='ملک آزمایشی تفکیک معرفی نیاز', consultant=self.actor,
            area=100, address='آزمایشی', district=self.districts[0], review_status='APPROVED',
            status='AVAILABLE', property_type='APARTMENT')
        listing = PropertyFile.objects.create(property=prop, deal_type=self.buy, deal_type_version=version,
            title='عرضه آزمایشی تفکیک معرفی نیاز', created_by=self.actor, status='DRAFT',
            sale_price=1000000, terms={'sale_price': 1000000})
        from apps.crm.services.supply_workflow import save_listing
        self.r1.members.add(self.actor)
        range_routing.sync_listing_routes(listing.pk, self.actor)
        supply_route = listing.range_routes.get(criteria_active=True)
        range_routing.decide_route(supply_route.pk, self.actor, version=supply_route.version, assigned_to_id=self.actor.pk)
        listing.refresh_from_db()
        save_listing(self.actor, {'version': listing.version, 'status': 'ACTIVE'}, listing_instance=listing)
        listing.refresh_from_db()
        intros = [Introduction.objects.create(inquiry=inquiry, property_file=listing,
            preference=pref, preference_id_snapshot=pref.pk, buyer_consultant=owner,
            seller_consultant=self.actor, introduced_by=self.manager)
            for pref, owner in ((first, self.agent), (second, self.other))]
        return inquiry, first, second, listing, intros

    def test_share_advisors_use_each_need_current_canonical_buyer(self):
        from apps.crm.services.inquiry_shares import introduction_advisors
        inquiry, _, _, _, intros = self.same_listing_introductions()
        advisors = introduction_advisors(inquiry, intros)
        self.assertEqual({pk: user.pk for pk, user in advisors.items()},
            {intros[0].pk: self.agent.pk, intros[1].pk: self.other.pk})

    def test_newer_introduction_for_other_need_does_not_supersede_older_need(self):
        from apps.crm.models import Introduction
        from apps.crm.services.introduction_availability import with_introduction_state, introduction_state
        _, _, _, _, intros = self.same_listing_introductions()
        prepared = {intro.pk: intro for intro in with_introduction_state(Introduction.objects.filter(pk__in=[item.pk for item in intros]))}
        self.assertFalse(prepared[intros[0].pk]._superseded)
        self.assertFalse(prepared[intros[0].pk]._open_peer)
        self.assertEqual(introduction_state(prepared[intros[0].pk]), 'AVAILABLE')
        self.assertEqual(introduction_state(prepared[intros[1].pk]), 'AVAILABLE')

    def test_other_need_deal_progress_is_unavailable_not_own_negotiation_or_contract(self):
        from apps.crm.models import Deal, Introduction, WorkflowSettings
        from apps.crm.services.introduction_availability import with_introduction_state, introduction_state
        inquiry, _, _, listing, intros = self.same_listing_introductions()
        policy = WorkflowSettings.load()
        policy.hide_supply_during_negotiation = True
        policy.save(update_fields=['hide_supply_during_negotiation'])
        deal = Deal.objects.create(inquiry=inquiry, introduction=intros[0], property_file=listing,
            assigned_to=self.agent, deal_type_version=listing.deal_type_version, stage=Deal.Stage.NEGOTIATION)
        for stage, own_state in ((Deal.Stage.NEGOTIATION, 'NEGOTIATION'), (Deal.Stage.CONTRACT, 'CONTRACT')):
            with self.subTest(stage=stage):
                Deal.objects.filter(pk=deal.pk).update(stage=stage)
                prepared = {intro.pk: intro for intro in with_introduction_state(Introduction.objects.filter(pk__in=[item.pk for item in intros]))}
                self.assertEqual(introduction_state(prepared[intros[0].pk]), own_state)
                self.assertFalse(prepared[intros[1].pk]._own_negotiation)
                self.assertFalse(prepared[intros[1].pk]._own_contract)
                self.assertTrue(prepared[intros[1].pk]._other_progress)
                self.assertEqual(introduction_state(prepared[intros[1].pk]), 'UNAVAILABLE')

    def test_introduction_view_does_not_expose_other_need_through_same_district_route(self):
        from types import SimpleNamespace
        from django.contrib.auth.models import Group, Permission
        from apps.crm.views import IntroductionViewSet
        inquiry, _, _, _, intros = self.same_listing_introductions()
        Group.objects.get(name='AGENT').permissions.add(Permission.objects.get(codename='introduction.view'))
        for viewer, own, hidden in ((self.agent, intros[0], intros[1]), (self.other, intros[1], intros[0])):
            with self.subTest(viewer=viewer.pk):
                view = IntroductionViewSet()
                view.request = SimpleNamespace(user=viewer, method='GET')
                visible = view.get_queryset().filter(inquiry=inquiry)
                self.assertTrue(visible.filter(pk=own.pk).exists())
                self.assertFalse(visible.filter(pk=hidden.pk).exists())
