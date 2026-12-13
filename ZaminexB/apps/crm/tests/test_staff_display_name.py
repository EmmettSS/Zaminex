from django.test import SimpleTestCase
from apps.accounts.models import User, ConsultantProfile
from apps.crm.serializers import PropertyCaseSerializer
from apps.crm import models


class StaffDisplayNameTests(SimpleTestCase):
    def person(self, **kwargs):
        user = User(pk=23, username='staff4', **kwargs)
        user._state.fields_cache['consultant_profile'] = None
        return user

    def test_property_case_uses_profile_name_in_both_fields(self):
        user = self.person()
        user._state.fields_cache['consultant_profile'] = ConsultantProfile(user=user, full_name='کیمیا یزدانی')
        case = models.PropertyRegistrationRequest(assigned_to=user, case_owner=user)
        serializer = PropertyCaseSerializer()
        for field in ('assigned_to_name', 'case_owner_name', 'assigned_to_display'):
            with self.subTest(field=field):
                self.assertEqual(serializer.fields[field].to_representation(serializer.fields[field].get_attribute(case)), 'کیمیا یزدانی')

    def test_account_name_without_profile(self):
        from apps.crm.staff_names import staff_display_name
        self.assertEqual(staff_display_name(self.person(first_name='کیمیا', last_name='یزدانی')), 'کیمیا یزدانی')

    def test_missing_name_never_exposes_username(self):
        from apps.crm.staff_names import staff_display_name
        self.assertEqual(staff_display_name(self.person()), 'نام و نام خانوادگی ثبت نشده')
        self.assertIsNone(staff_display_name(None))

    def test_inquiry_stage_responsible_uses_profile_name(self):
        from unittest.mock import Mock, patch
        from apps.crm.services.inquiry_workflow import inquiry_stage_responsible
        user = self.person()
        user._state.fields_cache['consultant_profile'] = ConsultantProfile(user=user, full_name='کیمیا یزدانی')
        inquiry = Mock()
        inquiry.range_routes.exists.return_value = True
        with patch('apps.crm.services.range_routing.assigned_inquiry_routes') as routes:
            routes.return_value.select_related.return_value = [Mock(assigned_to=user)]
            self.assertEqual(inquiry_stage_responsible(inquiry, stage='needs'), 'کیمیا یزدانی')
