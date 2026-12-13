from datetime import timedelta

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import User
from apps.crm.models import WorkflowSettings
from apps.crm.services.followup_workflow import create_follow_up, complete_follow_up
from apps.notifications.models import Notification
from apps.notifications.services import notify_users, notification_poll_cache_key


class ActorDeliveryTests(TestCase):
    def setUp(self):
        cache.clear()
        self.actor = User.objects.create_user(username='actor-delivery', role='ADMIN')
        self.recipient = User.objects.create_user(username='actor-recipient', role='AGENT')

    def test_trusted_actor_preserves_self_inbox_deduplication_and_cache_invalidation(self):
        key = notification_poll_cache_key(self.actor.pk)
        cache.set(key, {'unreadCount': 0})
        metadata = {'actor_id': self.recipient.pk, 'subject_id': 123}
        for _ in range(2):
            notify_users([self.actor, self.actor, self.recipient], notification_type='task_assigned',
                         title='آزمایشی', message='', metadata=metadata,
                         event_key_prefix='actor-once', actor=self.actor)
        self.assertEqual(Notification.objects.count(), 2)
        self.assertEqual(set(Notification.objects.values_list('user_id', flat=True)),
                         {self.actor.pk, self.recipient.pk})
        self.assertTrue(all(n.metadata['actor_id'] == self.actor.pk for n in Notification.objects.all()))
        self.assertEqual(metadata['actor_id'], self.recipient.pk)
        self.assertIsNone(cache.get(key))

    def test_metadata_cannot_claim_an_actor_without_trusted_argument(self):
        notify_users([self.recipient], notification_type='task_assigned', title='آزمایشی',
                     message='', metadata={'actor_id': self.actor.pk, 'subject_id': 123})
        self.assertEqual(Notification.objects.get().metadata, {'subject_id': 123})

    def test_actor_does_not_bypass_disabled_delivery_policy(self):
        settings = WorkflowSettings.load()
        settings.notification_preferences = {'task_assigned': False}
        settings.save()
        notify_users([self.recipient], notification_type='task_assigned',
                     title='آزمایشی', message='', actor=self.actor)
        self.assertFalse(Notification.objects.exists())

    def test_self_followup_and_next_action_keep_inbox_with_actual_actor_identity(self):
        followup, _ = create_follow_up(self.actor, {
            'title': 'آزمایشی', 'scheduled_at': timezone.now() + timedelta(days=1),
        })
        first = Notification.objects.get()
        self.assertEqual(first.user_id, self.actor.pk)
        self.assertEqual(first.metadata['actor_id'], self.actor.pk)
        self.assertEqual(first.metadata['subject_id'], followup.pk)
        _, changed, next_followup = complete_follow_up(followup.pk, self.actor, {
            'outcome': 'آزمایشی', 'next_action': 'آزمایشی بعدی',
            'next_action_at': timezone.now() + timedelta(days=2),
        })
        self.assertTrue(changed)
        note = Notification.objects.exclude(pk=first.pk).get()
        self.assertEqual(note.user_id, self.actor.pk)
        self.assertEqual(note.metadata['actor_id'], self.actor.pk)
        self.assertEqual(note.metadata['subject_id'], next_followup.pk)
        self.assertEqual(note.metadata['event_kind'], 'followup_next_action')

    def test_property_decisions_keep_self_inbox_with_server_actor_identity(self):
        from apps.properties.models import Property
        from apps.properties.views import _notify_property_decision
        property_obj = Property.objects.create(
            title='آزمایشی تصمیم ملک', internal_code='ACTOR_TEST_1', consultant=self.actor,
            property_type='APARTMENT', deal_type='SALE', area=90, address='آزمایشی',
            rejection_reason='آزمایشی اصلاح',
        )
        for approved, kind in ((True, 'property_approved'), (False, 'property_rejected')):
            with self.subTest(approved=approved):
                _notify_property_decision(property_obj, approved=approved, actor=self.actor)
                note = Notification.objects.get(type=kind)
                self.assertEqual(note.user_id, self.actor.pk)
                self.assertEqual(note.metadata['actor_id'], self.actor.pk)
                self.assertEqual(note.metadata['propertyId'], property_obj.pk)
