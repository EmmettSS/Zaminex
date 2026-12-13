"""Inbox reads remain bounded by the current canonical need/range scope."""
from django.contrib.auth.models import Group, Permission
from django.test import TestCase
from apps.accounts.models import User
from apps.crm.models import Inquiry, InquiryPreference, InquiryResponsibility, RangeRoute
from apps.notifications.models import Notification
from apps.notifications.visibility import current_scope_notifications


class ResponsibilityNotificationScopeTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from apps.crm.tests.test_range_route_alerts import RangeRouteAlertTests
        RangeRouteAlertTests.setUpTestData.__func__(cls)
        Group.objects.get(name='AGENT').permissions.add(*Permission.objects.filter(codename__in=['inquiry.view','inquiry.manage']))
        cls.inquiry = Inquiry.objects.create(contact=cls.contact, status='ACTIVE', lead_status='ACCEPTED')
        cls.preference = InquiryPreference.objects.create(inquiry=cls.inquiry, deal_type=cls.buy)
        cls.preference.districts.add(cls.a)
        cls.responsibility = InquiryResponsibility.objects.create(inquiry=cls.inquiry,
            preference=cls.preference, preference_id_snapshot=cls.preference.pk,
            sales_range=cls.r1, assigned_to=cls.agent, state='ASSIGNED')
        cls.route = RangeRoute.objects.create(inquiry=cls.inquiry, preference=cls.preference,
            responsibility=cls.responsibility, district=cls.a, deal_type=cls.buy,
            sales_range=cls.r1, assigned_to=cls.agent, state='ASSIGNED')

    def note(self, user=None, **metadata):
        return Notification.objects.create(user=user or self.agent, type='task_assigned', title='آزمایشی',
            metadata={'subject_type':'INQUIRY','subject_id':self.inquiry.pk,
                      'inquiry_responsibility_id':self.responsibility.pk,
                      'preference_id':self.preference.pk, **metadata})

    def visible(self, user, note):
        return current_scope_notifications(user, Notification.objects.filter(pk=note.pk)).exists()

    def test_assigned_member_and_current_manager_can_read_without_assignment_grant(self):
        self.assertTrue(self.visible(self.agent, self.note()))
        Group.objects.get(name='RANGE_MANAGER').permissions.remove(*Permission.objects.filter(codename='case.assign'))
        self.assertTrue(self.visible(self.manager, self.note(self.manager)))

    def test_reassignment_and_membership_removal_hide_former_assignee(self):
        note = self.note()
        self.assertTrue(self.visible(self.agent, note))
        InquiryResponsibility.objects.filter(pk=self.responsibility.pk).update(assigned_to=self.other_agent)
        RangeRoute.objects.filter(pk=self.route.pk).update(assigned_to=self.other_agent)
        self.assertFalse(self.visible(self.agent, note))

    def test_removed_membership_hides_notification(self):
        note = self.note()
        self.r1.members.remove(self.agent)
        self.assertFalse(self.visible(self.agent, note))

    def test_inactive_responsibility_or_coverage_is_hidden(self):
        note = self.note()
        InquiryResponsibility.objects.filter(pk=self.responsibility.pk).update(active=False)
        self.assertFalse(self.visible(self.agent, note))
        InquiryResponsibility.objects.filter(pk=self.responsibility.pk).update(active=True)
        RangeRoute.objects.filter(pk=self.route.pk).update(criteria_active=False)
        self.assertFalse(self.visible(self.agent, note))

    def test_wrong_need_subject_or_malformed_responsibility_cannot_leak(self):
        for metadata in ({'preference_id':self.preference.pk+123}, {'subject_id':self.inquiry.pk+123},
                         {'inquiry_responsibility_id':True}, {'inquiry_responsibility_id':'broken'},
                         {'subject_type':'LEGACY_IMPORT'}, {'subject_type':'PROPERTY_FILE'}):
            with self.subTest(metadata=metadata):
                self.assertFalse(self.visible(self.agent, self.note(**metadata)))

    def test_other_range_membership_and_removed_read_grant_cannot_leak(self):
        outsider = User.objects.create_user(username='آزمایشی-اعلان-رنج-دیگر', role='AGENT')
        self.r2.members.add(outsider)
        self.assertFalse(self.visible(outsider, self.note(outsider)))
        Group.objects.get(name='AGENT').permissions.remove(*Permission.objects.filter(codename='inquiry.view'))
        self.assertFalse(self.visible(self.agent, self.note()))

    def test_unassigned_responsibility_is_readable_to_its_manager(self):
        InquiryResponsibility.objects.filter(pk=self.responsibility.pk).update(assigned_to=None, state='AWAITING_AGENT')
        RangeRoute.objects.filter(pk=self.route.pk).update(assigned_to=None, state='AWAITING_AGENT')
        self.assertTrue(self.visible(self.manager, self.note(self.manager)))

    def test_removed_geographical_coverage_hides_manager_notice(self):
        self.r1.districts.remove(self.a)
        self.assertFalse(self.visible(self.manager, self.note(self.manager)))
