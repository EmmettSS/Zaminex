"""One serialization shares read decisions without retaining authorization state."""
from types import SimpleNamespace
from django.utils import timezone
from django.db import connection
from django.test.utils import CaptureQueriesContext
from apps.crm import models
from apps.crm.serializers import InquirySerializer
from .test_inquiry_workflow import InquiryFlowBase


class InquiryReadSnapshotTests(InquiryFlowBase):
    def inquiry(self):
        inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent2,
            lead_status='ACCEPTED', acceptance_status='ACCEPTED', needs_confirmed_at=timezone.now())
        self.route_inquiry(inquiry)
        return inquiry

    def data(self, inquiry, user=None):
        return InquirySerializer(inquiry, context={'request': SimpleNamespace(user=user or self.agent2)}).data

    def test_routing_counts_are_shared_by_fields_within_one_serialization(self):
        inquiry = self.inquiry()
        with CaptureQueriesContext(connection) as queries:
            data = self.data(inquiry)
        counts = [row for row in queries if 'SELECT COUNT(*) AS "__count" FROM "crm_rangeroute"' in row['sql']]
        self.assertTrue(data['routing_ready'])
        self.assertLessEqual(len(counts), 2)

    def test_fresh_serialization_rechecks_revoked_permissions_and_different_reader(self):
        inquiry = self.inquiry()
        self.assertTrue(self.data(inquiry)['can_create_introduction'])
        self.agent2.groups.clear()
        self.assertFalse(self.data(inquiry)['can_create_introduction'])
        from django.contrib.auth.models import Group
        self.agent2.groups.add(Group.objects.get(name='AGENT'))
        self.assertTrue(self.data(inquiry, self.gm)['can_create_introduction'])
        self.assertFalse(self.data(inquiry, self.finance)['can_create_introduction'])

    def test_six_rows_do_not_repeat_readiness_per_field_and_payload_is_unchanged(self):
        from contextlib import nullcontext
        from unittest.mock import patch
        inquiries = [self.inquiry() for _ in range(6)]
        context = {'request': SimpleNamespace(user=self.agent2)}
        with CaptureQueriesContext(connection) as queries:
            actual = InquirySerializer(inquiries, many=True, context=context).data
        counts = [row for row in queries if 'SELECT COUNT(*) AS "__count" FROM "crm_rangeroute"' in row['sql']]
        self.assertLessEqual(len(counts), 2 * len(inquiries))
        with patch('apps.crm.services.read_snapshot.inquiry_read_snapshot', side_effect=lambda: nullcontext()):
            uncached = InquirySerializer(inquiries, many=True, context=context).data
        self.assertEqual(actual, uncached)

    def test_range_coverage_does_not_multiply_one_route_by_unrelated_places(self):
        from apps.basics.models import City, District
        from apps.crm.services.range_routing import current_coverage_filter
        inquiry = self.inquiry()
        route = inquiry.range_routes.get()
        for number in range(8):
            city = City.objects.create(name=f'شهر پوشش آزمایشی {number}', province=self.district.city.province)
            district = District.objects.create(name=f'محله پوشش آزمایشی {number}', city=city)
            self.scope.cities.add(city)
            self.scope.districts.add(district)
        self.scope.cities.add(self.district.city)
        matching = models.RangeRoute.objects.filter(pk=route.pk).filter(current_coverage_filter())
        self.assertEqual(matching.count(), 1)
        self.scope.districts.remove(self.district)
        self.assertEqual(matching.count(), 1)  # Its own city still covers it.
        self.scope.cities.remove(self.district.city)
        self.assertEqual(matching.count(), 0)
        self.scope.districts.add(self.district)
        self.assertEqual(matching.count(), 1)
        self.scope.deal_types.remove(self.deal_type)
        self.assertEqual(matching.count(), 0)

    def test_need_district_membership_does_not_make_a_quadratic_join(self):
        import json
        from apps.basics.models import District
        from apps.crm.services import range_routing
        inquiry = self.inquiry()
        preference = inquiry.preferences.get()
        extra = [District.objects.create(name=f'محله نیاز آزمایشی {number}', city=self.district.city)
                 for number in range(16)]
        self.scope.districts.add(*extra)
        preference.districts.add(*extra)
        range_routing.sync_inquiry_routes(inquiry.pk, self.gm)
        routes = range_routing.assigned_inquiry_routes(inquiry)
        self.assertEqual(routes.count(), 17)
        # Membership must be a correlated lookup, not a row-producing outer join.
        self.assertNotIn('crm_inquirypreference_districts',
                         [join.table_name for join in routes.query.alias_map.values()])
        plan = json.loads(routes.explain(analyze=True, format='json'))[0]['Plan']
        def route_join_rows(node):
            children = [route_join_rows(child) for child in node.get('Plans', [])]
            names = {node.get('Relation Name')} | set().union(*(names for names, _ in children))
            rows = [value for _, values in children for value in values]
            if 'Join Type' in node and 'crm_rangeroute' in names:
                rows.append(node.get('Actual Rows', 0))
            return names, rows
        _, joined_rows = route_join_rows(plan)
        self.assertTrue(joined_rows)
        self.assertLessEqual(max(joined_rows), 3 * 17)

    def test_next_step_and_stage_reuse_one_stage_scan(self):
        from unittest.mock import patch
        from apps.crm.services import inquiry_workflow
        inquiry = self.inquiry()
        with patch.object(inquiry_workflow, '_active_introductions', wraps=inquiry_workflow._active_introductions) as scanned:
            self.data(inquiry)
        self.assertEqual(scanned.call_count, 1)

    def test_reused_serializer_does_not_keep_stage_after_permission_revocation(self):
        inquiry = self.inquiry()
        serializer = InquirySerializer(context={'request': SimpleNamespace(user=self.agent2)})
        self.assertEqual(serializer.to_representation(inquiry)['stage'], 'matching')
        self.agent2.groups.clear()
        fresh = self.data(inquiry)
        reused = serializer.to_representation(inquiry)
        self.assertEqual(reused, fresh)
        self.assertNotEqual(reused['stage'], 'matching')
        self.assertFalse(reused['can_create_introduction'])
        self.assertFalse(reused['routing_ready'])
