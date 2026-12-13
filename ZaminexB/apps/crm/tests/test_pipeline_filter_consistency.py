from apps.accounts.models import SalesRange
from apps.crm import models
from apps.crm.services.pipeline_board import _filtered_queryset
from apps.crm.tests import test_inquiry_workflow as fixtures


class PipelineFilterConsistencyTests(fixtures.InquiryFlowBase):
    def setUp(self):
        super().setUp()
        self.inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent2,
            assigned_to=self.agent2, sales_range=self.scope)
        self.intro = models.Introduction.objects.create(inquiry=self.inquiry, property_file=self.listing,
            introduced_by=self.agent2, buyer_consultant=self.agent2, seller_consultant=self.agent2)
        self.other_range = SalesRange.objects.create(name='آزمایشی رنج مستقل')
        self.deal = models.Deal.objects.create(introduction=self.intro, inquiry=self.inquiry,
            property_file=self.listing, assigned_to=self.agent2, deal_type_version=self.sale_version)
        self.contract = models.Contract.objects.create(deal=self.deal, deal_type_version=self.sale_version,
            contract_number='TEST-FILTER-1')

    def test_range_filter_matches_independent_supply_routes_for_all_boards(self):
        models.RangeRoute.objects.create(listing=self.listing, deal_type=self.deal_type,
            district=self.district, sales_range=self.other_range, assigned_to=self.agent2)
        for kind, obj in [('listings', self.listing), ('deals', self.deal), ('contracts', self.contract)]:
            with self.subTest(kind=kind):
                self.assertTrue(_filtered_queryset(kind, self.gm, {'scope': str(self.other_range.pk)}).filter(pk=obj.pk).exists())
                # Inquiry still has the legacy range, but a supply route must not be ignored.
                self.assertFalse(_filtered_queryset(kind, self.gm, {'scope': '99999999'}).exists())

    def test_inactive_route_is_not_a_range_match(self):
        models.RangeRoute.objects.create(listing=self.listing, deal_type=self.deal_type,
            district=self.district, sales_range=self.other_range, criteria_active=False)
        for kind in ['listings', 'deals', 'contracts']:
            with self.subTest(kind=kind):
                self.assertFalse(_filtered_queryset(kind, self.gm, {'scope': str(self.other_range.pk)}).exists())

    def test_inquiry_routes_supersede_legacy_range_for_deals_and_contracts(self):
        models.RangeRoute.objects.create(inquiry=self.inquiry, deal_type=self.deal_type,
            district=self.district, sales_range=self.other_range)
        for kind in ['deals', 'contracts']:
            with self.subTest(kind=kind):
                self.assertTrue(_filtered_queryset(kind, self.gm, {'scope': str(self.other_range.pk)}).exists())
                self.assertFalse(_filtered_queryset(kind, self.gm, {'scope': str(self.scope.pk)}).exists())

    def test_range_filter_never_expands_base_scope(self):
        models.RangeRoute.objects.create(listing=self.listing, deal_type=self.deal_type,
            district=self.district, sales_range=self.scope, assigned_to=self.agent2)
        for kind in ['listings', 'deals', 'contracts']:
            with self.subTest(kind=kind):
                self.assertFalse(_filtered_queryset(kind, self.agent, {'scope': str(self.scope.pk)}).exists())

    def test_candidates_come_from_same_authorized_board_and_selected_range(self):
        from apps.crm.services.pipeline_board import pipeline_filter_options
        models.RangeRoute.objects.create(listing=self.listing, deal_type=self.deal_type,
            district=self.district, sales_range=self.other_range, assigned_to=self.agent2)
        options = pipeline_filter_options('listings', self.gm, {'scope': str(self.other_range.pk)})
        self.assertEqual({row['id'] for row in options['ranges']}, {self.other_range.pk})
        self.assertEqual({row['id'] for row in options['staff']}, {self.agent2.pk})
        self.assertEqual({row['id'] for row in options['deal_types']}, {self.deal_type.pk})
        hidden = pipeline_filter_options('listings', self.agent, {})
        self.assertEqual(hidden, {'ranges': [], 'staff': [], 'deal_types': []})

    def test_deal_range_must_match_its_deal_type(self):
        models.RangeRoute.objects.create(inquiry=self.inquiry, deal_type=self.rent_type,
            district=self.district, sales_range=self.other_range)
        for kind in ['deals', 'contracts']:
            self.assertFalse(_filtered_queryset(kind, self.gm, {'scope': str(self.other_range.pk)}).exists())

    def test_listing_responsible_options_and_filter_follow_selected_route(self):
        from apps.crm.services.pipeline_board import pipeline_filter_options
        models.RangeRoute.objects.create(listing=self.listing, deal_type=self.deal_type,
            district=self.district, sales_range=self.other_range, assigned_to=self.agent)
        options = pipeline_filter_options('listings', self.gm, {'scope': str(self.other_range.pk)})
        self.assertEqual({row['id'] for row in options['staff']}, {self.agent.pk})
        self.assertTrue(_filtered_queryset('listings', self.gm, {'scope': str(self.other_range.pk), 'assignee': str(self.agent.pk)}).exists())
        self.assertFalse(_filtered_queryset('listings', self.gm, {'scope': str(self.other_range.pk), 'assignee': str(self.agent2.pk)}).exists())

    def test_inquiry_filters_do_not_combine_different_routes(self):
        from apps.crm.services.pipeline_board import pipeline_filter_options
        models.InquiryPreference.objects.create(inquiry=self.inquiry, deal_type=self.deal_type)
        models.InquiryPreference.objects.create(inquiry=self.inquiry, deal_type=self.rent_type)
        models.RangeRoute.objects.create(inquiry=self.inquiry, deal_type=self.deal_type,
            district=self.district, sales_range=self.scope, assigned_to=self.agent2)
        models.RangeRoute.objects.create(inquiry=self.inquiry, deal_type=self.rent_type,
            district=self.district, sales_range=self.other_range, assigned_to=self.agent)
        filters = {'scope': str(self.other_range.pk), 'deal_type': str(self.deal_type.pk)}
        self.assertFalse(_filtered_queryset('inquiries', self.gm, filters).exists())
        filters['deal_type'] = str(self.rent_type.pk)
        self.assertTrue(_filtered_queryset('inquiries', self.gm, {**filters, 'assignee': str(self.agent.pk)}).exists())
        self.assertFalse(_filtered_queryset('inquiries', self.gm, {**filters, 'assignee': str(self.agent2.pk)}).exists())
        options = pipeline_filter_options('inquiries', self.gm, filters)
        self.assertEqual({row['id'] for row in options['staff']}, {self.agent.pk})
        self.assertEqual({row['id'] for row in options['deal_types']}, {self.rent_type.pk})
