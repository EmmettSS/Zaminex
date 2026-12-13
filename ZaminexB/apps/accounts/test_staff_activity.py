from datetime import timedelta
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.contrib.auth.signals import user_logged_in, user_logged_out
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIRequestFactory, force_authenticate
from apps.activity.models import ActivityLog
from .models import ConsultantProfile
from .views import ConsultantProfileViewSet


class StaffActivityTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.manager = User.objects.create_user(username='history-manager')
        self.group = Group.objects.get(name='GENERAL_MANAGER')
        self.manager.groups.set([self.group])
        self.group.permissions.set(Permission.objects.filter(codename__in=['staff.manage', 'activity.view']))
        self.employee = User.objects.create_user(username='history-employee')
        self.employee.groups.set([Group.objects.get(name='AGENT')])
        self.profile = ConsultantProfile.objects.create(user=self.employee, full_name='کارمند آزمایشی', branch='')
        ActivityLog.objects.all().delete()

    def get_history(self, params=None):
        req = APIRequestFactory().get('/', params or {})
        force_authenticate(req, self.manager)
        return ConsultantProfileViewSet.as_view({'get': 'activity'})(req, pk=str(self.profile.pk))

    def test_all_dates_actor_and_changes_about_employee_are_included_once(self):
        old = ActivityLog.objects.create(user=self.employee, action='create', target_type='property', description='ثبت ملک آزمایشی')
        ActivityLog.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=400))
        change = ActivityLog.objects.create(user=self.manager, action='update', target_type='consultant', target_id=self.profile.pk,
            description='تغییر پروفایل', metadata={'event': 'profile_updated', 'changes': [{'field':'first_name','label':'نام','old':'قبل','new':'بعد'}, {'field':'password','label':'رمز','old':'secret','new':'secret'}], 'token':'secret'})
        ActivityLog.objects.create(user=self.manager, action='create', target_type='property', description='نامرتبط')
        response = self.get_history()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], 2)
        self.assertEqual([item['id'] for item in response.data['results']], [change.pk, old.pk])
        self.assertEqual(response.data['results'][0]['changes'], [{'label':'نام','old':'قبل','new':'بعد'}])
        self.assertNotIn('secret', str(response.data))
        self.assertNotIn('metadata', response.data['results'][0])

    def test_each_permission_and_revocation_are_checked(self):
        for missing in ['staff.manage', 'activity.view']:
            self.group.permissions.set(Permission.objects.filter(codename__in={'staff.manage','activity.view'} - {missing}))
            self.assertEqual(self.get_history().status_code, 403)
        self.group.permissions.set(Permission.objects.filter(codename__in=['staff.manage','activity.view']))
        self.assertEqual(self.get_history().status_code, 200)
        self.group.permissions.clear()
        self.assertEqual(self.get_history().status_code, 403)

    def test_scope_cannot_be_expanded_by_query_parameters(self):
        self.manager.groups.set([Group.objects.get(name='AGENT')])
        Group.objects.get(name='AGENT').permissions.set(Permission.objects.filter(codename__in=['staff.manage','activity.view']))
        self.assertEqual(self.get_history({'user_id':self.employee.pk}).status_code, 404)

    def test_filter_and_pagination_do_not_omit_older_records(self):
        for n in range(4):
            ActivityLog.objects.create(user=self.employee, action='create', target_type='property', description=str(n))
        response = self.get_history({'page_size':2, 'page':2})
        self.assertEqual(response.data['count'], 4)
        self.assertEqual(len(response.data['results']), 2)

    def test_auth_events_are_recorded_without_request_secrets(self):
        req = APIRequestFactory().post('/', {'password':'never-store'})
        user_logged_in.send(sender=type(self.employee), request=req, user=self.employee)
        user_logged_out.send(sender=type(self.employee), request=req, user=self.employee)
        user_logged_out.send(sender=type(self.employee), request=req, user=None)
        events = list(ActivityLog.objects.filter(user=self.employee).values_list('metadata__event', flat=True))
        self.assertCountEqual(events, ['login', 'logout'])
        response = self.get_history()
        self.assertEqual({x['actionLabel'] for x in response.data['results']}, {'ورود به سیستم','خروج از سیستم'})
        self.assertNotIn('never-store', str(response.data))

    def test_password_change_records_only_event_and_actor(self):
        self.employee.set_password('not-for-history')
        self.employee.save(update_fields=['password'])
        log = ActivityLog.objects.get(metadata__event='password_changed')
        self.assertEqual(log.user_id, self.employee.pk)
        self.assertNotIn('not-for-history', str(log.metadata))
        self.assertNotIn('password', str(log.metadata.get('changes', [])))
        self.assertEqual(self.get_history().data['results'][0]['actionLabel'], 'تغییر رمز عبور')

    def test_profile_history_covers_hiring_date_image_and_status(self):
        from .profile_history import snapshot, record_changes
        from types import SimpleNamespace
        before = snapshot(self.profile)
        self.profile.hired_at = self.profile.hired_at - timedelta(days=1)
        self.profile.profile_image = 'consultants/profile/example.jpg'
        self.profile.is_active = False
        record_changes(self.profile, before, SimpleNamespace(user=self.manager))
        log = ActivityLog.objects.get(metadata__event='profile_updated')
        self.assertEqual({c['field'] for c in log.metadata['changes']}, {'hired_at', 'profile_image', 'is_active'})

    def test_date_validation_and_event_filter(self):
        self.assertEqual(self.get_history({'from':'invalid'}).status_code, 400)
        self.assertEqual(self.get_history({'from':'2026-12-02', 'to':'2026-12-01'}).status_code, 400)
        user_logged_in.send(sender=type(self.employee), request=None, user=self.employee)
        ActivityLog.objects.create(user=self.employee, action='create', target_type='property', description='ثبت')
        data = self.get_history({'action':'login'}).data
        self.assertEqual(data['count'], 1)
        self.assertEqual(data['results'][0]['actionLabel'], 'ورود به سیستم')

    def test_real_session_login_logout_signals_and_no_false_logout_on_save(self):
        from django.test import Client
        client = Client()
        client.force_login(self.employee)
        self.employee.save(update_fields=['last_login'])
        client.logout()
        events = list(ActivityLog.objects.filter(user=self.employee).values_list('metadata__event', flat=True))
        self.assertCountEqual(events, ['login', 'logout'])

    def test_selecting_and_reopening_history_never_creates_activity(self):
        before = ActivityLog.objects.count()
        for _ in range(3):
            self.assertEqual(self.get_history().status_code, 200)
        self.assertEqual(ActivityLog.objects.count(), before)

    def test_saving_unchanged_profile_does_not_fabricate_update_history(self):
        before = ActivityLog.objects.count()
        for _ in range(3):
            self.profile.save()
        self.assertEqual(ActivityLog.objects.count(), before)
        self.profile.branch = 'شعبه آزمایشی تازه'
        self.profile.save()
        self.assertEqual(ActivityLog.objects.count(), before + 1)

    def test_noop_partial_save_ignores_unsaved_fields_but_records_real_status_change(self):
        self.profile.branch = 'هنوز ذخیره نشده'
        self.profile.save(update_fields=['notes'])
        self.assertEqual(ActivityLog.objects.count(), 0)
        self.profile.refresh_from_db()
        self.profile.is_active = False
        self.profile.save(update_fields=['is_active'])
        self.assertEqual(ActivityLog.objects.count(), 1)
        self.assertEqual(ActivityLog.objects.first().action, 'archive')
