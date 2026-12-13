"""Responsibility queue validation without database or provider calls."""
from types import SimpleNamespace as NS
from unittest.mock import patch, MagicMock
from django.test import SimpleTestCase
from apps.crm.services import sms_notifications as sms
from apps.crm.services.range_notifications import notify_route_change, notify_responsibility_change


class InquiryResponsibilitySmsTests(SimpleTestCase):
    def setUp(self):
        inquiry = NS(pk=11, code='آزمایشی', status='ACTIVE', lead_status='ACCEPTED', preferences=MagicMock())
        inquiry.preferences.order_by.return_value.values_list.return_value = [(2, 3)]
        self.preference = NS(pk=2, inquiry=inquiry, deal_type_id=3, deal_type='خرید آزمایشی', districts=MagicMock())
        self.preference.districts.values_list.return_value = range(1, 101)
        self.responsibility = NS(pk=7, version=4, preference=self.preference, preference_id=2,
            active=True, state='ASSIGNED', sales_range_id=8, sales_range='رنج آزمایشی',
            assigned_to_id=5, assigned_to=NS(pk=5, is_active=True))
        self.routes = [NS(responsibility_id=7, preference_id=2, inquiry_id=11, district_id=i,
            deal_type_id=3, sales_range_id=8, assigned_to_id=5, state='ASSIGNED') for i in range(1, 101)]
        self.row = NS(kind='expert', subject_type='inquiry', subject_id=11,
            assignee_id_snapshot=5, sales_range_id_snapshot=8, recipient='09121112222')
        self.values = {'RESPONSIBILITY_ID':7, 'RESPONSIBILITY_VERSION':4}

    def test_queue_identity_independent_of_coverage_and_parent_version(self):
        with patch.object(sms.StaffProfile.objects, 'filter') as profile, patch.object(sms, '_queue') as queue:
            profile.return_value.first.return_value = NS(mobile=self.row.recipient)
            sms.queue_inquiry_responsibility_assignment(self.responsibility)
            sms.queue_inquiry_responsibility_assignment(self.responsibility)
            self.responsibility.version += 1
            sms.queue_inquiry_responsibility_assignment(self.responsibility)
        keys = [call.args[5] for call in queue.call_args_list]
        self.assertEqual(keys[:2], ['responsibility-assignment:7:v4:expert'] * 2)
        self.assertNotEqual(keys[1], keys[2])
        self.assertEqual(queue.call_args.args[4]['RESPONSIBILITY_ID'], 7)
        self.assertEqual(queue.call_args.kwargs['range_snapshot'], 8)

    def test_pending_closed_inactive_and_unassigned_never_queue(self):
        for subject, field, value in [(self.responsibility, 'active', False),
                (self.responsibility, 'state', 'REVIEW'), (self.responsibility, 'assigned_to_id', None),
                (self.preference.inquiry, 'status', 'CLOSED'), (self.preference.inquiry, 'lead_status', 'PENDING')]:
            old = getattr(subject, field)
            with self.subTest(field=field), patch.object(sms, '_queue') as queue:
                setattr(subject, field, value)
                sms.queue_inquiry_responsibility_assignment(self.responsibility)
                queue.assert_not_called()
            setattr(subject, field, old)

    def current(self, *, found=True, permitted=True, candidate=True, covered=True, phone='09121112222'):
        with patch.object(sms.models, 'InquiryResponsibility', create=True) as model, \
             patch.object(sms.models.RangeRoute.objects, 'filter', return_value=self.routes), \
             patch('apps.accounts.permissions.has_permission', return_value=permitted), \
             patch('apps.crm.services.range_routing.inquiry_referral_candidates') as candidates, \
             patch('apps.crm.services.range_routing.matching_ranges') as ranges, \
             patch.object(sms.StaffProfile.objects, 'filter') as profile:
            model.objects.select_related.return_value.filter.return_value.first.return_value = self.responsibility if found else None
            candidates.return_value.filter.return_value.exists.return_value = candidate
            ranges.return_value.filter.return_value.exists.return_value = covered
            profile.return_value.first.return_value = NS(mobile=phone)
            return sms._inquiry_responsibility_is_current(self.row, self.values)

    def test_hundred_valid_coverage_routes_are_one_current_responsibility(self):
        self.assertTrue(self.current())

    def test_missing_version_or_inactive_assignment_rejected_by_lookup(self):
        self.assertFalse(self.current(found=False))

    def test_revoked_permission_membership_coverage_or_phone_rejected(self):
        for kwargs in ({'permitted':False}, {'candidate':False}, {'covered':False}, {'phone':'09121113333'}):
            with self.subTest(kwargs=kwargs):
                self.assertFalse(self.current(**kwargs))

    def test_each_projection_must_match_need_range_assignee_and_current_districts(self):
        for field, value in [('district_id',101), ('deal_type_id',9), ('sales_range_id',9),
                             ('assigned_to_id',9), ('state','REVIEW'), ('inquiry_id',99)]:
            old = getattr(self.routes[-1], field)
            with self.subTest(field=field):
                setattr(self.routes[-1], field, value)
                self.assertFalse(self.current())
            setattr(self.routes[-1], field, old)
        self.routes = []
        self.assertFalse(self.current())

    def test_legacy_route_sms_is_stale_after_linking_responsibility(self):
        with patch.object(sms.models.RangeRoute.objects, 'filter') as routes:
            routes.return_value.first.return_value = NS(responsibility_id=7)
            self.assertFalse(sms._inquiry_route_is_current(self.row, {'ROUTE_ID':1, 'ROUTE_VERSION':1}))

    def test_dispatch_uses_responsibility_validation(self):
        with patch.object(sms, 'payload', return_value=self.values), \
             patch.object(sms, '_inquiry_responsibility_is_current', return_value=True) as check:
            self.assertTrue(sms._is_current(self.row))
            check.assert_called_once_with(self.row, self.values)

    def test_projection_notifications_and_sms_suppressed(self):
        with patch('apps.crm.services.range_notifications.notify_users') as notify, patch.object(sms, '_queue') as queue:
            route = NS(inquiry_id=11, responsibility_id=7)
            notify_route_change(route, {})
            sms.queue_inquiry_route_assignment(route)
            notify.assert_not_called()
            queue.assert_not_called()

    def test_one_notification_for_responsibility_and_no_event_for_unchanged_assignment(self):
        with patch('apps.crm.services.range_notifications.has_permission', return_value=True), \
             patch('apps.crm.services.range_notifications.notify_users') as notify, \
             patch.object(sms, 'queue_inquiry_responsibility_assignment') as queue:
            notify_responsibility_change(self.responsibility, {})
            notify_responsibility_change(self.responsibility, {'state':'ASSIGNED', 'assigned_to_id':5})
            notify.assert_called_once()
            queue.assert_called_once_with(self.responsibility)
            self.assertEqual(notify.call_args.kwargs['event_key_prefix'], 'responsibility:7:v4:assigned')

    def test_delivery_locks_graph_parent_and_responsibility_through_send_boundary(self):
        from contextlib import contextmanager
        events = []
        @contextmanager
        def atomic():
            events.append('begin')
            yield
            events.append('commit')
        with patch.object(sms, 'payload', return_value=self.values), \
             patch.object(sms.transaction, 'atomic', side_effect=atomic), \
             patch('apps.basics.identifiers.lock_identifier_graph', side_effect=lambda:events.append('graph')), \
             patch.object(sms.models.Inquiry.objects, 'select_for_update') as inquiry, \
             patch.object(sms.models, 'InquiryResponsibility') as responsibility:
            inquiry.return_value.filter.return_value.first.side_effect = lambda:events.append('inquiry')
            responsibility.objects.select_for_update.return_value.filter.return_value.first.side_effect = lambda:events.append('responsibility')
            with sms._responsibility_delivery_guard(self.row):
                events.extend(['validate','provider'])
            self.assertEqual(events,['begin','graph','inquiry','responsibility','validate','provider','commit'])
            inquiry.return_value.filter.assert_called_once_with(pk=11)
            responsibility.objects.select_for_update.return_value.filter.assert_called_once_with(pk=7,inquiry_id=11)

    def test_legacy_delivery_does_not_acquire_new_responsibility_locks(self):
        with patch.object(sms, 'payload', return_value={'ROUTE_ID':1}), \
             patch('apps.basics.identifiers.lock_identifier_graph') as lock:
            with sms._responsibility_delivery_guard(self.row):
                pass
            lock.assert_not_called()
