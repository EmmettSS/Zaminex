from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from django.test import SimpleTestCase
from apps.crm.services import sms_notifications as sms


class NegotiationMeetingSmsTests(SimpleTestCase):
    def setUp(self):
        self.start = datetime(2026, 12, 1, 6, tzinfo=timezone.utc)
        self.deal = SimpleNamespace(pk=8, version=3, inquiry=SimpleNamespace(code='IN-8'),
            meeting_at=self.start, meeting_ends_at=self.start + timedelta(hours=1))

    def test_queue_jalali_tehran_time_and_deduplicates_mobile(self):
        managers = MagicMock()
        managers.order_by.return_value = [SimpleNamespace(pk=1), SimpleNamespace(pk=2)]
        with patch.object(sms, 'negotiation_managers', return_value=managers), patch.object(sms.StaffProfile.objects, 'filter') as profiles, patch.object(sms, '_queue') as queue:
            profiles.return_value.first.return_value = SimpleNamespace(mobile='09121111111')
            sms.queue_negotiation_meeting(self.deal)
        queue.assert_called_once()
        args = queue.call_args.args
        self.assertEqual(args[:2], ('negotiation', 'deal'))
        self.assertEqual(args[4]['TIME'], '09:30')
        self.assertTrue(args[4]['DATE'].startswith('1405/'))
        self.assertEqual(args[5], 'negotiation:deal:8:v3:manager:1')

    def test_cancelled_meeting_does_not_queue(self):
        self.deal.meeting_at = None
        with patch.object(sms, '_queue') as queue:
            sms.queue_negotiation_meeting(self.deal)
        queue.assert_not_called()

    def test_pending_event_guard(self):
        row = SimpleNamespace(kind='negotiation', subject_id=8, assignee_id_snapshot=1, pk=4, recipient='09121111111')
        values = {'MEETING_AT': self.start.isoformat(), 'MEETING_ENDS_AT': self.deal.meeting_ends_at.isoformat()}
        # Equivalent timezones must remain valid after PostgreSQL UTC normalization.
        from zoneinfo import ZoneInfo
        values['MEETING_AT'] = self.start.astimezone(ZoneInfo('Asia/Tehran')).isoformat()
        with patch.object(sms.models.Deal.objects, 'filter') as deals, patch.object(sms, 'payload', return_value=values), patch.object(sms, 'negotiation_managers') as managers, patch.object(sms.StaffProfile.objects, 'filter') as profiles, patch.object(sms.models.SmsNotification.objects, 'filter') as rows:
            deals.return_value.first.return_value = self.deal
            profiles.return_value.first.return_value = SimpleNamespace(mobile=row.recipient)
            managers.return_value.filter.return_value.exists.return_value = True
            rows.return_value.exists.return_value = False
            self.assertTrue(sms._is_current(row))
            rows.return_value.exists.return_value = True
            self.assertFalse(sms._is_current(row))
            rows.return_value.exists.return_value = False
            managers.return_value.filter.return_value.exists.return_value = False
            self.assertFalse(sms._is_current(row))
            managers.return_value.filter.return_value.exists.return_value = True
            profiles.return_value.first.return_value.mobile = '09122222222'
            self.assertFalse(sms._is_current(row))
            self.deal.meeting_at += timedelta(hours=1)
            self.assertFalse(sms._is_current(row))
            deals.return_value.first.return_value = None
            self.assertFalse(sms._is_current(row))
