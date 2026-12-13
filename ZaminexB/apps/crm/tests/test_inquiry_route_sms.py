"""Independent route SMS regression checks; no provider network requests."""
from types import SimpleNamespace
from unittest.mock import patch, MagicMock
from django.test import SimpleTestCase
from apps.crm.services import sms_notifications as sms
from apps.crm.services.range_notifications import notify_route_change


class InquiryRouteSmsTests(SimpleTestCase):
    def setUp(self):
        self.inquiry = SimpleNamespace(pk=11, code='ZF-11', status='ACTIVE', lead_status='ACCEPTED')
        self.route = SimpleNamespace(pk=7, version=3, inquiry_id=11, inquiry=self.inquiry,
            listing_id=None, listing=None, state='ASSIGNED', criteria_active=True,
            assigned_to_id=5, assigned_to=SimpleNamespace(pk=5, is_active=True),
            sales_range_id=8, district_id=1, district='محله آزمایشی', deal_type='خرید آزمایشی', deal_type_id=2)
        self.row = SimpleNamespace(kind='expert', subject_type='inquiry', subject_id=11,
            assignee_id_snapshot=5, sales_range_id_snapshot=8, recipient='09121112222')

    def test_assignment_queues_expert_with_route_identity_and_scope(self):
        with patch.object(sms.StaffProfile.objects, 'filter') as profile, patch.object(sms, '_queue') as queue:
            profile.return_value.first.return_value = SimpleNamespace(mobile='09121112222')
            sms.queue_inquiry_route_assignment(self.route)
        args, kwargs = queue.call_args
        self.assertEqual(args[:4], ('expert', 'inquiry', self.inquiry, '09121112222'))
        self.assertEqual(args[4], {'TYPE':'متقاضی جدید', 'CODE':'ZF-11', 'ROUTE_ID':7, 'ROUTE_VERSION':3})
        self.assertEqual(args[5:], ('route-assignment:7:v3:expert', 5))
        self.assertEqual(kwargs, {'range_snapshot':8})

    def test_ineligible_transitions_never_queue(self):
        for field, value in [('state','REVIEW'), ('criteria_active',False), ('assigned_to_id',None), ('inquiry_id',None)]:
            old = getattr(self.route, field)
            with self.subTest(field=field), patch.object(sms, '_queue') as queue:
                setattr(self.route, field, value)
                sms.queue_inquiry_route_assignment(self.route)
                queue.assert_not_called()
            setattr(self.route, field, old)
        for field, value in [('status','CLOSED'), ('lead_status','PENDING'), ('lead_status','REJECTED')]:
            old = getattr(self.inquiry, field)
            with self.subTest(field=field, value=value), patch.object(sms, '_queue') as queue:
                setattr(self.inquiry, field, value)
                sms.queue_inquiry_route_assignment(self.route)
                queue.assert_not_called()
            setattr(self.inquiry, field, old)

    def transition(self, before):
        with patch('apps.crm.services.range_notifications.User') as users, \
             patch('apps.crm.services.range_notifications.active_memberships'), \
             patch('apps.crm.services.range_notifications.has_permission', return_value=True), \
             patch('apps.crm.services.range_notifications.notify_users'), \
             patch.object(sms, 'queue_inquiry_route_assignment') as queue:
            users.objects.filter.return_value.filter.return_value.distinct.return_value = []
            notify_route_change(self.route, before)
            return queue

    def test_initial_assignment_and_reassignment_connect_to_sms(self):
        self.transition({}).assert_called_once_with(self.route)
        self.transition({'state':'ASSIGNED', 'assigned_to_id':6}).assert_called_once_with(self.route)

    def test_same_assignment_is_not_queued_again(self):
        self.transition({'state':'ASSIGNED', 'assigned_to_id':5}).assert_not_called()

    def test_proposed_assignment_waits_for_acceptance(self):
        self.inquiry.lead_status = 'PENDING'
        self.transition({}).assert_not_called()

    def current(self, *, found=True, covered=True, permitted=True, phone='09121112222'):
        with patch.object(sms.models.RangeRoute.objects, 'filter') as routes, \
             patch('apps.crm.services.range_routing.matching_ranges') as ranges, \
             patch('apps.crm.services.range_routing.inquiry_referral_candidates') as candidates, \
             patch.object(sms.StaffProfile.objects, 'filter') as profiles:
            routes.return_value.first.return_value = self.route if found else None
            ranges.return_value.filter.return_value.exists.return_value = covered
            candidates.return_value.filter.return_value.exists.return_value = permitted
            profiles.return_value.first.return_value = SimpleNamespace(mobile=phone) if phone else None
            result = sms._inquiry_route_is_current(self.row, {'ROUTE_ID':7, 'ROUTE_VERSION':3})
            self.assertEqual(routes.call_args.kwargs, dict(pk=7,version=3,inquiry_id=11,
                inquiry__status='ACTIVE',inquiry__lead_status='ACCEPTED',state='ASSIGNED',criteria_active=True,
                assigned_to_id=5,sales_range_id=8,sales_range__is_active=True))
            return result

    def test_valid_assignment_is_current(self):
        self.assertTrue(self.current())

    def test_changed_closed_or_removed_route_is_stale(self):
        self.assertFalse(self.current(found=False))

    def test_removed_coverage_is_stale(self):
        self.assertFalse(self.current(covered=False))

    def test_revoked_permission_or_membership_is_stale(self):
        self.assertFalse(self.current(permitted=False))

    def test_changed_or_missing_mobile_is_stale(self):
        self.assertFalse(self.current(phone='09121113333'))
        self.assertFalse(self.current(phone=''))

    def test_route_validation_is_used_instead_of_parent_assignee(self):
        with patch.object(sms, 'payload', return_value={'ROUTE_ID':7, 'ROUTE_VERSION':3}), \
             patch.object(sms, '_inquiry_route_is_current', return_value=True) as check:
            self.assertTrue(sms._is_current(self.row))
            check.assert_called_once()

    def test_event_key_deduplicates_same_route_but_separates_routes_and_reassignments(self):
        with patch.object(sms.StaffProfile.objects, 'filter'), patch.object(sms, '_queue') as queue:
            sms.queue_inquiry_route_assignment(self.route)
            sms.queue_inquiry_route_assignment(self.route)
            self.route.version += 1
            sms.queue_inquiry_route_assignment(self.route)
            self.route.pk += 1
            sms.queue_inquiry_route_assignment(self.route)
        keys = [call.args[5] for call in queue.call_args_list]
        self.assertEqual(keys[0], keys[1])
        self.assertEqual(len(set(keys)), 3)

    def test_queue_persists_route_scope_and_uses_unique_event_key(self):
        subject = SimpleNamespace(pk=11, version=1, sales_range_id=None)
        with patch.object(sms.SmsProviderSettings, 'get_solo', return_value=SimpleNamespace(notification_enabled=True)), \
             patch('apps.notifications.policy.enabled', return_value=True), \
             patch.object(sms, 'encrypt_secret', return_value='encrypted-test-payload'), \
             patch.object(sms.models.SmsNotification.objects, 'get_or_create') as create:
            sms._queue('expert', 'inquiry', subject, '09121112222', {'CODE':'آزمایشی'},
                       'route-assignment:7:v3:expert', 5, range_snapshot=8)
        self.assertEqual(create.call_args.kwargs['event_key'], 'route-assignment:7:v3:expert')
        defaults = create.call_args.kwargs['defaults']
        self.assertEqual((defaults['status'], defaults['sales_range_id_snapshot'], defaults['assignee_id_snapshot']), ('pending',8,5))

    def test_worker_sends_only_template_values_and_keeps_route_snapshot(self):
        from contextlib import nullcontext
        self.row.payload_encrypted = 'encrypted-original'
        self.row.save = MagicMock()
        values = {'TYPE':'متقاضی جدید','CODE':'آزمایشی','ROUTE_ID':7,'ROUTE_VERSION':3}
        with patch.object(sms.transaction, 'atomic', side_effect=lambda: nullcontext()), \
             patch.object(sms.models.SmsNotification.objects, 'filter'), \
             patch.object(sms.models.SmsNotification.objects, 'select_for_update') as select, \
             patch.object(sms.SmsProviderSettings, 'get_solo', return_value=SimpleNamespace(notification_enabled=True)), \
             patch('apps.notifications.policy.enabled', return_value=True), \
             patch.object(sms, '_is_current', return_value=True), \
             patch.object(sms, 'payload', return_value=values), \
             patch.object(sms, 'send_notification', return_value='smsir') as send:
            select.return_value.filter.return_value.order_by.return_value.first.side_effect = [self.row, None]
            self.assertEqual(sms.process_pending(), 1)
        self.assertEqual(send.call_args.args[3], {'TYPE':'متقاضی جدید','CODE':'آزمایشی'})
        self.assertEqual(self.row.payload_encrypted, 'encrypted-original')
        self.assertEqual(self.row.status, 'sent')
