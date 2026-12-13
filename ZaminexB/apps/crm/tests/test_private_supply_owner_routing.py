from django.contrib.auth.models import Group, Permission
from django.test import TestCase
from apps.accounts.models import ScopeMembership
from apps.crm.models import RangeRoute
from apps.crm.services import range_routing as routing
from apps.crm.services import supply_workflow as workflow
from apps.followups.models import FollowUp
from apps.notifications.models import Notification
from apps.tasks.models import Task
from . import test_unranged_appraisal_supply as fixtures


class PrivateSupplyOwnerRoutingTests(TestCase):
    setUp = fixtures.UnrangedAppraisalSupplyTests.setUp
    grant = fixtures.UnrangedAppraisalSupplyTests.grant
    create = fixtures.UnrangedAppraisalSupplyTests.create
    workspace = fixtures.UnrangedAppraisalSupplyTests.workspace
    instruction = fixtures.UnrangedAppraisalSupplyTests.instruction

    def completed(self, role='INTERNAL_MANAGER'):
        ScopeMembership.objects.filter(user=self.owner).delete()
        self.owner.groups.remove(Group.objects.get(name='INTERNAL_MANAGER'))
        self.owner.groups.add(Group.objects.get_or_create(name=role)[0])
        self.owner_group.permissions.add(*Permission.objects.filter(codename__in=['listing.view','listing.edit']))
        case = self.create()
        workflow.save_workspace(case,self.appraiser,self.workspace(case))
        case.refresh_from_db()
        return case

    def test_internal_owner_without_membership_survives_repeated_sync(self):
        case=self.completed()
        for listing in case.resulting_property.property_files.all():
            route=listing.range_routes.get()
            task_id=route.task_id
            for _ in range(2):
                routing.sync_listing_routes(listing.pk)
            route.refresh_from_db()
            self.assertEqual(route.state,'ASSIGNED')
            self.assertEqual(route.assigned_to_id,self.owner.pk)
            self.assertEqual(route.task_id,task_id)
            self.assertTrue(routing.eligible_assigned_routes(RangeRoute.objects.filter(pk=route.pk)).exists())
            self.assertEqual(Task.objects.get(pk=task_id).status,'PENDING')
            self.assertTrue(FollowUp.objects.filter(range_route=route,status='scheduled',consultant=self.owner).exists())
            self.assertFalse(Notification.objects.filter(metadata__range_route_id=route.pk,title='ارجاع عرضه نیاز به بررسی دارد').exists())

    def test_general_owner_without_membership_survives_sync(self):
        case=self.completed('GENERAL_MANAGER')
        for listing in case.resulting_property.property_files.all():
            routing.sync_listing_routes(listing.pk)
            self.assertEqual(listing.range_routes.get().state,'ASSIGNED')

    def test_owner_is_selected_candidate_and_direct_reselection_is_valid(self):
        case=self.completed()
        route=case.resulting_property.property_files.first().range_routes.get()
        payload=routing.route_payload(route,self.owner)
        own=[a for a in payload['agents'] if a['id']==self.owner.pk]
        self.assertEqual(len(own),1)
        self.assertIn('خودم',own[0]['name'])
        routing.decide_route(route.pk,self.owner,version=route.version,assigned_to_id=self.owner.pk)
        route.refresh_from_db()
        self.assertEqual(route.state,'ASSIGNED')
        self.assertNotIn(self.owner.pk,list(routing.supply_referral_candidates(self.scope.pk).values_list('pk',flat=True)))

    def test_revoked_owner_grant_invalidates_assignment_even_with_membership(self):
        case=self.completed()
        from django.utils import timezone
        ScopeMembership.objects.create(user=self.owner,sales_range=self.scope,membership_role='MANAGER',started_at=timezone.now())
        self.owner_group.permissions.remove(Permission.objects.get(codename='property_file.assign'))
        for listing in case.resulting_property.property_files.all():
            routing.sync_listing_routes(listing.pk)
            route=listing.range_routes.get()
            self.assertEqual(route.state,'REVIEW')
            self.assertFalse(routing.eligible_assigned_routes(RangeRoute.objects.filter(pk=route.pk)).exists())
            self.assertNotIn(self.owner.pk,[a['id'] for a in routing.route_payload(route,self.owner)['agents']])

    def test_explicit_delegation_is_not_reset_to_private_owner(self):
        case=self.completed()
        route=case.resulting_property.property_files.first().range_routes.get()
        routing.decide_route(route.pk,self.owner,version=route.version,assigned_to_id=self.appraiser.pk)
        routing.sync_listing_routes(route.listing_id)
        route.refresh_from_db()
        self.assertEqual(route.assigned_to_id,self.appraiser.pk)
        self.assertEqual(route.state,'ASSIGNED')

    def test_lost_coverage_invalidates_private_owner(self):
        case=self.completed()
        self.scope.districts.clear()
        for listing in case.resulting_property.property_files.all():
            routing.sync_listing_routes(listing.pk)
            self.assertEqual(listing.range_routes.get().state,'REVIEW')

    def test_permission_loss_immediately_reconciles_private_work_after_commit(self):
        case=self.completed()
        with self.captureOnCommitCallbacks(execute=True):
            self.owner_group.permissions.remove(Permission.objects.get(codename='listing.create'))
        for listing in case.resulting_property.property_files.all():
            route=listing.range_routes.get()
            self.assertEqual(route.state,'REVIEW')
            self.assertEqual(Task.objects.get(pk=route.task_id).status,'CANCELLED')

    def test_inactive_owner_is_not_a_valid_responsible_person(self):
        case=self.completed()
        self.owner.is_active=False
        self.owner.save(update_fields=['is_active'])
        for listing in case.resulting_property.property_files.all():
            routing.sync_listing_routes(listing.pk)
            self.assertEqual(listing.range_routes.get().state,'REVIEW')

    def test_another_internal_manager_is_not_added_as_a_private_candidate(self):
        from apps.accounts.models import User
        other=User.objects.create_user(username='other-private-owner آزمایشی',role='INTERNAL_MANAGER')
        self.grant(other,'listing.create','property_file.assign')
        other.groups.add(Group.objects.get(name='INTERNAL_MANAGER'))
        case=self.completed()
        route=case.resulting_property.property_files.first().range_routes.get()
        self.assertNotIn(other.pk,[a['id'] for a in routing.route_payload(route,self.owner)['agents']])

    def test_revoked_general_owner_is_not_offered_through_ordinary_membership(self):
        from django.utils import timezone
        case=self.completed('GENERAL_MANAGER')
        ScopeMembership.objects.create(user=self.owner,sales_range=self.scope,membership_role='MANAGER',started_at=timezone.now())
        for group in self.owner.groups.all():
            group.permissions.remove(Permission.objects.get(codename='listing.create'))
        route=case.resulting_property.property_files.first().range_routes.get()
        self.assertFalse(routing.supply_referral_candidates(self.scope.pk,route).filter(pk=self.owner.pk).exists())

    def test_repair_review_recreates_work_once_and_preserves_cancelled_history(self):
        case=self.completed()
        listing=case.resulting_property.property_files.first()
        route=listing.range_routes.get()
        old_task=route.task_id
        Task.objects.filter(pk=old_task).update(status='CANCELLED')
        FollowUp.objects.filter(range_route=route).update(status='cancelled')
        RangeRoute.objects.filter(pk=route.pk).update(state='REVIEW')
        routing.sync_listing_routes(listing.pk)
        route.refresh_from_db()
        self.assertEqual(route.state,'ASSIGNED')
        self.assertNotEqual(route.task_id,old_task)
        self.assertEqual(Task.objects.get(pk=old_task).status,'CANCELLED')
        self.assertEqual(Task.objects.get(pk=route.task_id).assigned_to_id,self.owner.pk)
        task=route.task_id
        routing.sync_listing_routes(listing.pk)
        route.refresh_from_db()
        self.assertEqual(route.task_id,task)
        self.assertEqual(FollowUp.objects.filter(range_route=route,status='scheduled').count(),1)

    def test_assignment_query_can_be_correlated_to_introduction_in_dashboard(self):
        from django.db.models import Exists, OuterRef
        from apps.crm.models import Introduction
        routes=routing.eligible_assigned_routes(RangeRoute.objects.filter(
            inquiry_id=OuterRef('inquiry_id'), preference_id=OuterRef('preference_id_snapshot'),
            deal_type_id=OuterRef('property_file__deal_type_id'),
            district_id=OuterRef('property_file__property__district_id')))
        list(Introduction.objects.annotate(can_manage=Exists(routes)).values_list('can_manage',flat=True))
