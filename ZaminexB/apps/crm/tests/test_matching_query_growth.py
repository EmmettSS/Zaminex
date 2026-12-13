"""Matching must reuse need relations across all candidate supply files."""
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from apps.crm.services import inquiry_workflow as workflow
from . import test_same_type_needs_workflow as fixtures


class MatchingQueryGrowthTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        fixtures.SameTypeNeedsWorkflowTests.setUpTestData.__func__(cls)

    make = fixtures.SameTypeNeedsWorkflowTests.make
    listing = fixtures.SameTypeNeedsWorkflowTests.listing

    def test_candidate_growth_reuses_prefetched_criteria_and_keeps_need_scores(self):
        inquiry, preferences = self.make()
        first = self.listing()
        with CaptureQueriesContext(connection) as small:
            baseline = workflow.match_listings(inquiry.pk, self.actor)
        self.assertEqual(len(baseline), 2)
        for _ in range(11):
            self.listing()
        with CaptureQueriesContext(connection) as large:
            rows = workflow.match_listings(inquiry.pk, self.actor)
        self.assertEqual(len(rows), 24)
        self.assertEqual({row['preference'] for row in rows}, {p.pk for p in preferences})
        self.assertEqual([row for row in rows if row['listing_id'] == first.pk], baseline)
        expected = {row['preference']: (row['matched'], row['match_percent'], row['reasons'], row['blockers'], row['buyer_consultant_id']) for row in baseline}
        for row in rows:
            self.assertEqual((row['matched'], row['match_percent'], row['reasons'], row['blockers'], row['buyer_consultant_id']), expected[row['preference']])
        print(f"Matching query counts: 1 listing={len(small)}, 12 listings={len(large)}")
        self.assertLessEqual(len(large), len(small) + 5, (len(small), len(large)))

    def test_closed_requests_do_not_offer_new_matches(self):
        inquiry, _ = self.make()
        self.listing()
        self.assertEqual(len(workflow.match_listings(inquiry.pk, self.actor)), 2)
        for status in ('COMPLETED', 'CLOSED', 'CANCELLED', 'DUPLICATE'):
            with self.subTest(status=status):
                type(inquiry).objects.filter(pk=inquiry.pk).update(status=status)
                self.assertEqual(workflow.match_listings(inquiry.pk, self.actor), [])
                inquiry.refresh_from_db()
                self.assertFalse(workflow.introduction_listing_candidates(inquiry, self.actor).exists())
