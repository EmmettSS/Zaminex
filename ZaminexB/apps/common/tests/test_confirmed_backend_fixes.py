from datetime import timedelta
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework.test import APIRequestFactory, force_authenticate
from apps.accounts.models import User, CRMEntrySettings
from apps.accounts.crm_entry import SESSION_KEY
from apps.basics.models import PropertyType
from apps.properties.models import Property
from apps.tasks.models import Task


@override_settings(CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache', 'LOCATION': 'backend-fix-regressions'}})
class BackendFixRegressions(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username='fix-admin', password='test-password', role='ADMIN')
        self.client = APIClient()
        self.assertEqual(self.client.get('/' + CRMEntrySettings.get_solo().path + '/').status_code, 302)
        self.client.force_authenticate(self.admin)

    def test_task_permission_queries_do_not_grow_with_rows(self):
        def add(start, end):
            Task.objects.bulk_create([
                Task(title=f'آزمایشی {i}', assigned_to=self.admin, created_by=self.admin,
                     task_type='ADMINISTRATIVE', due_date=(timezone.now() + timedelta(days=2)).date(), due_at=timezone.now() + timedelta(days=2))
                for i in range(start, end)
            ])
        def fetch():
            with CaptureQueriesContext(connection) as ctx:
                response = self.client.get('/tasks/api/tasks/?page_size=200')
            self.assertEqual(response.status_code, 200)
            self.assertTrue(all(row['canReschedule'] for row in response.data['results']))
            return len(ctx)
        add(0, 5)
        fetch()
        small = fetch()
        add(5, 30)
        self.assertLessEqual(fetch(), small + 1)

    def test_agent_followup_permission_queries_do_not_grow_with_rows(self):
        from apps.followups.models import FollowUp
        agent = User.objects.create_user(username='followup-fix-agent', role='AGENT')
        self.client.force_authenticate(agent)
        def add(start, end):
            tasks = Task.objects.bulk_create([
                Task(title=f'پیگیری آزمایشی {i}', assigned_to=agent, created_by=agent,
                     task_type='FOLLOW_UP', due_date=timezone.localdate())
                for i in range(start, end)
            ])
            FollowUp.objects.bulk_create([
                FollowUp(title=task.title, consultant=agent, created_by=agent, linked_task=task)
                for task in tasks
            ])
        def fetch():
            with CaptureQueriesContext(connection) as ctx:
                response = self.client.get('/tasks/api/tasks/?page_size=200')
            self.assertEqual(response.status_code, 200)
            self.assertTrue(all(row['followupCanReschedule'] for row in response.data['results']))
            self.assertFalse(any(row['canReschedule'] for row in response.data['results']))
            return len(ctx)
        add(0, 5)
        fetch()
        small = fetch()
        add(5, 30)
        self.assertLessEqual(fetch(), small + 1)

    def test_property_list_videos_are_loaded_in_bulk(self):
        def add(start, end):
            Property.objects.bulk_create([
                Property(title=f'ملک آزمایشی {i}', internal_code=f'FIX-{i}', consultant=self.admin, area=80, address='نشانی آزمایشی')
                for i in range(start, end)
            ])
        def fetch():
            with CaptureQueriesContext(connection) as ctx:
                response = self.client.get('/properties/api/properties/?page_size=100')
            self.assertEqual(response.status_code, 200)
            self.assertTrue(all(row['videos'] == [] for row in response.data['results']))
            return len(ctx)
        add(0, 5)
        fetch()
        small = fetch()
        add(5, 30)
        self.assertLessEqual(fetch(), small + 1)

    def test_catalog_refreshes_immediately_after_property_type_edit(self):
        from django.core.cache import cache
        from apps.basics.models import PropertyUsage
        cache.clear()
        self.addCleanup(cache.clear)
        usage = PropertyUsage.objects.create(name='fix-usage', display_name='کاربری آزمایشی')
        kind = PropertyType.objects.create(name='fix-kind', display_name='نوع قبل', property_usage=usage)
        first = self.client.get('/basics/api/catalog/')
        self.assertEqual(first.status_code, 200)
        kind.display_name = 'نوع بعد'
        kind.save()
        second = self.client.get('/basics/api/catalog/')
        self.assertEqual(second.status_code, 200)
        row = next(item for item in second.data['propertyTypes'] if item['id'] == kind.pk)
        self.assertEqual(row['displayName'], 'نوع بعد')

    def test_archiving_preserves_only_existing_entry_grant_for_message(self):
        from django.test import Client
        from apps.accounts.models import StaffProfile
        from apps.accounts.forms import INACTIVE_ACCOUNT_MESSAGE
        agent = User.objects.create_user(username='archive-fix-agent', password='test-password', role='AGENT')
        profile, _ = StaffProfile.objects.get_or_create(user=agent)
        web = Client()
        web.get('/' + CRMEntrySettings.get_solo().path + '/')
        self.assertTrue(web.login(username=agent.username, password='test-password'))
        grant = dict(web.session[SESSION_KEY])
        profile.is_active = False
        profile.save()
        response = web.get('/', follow=True)
        self.assertEqual(response.status_code, 200)
        self.assertIn(INACTIVE_ACCOUNT_MESSAGE, response.context['login_errors']['__all__'])
        self.assertNotIn('_auth_user_id', web.session)
        self.assertEqual(web.session[SESSION_KEY], grant)
        self.assertEqual(Client().get('/accounts/login/').status_code, 404)

    def test_forced_archive_does_not_renew_expired_entry(self):
        from django.test import Client
        from apps.accounts.models import StaffProfile
        agent = User.objects.create_user(username='expired-fix-agent', password='test-password', role='AGENT')
        profile, _ = StaffProfile.objects.get_or_create(user=agent)
        web = Client()
        web.get('/' + CRMEntrySettings.get_solo().path + '/')
        self.assertTrue(web.login(username=agent.username, password='test-password'))
        session = web.session
        session[SESSION_KEY] = {**session[SESSION_KEY], 'until': 1}
        session.save()
        profile.is_active = False
        profile.save()
        self.assertEqual(web.get('/').status_code, 404)
        self.assertEqual(web.session[SESSION_KEY]['until'], 1)

    def test_task_permission_results_stay_scoped_to_actor(self):
        from apps.tasks.access import can_reschedule_task
        agent = User.objects.create_user(username='permission-fix-agent', role='AGENT')
        other = User.objects.create_user(username='permission-fix-other', role='AGENT')
        task = Task.objects.create(title='آزمایشی', assigned_to=agent, created_by=agent,
                                   task_type='ADMINISTRATIVE', due_date=timezone.localdate())
        for actor in (agent, other, self.admin):
            self.client.force_authenticate(actor)
            response = self.client.get('/tasks/api/tasks/')
            self.assertEqual(response.status_code, 200)
            rows = response.data['results']
            if actor == other:
                self.assertEqual(rows, [])
            else:
                self.assertEqual(rows[0]['canReschedule'], can_reschedule_task(actor, task))
        self.assertTrue(can_reschedule_task(agent, task))
        self.assertFalse(can_reschedule_task(other, task))

    def test_property_list_keeps_video_data_and_private_scope(self):
        from apps.properties.models import PropertyVideo
        agent = User.objects.create_user(username='video-fix-agent', role='AGENT')
        other = User.objects.create_user(username='video-fix-other', role='AGENT')
        prop = Property.objects.create(title='ملک آزمایشی', consultant=agent, area=80, address='نشانی آزمایشی')
        video = PropertyVideo.objects.create(property=prop, file='test-only.mp4')
        self.client.force_authenticate(agent)
        response = self.client.get('/properties/api/properties/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['results'][0]['videos'][0]['id'], video.pk)
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get('/properties/api/properties/').data['results'], [])

    def test_legacy_district_crud_uses_real_model(self):
        from apps.common.views import DistrictManageView
        factory = APIRequestFactory()
        def call(method, data=None, pk=None):
            request = getattr(factory, method)('/common/api/districts/manage/', data or {}, format='json')
            force_authenticate(request, self.admin)
            return DistrictManageView.as_view()(request, **({'pk': pk} if pk else {}))
        made = call('post', {'name': 'محله آزمایشی'})
        self.assertEqual(made.status_code, 201)
        self.assertTrue(made.data['needs_location_review'])
        self.assertEqual(call('get').data[0]['id'], made.data['id'])
        self.assertEqual(call('patch', {'name': 'محله اصلاح‌شده'}, made.data['id']).status_code, 200)
        self.assertEqual(call('delete', pk=made.data['id']).status_code, 204)


