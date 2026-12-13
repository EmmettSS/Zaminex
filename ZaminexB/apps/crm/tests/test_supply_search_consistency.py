from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase

from apps.crm import models
from apps.crm.services.supply_workflow import explore_listings_queryset
from apps.crm.views import PropertyCrmViewSet
from .test_inquiry_workflow import InquiryFlowBase


class SupplySearchConsistencyTests(InquiryFlowBase):
    def test_search_excludes_property_held_by_negotiation_until_released(self):
        inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent2)
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=self.listing)
        deal = models.Deal.objects.create(inquiry=inquiry, property_file=self.listing, introduction=intro)
        self.assertFalse(explore_listings_queryset({}).filter(pk=self.listing.pk).exists())
        deal.stage = 'LOST'
        deal.save(update_fields=['stage'])
        self.assertTrue(explore_listings_queryset({}).filter(pk=self.listing.pk).exists())

    def test_search_excludes_unassigned_and_stale_coverage_but_keeps_eligible_supply(self):
        route = models.RangeRoute.objects.create(
            listing=self.listing, deal_type=self.deal_type, district=self.district,
            sales_range=self.scope, state='AWAITING_AGENT',
        )
        self.assertFalse(explore_listings_queryset({}).filter(pk=self.listing.pk).exists())
        self.scope.deal_types.add(self.deal_type)
        self.scope.districts.add(self.district)
        route.assigned_to = self.agent2
        route.state = 'ASSIGNED'
        route.save(update_fields=['assigned_to', 'state'])
        self.assertTrue(explore_listings_queryset({}).filter(pk=self.listing.pk).exists())
        self.scope.deal_types.remove(self.deal_type)
        self.assertFalse(explore_listings_queryset({}).filter(pk=self.listing.pk).exists())


class PropertyListingsScopeTests(SimpleTestCase):
    def test_property_composite_reads_only_authorized_files(self):
        user = SimpleNamespace(pk=1)
        prop = MagicMock(pk=7)
        request = SimpleNamespace(user=user, method='GET')
        view = PropertyCrmViewSet()
        with (
            patch.object(view, 'get_object', return_value=prop),
            patch('apps.crm.views.require_permission'),
            patch('apps.crm.views.scoped_property_file_queryset') as allowed,
            patch('apps.listings.serializers.PropertyFileSerializer') as serializer,
            patch.object(view, 'get_serializer_context', return_value={}),
        ):
            serializer.return_value.data = []
            view.listings(request, pk=7)
            allowed.assert_called_once_with(user)
            allowed.return_value.filter.assert_called_once_with(property=prop)
