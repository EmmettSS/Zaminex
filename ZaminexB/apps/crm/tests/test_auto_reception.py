from datetime import timedelta
from unittest.mock import patch

from django.contrib import admin
from django.contrib.auth.models import Group, Permission
from django.core.exceptions import PermissionDenied, ValidationError
from django.core.cache import cache
from django.test import TestCase, TransactionTestCase, RequestFactory, override_settings
from django.utils import timezone

from apps.accounts.models import User, SalesRange, ScopeMembership
from apps.common.testing import CRMAPIClient
from apps.crm import models, services
from apps.crm.workflow_policy import cached_settings, CACHE_KEY
from apps.crm.services.inquiry_workflow import create_inquiry, inquiry_stage
from apps.crm.services.supply_workflow import create_property_case, property_case_stage
from apps.notifications.models import Notification
from apps.tasks.models import Task


class AutoReceptionFixture:

    def setUp(self):
        cache.clear()
        self.client = CRMAPIClient()
        self.users = []
        for role in ('SYSTEM_MANAGER', 'RANGE_MANAGER', 'AGENT'):
            user = User.objects.create_user(username='auto-test-' + role)
            from apps.accounts.permission_catalog import DEFAULT_ROLE_PERMISSIONS
            group = Group.objects.get_or_create(name=role)[0]
            group.permissions.add(*Permission.objects.filter(codename__in=DEFAULT_ROLE_PERMISSIONS.get(role, ())))
            user.groups.add(group)
            self.users.append(user)
        self.gm, self.manager, self.agent = self.users
        self.scope = SalesRange.objects.create(name='رنج آزمایشی پذیرش')
        for user, role in ((self.manager, 'MANAGER'), (self.agent, 'MEMBER')):
            ScopeMembership.objects.create(sales_range=self.scope, user=user, membership_role=role, started_at=timezone.now())
        self.contact = models.Contact.objects.create(full_name='شخص آزمایشی پذیرش', created_by=self.agent)
        self.settings = models.WorkflowSettings.load()
        self.send = patch('apps.crm.services.sms_notifications.send_notification', side_effect=AssertionError('Real SMS forbidden')).start()
        self.addCleanup(patch.stopall)

    def policy(self, prop=True, inquiry=True):
        self.settings.auto_accept_property_leads = prop
        self.settings.auto_accept_inquiries = inquiry
        self.settings.save()

    def create(self, kind, user=None, **extra):
        data = {'contact': self.contact.pk, 'sales_range': self.scope.pk, **extra}
        return (create_property_case if kind == 'property' else create_inquiry)(user or self.agent, data)

    def task_filter(self, obj):
        return {'property_case': obj} if isinstance(obj, models.PropertyRegistrationRequest) else {'inquiry': obj}


@override_settings(CACHES={"default": {"BACKEND":"django.core.cache.backends.locmem.LocMemCache", "LOCATION":"auto-reception-tests"}})
class AutoReceptionTests(AutoReceptionFixture, TestCase):
    def test_general_manager_self_assignment_without_range_for_both_case_types(self):
        for enabled in (False, True):
            self.policy(enabled, enabled)
            for kind in ('property', 'inquiry'):
                with self.subTest(automatic=enabled, kind=kind):
                    obj = self.create(kind, self.gm, sales_range=None, assigned_to=self.gm.pk,
                                      due_at=timezone.now()+timedelta(days=1))
                    self.assertIsNone(obj.sales_range_id)
                    self.assertEqual(obj.assigned_to_id, self.gm.pk)
                    self.assertEqual(obj.lead_status, 'ACCEPTED')
                    self.assertEqual(obj.acceptance_status, 'ACCEPTED')

    def test_rangeless_automatic_inquiry_still_validates_deadline_and_assignee(self):
        self.policy()
        for extra in ({'assigned_to': self.gm.pk},
                      {'assigned_to': self.gm.pk, 'due_at': timezone.now()-timedelta(days=1)},
                      {'assigned_to': self.contact.pk+1000000, 'due_at': timezone.now()+timedelta(days=1)}):
            with self.subTest(extra=extra):
                before = models.Inquiry.objects.count()
                with self.assertRaises(ValidationError) as raised:
                    self.create('inquiry', self.gm, sales_range=None, **extra)
                self.assertIn('due_at' if extra.get('due_at') and extra['assigned_to'] == self.gm.pk else 'assigned_to', raised.exception.message_dict)
                self.assertEqual(models.Inquiry.objects.count(), before)

    def test_automatic_assignment_without_range_remains_forbidden_for_scoped_roles(self):
        from apps.crm.workflow_policy import automatic_assignment
        self.policy()
        for actor in (self.manager, self.agent):
            for model in (models.Inquiry, models.PropertyRegistrationRequest):
                with self.subTest(actor=actor.pk, model=model.__name__):
                    subject = model(created_by=actor, sales_range=None, version=1)
                    with self.assertRaises(ValidationError) as raised:
                        automatic_assignment(subject, actor, {}, self.settings)
                    self.assertIn('sales_range', raised.exception.message_dict)

    def test_all_four_combinations_and_agent_default(self):
        for prop, inquiry in ((False, False), (True, False), (False, True), (True, True)):
            # Resolve earlier manual leads rather than mutating/deleting their history.
            for model in (models.PropertyRegistrationRequest, models.Inquiry):
                for obj in model.objects.filter(lead_status='PENDING'):
                    services.accept_lead(obj, self.manager)
            self.policy(prop, inquiry)
            for kind, enabled in (('property', prop), ('inquiry', inquiry)):
                obj = self.create(kind)
                self.assertEqual(obj.lead_auto_accepted, enabled)
                self.assertEqual(obj.lead_status, 'ACCEPTED' if enabled else 'PENDING')
                if enabled:
                    self.assertIsNone(obj.lead_accepted_by_id)
                    self.assertIsNotNone(obj.lead_accepted_at)
                    self.assertEqual(obj.assigned_to_id, self.agent.pk)
                    self.assertEqual(obj.acceptance_status, 'ACCEPTED')
                    self.assertGreater(obj.due_at, timezone.now())
                    self.assertEqual((property_case_stage if kind == 'property' else inquiry_stage)(obj), 'appraisal' if kind == 'property' else 'needs')
                    self.assertEqual(Task.objects.filter(**self.task_filter(obj)).count(), 1)
                    self.assertTrue(models.StageTransitionHistory.objects.filter(subject_id=obj.pk, subject_type=services.subject_kind(obj), reason='پذیرش خودکار بر اساس تنظیمات', changed_by__isnull=True).exists())
                    self.assertFalse(models.SmsNotification.objects.filter(subject_id=obj.pk, subject_type='property' if kind=='property' else 'inquiry', kind='reception').exists())

    def test_managers_use_current_property_defaults_and_validate_inquiry_assignment(self):
        self.policy()
        for actor in (self.manager, self.gm):
            obj = self.create('property', actor)
            self.assertEqual(obj.assigned_to_id, actor.pk)
            self.assertEqual(obj.case_owner_id, actor.pk)
            self.assertEqual(obj.acceptance_status, 'ACCEPTED')
            self.assertAlmostEqual((obj.due_at-obj.created_at).total_seconds(), 5*86400, delta=5)
            for extra in ({}, {'assigned_to': self.agent.pk}, {'assigned_to': self.agent.pk, 'due_at': timezone.now()-timedelta(days=1)}):
                with self.assertRaises(ValidationError):
                    self.create('inquiry', actor, **extra)
            for kind in ('property', 'inquiry'):
                obj = self.create(kind, actor, assigned_to=self.agent.pk, due_at=timezone.now()+timedelta(days=1))
                self.assertEqual(obj.assigned_to_id, self.agent.pk)
                self.assertTrue(obj.lead_auto_accepted)
                self.assertIsNone(obj.lead_accepted_by_id)

    def test_agent_cannot_assign_someone_else_or_use_other_range(self):
        self.policy()
        other = SalesRange.objects.create(name='رنج دیگر آزمایشی')
        for kind in ('property', 'inquiry'):
            with self.assertRaises(PermissionDenied):
                self.create(kind, assigned_to=self.manager.pk)
            with self.assertRaises(PermissionDenied):
                self.create(kind, sales_range=other.pk)
            with self.assertRaises(PermissionDenied):
                self.create(kind, self.manager, sales_range=other.pk, assigned_to=self.agent.pk, due_at=timezone.now()+timedelta(days=1))

    def test_registration_and_contact_roll_back_when_assignment_fails(self):
        self.policy()
        for kind in ('property', 'inquiry'):
            before = models.Contact.objects.count()
            create = create_property_case if kind == 'property' else create_inquiry
            original_assign = services.assign_case
            def fail_after_assignment(*args, **kwargs):
                original_assign(*args, **kwargs)
                raise ValidationError('آزمایشی')
            with patch('apps.crm.services.assign_case', side_effect=fail_after_assignment):
                with self.assertRaises(ValidationError):
                    create(self.agent, {'new_contact': {'full_name':'آزمایشی rollback', 'phone':'09123456789'}, 'sales_range':self.scope.pk})
            self.assertEqual(models.Contact.objects.count(), before)
            self.assertEqual(models.PropertyRegistrationRequest.objects.count()+models.Inquiry.objects.count(), 0)
            self.assertEqual(Task.objects.count(), 0)
            self.assertEqual(Notification.objects.count(), 0)
            self.assertEqual(models.SmsNotification.objects.count(), 0)

    def test_pending_blocks_only_corresponding_type_on_api_and_model(self):
        self.create('property')
        self.client.force_authenticate(self.gm)
        result = self.client.patch('/crm/api/workflow-settings/current/', {'auto_accept_property_leads':True}, format='json')
        self.assertEqual(result.status_code, 400, result.content)
        self.assertIn('1', str(result.data))
        result = self.client.patch('/crm/api/workflow-settings/current/', {'auto_accept_inquiries':True}, format='json')
        self.assertEqual(result.status_code, 200, result.content)
        self.settings.refresh_from_db()
        self.settings.auto_accept_property_leads = True
        with self.assertRaises(ValidationError):
            self.settings.save()

    def test_disable_restores_manual_and_preserves_history(self):
        self.policy()
        objects = [self.create(kind) for kind in ('property', 'inquiry')]
        self.policy(False, False)
        for obj in objects:
            obj.refresh_from_db()
            self.assertTrue(obj.lead_auto_accepted)
            self.assertEqual(obj.lead_status, 'ACCEPTED')
        for kind in ('property', 'inquiry'):
            self.assertEqual(self.create(kind).lead_status, 'PENDING')

    def test_only_gm_can_edit_and_admin_has_same_permissions(self):
        model_admin = admin.site._registry[models.WorkflowSettings]
        for user in (self.agent, self.manager):
            self.client.force_authenticate(user)
            response = self.client.patch('/crm/api/workflow-settings/current/', {'auto_accept_inquiries':True}, format='json')
            self.assertEqual(response.status_code, 403)
            request = RequestFactory().get('/admin/')
            request.user = user
            self.assertFalse(model_admin.has_change_permission(request))
            policy = self.client.get('/crm/api/workflow-settings/policy/')
            self.assertEqual(policy.status_code, 200)
            self.assertEqual(set(policy.data), {'auto_accept_property_leads','auto_accept_inquiries','default_assignment_due_days'})

    def test_direct_inbox_and_manual_action_consistent(self):
        self.policy()
        self.client.force_authenticate(self.manager)
        for kind, path in (('property', 'property-cases'), ('inquiry', 'inquiries')):
            obj = self.create(kind)
            response = self.client.get(f'/crm/api/{path}/inbox/')
            self.assertEqual(response.status_code, 200, response.content)
            self.assertEqual(response.data, [])
            response = self.client.post(f'/crm/api/{path}/{obj.pk}/accept_lead/', {'version':obj.version,'assigned_to':self.agent.pk,'due_at':(timezone.now()+timedelta(days=1)).isoformat()}, format='json')
            self.assertEqual(response.status_code, 400, response.content)
            self.assertEqual(Task.objects.filter(**self.task_filter(obj)).count(), 1)

    def test_cache_revision_and_post_commit_invalidation(self):
        self.assertFalse(cached_settings().auto_accept_inquiries)
        with self.captureOnCommitCallbacks(execute=True):
            self.policy()
        self.assertIsNone(cache.get(CACHE_KEY))
        self.assertTrue(cached_settings().auto_accept_inquiries)
        # Simulate an invalidation lost during a Redis outage.
        with patch('apps.crm.workflow_policy.invalidate_policy'):
            self.policy(False, False)
        self.assertFalse(cached_settings().auto_accept_inquiries)
        with patch.object(cache, 'get', side_effect=ConnectionError('Redis unavailable')), patch.object(cache, 'set', side_effect=ConnectionError('Redis unavailable')), patch.object(cache, 'add', side_effect=ConnectionError('Redis unavailable')):
            self.assertFalse(cached_settings().auto_accept_inquiries)
            self.policy()
            self.assertTrue(self.create('property').lead_auto_accepted)


    def test_policy_cache_does_not_publish_rolled_back_settings(self):
        from django.db import transaction
        self.assertFalse(cached_settings().auto_accept_inquiries)
        try:
            with transaction.atomic():
                self.policy()
                self.assertTrue(cached_settings().auto_accept_inquiries)
                raise ValidationError('آزمایشی rollback سیاست')
        except ValidationError:
            pass
        self.assertFalse(cached_settings().auto_accept_inquiries)

    def test_creation_reads_policy_once_and_preserves_assignment_notifications(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        self.policy()
        for kind in ('property', 'inquiry'):
            with CaptureQueriesContext(connection) as captured:
                obj = self.create(kind)
            reads = [row['sql'] for row in captured if 'crm_workflowsettings' in row['sql'] and row['sql'].lstrip().upper().startswith('SELECT')]
            self.assertEqual(len(reads), 1, reads)
            self.assertFalse(Notification.objects.filter(message__contains='در انتظار پذیرش مدیر').exists())
            self.assertEqual(models.SmsNotification.objects.filter(subject_id=obj.pk, subject_type=kind, kind__in=('assignment','expert')).count(), 2)


    def test_creation_reads_settings_once_for_each_kind_and_observes_task_policy_changes(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        self.policy()
        for tasks_enabled in (False, True):
            self.settings.automatic_tasks_enabled = tasks_enabled
            self.settings.save()
            for kind in ('property', 'inquiry'):
                with self.subTest(tasks_enabled=tasks_enabled, kind=kind):
                    with CaptureQueriesContext(connection) as captured:
                        obj = self.create(kind)
                    reads = [row['sql'] for row in captured
                             if 'crm_workflowsettings' in row['sql']
                             and row['sql'].lstrip().upper().startswith('SELECT')]
                    self.assertEqual(len(reads), 1, reads)
                    self.assertEqual(Task.objects.filter(**self.task_filter(obj)).count(), int(tasks_enabled))
                    self.assertEqual(obj.lead_status, 'ACCEPTED')
                    self.assertEqual(obj.acceptance_status, 'ACCEPTED')
                    self.assertGreater(obj.due_at, timezone.now())

    def test_previously_accepted_manual_case_remains_visible_on_board(self):
        from apps.crm.services.pipeline_board import pipeline_board
        obj = self.create('property', self.agent)
        services.accept_lead(obj, self.manager)
        self.assertFalse(obj.lead_auto_accepted)
        self.assertEqual(obj.lead_status, 'ACCEPTED')
        self.policy()
        board = pipeline_board(self.manager, 'leads', {})
        column = next(column for column in board['stages'] if column['code'] == 'ACCEPTED')
        self.assertEqual(column['count'], 1)
        self.assertEqual(column['cards'][0]['id'], obj.pk)


@override_settings(CACHES={"default": {"BACKEND":"django.core.cache.backends.locmem.LocMemCache", "LOCATION":"auto-reception-concurrency"}})
class AutoReceptionConcurrencyTests(AutoReceptionFixture, TransactionTestCase):
    def worker(self, fn):
        from django.db import close_old_connections, connections
        close_old_connections()
        try:
            return fn()
        finally:
            connections.close_all()

    def test_creation_first_blocks_enable_and_reports_new_pending_lead(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Event, current_thread
        from apps.crm.workflow_policy import locked_settings
        for kind, field in (('property','auto_accept_property_leads'), ('inquiry','auto_accept_inquiries')):
            locked, release, updating = Event(), Event(), Event()
            def creation_lock():
                policy = locked_settings()
                if current_thread().name.startswith('creation'):
                    locked.set()
                    if not release.wait(10):
                        raise AssertionError('Creation release timed out')
                return policy
            def enable():
                updating.set()
                obj = models.WorkflowSettings.load()
                setattr(obj, field, True)
                try:
                    obj.save()
                except ValidationError as exc:
                    return exc.message_dict
                return {}
            with ThreadPoolExecutor(max_workers=1, thread_name_prefix='creation') as creator, ThreadPoolExecutor(max_workers=1) as updater:
                with patch('apps.crm.workflow_policy.locked_settings', side_effect=creation_lock):
                    created = creator.submit(self.worker, lambda: self.create(kind))
                    self.assertTrue(locked.wait(10))
                    changed = updater.submit(self.worker, enable)
                    self.assertTrue(updating.wait(10))
                    # PostgreSQL must keep the setting writer waiting behind creation.
                    try:
                        with self.assertRaises(TimeoutError):
                            changed.result(timeout=0.2)
                    finally:
                        release.set()
                    obj = created.result(timeout=10)
                    self.assertEqual(obj.lead_status, 'PENDING')
                    self.assertIn(field, changed.result(timeout=10))

    def test_enable_first_makes_waiting_creation_observe_committed_policy(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Event
        from django.db import transaction
        from apps.crm.workflow_policy import locked_settings
        for kind, field in (('property','auto_accept_property_leads'), ('inquiry','auto_accept_inquiries')):
            locked, release, creating = Event(), Event(), Event()
            def enable():
                with transaction.atomic():
                    policy = locked_settings()
                    setattr(policy, field, True)
                    policy.save()
                    locked.set()
                    if not release.wait(10):
                        raise AssertionError('Policy release timed out')
            def create():
                creating.set()
                return self.create(kind)
            with ThreadPoolExecutor(max_workers=2) as pool:
                changed = pool.submit(self.worker, enable)
                self.assertTrue(locked.wait(10))
                created = pool.submit(self.worker, create)
                self.assertTrue(creating.wait(10))
                try:
                    with self.assertRaises(TimeoutError):
                        created.result(timeout=0.2)
                finally:
                    release.set()
                changed.result(timeout=10)
                obj = created.result(timeout=10)
                self.assertTrue(obj.lead_auto_accepted)
                self.assertEqual(obj.assigned_to_id, self.agent.pk)

    def test_separate_process_observes_change_despite_its_stale_local_cache(self):
        import json
        import os
        import subprocess
        import sys
        from django.conf import settings
        from django.db import connection
        env = dict(os.environ)
        env['ZAMINEX_TEST_DATABASE_CONFIG'] = json.dumps(connection.settings_dict)
        env['DJANGO_SETTINGS_MODULE'] = os.environ['DJANGO_SETTINGS_MODULE']
        env.pop('REDIS_URL', None)
        code = '''import django, json, os, sys
from django.conf import settings
settings.DATABASES = {"default": json.loads(os.environ.pop("ZAMINEX_TEST_DATABASE_CONFIG"))}
settings.CACHES = {"default":{"BACKEND":"django.core.cache.backends.locmem.LocMemCache","LOCATION":"independent-policy-worker"}}
django.setup()
from apps.crm.workflow_policy import cached_settings
print(cached_settings().auto_accept_inquiries, flush=True)
sys.stdin.readline()
print(cached_settings().auto_accept_inquiries, flush=True)
'''
        process = subprocess.Popen([sys.executable, '-u', '-c', code], cwd=settings.BASE_DIR, env=env, text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        try:
            self.assertEqual(process.stdout.readline().strip(), 'False')
            self.policy()
            output, errors = process.communicate('\n', timeout=15)
            self.assertEqual(process.returncode, 0, errors)
            self.assertEqual(output.strip(), 'True')
        finally:
            if process.poll() is None:
                process.kill()
                process.communicate()
