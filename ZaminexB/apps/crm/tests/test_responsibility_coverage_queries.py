"""Coverage checks during assignment are batched; route audit writes stay per row."""
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from . import test_inquiry_responsibilities as fixtures


class ResponsibilityCoverageQueryTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        fixtures.InquiryResponsibilityTests.setUpTestData.__func__(cls)

    make_inquiry = fixtures.InquiryResponsibilityTests.make_inquiry
    assign = fixtures.InquiryResponsibilityTests.assign
    assert_one_work = fixtures.InquiryResponsibilityTests.assert_one_work

    def test_assignment_coverage_reads_do_not_scale_with_district_count(self):
        small, _ = self.make_inquiry(self.districts[:1])
        large, _ = self.make_inquiry(self.districts[:12])
        def measure(inquiry):
            route = inquiry.range_routes.first()
            with CaptureQueriesContext(connection) as queries:
                self.assign(route)
            # Count direct geography/coverage reads, not necessary per-route
            # UPDATE/audit inserts or unrelated task/notification operations.
            coverage_reads = [q['sql'] for q in queries if q['sql'].lstrip().startswith('SELECT')
                and ('FROM "basics_district"' in q['sql'] or 'FROM "accounts_salesrange"' in q['sql'])]
            self.assert_one_work(inquiry.responsibilities.get(active=True))
            self.assertEqual(set(inquiry.range_routes.values_list('assigned_to_id', flat=True)), {self.agent.pk})
            return len(coverage_reads)
        few, many = measure(small), measure(large)
        print(f"Assignment coverage query counts: 1 district={few}, 12 districts={many}")
        self.assertLessEqual(many, few + 5, (few, many))
