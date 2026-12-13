from django.utils import timezone
from apps.accounts.models import SalesRange, ScopeMembership, User
from apps.crm import models
from apps.crm.services.access import scoped_property_file_queryset
from .test_inquiry_workflow import InquiryFlowBase


class ListingRouteReadScopeTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        self.scope.deal_types.add(self.deal_type)
        self.scope.districts.add(self.district)
        self.route = models.RangeRoute.objects.create(
            listing=self.listing, deal_type=self.deal_type, district=self.district,
            sales_range=self.scope, assigned_to=self.agent2, state='ASSIGNED',
        )

    def visible(self, actor):
        return scoped_property_file_queryset(actor).filter(pk=self.listing.pk).exists()

    def test_assigned_agent_needs_current_route_membership_and_coverage(self):
        self.assertTrue(self.visible(self.agent2))
        self.scope.deal_types.remove(self.deal_type)
        self.assertFalse(self.visible(self.agent2))
        self.scope.deal_types.add(self.deal_type)
        ScopeMembership.objects.filter(user=self.agent2, sales_range=self.scope).delete()
        self.assertFalse(self.visible(self.agent2))

    def test_review_does_not_keep_stale_scalar_agent_access(self):
        self.route.state = 'REVIEW'
        self.route.save(update_fields=['state'])
        self.assertFalse(self.visible(self.agent2))
        self.assertTrue(self.visible(self.manager))
        self.assertFalse(self.visible(self.agent))

    def test_selected_range_overrides_legacy_property_range_and_team_scalar(self):
        other = SalesRange.objects.create(name='رنج جدید آزمایشی')
        other.deal_types.add(self.deal_type)
        other.districts.add(self.district)
        manager = User.objects.create_user(username='new-route-manager', role='RANGE_MANAGER')
        ScopeMembership.objects.create(user=manager, sales_range=other, membership_role='MANAGER', started_at=timezone.now())
        models.PropertyRegistrationRequest.objects.create(contact=self.owner, sales_range=self.scope, resulting_property=self.property)
        self.route.sales_range = other
        self.route.state = 'REVIEW'
        self.route.save(update_fields=['sales_range', 'state'])
        self.assertFalse(self.visible(self.manager))
        self.assertTrue(self.visible(manager))
        self.assertFalse(self.visible(self.agent))
        other.deal_types.remove(self.deal_type)
        self.assertFalse(self.visible(manager))

    def test_legacy_unrouted_files_allow_matching_range_adoption_not_old_assignee(self):
        self.route.delete()
        self.assertFalse(self.visible(self.agent2))
        self.assertFalse(self.visible(self.agent))
        self.assertTrue(self.visible(self.manager))
        self.scope.districts.remove(self.district)
        self.assertFalse(self.visible(self.manager))

    def test_inactive_route_does_not_restore_historical_scalar_authority(self):
        self.route.criteria_active = False
        self.route.save(update_fields=['criteria_active'])
        self.assertFalse(self.visible(self.agent2))
        self.assertFalse(self.visible(self.agent))

    def test_route_and_listing_assignee_must_agree(self):
        # Represent pre-policy stale persisted data without invoking the publish guard.
        type(self.listing).objects.filter(pk=self.listing.pk).update(assigned_to=self.agent)
        self.assertFalse(self.visible(self.agent2))
        self.assertFalse(self.visible(self.agent))

    def test_route_criteria_must_match_current_supply_type(self):
        self.scope.deal_types.add(self.rent_type)
        self.route.deal_type = self.rent_type
        self.route.save(update_fields=['deal_type'])
        self.assertFalse(self.visible(self.agent2))
        self.assertFalse(self.visible(self.manager))
