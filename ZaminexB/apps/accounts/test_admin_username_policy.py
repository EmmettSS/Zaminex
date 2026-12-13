from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate
from .models import ConsultantProfile
from .views import ConsultantProfileViewSet

class StaffUsernameTests(TestCase):
    def setUp(self):
        self.admin=get_user_model().objects.create_user(username='admin_username_test',role='ADMIN')
        self.staff=get_user_model().objects.create_user(username='staff_username_old',password='test-pass-123',role='AGENT')
        self.profile=ConsultantProfile.objects.create(user=self.staff,full_name='کارمند آزمایشی',branch='آزمایشی')

    def call(self, data, actor=None, profile_id=None, action='set_username'):
        method='patch' if action=='partial_update' else 'post'
        request=getattr(APIRequestFactory(),method)('/',data,format='json')
        force_authenticate(request,actor or self.admin)
        return ConsultantProfileViewSet.as_view({method:action})(request,pk=profile_id or self.profile.pk)

    def test_changes_only_username_and_records_history(self):
        old_password=self.staff.password
        response=self.call({'username':'staff_username_new'})
        self.assertEqual(response.status_code,200,response.data)
        self.staff.refresh_from_db();self.profile.refresh_from_db()
        self.assertEqual(self.staff.username,'staff_username_new')
        self.assertEqual(self.staff.password,old_password)
        self.assertEqual(self.profile.full_name,'کارمند آزمایشی')
        from apps.activity.models import ActivityLog
        self.assertTrue(ActivityLog.objects.filter(metadata__event='profile_updated',metadata__changes__contains=[{'field':'username','label':'نام کاربری','old':'staff_username_old','new':'staff_username_new'}]).exists())

    def test_duplicate_invalid_empty_and_extra_fields_rejected(self):
        for data in [{'username':self.admin.username},{'username':''},{'username':'bad space'},{'username':'x'*151},{'username':'fresh_name','role':'ADMIN'}]:
            with self.subTest(data=data):self.assertEqual(self.call(data).status_code,400)
        self.staff.refresh_from_db();self.assertEqual(self.staff.username,'staff_username_old')

    def test_other_manager_rejected_even_with_permission(self):
        actor=get_user_model().objects.create_user(username='other_username_manager',role='GENERAL_MANAGER')
        actor.user_permissions.add(Permission.objects.get(codename='staff.username'))
        self.assertEqual(self.call({'username':'fresh_name'},actor).status_code,403)

    def test_revocation_rejects_admin(self):
        with patch('apps.accounts.views.has_permission',return_value=False):
            self.assertEqual(self.call({'username':'fresh_name'}).status_code,403)

    def test_unknown_target_is_404(self):
        self.assertEqual(self.call({'username':'fresh_name'},profile_id=999999).status_code,404)

    def test_regular_edit_cannot_bypass_permission(self):
        with patch('apps.accounts.views.has_permission',return_value=False):
            self.assertEqual(self.call({'username':'fresh_name'},action='partial_update').status_code,403)
