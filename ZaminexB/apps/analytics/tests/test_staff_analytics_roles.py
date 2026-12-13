from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.accounts.models import ConsultantProfile, User
from apps.analytics.views import AIInsightView, ConsultantDetailAnalyticsView


class StaffAnalyticsRolesTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.viewer = User.objects.create_user(username='staff-report-viewer', role='GENERAL_MANAGER')
        cls.profiles = {}
        for role in ('AGENT', 'RANGE_MANAGER', 'INTERNAL_MANAGER', 'FINANCE', 'GENERAL_MANAGER'):
            user = User.objects.create_user(username=f'staff-report-{role}', role=role)
            cls.profiles[role], _ = ConsultantProfile.objects.get_or_create(user=user, defaults={'full_name': 'آزمایشی'})

    def request_report(self, role, ai=False, viewer=None):
        factory = APIRequestFactory()
        request = factory.post('/') if ai else factory.get('/')
        force_authenticate(request, user=viewer or self.viewer)
        kwargs = {'pk': self.profiles[role].pk}
        if ai:
            kwargs['entity'] = 'consultant'
        with patch('apps.analytics.ai_service.get_cached_description', return_value={'summary': 'آزمایشی'}):
            view = AIInsightView if ai else ConsultantDetailAnalyticsView
            return view.as_view()(request, **kwargs)

    def test_all_four_staff_roles_have_reports(self):
        for role in ('AGENT', 'RANGE_MANAGER', 'INTERNAL_MANAGER', 'FINANCE'):
            for ai in (False, True):
                with self.subTest(role=role, ai=ai):
                    response = self.request_report(role, ai)
                    self.assertEqual(response.status_code, 200, response.data)

    def test_general_manager_has_regular_reports_but_no_ai(self):
        from django.contrib.auth.models import Group
        for mixed_role in (False, True):
            if mixed_role:
                self.profiles['GENERAL_MANAGER'].user.groups.add(Group.objects.get(name='AGENT'))
            with self.subTest(mixed_role=mixed_role):
                self.assertEqual(self.request_report('GENERAL_MANAGER').status_code, 200)
                self.assertEqual(self.request_report('GENERAL_MANAGER', ai=True).status_code, 404)
                self.assertEqual(self.request_report('GENERAL_MANAGER', viewer=self.profiles['AGENT'].user).status_code, 403)

    def test_other_staff_reports_still_require_access(self):
        viewer = self.profiles['AGENT'].user
        for role in ('INTERNAL_MANAGER', 'FINANCE'):
            for ai in (False, True):
                with self.subTest(role=role, ai=ai):
                    self.assertEqual(self.request_report(role, ai, viewer).status_code, 403)

    def test_ai_context_identifies_staff_role(self):
        from apps.analytics.views import _consultant_ai_data
        from apps.analytics.ai_service import build_consultant_prompt
        data = _consultant_ai_data(self.profiles['FINANCE'])
        self.assertEqual(data.get('role'), 'FINANCE')
        self.assertEqual(data.get('roleLabel'), 'مالی')
        prompt = build_consultant_prompt(data)
        self.assertIn('کارمند', prompt)
        self.assertIn('مالی', prompt)
        self.assertNotIn('هویت قطعی رکورد: مشاور', prompt)
