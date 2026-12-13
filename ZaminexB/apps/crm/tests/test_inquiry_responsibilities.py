"""Integration contract: a saved need/range owns work; districts only describe coverage."""
from django.core.exceptions import PermissionDenied, ValidationError
from django.test import TestCase
from django.utils import timezone
from apps.accounts.models import SalesRange, User
from apps.basics.models import Province, City, District, DealType, MarketingChannel
from apps.crm.models import Contact, Inquiry, InquiryPreference
from apps.crm.services import range_routing
from apps.crm.services.supply_workflow import CaseVersionConflict
from apps.followups.models import FollowUp, FollowUpStatus
from apps.tasks.models import Task


class InquiryResponsibilityTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from django.contrib.auth.models import Group, Permission
        for kind, code in [('incoming', 'OWNER_REFERRAL'), ('publish', 'WEBSITE')]:
            MarketingChannel.objects.get_or_create(kind=kind, code=code, defaults={'label': 'کانال آزمایشی'})
        cls.city = City.objects.create(name='شهر آزمایشی مسئولیت', province=Province.objects.create(name='استان آزمایشی مسئولیت'))
        cls.districts = [District.objects.create(name=f'محله آزمایشی مسئولیت {i}', city=cls.city) for i in range(100)]
        cls.buy = DealType.objects.create(name='خرید آزمایشی مسئولیت')
        cls.rent = DealType.objects.create(name='اجاره آزمایشی مسئولیت')
        cls.r1 = SalesRange.objects.create(name='رنج اول آزمایشی مسئولیت')
        cls.r2 = SalesRange.objects.create(name='رنج دوم آزمایشی مسئولیت')
        cls.r1.deal_types.add(cls.buy, cls.rent)
        cls.r2.deal_types.add(cls.buy, cls.rent)
        cls.r1.districts.add(*cls.districts[:50])
        cls.r2.districts.add(*cls.districts[50:])
        cls.actor = User.objects.create_user(username='responsibility-admin-test', role='ADMIN')
        cls.manager = User.objects.create_user(username='responsibility-manager-test', role='RANGE_MANAGER')
        cls.agent = User.objects.create_user(username='responsibility-agent-test', role='AGENT')
        cls.other = User.objects.create_user(username='responsibility-other-test', role='AGENT')
        Group.objects.get(name='RANGE_MANAGER').permissions.add(*Permission.objects.filter(codename__in=['case.assign', 'inquiry.view', 'case.view']))
        Group.objects.get(name='AGENT').permissions.add(*Permission.objects.filter(codename__in=['inquiry.view', 'inquiry.manage']))
        for scope in (cls.r1, cls.r2):
            scope.managers.add(cls.manager)
            scope.members.add(cls.agent, cls.other)
        cls.contact = Contact.objects.create(full_name='متقاضی آزمایشی مسئولیت')

    def make_inquiry(self, districts=None, deal=None):
        inquiry = Inquiry.objects.create(contact=self.contact, created_by=self.actor, assigned_to=self.actor,
            lead_status='ACCEPTED', acceptance_status='ACCEPTED')
        pref = InquiryPreference.objects.create(inquiry=inquiry, deal_type=deal or self.buy)
        pref.districts.set(districts or self.districts[:2])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        return inquiry, pref

    def responsibilities(self, inquiry):
        from apps.crm.models import InquiryResponsibility
        return InquiryResponsibility.objects.filter(preference__inquiry=inquiry, active=True)

    def assign(self, route, agent=None):
        route.refresh_from_db()
        responsibility = route.responsibility
        return range_routing.decide_route(route.pk, self.manager, version=route.version,
            assigned_to_id=(agent or self.agent).pk, responsibility_version=responsibility.version)

    def assert_one_work(self, responsibility):
        responsibility.refresh_from_db()
        self.assertIsNotNone(responsibility.task_id)
        self.assertEqual(FollowUp.objects.filter(responsibility=responsibility, status=FollowUpStatus.SCHEDULED).count(), 1)
        self.assertEqual(Task.objects.filter(pk=responsibility.task_id, status__in=['PENDING', 'IN_PROGRESS']).count(), 1)

    def test_hundred_districts_one_search_task_behavioral_contract(self):
        self.r1.districts.add(*self.districts)
        self.r2.districts.clear()
        inquiry, _ = self.make_inquiry(self.districts)
        # Calling the public route decision repeatedly must converge to one group task.
        for route in inquiry.range_routes.filter(criteria_active=True).order_by('pk'):
            route.refresh_from_db()
            if route.assigned_to_id != self.agent.pk:
                range_routing.decide_route(route.pk, self.manager, version=route.version, assigned_to_id=self.agent.pk)
        task_ids = set(inquiry.range_routes.filter(criteria_active=True).values_list('task_id', flat=True))
        self.assertNotIn(None, task_ids)
        self.assertEqual(len(task_ids), 1)

    def test_hundred_districts_have_one_responsibility_and_work_pair(self):
        self.r1.districts.add(*self.districts)
        self.r2.districts.clear()
        inquiry, pref = self.make_inquiry(self.districts)
        self.assertEqual(self.responsibilities(inquiry).count(), 1)
        responsibility = self.responsibilities(inquiry).get()
        self.assertEqual(responsibility.preference_id, pref.pk)
        self.assertEqual(inquiry.range_routes.filter(responsibility=responsibility, criteria_active=True).count(), 100)
        self.assign(inquiry.range_routes.first())
        self.assert_one_work(responsibility)
        self.assertEqual(set(inquiry.range_routes.values_list('task_id', flat=True)), {responsibility.task_id})
        self.assertEqual(set(inquiry.range_routes.values_list('assigned_to_id', flat=True)), {self.agent.pk})

    def test_two_ranges_and_two_saved_needs_are_separate(self):
        inquiry, first = self.make_inquiry([self.districts[0], self.districts[50]])
        second = InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.rent)
        second.districts.set([self.districts[0]])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        self.assertEqual(set(self.responsibilities(inquiry).values_list('preference_id', 'sales_range_id')),
            {(first.pk, self.r1.pk), (first.pk, self.r2.pk), (second.pk, self.r1.pk)})
        for responsibility in self.responsibilities(inquiry):
            self.assign(inquiry.range_routes.filter(responsibility=responsibility).first())
            self.assert_one_work(responsibility)
        self.assertEqual(self.responsibilities(inquiry).values('task_id').distinct().count(), 3)

    def test_agent_change_settles_only_current_responsibility_and_stale_version_conflicts(self):
        inquiry, _ = self.make_inquiry([self.districts[0], self.districts[1], self.districts[50]])
        first = inquiry.range_routes.get(district=self.districts[0])
        foreign = inquiry.range_routes.get(district=self.districts[50])
        self.assign(first)
        self.assign(foreign)
        first.refresh_from_db(); foreign.refresh_from_db()
        old_task, untouched_task = first.task_id, foreign.task_id
        old_version = first.responsibility.version
        stale_route_version = first.version
        self.assign(first, self.other)
        first.refresh_from_db(); foreign.refresh_from_db()
        self.assertEqual(Task.objects.get(pk=old_task).status, 'CANCELLED')
        self.assertEqual(foreign.task_id, untouched_task)
        self.assertEqual(set(inquiry.range_routes.filter(sales_range=self.r1).values_list('assigned_to_id', flat=True)), {self.other.pk})
        self.assertEqual(inquiry.range_routes.get(district=self.districts[1]).task_id, first.task_id)
        with self.assertRaises(CaseVersionConflict):
            range_routing.decide_route(first.pk, self.manager, version=stale_route_version,
                assigned_to_id=self.agent.pk, responsibility_version=old_version)

    def test_coverage_addition_preserves_assignment_version_and_removing_last_cancels(self):
        inquiry, pref = self.make_inquiry([self.districts[0]])
        route = inquiry.range_routes.get(criteria_active=True)
        self.assign(route)
        responsibility = self.responsibilities(inquiry).get()
        before = (responsibility.assigned_to_id, responsibility.task_id, responsibility.version)
        pref.districts.add(self.districts[1])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        responsibility.refresh_from_db()
        self.assertEqual((responsibility.assigned_to_id, responsibility.task_id, responsibility.version), before)
        self.assertEqual(set(inquiry.range_routes.filter(criteria_active=True).values_list('responsibility_id', flat=True)), {responsibility.pk})
        pref.districts.set([self.districts[50]])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        responsibility.refresh_from_db()
        self.assertFalse(responsibility.active)
        self.assertEqual(Task.objects.get(pk=before[1]).status, 'CANCELLED')
        self.assertEqual(self.responsibilities(inquiry).get().sales_range_id, self.r2.pk)

    def test_retry_sync_does_not_duplicate_work(self):
        inquiry, _ = self.make_inquiry()
        self.assign(inquiry.range_routes.first())
        responsibility = self.responsibilities(inquiry).get()
        before = (responsibility.task_id, responsibility.version, FollowUp.objects.filter(responsibility=responsibility).count())
        for _ in range(3):
            range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        responsibility.refresh_from_db()
        self.assertEqual((responsibility.task_id, responsibility.version, FollowUp.objects.filter(responsibility=responsibility).count()), before)
        self.assert_one_work(responsibility)

    def test_membership_revocation_invalidates_full_responsibility(self):
        inquiry, _ = self.make_inquiry()
        self.assign(inquiry.range_routes.first())
        responsibility = self.responsibilities(inquiry).get()
        task_id = responsibility.task_id
        self.r1.members.remove(self.agent)
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        responsibility.refresh_from_db()
        self.assertEqual(responsibility.state, 'REVIEW')
        self.assertEqual(set(inquiry.range_routes.filter(criteria_active=True).values_list('state', flat=True)), {'REVIEW'})
        self.assertEqual(Task.objects.get(pk=task_id).status, 'CANCELLED')

    def test_manager_without_effective_assignment_permission_cannot_decide(self):
        from django.contrib.auth.models import Group, Permission
        inquiry, _ = self.make_inquiry()
        route = inquiry.range_routes.first()
        Group.objects.get(name='RANGE_MANAGER').permissions.remove(Permission.objects.get(codename='case.assign'))
        manager = User.objects.get(pk=self.manager.pk)
        with self.assertRaises(PermissionDenied):
            range_routing.decide_route(route.pk, manager, version=route.version, assigned_to_id=self.agent.pk)
        route.refresh_from_db()
        self.assertIsNone(route.assigned_to_id)

    def test_overlap_selection_does_not_expand_selected_range_coverage(self):
        self.r2.districts.add(self.districts[0])
        inquiry, _ = self.make_inquiry([self.districts[0], self.districts[1]])
        overlap = inquiry.range_routes.get(district=self.districts[0])
        selected = range_routing.decide_route(overlap.pk, self.actor, version=overlap.version, sales_range_id=self.r2.pk)
        self.assertEqual(selected.sales_range_id, self.r2.pk)
        other = inquiry.range_routes.get(district=self.districts[1])
        self.assertEqual(other.sales_range_id, self.r1.pk)
        self.assertNotEqual(selected.responsibility_id, other.responsibility_id)

    def test_grouped_intake_invalid_district_rolls_back_every_decision(self):
        from apps.crm.services import inquiry_intake, workflow_settings
        inquiry, pref = self.make_inquiry([self.districts[0], self.districts[50]])
        before = list(inquiry.range_routes.order_by('pk').values_list('pk', 'sales_range_id', 'assigned_to_id', 'version'))
        choices = [
            {'preference': pref.pk, 'sales_range': self.r1.pk, 'districts': [self.districts[0].pk], 'assigned_to': self.agent.pk},
            {'preference': pref.pk, 'sales_range': self.r2.pk, 'districts': [self.districts[50].pk, self.districts[1].pk], 'assigned_to': self.agent.pk},
        ]
        with self.assertRaises(ValidationError):
            inquiry_intake.apply_initial_responsibilities(inquiry, self.actor, choices, workflow_settings())
        self.assertEqual(list(inquiry.range_routes.order_by('pk').values_list('pk', 'sales_range_id', 'assigned_to_id', 'version')), before)

    def test_grouped_intake_assigns_all_selected_districts_once(self):
        from apps.crm.services import inquiry_intake, workflow_settings
        inquiry, pref = self.make_inquiry()
        inquiry_intake.apply_initial_responsibilities(inquiry, self.actor, [
            {'preference': pref.pk, 'sales_range': self.r1.pk,
             'districts': [district.pk for district in self.districts[:2]], 'assigned_to': self.agent.pk},
        ], workflow_settings())
        responsibility = self.responsibilities(inquiry).get()
        self.assertEqual(set(inquiry.range_routes.filter(criteria_active=True).values_list('assigned_to_id', flat=True)), {self.agent.pk})
        self.assert_one_work(responsibility)

    def test_introduction_completes_search_for_whole_need_not_each_district(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.models import Introduction
        from apps.crm.services.range_work import complete_introduction_search
        from apps.properties.models import Property
        from apps.listings.models import PropertyFile
        inquiry, preference = self.make_inquiry()
        self.assign(inquiry.range_routes.first())
        responsibility = self.responsibilities(inquiry).get()
        original_task = responsibility.task_id
        version = dynamic_version_fixture(self.buy, 'SALE')
        prop = Property.objects.create(title='ملک آزمایشی مسئولیت', consultant=self.actor, area=100,
            address='آزمایشی', district=self.districts[0], review_status='APPROVED',
            status='AVAILABLE', property_type='APARTMENT')
        listing = PropertyFile.objects.create(property=prop, deal_type=self.buy, deal_type_version=version,
            title='عرضه آزمایشی مسئولیت', created_by=self.actor, status='DRAFT', sale_price=1000000,
            terms={'sale_price': 1000000})
        intro = Introduction.objects.create(inquiry=inquiry, property_file=listing,
            introduced_by=self.actor, buyer_consultant=self.agent, preference=preference, preference_id_snapshot=preference.pk)
        complete_introduction_search(intro, self.actor)
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        responsibility.refresh_from_db()
        self.assertEqual(responsibility.task_id, original_task)
        self.assertEqual(Task.objects.get(pk=original_task).status, Task.Status.COMPLETED)
        followup = FollowUp.objects.get(responsibility=responsibility, linked_task_id=original_task)
        self.assertEqual(followup.status, FollowUpStatus.COMPLETED)
        self.assertFalse(FollowUp.objects.filter(responsibility=responsibility, status=FollowUpStatus.SCHEDULED).exists())
        # Only after rejection does a new search start, with a new deadline.
        intro.status = 'CLOSED'
        intro.customer_interest = 'NOT_INTERESTED'
        intro.save()
        inquiry.due_at = timezone.now() - timezone.timedelta(days=10)
        inquiry.save(update_fields=['due_at'])
        from apps.crm.services.inquiry_work_tasks import sync_main_inquiry_task
        sync_main_inquiry_task(inquiry, self.actor)
        responsibility.refresh_from_db()
        self.assertNotEqual(responsibility.task_id, original_task)
        self.assertGreater(responsibility.task.due_at, timezone.now())
        self.assert_one_work(responsibility)

    def test_acceptance_finishes_review_and_starts_assignment_with_fresh_deadline(self):
        inquiry = Inquiry.objects.create(contact=self.contact, created_by=self.actor,
            lead_status='PENDING', due_at=timezone.now()-timezone.timedelta(days=3))
        preference = InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.buy)
        preference.districts.set(self.districts[:2])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        responsibility = self.responsibilities(inquiry).get()
        original = responsibility.task
        inquiry.lead_status = 'ACCEPTED'
        inquiry.lead_accepted_at = timezone.now()
        inquiry.save(update_fields=['lead_status', 'lead_accepted_at'])
        from apps.crm.services.inquiry_responsibilities import sync_responsibility_work
        sync_responsibility_work(responsibility, self.actor)
        original.refresh_from_db();responsibility.refresh_from_db()
        self.assertEqual(original.status, Task.Status.COMPLETED)
        self.assertNotEqual(responsibility.task_id, original.pk)
        self.assertGreater(responsibility.task.due_at, timezone.now())
        self.assert_one_work(responsibility)

    def test_agent_permission_revocation_settles_search_without_granting_permissions(self):
        from django.contrib.auth.models import Group, Permission
        inquiry, _ = self.make_inquiry()
        self.assign(inquiry.range_routes.first())
        responsibility = self.responsibilities(inquiry).get()
        task_id = responsibility.task_id
        group = Group.objects.get(name='AGENT')
        permission = Permission.objects.get(codename='inquiry.manage')
        group.permissions.remove(permission)
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        responsibility.refresh_from_db()
        self.assertEqual(responsibility.state, 'REVIEW')
        self.assertEqual(Task.objects.get(pk=task_id).status, 'CANCELLED')
        self.assertFalse(group.permissions.filter(pk=permission.pk).exists())


    def test_restored_member_renews_cancelled_work_for_same_owner(self):
        inquiry, _ = self.make_inquiry()
        self.assign(inquiry.range_routes.first())
        responsibility = self.responsibilities(inquiry).get()
        old_task = responsibility.task_id
        old_followup = FollowUp.objects.get(responsibility=responsibility, status=FollowUpStatus.SCHEDULED)
        original_followup_count = FollowUp.objects.filter(responsibility=responsibility).count()
        self.r1.members.remove(self.agent)
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        responsibility.refresh_from_db()
        self.assertEqual(responsibility.state, 'REVIEW')
        self.r1.members.add(self.agent)
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        responsibility.refresh_from_db()
        self.assertEqual((responsibility.state, responsibility.assigned_to_id), ('ASSIGNED', self.agent.pk))
        self.assertNotEqual(responsibility.task_id, old_task)
        self.assert_one_work(responsibility)
        old_followup.refresh_from_db()
        self.assertEqual(old_followup.status, FollowUpStatus.CANCELLED)
        self.assertEqual(Task.objects.get(pk=old_task).status, Task.Status.CANCELLED)
        self.assertEqual(FollowUp.objects.filter(responsibility=responsibility).count(), original_followup_count + 1)

    def test_removed_and_readded_coverage_renews_work_preserving_history(self):
        inquiry, pref = self.make_inquiry([self.districts[0], self.districts[50]])
        self.assign(inquiry.range_routes.get(district=self.districts[0]))
        self.assign(inquiry.range_routes.get(district=self.districts[50]))
        responsibility = self.responsibilities(inquiry).get(sales_range=self.r1)
        untouched = self.responsibilities(inquiry).get(sales_range=self.r2)
        untouched_state = (untouched.task_id, untouched.version)
        old_task = responsibility.task_id
        old_followup = FollowUp.objects.get(responsibility=responsibility, status=FollowUpStatus.SCHEDULED)
        pref.districts.remove(self.districts[0])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        responsibility.refresh_from_db()
        self.assertFalse(responsibility.active)
        pref.districts.add(self.districts[0])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        responsibility.refresh_from_db(); untouched.refresh_from_db()
        self.assertTrue(responsibility.active)
        self.assertEqual((responsibility.state, responsibility.assigned_to_id), ('ASSIGNED', self.agent.pk))
        self.assertNotEqual(responsibility.task_id, old_task)
        self.assert_one_work(responsibility)
        self.assertEqual((untouched.task_id, untouched.version), untouched_state)
        old_followup.refresh_from_db()
        self.assertEqual(old_followup.status, FollowUpStatus.CANCELLED)
        self.assertEqual(Task.objects.get(pk=old_task).status, Task.Status.CANCELLED)

    def test_reassignment_updates_only_affected_introduction_step_work(self):
        from django.contrib.auth.models import Group, Permission
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.models import Introduction, Viewing
        from apps.crm.services.introduction_steps import sync_introduction_steps
        from apps.properties.models import Property
        from apps.listings.models import PropertyFile
        Group.objects.get(name='AGENT').permissions.add(Permission.objects.get(codename='viewing.manage'))
        inquiry, _ = self.make_inquiry([self.districts[0], self.districts[1], self.districts[50]])
        for district in (self.districts[0], self.districts[50]):
            self.assign(inquiry.range_routes.get(district=district))
        version = dynamic_version_fixture(self.buy, 'SALE')
        intros, work = [], []
        for district in (self.districts[0], self.districts[50]):
            prop = Property.objects.create(title='ملک آزمایشی اقدام معرفی', consultant=self.actor, area=100,
                address='آزمایشی', district=district, review_status='APPROVED', status='AVAILABLE', property_type='APARTMENT')
            listing = PropertyFile.objects.create(property=prop, deal_type=self.buy, deal_type_version=version,
                title='عرضه آزمایشی اقدام معرفی', created_by=self.actor, status='DRAFT', sale_price=1000000, terms={'sale_price': 1000000})
            intro = Introduction.objects.create(inquiry=inquiry, property_file=listing, introduced_by=self.actor, buyer_consultant=self.agent)
            Viewing.objects.create(introduction=intro, assigned_to=self.agent, scheduled_at=timezone.now()+timezone.timedelta(days=1))
            followup = sync_introduction_steps(intro, self.actor)
            self.assertIsNotNone(followup)
            intros.append(intro); work.append(followup)
        self.assign(inquiry.range_routes.get(district=self.districts[0]), self.other)
        work[0].refresh_from_db(); work[1].refresh_from_db()
        self.assertEqual(work[0].status, FollowUpStatus.CANCELLED)
        self.assertEqual(Task.objects.get(pk=work[0].linked_task_id).status, Task.Status.CANCELLED)
        replacement = FollowUp.objects.get(introduction=intros[0], purpose='viewing_result', status=FollowUpStatus.SCHEDULED)
        self.assertEqual(replacement.consultant_id, self.other.pk)
        self.assertEqual(replacement.linked_task.assigned_to_id, self.other.pk)
        self.assertEqual(work[1].status, FollowUpStatus.SCHEDULED)
        self.assertEqual(FollowUp.objects.get(introduction=intros[1], purpose='viewing_result', status=FollowUpStatus.SCHEDULED).pk, work[1].pk)

    def test_closed_parent_rejects_reassignment_without_replacing_work(self):
        inquiry, _ = self.make_inquiry()
        self.assign(inquiry.range_routes.first())
        responsibility = self.responsibilities(inquiry).get()
        original = (responsibility.assigned_to_id, responsibility.task_id, responsibility.version)
        inquiry.status = 'CLOSED'
        inquiry.save(update_fields=['status'])
        with self.assertRaises(ValidationError):
            self.assign(inquiry.range_routes.first(), self.other)
        responsibility.refresh_from_db()
        self.assertEqual((responsibility.assigned_to_id, responsibility.task_id, responsibility.version), original)


    def test_recreated_need_has_new_identity_without_old_assignment(self):
        inquiry, old_pref = self.make_inquiry()
        self.assign(inquiry.range_routes.first())
        old = self.responsibilities(inquiry).get()
        old_task = old.task_id
        old_pref_id = old_pref.pk
        old_pref.delete()
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        old.refresh_from_db()
        self.assertFalse(old.active)
        self.assertIsNone(old.preference_id)
        self.assertEqual(old.preference_id_snapshot, old_pref_id)
        new_pref = InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.buy)
        new_pref.districts.set(self.districts[:2])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        current = self.responsibilities(inquiry).get()
        self.assertNotEqual(current.pk, old.pk)
        self.assertEqual(current.preference_id, new_pref.pk)
        self.assertIsNone(current.assigned_to_id)
        self.assertEqual(current.state, 'AWAITING_AGENT')
        self.assertNotEqual(current.task_id, old_task)
        self.assertEqual(Task.objects.get(pk=old_task).status, Task.Status.CANCELLED)
        self.assertEqual(set(inquiry.range_routes.filter(criteria_active=True).values_list('responsibility_id', flat=True)), {current.pk})

    def test_api_lists_complete_logical_groups_and_nonrepresentative_decision_works(self):
        from apps.common.testing import CRMAPIClient
        self.r1.districts.add(*self.districts)
        self.r2.districts.clear()
        inquiry, first = self.make_inquiry(self.districts)
        second = InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.rent)
        second.districts.set([self.districts[0]])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        client = CRMAPIClient(); client.force_authenticate(self.manager)
        url = f'/crm/api/inquiries/{inquiry.pk}/routing-setup/'
        response = client.get(url)
        self.assertEqual(response.status_code, 200, response.data)
        rows = response.data['routes']
        self.assertEqual(len(rows), 101)
        self.assertEqual({row['group'] for row in rows}, set(self.responsibilities(inquiry).values_list('pk', flat=True)))
        routes = inquiry.range_routes.filter(preference=first, criteria_active=True).order_by('pk')
        nonrepresentative = routes.last()
        self.assertNotIn(nonrepresentative.pk, [row['route_id'] for row in rows])
        assigned = client.post(url, {'mode':'manage', 'decisions':[{
            'route_id': nonrepresentative.pk, 'version': nonrepresentative.version,
            'responsibility_version': nonrepresentative.responsibility.version,
            'assigned_to': self.agent.pk}]}, format='json')
        self.assertEqual(assigned.status_code, 200, assigned.data)
        self.assertEqual(set(routes.values_list('assigned_to_id', flat=True)), {self.agent.pk})
        self.assertIsNone(self.responsibilities(inquiry).get(preference=second).assigned_to_id)

    def test_api_representative_is_active_after_oldest_district_removed(self):
        from apps.common.testing import CRMAPIClient
        inquiry, pref = self.make_inquiry()
        oldest = inquiry.range_routes.order_by('pk').first()
        pref.districts.remove(oldest.district_id)
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        oldest.refresh_from_db()
        self.assertFalse(oldest.criteria_active)
        client = CRMAPIClient(); client.force_authenticate(self.manager)
        url = f'/crm/api/inquiries/{inquiry.pk}/routing-setup/'
        response = client.get(url)
        self.assertEqual(response.status_code, 200, response.data)
        rows = response.data['routes']
        self.assertEqual(len(rows), 1)
        active = inquiry.range_routes.get(criteria_active=True)
        self.assertEqual(rows[0]['route_id'], active.pk)
        decision = client.post(url, {'mode':'manage','decisions':[{
            'route_id':active.pk,'version': active.version, 'assigned_to': self.agent.pk,
            'responsibility_version': active.responsibility.version}]}, format='json')
        self.assertEqual(decision.status_code, 200, decision.data)
        denied = client.post(url, {'mode':'manage','decisions':[{
            'route_id':oldest.pk,'version': oldest.version, 'assigned_to': self.other.pk}]}, format='json')
        self.assertIn(denied.status_code, (400, 403, 404))


from django.test import TransactionTestCase


class InquiryResponsibilityConcurrencyTests(TransactionTestCase):
    """Independent connections race against the same parent/responsibility version."""
    def setUp(self):
        InquiryResponsibilityTests.setUpTestData.__func__(type(self))

    make_inquiry = InquiryResponsibilityTests.make_inquiry
    responsibilities = InquiryResponsibilityTests.responsibilities
    assign = InquiryResponsibilityTests.assign

    def test_conflicting_decisions_commit_once(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        from django.db import close_old_connections, connection
        if connection.vendor != 'postgresql':
            self.skipTest('Requires independent PostgreSQL transactional connections')
        inquiry, _ = self.make_inquiry()
        route = inquiry.range_routes.first()
        responsibility = route.responsibility
        start = Barrier(2)

        def decide(agent_id):
            close_old_connections()
            try:
                actor = User.objects.get(pk=self.manager.pk)
                start.wait(timeout=15)
                range_routing.decide_route(route.pk, actor, version=route.version,
                    responsibility_version=responsibility.version, assigned_to_id=agent_id)
                return 'committed'
            except CaseVersionConflict:
                return 'conflict'
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(decide, agent.pk) for agent in (self.agent, self.other)]
            results = [future.result(timeout=45) for future in futures]
        self.assertCountEqual(results, ['committed', 'conflict'])
        responsibility.refresh_from_db()
        self.assertEqual(responsibility.version, 2)
        self.assertEqual(set(inquiry.range_routes.values_list('assigned_to_id', flat=True)), {responsibility.assigned_to_id})
        self.assertEqual(FollowUp.objects.filter(responsibility=responsibility, status=FollowUpStatus.SCHEDULED).count(), 1)


class InquiryResponsibilityBackfillTests(TestCase):
    """Run the actual data migration through its historical model registry."""
    @classmethod
    def setUpTestData(cls):
        InquiryResponsibilityTests.setUpTestData.__func__(cls)

    def legacy_group(self, conflicting=False):
        from apps.crm.models import RangeRoute, RangeRouteEvent
        inquiry = Inquiry.objects.create(contact=self.contact, created_by=self.actor,
            lead_status='ACCEPTED', acceptance_status='ACCEPTED')
        pref = InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.buy)
        pref.districts.set(self.districts[:2])
        rows, tasks, followups = [], [], []
        for index, district in enumerate(self.districts[:2]):
            owner = self.other if conflicting and index else self.agent
            task = Task.objects.create(title='کار جستجوی آزمایشی قدیمی', assigned_to=owner,
                created_by=self.actor, due_date=timezone.now().date(), source='workflow', workflow_purpose='INQUIRY_ROUTE', inquiry=inquiry)
            row = RangeRoute.objects.create(inquiry=inquiry, deal_type=self.buy, district=district,
                sales_range=self.r1, assigned_to=owner, state='ASSIGNED', task=task)
            followup = FollowUp.objects.create(title='پیگیری آزمایشی قدیمی', consultant=owner,
                created_by=self.actor, range_route=row, inquiry=inquiry, linked_task=task,
                origin=FollowUp.Origin.AUTOMATIC, purpose=FollowUp.Purpose.RANGE_ROUTE)
            RangeRouteEvent.objects.create(route=row, actor=self.actor, before={},
                after={'state': 'ASSIGNED'}, reason='شاهد آزمایشی تاریخچه قدیمی')
            rows.append(row); tasks.append(task); followups.append(followup)
        return inquiry, pref, rows, tasks, followups

    def run_backfill(self):
        import importlib
        from django.db import connection
        from django.db.migrations.executor import MigrationExecutor
        executor = MigrationExecutor(connection)
        # Use the historical registry compatible with the current schema; the
        # algorithm under test remains the actual 0052 RunPython function.
        historical = executor.loader.project_state([
            ('crm', '0053_inquiryresponsibility_accepted'),
            ('followups', '0014_followup_responsibility_and_more'),
        ]).apps
        migration = importlib.import_module('apps.crm.migrations.0052_backfill_inquiry_responsibilities')
        with connection.schema_editor(atomic=False) as schema_editor:
            migration.forwards(historical, schema_editor)

    def test_agreeing_legacy_group_keeps_one_task_and_all_history(self):
        from apps.crm.models import InquiryResponsibility, RangeRouteEvent
        inquiry, pref, rows, tasks, followups = self.legacy_group()
        self.run_backfill()
        responsibility = InquiryResponsibility.objects.get(inquiry=inquiry)
        self.assertEqual((responsibility.preference_id, responsibility.sales_range_id, responsibility.assigned_to_id),
            (pref.pk, self.r1.pk, self.agent.pk))
        self.assertEqual(responsibility.task_id, tasks[0].pk)
        self.assertEqual(Task.objects.filter(pk__in=[task.pk for task in tasks]).count(), 2)
        self.assertEqual(Task.objects.get(pk=tasks[1].pk).status, 'CANCELLED')
        self.assertEqual(FollowUp.objects.filter(pk__in=[item.pk for item in followups]).count(), 2)
        self.assertEqual(FollowUp.objects.filter(responsibility=responsibility, status=FollowUpStatus.SCHEDULED).count(), 1)
        self.assertEqual(RangeRouteEvent.objects.filter(route__in=rows).count(), 2)
        self.assertEqual(responsibility.events.count(), 1)
        self.assertEqual(set(inquiry.range_routes.values_list('task_id', flat=True)), {tasks[0].pk})

    def test_conflicting_legacy_group_requires_review_without_selecting_owner(self):
        from apps.crm.models import InquiryResponsibility, RangeRouteEvent
        inquiry, _, rows, tasks, followups = self.legacy_group(conflicting=True)
        self.run_backfill()
        responsibility = InquiryResponsibility.objects.get(inquiry=inquiry)
        self.assertEqual(responsibility.state, 'REVIEW')
        self.assertIsNone(responsibility.assigned_to_id)
        self.assertIsNone(responsibility.task_id)
        self.assertEqual(set(inquiry.range_routes.values_list('state', flat=True)), {'REVIEW'})
        self.assertEqual(Task.objects.filter(pk__in=[task.pk for task in tasks], status='CANCELLED').count(), 2)
        self.assertEqual(FollowUp.objects.filter(pk__in=[item.pk for item in followups], status=FollowUpStatus.CANCELLED).count(), 2)
        self.assertEqual(RangeRouteEvent.objects.filter(route__in=rows).count(), 2)
        self.assertEqual(responsibility.events.count(), 1)

    def test_completed_legacy_search_preserves_finished_task_identity(self):
        from apps.crm.models import InquiryResponsibility
        inquiry, _, rows, tasks, followups = self.legacy_group()
        Task.objects.filter(pk__in=[task.pk for task in tasks]).update(status=Task.Status.COMPLETED)
        FollowUp.objects.filter(pk__in=[item.pk for item in followups]).update(status=FollowUpStatus.COMPLETED)
        self.run_backfill()
        responsibility = InquiryResponsibility.objects.get(inquiry=inquiry)
        self.assertIn(responsibility.task_id, [task.pk for task in tasks])
        self.assertEqual(Task.objects.get(pk=responsibility.task_id).status, Task.Status.COMPLETED)
        self.assertEqual(Task.objects.filter(pk__in=[task.pk for task in tasks], status=Task.Status.COMPLETED).count(), 2)
        self.assertEqual(FollowUp.objects.filter(pk__in=[item.pk for item in followups], status=FollowUpStatus.COMPLETED).count(), 2)
        self.assertEqual(set(inquiry.range_routes.values_list('task_id', flat=True)), {responsibility.task_id})
