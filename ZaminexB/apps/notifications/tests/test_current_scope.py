from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import User
from apps.common.testing import CRMAPIClient
from apps.notifications.models import Notification
from apps.tasks.models import Task


class NotificationCurrentScopeTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(username='آزمایشی-اعلان', role='AGENT')
        self.other = User.objects.create_user(username='آزمایشی-دیگر', role='AGENT')
        self.task = Task.objects.create(title='آزمایشی', assigned_to=self.user,
            created_by=self.other, due_date=timezone.localdate(), source='manual')
        self.note = Notification.objects.create(user=self.user, type='task_assigned',
            title='آزمایشی', metadata={'subject_type': 'TASK', 'subject_id': self.task.pk})
        self.client = CRMAPIClient()
        self.client.force_authenticate(self.user)

    def poll(self):
        return self.client.get('/common/api/notifications/').data

    def test_permission_revocation_hides_cached_note_and_count(self):
        with patch('apps.notifications.visibility.has_permission', return_value=True):
            self.assertEqual(self.poll()['unreadCount'], 1)
        with patch('apps.notifications.visibility.has_permission', return_value=False):
            self.assertEqual(self.poll(), {'notifications': [], 'unreadCount': 0})
            self.assertEqual(self.client.post(f'/common/api/notifications/{self.note.pk}/read/').status_code, 404)
            self.assertEqual(self.client.post('/common/api/notifications/read-all/').data['updated'], 0)
        self.note.refresh_from_db()
        self.assertFalse(self.note.is_read)

    def test_reassignment_removes_existing_recipient_visibility(self):
        with patch('apps.notifications.visibility.has_permission', return_value=True):
            self.assertEqual(self.poll()['unreadCount'], 1)
            self.task.assigned_to = self.other
            self.task.save(update_fields=['assigned_to'])
            self.assertEqual(self.poll()['unreadCount'], 0)

    def test_unknown_historical_metadata_remains_visible(self):
        self.note.metadata = {'subject_type': 'LEGACY_IMPORT', 'subject_id': 999}
        self.note.save(update_fields=['metadata'])
        self.assertEqual(self.poll()['unreadCount'], 1)

    def test_unknown_malformed_historical_subject_does_not_break_inbox(self):
        self.note.metadata = {'subject_type': ['legacy'], 'subject_id': 999}
        self.note.save(update_fields=['metadata'])
        self.assertEqual(self.poll()['unreadCount'], 1)

    def test_missing_known_subject_is_not_visible(self):
        self.task.delete()
        self.assertEqual(self.poll()['unreadCount'], 0)

    def test_malformed_known_subject_is_not_visible(self):
        self.note.metadata = {'subject_type': 'TASK', 'subject_id': 'broken'}
        self.note.save(update_fields=['metadata'])
        self.assertEqual(self.poll()['unreadCount'], 0)


class RangeNotificationCurrentScopeTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from apps.crm.tests.test_range_route_alerts import RangeRouteAlertTests
        RangeRouteAlertTests.setUpTestData.__func__(cls)

    def setUp(self):
        from apps.crm.tests.test_range_route_alerts import RangeRouteAlertTests
        from apps.crm.services import range_routing
        cache.clear()
        route = RangeRouteAlertTests.route(self)
        self.route = range_routing.decide_route(route.pk, self.manager,
            version=route.version, assigned_to_id=self.agent.pk)
        self.client = CRMAPIClient()
        self.client.force_authenticate(self.agent)
        self.note = Notification.objects.get(user=self.agent, metadata__event_kind='range_route_assigned')

    def ids(self):
        return {row['id'] for row in self.client.get('/common/api/notifications/').data['notifications']}

    def test_removed_membership_removes_cached_route_notification(self):
        self.assertIn(self.note.pk, self.ids())
        self.r1.members.remove(self.agent)
        self.assertNotIn(self.note.pk, self.ids())

    def test_inactive_route_is_hidden_even_when_subject_stays_readable(self):
        self.assertIn(self.note.pk, self.ids())
        type(self.route).objects.filter(pk=self.route.pk).update(criteria_active=False)
        self.assertNotIn(self.note.pk, self.ids())

    def test_route_subject_mismatch_is_hidden(self):
        self.assertIn(self.note.pk, self.ids())
        self.note.metadata['subject_id'] += 12345
        self.note.save(update_fields=['metadata'])
        self.assertNotIn(self.note.pk, self.ids())

    def test_range_manager_without_read_permission_cannot_keep_old_notification(self):
        from django.contrib.auth.models import Group, Permission
        self.client.force_authenticate(self.manager)
        self.assertIn(Notification.objects.get(user=self.manager, metadata__inquiry_responsibility_id=self.route.responsibility_id).pk, self.ids())
        Group.objects.get(name='RANGE_MANAGER').permissions.remove(Permission.objects.get(codename='inquiry.view'))
        self.assertFalse(self.ids())


    def test_property_file_route_uses_listing_read_and_current_assignment(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.properties.models import Property
        from apps.listings.models import PropertyFile
        from apps.crm.services import range_routing
        version = dynamic_version_fixture(self.buy, 'SALE')
        prop = Property.objects.create(title='ملک آزمایشی اعلان', consultant=self.actor,
            area=100, address='آزمایشی', district=self.a, review_status='APPROVED',
            status='AVAILABLE', property_type='APARTMENT')
        listing = PropertyFile.objects.create(property=prop, deal_type=self.buy,
            deal_type_version=version, title='عرضه آزمایشی اعلان', created_by=self.actor,
            status='DRAFT', sale_price=1000000, terms={'sale_price':1000000})
        range_routing.sync_listing_routes(listing.pk, self.actor)
        from django.contrib.auth.models import Group, Permission
        Group.objects.get(name='RANGE_MANAGER').permissions.add(
            *Permission.objects.filter(codename='property_file.assign'))
        route = listing.range_routes.get()
        chosen = range_routing.decide_route(route.pk, self.manager,
            version=route.version, assigned_to_id=self.agent.pk)
        listing.refresh_from_db()
        listing.status = 'ACTIVE'
        listing.save(update_fields=['status'])
        note = Notification.objects.get(user=self.agent, metadata__range_route_id=chosen.pk)
        self.assertEqual(note.metadata['subject_type'], 'PROPERTY_FILE')
        self.assertIn(note.pk, self.ids())
        changed = range_routing.decide_route(chosen.pk, self.manager,
            version=chosen.version, assigned_to_id=self.other_agent.pk)
        self.assertNotIn(note.pk, self.ids())
        replacement = Notification.objects.get(user=self.other_agent, metadata__range_route_id=changed.pk)
        self.client.force_authenticate(self.other_agent)
        self.assertIn(replacement.pk, self.ids())
        from apps.followups.models import FollowUp
        previous_counts = (Notification.objects.filter(metadata__range_route_id=changed.pk).count(),
                           Task.objects.count(), FollowUp.objects.filter(range_route=changed).count())
        repeated = range_routing.decide_route(changed.pk, self.manager,
            version=changed.version, assigned_to_id=self.other_agent.pk)
        self.assertEqual(repeated.task_id, changed.task_id)
        self.assertEqual(previous_counts, (Notification.objects.filter(metadata__range_route_id=changed.pk).count(),
                         Task.objects.count(), FollowUp.objects.filter(range_route=changed).count()))


class WorkflowReadBoundaryTests(TestCase):
    def test_every_known_subject_requires_read_permission_before_object_lookup(self):
        from apps.notifications.visibility import SUBJECT_READS, readable_subject_ids
        user = User.objects.create_user(username='آزمایشی-مدیر', role='ADMIN')
        with patch('apps.notifications.visibility.has_permission', return_value=False) as permission:
            with self.assertNumQueries(0):
                for kind, (code, _) in SUBJECT_READS.items():
                    self.assertEqual(readable_subject_ids(user, kind, {1}), set())
                    permission.assert_called_with(user, code)

    def test_followup_reassignment_and_permission_revocation_hide_old_delivery(self):
        from apps.followups.models import FollowUp
        from apps.notifications.views import visible_notifications
        user = User.objects.create_user(username='آزمایشی-پیگیری', role='AGENT')
        other = User.objects.create_user(username='آزمایشی-مسئول', role='AGENT')
        followup = FollowUp.objects.create(title='آزمایشی', consultant=user,
            created_by=other, scheduled_at=timezone.now(), contact_name='آزمایشی')
        note = Notification.objects.create(user=user, type='followup_created', title='آزمایشی',
            metadata={'subject_type':'FOLLOWUP', 'subject_id':followup.pk})
        with patch('apps.notifications.visibility.has_permission', return_value=True):
            self.assertTrue(visible_notifications(user).filter(pk=note.pk).exists())
            followup.consultant = other
            followup.save(update_fields=['consultant'])
            self.assertFalse(visible_notifications(user).filter(pk=note.pk).exists())
        with patch('apps.notifications.visibility.has_permission', return_value=False):
            self.assertFalse(visible_notifications(user).filter(pk=note.pk).exists())


class FinancialNotificationCurrentScopeTests(TestCase):
    def setUp(self):
        from django.contrib.auth.models import Group, Permission
        from apps.basics.models import DealType
        from apps.properties.models import Property
        from apps.listings.models import PropertyFile
        from apps.crm import models
        cache.clear()
        self.user = User.objects.create_user(username='آزمایشی-مدیر-داخلی-اعلان', role='ADMIN')
        self.user.groups.clear()
        self.user.groups.add(Group.objects.get(name='INTERNAL_MANAGER'))
        self.grants = Group.objects.create(name='آزمایشی مجوز مالی اعلان')
        self.grants.permissions.add(*Permission.objects.filter(codename__in=['contract.view', 'finance.view']))
        self.user.groups.add(self.grants)
        self.other = User.objects.create_user(username='آزمایشی-مالی-دیگر', role='AGENT')
        contact = models.Contact.objects.create(full_name='آزمایشی مشتری')
        inquiry = models.Inquiry.objects.create(contact=contact, assigned_to=self.other, created_by=self.other)
        prop = Property.objects.create(title='آزمایشی ملک مالی', consultant=self.other, area=100, address='آزمایشی')
        from apps.common.test_deal_schemas import dynamic_version_fixture
        deal_type = DealType.objects.create(name='آزمایشی مالی')
        version = dynamic_version_fixture(deal_type, 'SALE')
        listing = PropertyFile.objects.create(property=prop, deal_type=deal_type, deal_type_version=version, terms={'sale_price':1000}, title='آزمایشی عرضه', created_by=self.other, assigned_to=self.other, status='DRAFT')
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=listing)
        deal = models.Deal.objects.create(inquiry=inquiry, property_file=listing, introduction=intro, assigned_to=self.other)
        contract = models.Contract.objects.create(deal=deal)
        claim = models.Commission.objects.create(contract=contract, debtor_contact=contact)
        payment = models.Payment.objects.create(direction='IN', amount=10, paid_at=timezone.now())
        models.PaymentAllocation.objects.create(payment=payment, commission=claim, amount=10)
        self.notes = []
        for kind, obj in [('CONTRACT', contract), ('COMMISSION', claim), ('PAYMENT', payment)]:
            self.notes.append(Notification.objects.create(user=self.user, type='payment_recorded', title='آزمایشی مالی', metadata={'subject_type':kind, 'subject_id':obj.pk, 'contract_id':contract.pk}))
        self.client = CRMAPIClient()
        self.client.force_authenticate(self.user)

    def ids(self):
        return {row['id'] for row in self.client.get('/common/api/notifications/').data['notifications']}

    def test_internal_manager_with_explicit_read_grants_sees_canonical_financial_notes(self):
        self.assertEqual(self.ids(), {note.pk for note in self.notes})

    def test_internal_manager_without_read_grants_cannot_see_canonical_financial_notes(self):
        self.user.groups.remove(self.grants)
        self.assertEqual(self.ids(), set())

    def test_same_grants_do_not_bypass_outside_scope_for_unrelated_staff(self):
        self.user.groups.clear()
        self.user.groups.add(self.grants)
        self.assertEqual(self.ids(), set())

    def test_unknown_financial_schema_fails_closed_for_all_roles_even_with_grants(self):
        note = Notification.objects.create(user=self.user, type='payment_recorded', title='آزمایشی قدیمی', metadata={'subject_type':'LEGACY_FINANCE', 'contract_id':123})
        self.assertNotIn(note.pk, self.ids())
        self.user.groups.clear()
        self.user.groups.add(self.grants)
        self.assertNotIn(note.pk, self.ids())
