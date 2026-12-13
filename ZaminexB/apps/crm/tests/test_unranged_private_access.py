from django.test import TestCase
from django.contrib.auth.models import Group, Permission
from django.utils import timezone
from django.core.exceptions import PermissionDenied
from apps.accounts.models import User, ScopeMembership
from apps.crm import services
from apps.crm.services import access, supply_access, range_routing
from apps.common.access import can_access_property, can_manage_property
from apps.tasks.access import scoped_task_queryset
from . import test_unranged_appraisal_supply as fixtures


class UnrangedPrivateAccessTests(TestCase):
    setUp = fixtures.UnrangedAppraisalSupplyTests.setUp
    grant = fixtures.UnrangedAppraisalSupplyTests.grant
    create = fixtures.UnrangedAppraisalSupplyTests.create
    workspace = fixtures.UnrangedAppraisalSupplyTests.workspace
    instruction = fixtures.UnrangedAppraisalSupplyTests.instruction

    def manager(self):
        user = User.objects.create_user(username='private-range-manager آزمایشی')
        group = self.grant(user, 'case.view', 'case.appraise', 'case.assign', 'case.reopen',
            'case.assign_owner', 'case.assign_appraiser', 'property.view', 'property.edit',
            'listing.view', 'listing.create', 'listing.edit', 'listing.status', 'property_file.assign', 'task.view')
        role = Group.objects.get_or_create(name='RANGE_MANAGER')[0]
        role.permissions.clear()
        user.groups.add(role)
        ScopeMembership.objects.create(sales_range=self.scope, user=user, membership_role='MANAGER', started_at=timezone.now())
        return user, group

    def completed(self):
        case = self.create()
        from apps.crm.services.supply_workflow import save_workspace
        save_workspace(case, self.appraiser, self.workspace(case))
        case.refresh_from_db()
        return case

    def test_manager_of_appraiser_cannot_read_case_or_its_task(self):
        manager, _ = self.manager()
        case = self.create()
        self.assertFalse(access.scoped_case_queryset(manager, type(case).objects.all()).filter(pk=case.pk).exists())
        self.assertFalse(services.can_view_case(manager, case))
        self.assertFalse(scoped_task_queryset(manager).filter(property_case=case).exists())

    def test_completed_private_property_and_supplies_not_granted_by_range(self):
        manager, _ = self.manager()
        case = self.completed()
        prop = case.resulting_property
        self.assertFalse(access.scoped_property_queryset(manager).filter(pk=prop.pk).exists())
        self.assertFalse(can_access_property(manager, prop))
        self.assertFalse(can_manage_property(manager, prop))
        self.assertFalse(supply_access.can_create_supply(manager, prop))
        for listing in prop.property_files.all():
            self.assertFalse(supply_access.supply_in_scope(manager, listing))
            self.assertFalse(supply_access.can_operate_supply(manager, listing))
            route = listing.range_routes.get()
            self.assertFalse(range_routing.visible_routes(manager).filter(pk=route.pk).exists())
            payload = range_routing.route_payload(route, manager)
            self.assertFalse(payload['can_edit_supply'])
            self.assertFalse(payload['can_choose_range'])
            self.assertFalse(payload['can_assign_agent'])

    def test_direct_route_request_cannot_steal_manager_owned_supply(self):
        manager, _ = self.manager()
        case = self.completed()
        route = case.resulting_property.property_files.first().range_routes.get()
        original = route.assigned_to_id
        with self.assertRaises(PermissionDenied):
            range_routing.decide_route(route.pk, manager, version=route.version, assigned_to_id=self.appraiser.pk)
        route.refresh_from_db()
        self.assertEqual(route.assigned_to_id, original)

    def test_owner_preserved_and_explicit_delegation_creates_real_range_scope(self):
        manager, group = self.manager()
        case = self.completed()
        self.assertTrue(services.can_view_case(self.owner, case))
        listing = case.resulting_property.property_files.first()
        self.assertTrue(supply_access.can_operate_supply(self.owner, listing, 'property_file.assign'))
        route = listing.range_routes.get()
        range_routing.decide_route(route.pk, self.owner, version=route.version, assigned_to_id=manager.pk)
        listing.refresh_from_db()
        self.assertTrue(supply_access.supply_in_scope(manager, listing))
        self.assertTrue(can_access_property(manager, listing.property))
        self.assertTrue(supply_access.can_operate_supply(manager, listing))
        group.permissions.remove(Permission.objects.get(codename='listing.edit'))
        self.assertFalse(supply_access.can_operate_supply(manager, listing))

    def test_ranged_case_still_visible_to_its_authorized_range_manager(self):
        manager, _ = self.manager()
        from apps.crm.services.supply_workflow import create_property_case
        case = create_property_case(self.owner, {'contact':self.contact.pk, 'sales_range':self.scope.pk,
            'assigned_to':self.appraiser.pk})
        self.assertTrue(access.scoped_case_queryset(manager, type(case).objects.all()).filter(pk=case.pk).exists())
        self.assertTrue(services.can_view_case(manager, case))

    def test_api_does_not_expose_case_property_listing_or_referral_to_team_manager(self):
        from apps.common.testing import CRMAPIClient
        manager, _ = self.manager()
        case = self.completed()
        listing = case.resulting_property.property_files.first()
        client = CRMAPIClient()
        client.force_authenticate(manager)
        for url in (f'/crm/api/property-cases/{case.pk}/',
                    f'/crm/api/property-cases/{case.pk}/supply-referrals/',
                    f'/properties/api/properties/{case.resulting_property_id}/',
                    f'/crm/api/listings/{listing.pk}/'):
            with self.subTest(url=url):
                response = client.get(url)
                self.assertIn(response.status_code, (403, 404), response.data)
        response = client.patch(f'/crm/api/listings/{listing.pk}/',
            {'version':listing.version,'description':'تغییر غیرمجاز آزمایشی'},format='json')
        self.assertIn(response.status_code, (403,404), response.data)
        listing.refresh_from_db()
        self.assertNotEqual(listing.description, 'تغییر غیرمجاز آزمایشی')

    def test_private_supply_does_not_attribute_work_to_range_manager(self):
        from apps.crm.services.range_work import supply_assignment_managers
        manager, _ = self.manager()
        case = self.completed()
        for listing in case.resulting_property.property_files.all():
            self.assertNotIn(manager.pk, [user.pk for user in supply_assignment_managers(listing.range_routes.get())])
