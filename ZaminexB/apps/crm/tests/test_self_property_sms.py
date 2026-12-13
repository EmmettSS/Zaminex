from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase
from apps.accounts.models import User
from apps.crm import models
from apps.crm.services import sms_notifications as sms


class SelfPropertySmsTests(SimpleTestCase):
    def queued(self, notify_expert=True):
        user = User(pk=7, username='test-expert')
        case = models.PropertyRegistrationRequest(pk=19, contact=models.Contact(pk=1), assigned_to=user, version=2, code='TEST-19')
        with patch.object(sms.StaffProfile.objects, 'filter') as profile, patch.object(sms, 'staff_display_name', return_value='کارشناس آزمایشی'), patch.object(sms, 'contact_mobile', return_value='09120000000'), patch.object(sms, '_queue') as queue:
            profile.return_value.first.return_value = SimpleNamespace(mobile='09121111111')
            sms.queue_assignment(case, notify_expert=notify_expert)
            return queue.call_args_list

    def test_self_registration_keeps_customer_expert_details(self):
        calls = self.queued(False)
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0].args[0], 'assignment')
        self.assertEqual(calls[0].args[4]['EXPERT'], 'کارشناس آزمایشی')
        self.assertEqual(calls[0].args[4]['PHONE'], '09121111111')

    def test_normal_assignment_still_notifies_both(self):
        self.assertEqual([call.args[0] for call in self.queued()], ['assignment', 'expert'])
