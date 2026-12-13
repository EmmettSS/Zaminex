from datetime import timedelta
from unittest.mock import Mock, patch

from django.db.models.query import QuerySet
from django.test import SimpleTestCase
from django.utils import timezone

from apps.crm import models
from apps.crm.views import InquiryViewSet


class InquiryTimelineContractsTests(SimpleTestCase):
    """Exercise the timeline action and compile its real deal query without DB I/O."""

    def timeline(self, contracts):
        now = timezone.now()
        inquiry = models.Inquiry(pk=6, code="آزمایشی", created_at=now)
        deal = models.Deal(pk=12, inquiry=inquiry, started_at=now)
        deal._prefetched_objects_cache = {"contracts": contracts}
        view = InquiryViewSet()
        view.get_object = Mock(return_value=inquiry)
        view.check_view = Mock()
        view.paginate_queryset = Mock(return_value=None)
        compiled = []

        def iterate(queryset):
            if queryset.model is models.Deal:
                # Compilation catches invalid select_related names even with no rows.
                compiled.append(str(queryset.query))
                self.assertIn("contracts", queryset._prefetch_related_lookups)
                return iter([deal])
            return iter([])

        with patch.object(QuerySet, "__iter__", iterate):
            response = view.timeline(Mock())
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(compiled), 1)
        view.check_view.assert_called_once_with(inquiry)
        return response.data

    def test_deal_without_contract_keeps_other_events(self):
        events = self.timeline([])
        self.assertEqual({event["id"] for event in events}, {"case-created-6", "deal-12"})

    def test_includes_both_cancelled_and_replacement_contracts(self):
        now = timezone.now()
        contracts = [
            models.Contract(pk=31, contract_number="آزمایشی-قدیمی", status="CANCELLED", created_at=now - timedelta(days=1)),
            models.Contract(pk=32, contract_number="آزمایشی-جدید", status="FINALIZED", created_at=now, finalized_at=now + timedelta(hours=1)),
        ]
        events = self.timeline(contracts)
        rows = {event["id"]: event for event in events if event["type"] == "contract"}
        self.assertEqual(set(rows), {"contract-31", "contract-32"})
        self.assertEqual(rows["contract-31"]["status"], "لغوشده")
        self.assertEqual(rows["contract-32"]["status"], "قطعی")
        self.assertEqual(rows["contract-32"]["at"], contracts[1].finalized_at)
        self.assertEqual(events[0]["id"], "contract-32")
