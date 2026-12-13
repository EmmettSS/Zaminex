"""Real ORM queue and grouped alert contracts; provider calls always mocked."""
from unittest.mock import patch
from django.contrib.auth.models import Group, Permission
from django.test import TestCase
from apps.accounts.models import SmsProviderSettings, StaffProfile
from apps.crm.models import Inquiry, InquiryPreference, SmsNotification
from apps.crm.services import range_routing, sms_notifications as sms
from apps.crm.services.range_notifications import notify_unresolved_needs
from apps.notifications.models import Notification


class ResponsibilityNotificationIntegrationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from apps.crm.tests.test_inquiry_responsibilities import InquiryResponsibilityTests
        InquiryResponsibilityTests.setUpTestData.__func__(cls)
        StaffProfile.objects.update_or_create(user=cls.agent, defaults={'full_name':'کارشناس آزمایشی','mobile':'09121112222'})
        StaffProfile.objects.update_or_create(user=cls.other, defaults={'full_name':'دیگر آزمایشی','mobile':'09121113333'})
        config = SmsProviderSettings.get_solo()
        config.notification_enabled = True
        config.save()

    def make(self, *, pending=False):
        inquiry = Inquiry.objects.create(contact=self.contact, created_by=self.actor,
            lead_status='PENDING' if pending else 'ACCEPTED', acceptance_status='PENDING' if pending else 'ACCEPTED')
        preference = InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.buy)
        preference.districts.set(self.districts[:2])
        range_routing.sync_inquiry_routes(inquiry.pk, self.actor)
        return inquiry, preference

    def decide(self, inquiry, user=None):
        route = inquiry.range_routes.filter(criteria_active=True).first()
        return range_routing.decide_route(route.pk,self.manager,version=route.version,
            responsibility_version=route.responsibility.version,assigned_to_id=(user or self.agent).pk)

    def test_pending_proposed_same_agent_acceptance_queues_once(self):
        with patch('apps.notifications.policy.enabled',return_value=True):
            inquiry, _ = self.make(pending=True)
            responsibility = inquiry.responsibilities.get(active=True)
            # Migration/intake may retain a proposed agent before reception.
            responsibility.assigned_to = self.agent
            responsibility.state = 'ASSIGNED'
            responsibility.accepted = False
            responsibility.save()
            responsibility.routes.update(assigned_to=self.agent,state='ASSIGNED')
            SmsNotification.objects.all().delete()
            self.decide(inquiry)
            inquiry.refresh_from_db(); responsibility.refresh_from_db()
            self.assertEqual(inquiry.lead_status,'ACCEPTED')
            self.assertTrue(responsibility.accepted)
            queued = SmsNotification.objects.filter(kind='expert',subject_type='inquiry',subject_id=inquiry.pk)
            self.assertEqual(queued.count(),1)
            self.assertEqual(sms.payload(queued.get())['RESPONSIBILITY_ID'],responsibility.pk)
            version = responsibility.version
            self.decide(inquiry)
            responsibility.refresh_from_db()
            self.assertEqual(responsibility.version,version)
            self.assertEqual(queued.count(),1)

    def test_real_orm_stale_queue_never_calls_provider(self):
        for reason in ('reassignment','coverage','permission'):
            with self.subTest(reason=reason), patch('apps.notifications.policy.enabled',return_value=True), \
                 patch.object(sms,'send_notification',return_value='smsir') as send:
                inquiry, preference = self.make()
                SmsNotification.objects.all().delete()
                self.decide(inquiry)
                original = SmsNotification.objects.get(kind='expert',subject_id=inquiry.pk)
                if reason == 'reassignment':
                    self.decide(inquiry,self.other)
                    SmsNotification.objects.exclude(pk=original.pk).delete()
                elif reason == 'coverage':
                    preference.districts.clear()
                else:
                    Group.objects.get(name='AGENT').permissions.remove(*Permission.objects.filter(codename='inquiry.manage'))
                self.assertEqual(sms.process_pending(),1)
                original.refresh_from_db()
                self.assertEqual((original.status,original.error_code),('skipped','stale_event'))
                send.assert_not_called()
                if reason == 'permission':
                    Group.objects.get(name='AGENT').permissions.add(*Permission.objects.filter(codename='inquiry.manage'))

    def test_hundred_unmatched_districts_publish_one_need_alert_and_retry_deduplicates(self):
        self.r1.districts.clear(); self.r2.districts.clear()
        inquiry = Inquiry.objects.create(contact=self.contact,created_by=self.actor)
        preference = InquiryPreference.objects.create(inquiry=inquiry,deal_type=self.buy)
        preference.districts.set(self.districts)
        with patch('apps.notifications.policy.enabled',return_value=True):
            range_routing.sync_inquiry_routes(inquiry.pk,self.actor)
            Notification.objects.all().delete()
            notify_unresolved_needs(inquiry,self.actor)
            notify_unresolved_needs(inquiry,self.actor)
        notes = Notification.objects.filter(user=self.actor,metadata__preference_id=preference.pk,
            metadata__event_kind='range_route_no_match')
        self.assertEqual(notes.count(),1)
        self.assertTrue(notes.get().metadata['unresolved_need'])
        self.assertEqual(Notification.objects.filter(user=self.agent).count(),0)

    def test_overlap_alert_requires_effective_grants_and_matching_manager_scope(self):
        self.r2.districts.add(*self.districts[:2])
        inquiry, preference = self.make()
        with patch('apps.notifications.policy.enabled',return_value=True):
            Notification.objects.all().delete()
            notify_unresolved_needs(inquiry,self.actor)
            # Candidate membership alone does not grant parent inquiry access.
            self.assertFalse(Notification.objects.filter(user=self.manager).exists())
            self.assertFalse(Notification.objects.filter(user=self.agent).exists())
            # A second valid need/range responsibility grants current parent read.
            from apps.crm.models import InquiryResponsibility, RangeRoute
            other_need = InquiryPreference.objects.create(inquiry=inquiry,deal_type=self.rent)
            other_need.districts.add(self.districts[0])
            responsibility = InquiryResponsibility.objects.create(inquiry=inquiry,preference=other_need,
                preference_id_snapshot=other_need.pk,sales_range=self.r1,state='AWAITING_AGENT')
            RangeRoute.objects.create(inquiry=inquiry,preference=other_need,responsibility=responsibility,
                deal_type=self.rent,district=self.districts[0],sales_range=self.r1,state='AWAITING_AGENT')
            notify_unresolved_needs(inquiry,self.actor)
            self.assertEqual(Notification.objects.filter(user=self.manager,metadata__preference_id=preference.pk).count(),1)
            Notification.objects.all().delete()
            Group.objects.get(name='RANGE_MANAGER').permissions.remove(*Permission.objects.filter(codename='case.assign'))
            notify_unresolved_needs(inquiry,self.actor)
            self.assertFalse(Notification.objects.filter(user=self.manager).exists())
            self.assertEqual(Notification.objects.filter(user=self.actor).count(),1)
