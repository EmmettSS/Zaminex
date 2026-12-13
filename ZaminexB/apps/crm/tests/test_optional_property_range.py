"""PostgreSQL regression scenarios for optional appraisal range and commercial scope."""
from django.test import TestCase
from django.contrib.auth.models import Group, Permission
from django.core.exceptions import PermissionDenied
from apps.accounts.permissions import has_permission
from apps.crm.models import Contact, PropertyRegistrationRequest
from apps.crm.services import create_property_case
from apps.crm.services.supply_access import can_create_supply, supply_deal_type_ids
from apps.crm.services.supply_workflow import save_listing
from apps.crm.tests import test_supply_responsibility as baseline
from apps.properties.models import Property


class OptionalPropertyRangeTests(TestCase):
    setUpTestData = classmethod(baseline.SupplyResponsibilityScopeTests.setUpTestData.__func__)

    def setUp(self):
        from apps.basics.models import MarketingChannel
        for kind, code in [('incoming', 'OWNER_REFERRAL'), ('publish', 'WEBSITE')]:
            MarketingChannel.objects.get_or_create(kind=kind, code=code, defaults={'label': 'کانال آزمایشی'})
        self.grants = Group.objects.create(name='optional-appraisal-test')
        self.grants.permissions.add(*Permission.objects.filter(codename__in=[
            'case.create', 'case.appraise', 'case.accept_lead', 'case.assign', 'contact.view', 'property.view', 'property.edit',
            'listing.create', 'property_file.assign', 'listing.view']))
        self.appraiser.groups.add(self.grants)
        self.contact = Contact.objects.create(full_name='مالک آزمایشی رنج اختیاری', created_by=self.appraiser)
        self.fresh = Property.objects.create(title='ملک آزمایشی رنج اختیاری', consultant=self.appraiser,
            property_type='APARTMENT', area=80, address='نشانی آزمایشی', district=self.district,
            status='AVAILABLE', review_status='APPROVED')
        self.case = PropertyRegistrationRequest.objects.create(contact=self.contact,
            created_by=self.appraiser, assigned_to=self.appraiser, sales_range=self.sales_range,
            resulting_property=self.fresh, status='COMPLETED', lead_status='ACCEPTED', acceptance_status='ACCEPTED')

    def test_existing_membership_does_not_silently_select_range(self):
        case = create_property_case(self.appraiser, {'contact': self.contact.pk, 'description': 'آزمایشی بدون رنج', 'sales_range': None})
        self.assertIsNone(case.sales_range_id)
        self.assertEqual(case.assigned_to_id, self.appraiser.pk)
        self.assertEqual(case.acceptance_status, 'ACCEPTED')

    def test_no_membership_still_allows_unranged_appraisal(self):
        self.sales_range.members.remove(self.appraiser)
        case = create_property_case(self.appraiser, {'contact': self.contact.pk, 'description': 'آزمایشی مستقل'})
        self.assertIsNone(case.sales_range_id)
        self.assertEqual(case.assigned_to_id, self.appraiser.pk)

    def test_no_range_never_confers_creation_to_appraiser(self):
        self.case.sales_range = None
        self.case.save(update_fields=['sales_range'])
        self.assertFalse(can_create_supply(self.appraiser, self.fresh, self.sale.pk))
        with self.assertRaises(PermissionDenied):
            save_listing(self.appraiser, {'property': self.fresh.pk, 'deal_type': self.sale.pk, 'status': 'DRAFT'})
        self.assertTrue(can_create_supply(self.sale_manager, self.fresh, self.sale.pk))

    def test_selected_range_allows_same_appraiser_and_assigns_new_draft(self):
        self.assertTrue(can_create_supply(self.appraiser, self.fresh, self.sale.pk))
        self.assertEqual(supply_deal_type_ids(self.appraiser, self.fresh), [self.sale.pk])
        item = save_listing(self.appraiser, {'property': self.fresh.pk, 'deal_type': self.sale.pk, 'status': 'DRAFT'})
        self.assertEqual(item.assigned_to_id, self.appraiser.pk)
        route = item.range_routes.get(criteria_active=True)
        self.assertEqual(route.sales_range_id, self.sales_range.pk)
        self.assertEqual(route.assigned_to_id, self.appraiser.pk)

    def test_foreign_transaction_and_geography_are_not_authority(self):
        self.assertFalse(can_create_supply(self.appraiser, self.fresh, self.rent.pk))
        self.fresh.district = self.outside
        self.fresh.save(update_fields=['district'])
        self.assertFalse(can_create_supply(self.appraiser, self.fresh, self.sale.pk))

    def test_membership_revocation_removes_creation(self):
        self.sales_range.members.remove(self.appraiser)
        self.assertFalse(can_create_supply(self.appraiser, self.fresh, self.sale.pk))

    def test_creation_grant_revocation_removes_creation(self):
        # Remove from every actual group: no role-name fallback is accepted.
        for group in self.appraiser.groups.all():
            group.permissions.remove(*Permission.objects.filter(codename='listing.create'))
        self.assertFalse(has_permission(self.appraiser, 'listing.create'))
        self.assertFalse(can_create_supply(self.appraiser, self.fresh, self.sale.pk))

    def test_another_member_is_not_the_assigned_appraiser(self):
        self.agent.groups.add(self.grants)
        self.assertFalse(can_create_supply(self.agent, self.fresh, self.sale.pk))

    def test_range_manager_can_refer_the_created_supply_to_another_member(self):
        from apps.crm.services.range_routing import decide_route
        item = save_listing(self.appraiser, {'property': self.fresh.pk, 'deal_type': self.sale.pk, 'status': 'DRAFT'})
        route = item.range_routes.get(criteria_active=True)
        decide_route(route.pk, self.sale_manager, version=route.version, assigned_to_id=self.agent.pk)
        item.refresh_from_db()
        self.assertEqual(item.assigned_to_id, self.agent.pk)
