from datetime import timedelta
from types import SimpleNamespace
from django.test import SimpleTestCase
from django.utils import timezone
from django.core.exceptions import ValidationError, PermissionDenied
from apps.crm import models
from apps.crm.services import supply_workflow as workflow

class SupplyLifecycleGuardTests(SimpleTestCase):
    def setUp(self):
        from unittest.mock import patch
        self.enterContext(patch("apps.crm.services.supply_workflow.require_permission"))
        # These unsaved unit fixtures have no separate appraisal instruction.
        self.enterContext(patch("apps.crm.services.unranged_appraisal.instruction_for", return_value=None))

    def case(self, **values):
        data = dict(status='ACTIVE', assigned_to_id=7, acceptance_status='ACCEPTED', lead_status='ACCEPTED', due_at=timezone.now()+timedelta(days=1))
        data.update(values)
        return models.PropertyRegistrationRequest(**data)

    def test_completed_is_terminal_stage(self):
        self.assertEqual(workflow.property_case_stage(self.case(status='COMPLETED')), 'completed')

    def test_completed_and_expired_reject_appraisal_writes(self):
        for case in [self.case(status='COMPLETED'), self.case(due_at=timezone.now())]:
            with self.assertRaises(ValidationError):
                workflow.ensure_active_appraisal(case, SimpleNamespace(pk=7, is_active=True))

    def test_inactive_and_unassigned_cannot_write(self):
        for user in [SimpleNamespace(pk=8, is_active=True), SimpleNamespace(pk=7, is_active=False)]:
            with self.assertRaises(PermissionDenied):
                workflow.ensure_active_appraisal(self.case(), user)

from django.test import TestCase
from django.contrib.auth.models import Group
from apps.accounts.models import User, SalesRange
from apps.basics.models import Province, City, District
from apps.properties.models import Property
from apps.tasks.models import Task
from apps.crm import services

class SupplyLifecycleIntegrationTests(TestCase):
    def setUp(self):
        from apps.basics.models import MarketingChannel
        MarketingChannel.objects.get_or_create(kind='incoming',code='OWNER_REFERRAL',defaults={'label':'کانال آزمایشی ورود'})
        MarketingChannel.objects.get_or_create(kind='publish',code='WEBSITE',defaults={'label':'کانال آزمایشی انتشار'})
        self.admin = User.objects.create_user(username='supply-test-manager', role='ADMIN')
        self.admin.groups.add(Group.objects.get_or_create(name='GENERAL_MANAGER')[0])
        self.agent = User.objects.create_user(username='supply-test-agent', role='AGENT')
        self.other = User.objects.create_user(username='supply-test-other', role='AGENT')
        from django.contrib.auth.models import Permission
        from django.contrib.contenttypes.models import ContentType
        group = Group.objects.get_or_create(name='SUPPLY_TEST_APPRAISERS')[0]
        permission, _ = Permission.objects.get_or_create(content_type=ContentType.objects.get_for_model(User), codename='case.appraise', defaults={'name': 'Appraise test'})
        group.permissions.add(permission)
        group.permissions.add(*Permission.objects.filter(codename__in=['case.create','contact.view','property.view']))
        self.admin.groups.add(group)
        self.agent.groups.add(group)
        self.other.groups.add(group)
        self.range = SalesRange.objects.create(name='آزمایشی تأمین')
        self.range.members.add(self.agent, self.other)
        self.range.managers.add(self.admin)
        contact = models.Contact.objects.create(full_name='آزمایشی مالک', created_by=self.admin)
        province = Province.objects.create(name='supply-test-province', display_name='آزمایشی')
        city = City.objects.create(name='supply-test-city', display_name='آزمایشی', province=province)
        district = District.objects.create(name='supply-test-district', display_name='آزمایشی', city=city)
        self.prop = Property.objects.create(title='آزمایشی ملک', address='آزمایشی نشانی معتبر', area=100, property_type='APARTMENT', district=district, consultant=self.other, status='DRAFT')
        self.case = models.PropertyRegistrationRequest.objects.create(contact=contact, created_by=self.admin, sales_range=self.range, assigned_to=self.agent, case_owner=self.other, assigned_at=timezone.now(), lead_status='ACCEPTED', acceptance_status='ACCEPTED', resulting_property=self.prop, due_at=timezone.now()+timedelta(days=5))
        models.PropertyAppraisal.objects.create(registration_request=self.case, property=self.prop, report_text='آزمایشی گزارش کامل', is_complete=True)
        self.task = services.make_task(f'کارشناسی ملک {self.case.code}', self.agent, self.admin, self.case.due_at, self.prop, property_case=self.case, status=Task.Status.IN_PROGRESS)

    def finalize(self):
        return workflow.submit_property_for_review(self.case, self.agent, {'version': self.case.version})

    def test_finalize_closes_cycle_and_only_its_task_without_listing(self):
        self.finalize()
        self.case.refresh_from_db(); self.task.refresh_from_db(); self.prop.refresh_from_db()
        self.assertEqual(self.case.status, 'COMPLETED')
        self.assertEqual(self.case.completed_by, self.agent)
        self.assertIsNotNone(self.case.completed_at)
        self.assertEqual(self.case.cycles.get().completed_at, self.case.completed_at)
        self.assertEqual(self.task.status, 'COMPLETED')
        self.assertEqual(self.prop.consultant, self.agent)
        self.assertEqual(self.case.case_owner, self.other)  # Historical raw column is preserved.
        self.assertFalse(self.prop.property_files.exists())
        with self.assertRaises(ValidationError):
            workflow.save_workspace(self.case, self.agent, {'version': self.case.version})
        from rest_framework.exceptions import ValidationError as ApiValidationError
        with self.assertRaises(ApiValidationError):
            workflow.guard_property_appraisal(self.prop, self.agent)

    def test_owner_change_updates_appraiser_task_cycle_and_version(self):
        self.range.members.add(self.admin)  # Explicit destination membership is required.
        old_due = self.case.due_at
        workflow.change_case_owner(self.case, self.admin, self.admin, 'آزمایشی تغییر', {'version': self.case.version})
        self.case.refresh_from_db(); self.prop.refresh_from_db()
        self.assertEqual(self.case.assigned_to, self.admin)
        self.assertEqual(self.case.case_owner, self.admin)
        self.assertEqual(self.case.cycles.get().appraiser, self.admin)
        self.assertEqual(self.case.cycles.get().case_owner, self.admin)
        self.task.refresh_from_db()
        self.assertEqual(self.task.status, 'CANCELLED')
        self.assertEqual(self.case.due_at, old_due)
        self.assertEqual(self.prop.consultant, self.other)
        self.assertTrue(self.case.assignment_history.filter(responsibility='APPRAISER', from_user=self.agent, to_user=self.admin, action='REASSIGNED').exists())
        with self.assertRaises(workflow.CaseVersionConflict):
            workflow.change_case_owner(self.case, self.admin, self.other, '', {'version': 1})

    def test_reopen_requires_manager_single_owner_fresh_due_and_keeps_property(self):
        self.finalize(); self.case.refresh_from_db()
        payload = {'version': self.case.version, 'case_owner': self.agent.pk, 'assigned_to': self.agent.pk, 'due_at': (timezone.now()+timedelta(days=5)).isoformat()}
        with self.assertRaises(PermissionDenied):
            workflow.reopen_appraisal(self.case, self.agent, 'آزمایشی اصلاح', payload)
        workflow.reopen_appraisal(self.case, self.admin, 'آزمایشی اصلاح', payload)
        self.case.refresh_from_db()
        self.assertEqual(self.case.resulting_property_id, self.prop.pk)
        self.assertEqual(self.case.appraisal_cycle, 2)
        self.assertEqual(self.case.cycles.count(), 2)
        self.assertEqual(Task.objects.filter(appraisal_cycle__case=self.case, status='IN_PROGRESS').count(), 1)
        self.assertEqual(len(self.case.appraisal.archived_reports), 1)

    def test_conflicting_reopen_is_rejected_without_changing_history(self):
        self.finalize(); self.case.refresh_from_db()
        version = self.case.version
        count = self.case.cycles.count()
        with self.assertRaises(ValidationError):
            workflow.reopen_appraisal(self.case, self.admin, 'آزمایشی', {
                'version': version, 'case_owner': self.other.pk,
                'assigned_to': self.agent.pk,
                'due_at': (timezone.now()+timedelta(days=5)).isoformat(),
            })
        self.case.refresh_from_db()
        self.assertEqual(self.case.version, version)
        self.assertEqual(self.case.cycles.count(), count)
        self.assertEqual(self.case.status, 'COMPLETED')

    def test_conflicting_assign_is_rejected_without_changing_responsibility(self):
        version = self.case.version
        with self.assertRaises(ValidationError):
            services.assign_case(self.case, self.admin, self.agent, self.case.due_at,
                payload={'version': version, 'case_owner': self.other.pk})
        self.case.refresh_from_db()
        self.assertEqual(self.case.case_owner, self.other)
        self.assertEqual(self.case.assigned_to, self.agent)
        self.assertEqual(self.case.version, version)

    def test_initial_assignment_normalizes_legacy_owner_and_cycle(self):
        services.assign_case(self.case, self.admin, self.agent, self.case.due_at,
            payload={'version': self.case.version})
        self.case.refresh_from_db()
        self.assertEqual(self.case.case_owner, self.agent)
        self.assertEqual(self.case.assigned_to, self.agent)
        self.assertEqual(self.case.cycles.get().case_owner, self.agent)
        self.assertEqual(self.case.cycles.get().appraiser, self.agent)

    def test_manager_create_owner_only_assigns_one_responsible_person(self):
        case = workflow.create_property_case(self.admin, {
            'contact': self.case.contact_id, 'sales_range': self.range.pk,
            'case_owner': self.agent.pk,
            'due_at': (timezone.now()+timedelta(days=2)).isoformat(),
        })
        case.refresh_from_db()
        self.assertEqual(case.case_owner, self.agent)
        self.assertEqual(case.assigned_to, self.agent)
        self.assertEqual(case.cycles.get().appraiser, self.agent)
        self.assertTrue(Task.objects.filter(property_case=case, assigned_to=self.agent,
            status='IN_PROGRESS', due_at=case.due_at).exists())

    def test_conflicting_create_does_not_create_contact_or_case(self):
        before = models.PropertyRegistrationRequest.objects.count()
        with self.assertRaises(ValidationError):
            workflow.create_property_case(self.admin, {
                'contact': self.case.contact_id, 'case_owner': self.other.pk,
                'assigned_to': self.agent.pk,
            })
        self.assertEqual(models.PropertyRegistrationRequest.objects.count(), before)

    def test_legacy_appraiser_endpoint_changes_both_roles_and_rejects_conflict(self):
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.crm.views import PropertyCaseViewSet
        factory = APIRequestFactory()
        view = PropertyCaseViewSet.as_view({'post': 'change_appraiser'})
        body = {'version': self.case.version, 'assigned_to': self.admin.pk,
            'due_at': (timezone.now()+timedelta(days=3)).isoformat()}
        request = factory.post('/', body, format='json')
        force_authenticate(request, self.admin)
        response = view(request, pk=self.case.pk)
        self.assertEqual(response.status_code, 200, response.data)
        self.case.refresh_from_db()
        self.assertEqual(self.case.case_owner, self.admin)
        self.assertEqual(self.case.assigned_to, self.admin)
        body.update(version=self.case.version, case_owner=self.agent.pk)
        request = factory.post('/', body, format='json')
        force_authenticate(request, self.admin)
        response = view(request, pk=self.case.pk)
        self.assertEqual(response.status_code, 400, response.data)
        self.case.refresh_from_db()
        self.assertEqual(self.case.case_owner, self.admin)
        self.assertEqual(self.case.assigned_to, self.admin)

    def test_consultant_auto_policy_skips_reception_and_assigns_self(self):
        from unittest.mock import patch
        policy, _ = models.WorkflowSettings.objects.get_or_create(pk=1)
        policy.auto_accept_property_leads = True
        policy.save()
        with patch.object(workflow, 'notify_workflow_event') as reception, patch('apps.crm.services.sms_notifications.queue_reception') as sms:
            case = workflow.create_property_case(self.agent, {
                'contact': self.case.contact_id, 'sales_range': self.range.pk,
            })
        self.assertEqual(case.lead_status, 'ACCEPTED')
        self.assertTrue(case.lead_auto_accepted)
        self.assertEqual(case.case_owner, self.agent)
        self.assertEqual(case.assigned_to, self.agent)
        self.assertEqual(case.acceptance_status, 'ACCEPTED')
        self.assertFalse(Task.objects.filter(property_case=case, appraisal_cycle__isnull=True).exists())
        self.assertTrue(Task.objects.filter(property_case=case, assigned_to=self.agent, status='IN_PROGRESS').exists())
        reception.assert_not_called()
        sms.assert_not_called()

    def test_consultant_manual_policy_keeps_reception_pending(self):
        from unittest.mock import patch
        policy, _ = models.WorkflowSettings.objects.get_or_create(pk=1)
        policy.auto_accept_property_leads = False
        policy.save()
        with patch.object(workflow, 'notify_workflow_event') as reception, patch('apps.crm.services.sms_notifications.queue_reception') as sms:
            case = workflow.create_property_case(self.agent, {
                'contact': self.case.contact_id, 'sales_range': self.range.pk,
            })
        self.assertEqual(case.lead_status, 'PENDING')
        self.assertFalse(case.lead_auto_accepted)
        self.assertIsNone(case.case_owner)
        self.assertIsNone(case.assigned_to)
        review_task = Task.objects.get(property_case=case, assigned_to=self.admin)
        self.assertIsNone(review_task.appraisal_cycle_id)
        self.assertEqual(review_task.source, Task.Source.WORKFLOW)
        self.assertIn(case.code, review_task.title)
        reception.assert_called_once()
        sms.assert_called_once_with(case)

    def test_legacy_mismatch_new_property_uses_operational_assignee(self):
        self.case.resulting_property = None
        self.case.save(update_fields=['resulting_property'])
        workflow.save_workspace(self.case, self.agent, {
            'version': self.case.version, 'area': 100, 'address': 'آزمایشی نشانی ملک',
            'district': self.prop.district_id,
        })
        self.case.refresh_from_db()
        self.assertEqual(self.case.resulting_property.consultant, self.agent)
        self.assertEqual(self.case.case_owner, self.other)
        with self.assertRaises(PermissionDenied):
            workflow.ensure_active_appraisal(self.case, self.other)

    def test_overdue_owner_change_requires_explicit_future_deadline(self):
        old_due = timezone.now()-timedelta(days=1)
        self.case.due_at = old_due
        self.case.save(update_fields=['due_at'])
        version = self.case.version
        with self.assertRaises(ValidationError):
            workflow.change_case_owner(self.case, self.admin, self.agent, payload={'version': version})
        self.case.refresh_from_db()
        self.assertEqual(self.case.version, version)
        self.assertEqual(self.case.due_at, old_due)
        new_due = timezone.now()+timedelta(days=2)
        workflow.change_case_owner(self.case, self.admin, self.agent,
            payload={'version': version, 'due_at': new_due.isoformat()})
        self.case.refresh_from_db()
        self.assertEqual(self.case.due_at, new_due)
        self.assertEqual(self.case.case_owner, self.agent)
        self.assertEqual(self.case.assigned_to, self.agent)
        self.assertEqual(self.case.cycles.get().due_at, new_due)

    def test_case_and_property_capabilities_serialize_without_role_guessing(self):
        from rest_framework.test import APIRequestFactory
        from apps.crm.serializers import PropertyCaseSerializer
        from apps.properties.serializers import PropertySerializer
        request = APIRequestFactory().get('/')
        request.user = self.admin
        self.finalize(); self.case.refresh_from_db(); self.prop.refresh_from_db()
        data = PropertyCaseSerializer(self.case, context={'request': request}).data
        self.assertEqual(data['stage'], 'completed')
        self.assertFalse(data['can_finalize'])
        self.assertTrue(data['can_reopen'])
        self.assertEqual(data['case_owner'], self.other.pk)
        data = PropertySerializer(self.prop, context={'request': request}).data
        self.assertTrue(data['can_manage_listings'])
        self.assertTrue(data['can_edit_appraisal'])

    def test_completed_direct_property_and_media_endpoints_cannot_write(self):
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.properties.views import PropertyViewSet
        factory = APIRequestFactory()
        self.finalize(); self.case.refresh_from_db()
        request = factory.patch('/', {"fullAddress": "آزمایشی تغییر ممنوع"}, format="json")
        force_authenticate(request, self.agent)
        response = PropertyViewSet.as_view({"patch": "partial_update"})(request, pk=self.prop.pk)
        self.assertEqual(response.status_code, 404, response.data)
        for action in ["upload_images", "upload_videos", "appraisal_report"]:
            request = factory.post('/', {}, format="multipart")
            force_authenticate(request, self.agent)
            response = PropertyViewSet.as_view({"post": action})(request, pk=self.prop.pk)
            self.assertEqual(response.status_code, 404, (action, response.data))
        self.prop.refresh_from_db()
        self.assertEqual(self.prop.address, 'آزمایشی نشانی معتبر')

    def test_reassignment_synchronizes_owner_and_preserves_property(self):
        workflow.change_assignee(self.case, self.admin, self.admin, timezone.now()+timedelta(days=5), payload={'version': self.case.version})
        self.case.refresh_from_db(); self.prop.refresh_from_db(); self.task.refresh_from_db()
        self.assertEqual(self.case.case_owner, self.admin)
        self.assertEqual(self.case.assigned_to, self.admin)
        self.assertEqual(self.prop.consultant, self.other)
        self.assertEqual(self.task.status, 'CANCELLED')
        self.assertEqual(Task.objects.filter(appraisal_cycle__case=self.case, status='IN_PROGRESS').count(), 1)

    def test_reconciliation_dry_run_and_repeat_preserve_historical_metadata(self):
        import json
        from io import StringIO
        from django.core.management import call_command
        self.case.case_owner = None
        self.case.save(update_fields=['case_owner'])
        output = StringIO(); call_command('reconcile_supply_cases', stdout=output)
        self.case.refresh_from_db(); self.assertIsNone(self.case.case_owner_id)
        output = StringIO(); call_command('reconcile_supply_cases', '--apply', stdout=output)
        self.case.refresh_from_db(); self.assertEqual(self.case.case_owner, self.agent)
        count = self.case.assignment_history.count()
        call_command('reconcile_supply_cases', '--apply', stdout=StringIO())
        self.assertEqual(self.case.assignment_history.count(), count)
        self.assertIsNone(self.case.completed_at)

    def test_managerial_capability_requires_explicit_permission_and_scope(self):
        from django.contrib.auth.models import Permission
        from django.contrib.contenttypes.models import ContentType
        group = Group.objects.create(name='SUPPLY_INTERNAL_TEST')
        permission, _ = Permission.objects.get_or_create(content_type=ContentType.objects.get_for_model(User), codename='case.reopen', defaults={'name': 'reopen'})
        group.permissions.add(permission)
        self.other.groups.add(group)
        self.assertTrue(workflow.can_manage_case(self.case, self.other, 'case.reopen'))
        self.assertFalse(workflow.can_manage_case(self.case, self.agent, 'case.reopen'))
        self.range.members.remove(self.other)
        self.assertFalse(workflow.can_manage_case(self.case, self.other, 'case.reopen'))

    def test_stale_reopen_rejected_without_extra_cycle(self):
        self.finalize(); self.case.refresh_from_db()
        payload = {'version': self.case.version, 'case_owner': self.agent.pk, 'assigned_to': self.agent.pk, 'due_at': (timezone.now()+timedelta(days=5)).isoformat()}
        workflow.reopen_appraisal(self.case, self.admin, 'آزمایشی اصلاح', payload)
        with self.assertRaises(workflow.CaseVersionConflict):
            workflow.reopen_appraisal(self.case, self.admin, 'آزمایشی تکرار', payload)
        self.assertEqual(self.case.cycles.count(), 2)

    def test_incomplete_finalization_is_atomic_and_contract_guard_blocks_correction(self):
        from unittest.mock import patch
        appraisal = self.case.appraisal
        appraisal.report_text = ''
        appraisal.save(update_fields=['report_text'])
        with self.assertRaises(ValidationError): self.finalize()
        self.case.refresh_from_db(); self.task.refresh_from_db()
        self.assertEqual(self.case.status, 'ACTIVE')
        self.assertEqual(self.task.status, 'IN_PROGRESS')
        self.assertFalse(self.case.property_reviews.exists())
        with patch.object(workflow, 'case_has_locked_contract', return_value=True):
            with self.assertRaises(ValidationError):
                workflow.save_workspace(self.case, self.agent, {'version': self.case.version})

    def test_custom_member_manager_can_access_candidates_and_reopen_unowned_case(self):
        from django.contrib.auth.models import Permission
        from django.contrib.contenttypes.models import ContentType
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.crm.views import PropertyCaseViewSet
        user = User.objects.create_user(username='supply-internal-manager')
        # A custom operation grant is independent of hierarchy. Keep a real AGENT
        # hierarchy identity so this member can select a peer appraiser.
        user.groups.set([Group.objects.get(name='AGENT')])
        group = Group.objects.create(name='SUPPLY_SCOPED_MANAGER_TEST')
        for code in ['case.view', 'case.reopen']:
            permission, _ = Permission.objects.get_or_create(content_type=ContentType.objects.get_for_model(User), codename=code, defaults={'name': code})
            group.permissions.add(permission)
        user.groups.add(group); self.range.members.add(user)
        self.finalize(); self.case.refresh_from_db()
        factory = APIRequestFactory()
        for action in ['retrieve', 'assignable_staff']:
            request = factory.get('/'); force_authenticate(request, user)
            response = PropertyCaseViewSet.as_view({'get': action})(request, pk=self.case.pk)
            # An operation grant does not widen a member's GET visibility to a colleague's record.
            self.assertEqual(response.status_code, 404, response.data)
        request = factory.post('/', {'version': self.case.version, 'reason': 'آزمایشی اصلاح', 'case_owner': self.agent.pk, 'assigned_to': self.agent.pk, 'due_at': (timezone.now()+timedelta(days=5)).isoformat()}, format='json')
        force_authenticate(request, user)
        response = PropertyCaseViewSet.as_view({'post': 'reopen_for_correction'})(request, pk=self.case.pk)
        self.assertEqual(response.status_code, 200, response.data)

    def test_generic_status_and_generated_task_api_cannot_bypass_lifecycle(self):
        from apps.tasks.serializers import TaskSerializer
        from rest_framework.test import APIRequestFactory
        for status in ['COMPLETED']:
            with self.assertRaises(ValidationError):
                workflow.change_case_status(self.case, self.admin, status, payload={'version': self.case.version})
        self.finalize(); self.case.refresh_from_db()
        with self.assertRaises(ValidationError):
            workflow.change_case_status(self.case, self.admin, 'REOPEN', payload={'version': self.case.version})
        request = APIRequestFactory().patch('/'); request.user = self.admin
        serializer = TaskSerializer(self.task, data={'status': 'COMPLETED'}, partial=True, context={'request': request})
        self.assertFalse(serializer.is_valid())

    def test_overdue_notifications_deduplicate_precise_cycle_deadline(self):
        from django.core.management import call_command
        from io import StringIO
        from apps.notifications.models import Notification
        self.case.due_at = timezone.now()-timedelta(seconds=1)
        self.case.save(update_fields=['due_at'])
        call_command('notify_overdue_appraisals', stdout=StringIO())
        count = Notification.objects.filter(event_key__startswith=f'appraisal-overdue:{self.case.pk}:').count()
        self.assertGreater(count, 0)
        call_command('notify_overdue_appraisals', stdout=StringIO())
        self.assertEqual(Notification.objects.filter(event_key__startswith=f'appraisal-overdue:{self.case.pk}:').count(), count)

    def test_revoked_appraisal_permission_blocks_finalization(self):
        self.agent.groups.clear()
        with self.assertRaises(PermissionDenied): self.finalize()
        self.case.refresh_from_db(); self.assertEqual(self.case.status, 'ACTIVE')

    def test_missing_deadline_and_closed_cycle_reject_writes(self):
        self.case.due_at = None
        with self.assertRaises(ValidationError): workflow.ensure_active_appraisal(self.case, self.agent)
        self.case.due_at = timezone.now()+timedelta(days=5)
        cycle = workflow.current_cycle(self.case)
        cycle.completed_at = timezone.now(); cycle.save(update_fields=['completed_at'])
        with self.assertRaises(ValidationError): workflow.ensure_active_appraisal(self.case, self.agent)

    def test_closing_cancels_in_progress_generated_task(self):
        workflow.change_case_status(self.case, self.admin, 'CANCELLED', 'آزمایشی لغو', payload={'version': self.case.version})
        self.task.refresh_from_db()
        self.assertEqual(self.task.status, 'CANCELLED')

    def test_extension_and_legacy_reassignment_update_current_cycle(self):
        due = timezone.now()+timedelta(days=7)
        services.request_extension(self.case, self.admin, due, 'آزمایشی تمدید', {'version': self.case.version})
        self.case.refresh_from_db()
        self.assertEqual(self.case.cycles.get().due_at, due)
        workflow.change_assignee(self.case, self.admin, self.other, due+timedelta(days=1), payload={'version': self.case.version})
        cycle = self.case.cycles.get()
        self.assertEqual(cycle.appraiser, self.other)
        self.assertEqual(cycle.due_at, due+timedelta(days=1))

    def test_custom_appraisal_title_preserves_cycle_and_deadline(self):
        policy=models.WorkflowSettings.load()
        policy.automation_preferences={'task.appraisal': {'title':'بازبینی اطلاعات ملک', 'description':'مشخصات را بررسی کنید.'}}
        policy.save()
        self.task.delete()
        task=services.make_task('',self.agent,self.admin,self.case.due_at,property_case=self.case,
            task_type=Task.TaskType.SITE_VISIT,automation_key='appraisal',automation_context={'code':self.case.code})
        self.assertEqual(task.title,'بازبینی اطلاعات ملک')
        duplicate=services.make_task('',self.agent,self.admin,self.case.due_at,property_case=self.case,
            task_type=Task.TaskType.SITE_VISIT,automation_key='appraisal',automation_context={'code':self.case.code})
        self.assertEqual(task.pk,duplicate.pk)
        new_due=timezone.now()+timedelta(days=10)
        services._sync_assignment_task_deadline(self.case,new_due)
        task.refresh_from_db();self.assertEqual(task.due_at,new_due)
        self.assertEqual(workflow.complete_appraisal_tasks(self.case),1)
        task.refresh_from_db();self.assertEqual(task.status,'COMPLETED')


class PropertyCenteredListingIntegrationTests(TestCase):
    def setUp(self):
        from apps.crm.tests.test_dynamic_commission import DynamicCommissionDatabaseTests
        DynamicCommissionDatabaseTests.setUp(self)
        self.user.groups.add(Group.objects.get_or_create(name='GENERAL_MANAGER')[0])
        from apps.basics.models import MarketingChannel
        MarketingChannel.objects.get_or_create(kind='publish',code='WEBSITE',defaults={'label':'کانال آزمایشی انتشار'})
        self.listing = self.contract.deal.property_file
        self.prop = self.listing.property
        self.prop.review_status = 'APPROVED'; self.prop.status = 'AVAILABLE'
        self.prop.save(update_fields=['review_status', 'status'])
        self.listing.publish_channel='WEBSITE'
        self.listing.save(update_fields=['publish_channel'])

    def test_property_centered_edit_checks_autoresolved_listing_version(self):
        data = {'deal_type': self.listing.deal_type_id, 'version': self.listing.version, 'description': 'آزمایشی نسخه تازه'}
        saved = workflow.save_listing(self.user, data, property_obj=self.prop)
        self.assertEqual(saved.pk, self.listing.pk)
        with self.assertRaises(workflow.CaseVersionConflict):
            workflow.save_listing(self.user, data, property_obj=self.prop)

    def test_new_supply_defaults_to_draft_and_legacy_view_uses_same_policy(self):
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.listings.views import PropertyFileViewSet
        self.listing.status = 'ARCHIVED'; self.listing.save(update_fields=['status'])
        request = APIRequestFactory().post('/', {'property': self.prop.pk, 'dealType': self.listing.deal_type_id, 'dealTypeVersion': self.listing.deal_type_version_id, 'title': 'آزمایشی عرضه مستقل', 'publishChannel': 'WEBSITE', 'terms': self.listing.terms}, format='json')
        force_authenticate(request, self.user)
        response = PropertyFileViewSet.as_view({'post': 'create'})(request)
        self.assertEqual(response.status_code, 201, response.data)
        from apps.listings.models import PropertyFile
        self.assertEqual(PropertyFile.objects.get(pk=response.data['id']).status, 'DRAFT')

from django.test import TransactionTestCase
from unittest import skipUnless
from django.db import connection

@skipUnless(connection.vendor == 'postgresql', 'Requires PostgreSQL row/advisory locks; SQLite is behavior-only.')
class SupplyConcurrencyIntegrationTests(TransactionTestCase):
    setUp = SupplyLifecycleIntegrationTests.setUp

    def test_simultaneous_finalize_has_one_completion_one_conflict(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        from django.db import connections
        barrier = Barrier(2)
        case_id, user_id = self.case.pk, self.agent.pk
        def run():
            connections.close_all()
            case = models.PropertyRegistrationRequest.objects.get(pk=case_id)
            user = User.objects.get(pk=user_id)
            barrier.wait(timeout=10)
            try:
                workflow.submit_property_for_review(case, user, {'version': 1})
                return 'completed'
            except workflow.CaseVersionConflict:
                return 'conflict'
            finally:
                connections.close_all()
        with ThreadPoolExecutor(max_workers=2) as executor:
            outcomes = list(executor.map(lambda _: run(), range(2)))
        self.assertCountEqual(outcomes, ['completed', 'conflict'])
        self.assertEqual(models.PropertyReview.objects.filter(registration_request=self.case).count(), 1)
        self.assertEqual(self.case.cycles.count(), 1)
        self.assertEqual(Task.objects.filter(property_case=self.case, status='COMPLETED').count(), 1)

class GeneratedTaskApiIntegrationTests(TestCase):
    setUp = SupplyLifecycleIntegrationTests.setUp

    def tearDown(self):
        from apps.common.thread_locals import set_current_user
        set_current_user(None)
    def test_task_completion_and_deletion_actions_are_protected(self):
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.tasks.views import TaskViewSet
        factory = APIRequestFactory()
        for method, action in [('post', 'complete'), ('delete', 'destroy')]:
            request = getattr(factory, method)('/')
            force_authenticate(request, self.admin)
            response = TaskViewSet.as_view({method: action})(request, pk=self.task.pk)
            self.assertEqual(response.status_code, 400, response.data)
        self.task.refresh_from_db(); self.assertEqual(self.task.status, 'IN_PROGRESS')

class CorrectionHoldIntegrationTests(TestCase):
    setUp = PropertyCenteredListingIntegrationTests.setUp
    def test_correction_records_only_active_pauses_and_preserves_them_after_completion(self):
        from apps.basics.models import DealType, DealTypeVersion, DealBehavior, DealBehaviorRevision
        from copy import deepcopy
        from apps.listings.models import PropertyFile
        province = Province.objects.create(name='hold-test-province', display_name='آزمایشی')
        city = City.objects.create(name='hold-test-city', display_name='آزمایشی', province=province)
        self.prop.district = District.objects.create(name='hold-test-district', display_name='آزمایشی', city=city)
        self.prop.save(update_fields=['district'])
        active = self.listing
        # Publish only after a real active range covers this district/type and
        # independently assigns the supply to an active member.
        scope = SalesRange.objects.create(name='آزمایشی رنج توقف عرضه')
        scope.deal_types.add(active.deal_type); scope.districts.add(self.prop.district)
        scope.members.add(self.user)
        models.RangeRoute.objects.create(listing=active,deal_type=active.deal_type,district=self.prop.district,
            sales_range=scope,assigned_to=self.user,state='ASSIGNED')
        active.status = 'ACTIVE'; active.assigned_to = self.user
        active.save(update_fields=['status', 'assigned_to'])
        other_type = DealType.objects.create(name='supply-test-other-type', display_name='آزمایشی عرضه متوقف دستی')
        policy = deepcopy(active.deal_type_version.behavior_snapshot)
        policy['commission'] = {'enabled': False}
        behavior = DealBehavior.objects.create(display_name='آزمایشی پایه توقف دستی')
        revision = DealBehaviorRevision.objects.create(behavior=behavior, policy=policy, status='PUBLISHED')
        other_version = DealTypeVersion.objects.create(deal_type=other_type, behavior_revision=revision, status='PUBLISHED', terms_schema=active.deal_type_version.terms_schema)
        manual = PropertyFile.objects.create(property=self.prop, deal_type=other_type, deal_type_version=other_version, title='آزمایشی توقف دستی', status='PAUSED', terms=active.terms, assigned_to=self.user, created_by=self.user)
        case = models.PropertyRegistrationRequest.objects.create(contact=self.contacts[0], assigned_to=self.user, case_owner=self.user, created_by=self.user, lead_status='ACCEPTED', acceptance_status='ACCEPTED', status='COMPLETED', resulting_property=self.prop, due_at=timezone.now()+timedelta(days=5))
        models.PropertyAppraisal.objects.create(registration_request=case, property=self.prop, report_text='آزمایشی گزارش قبلی', is_complete=True)
        workflow.reopen_appraisal(case, self.user, 'آزمایشی اصلاح', {'version': case.version, 'case_owner': self.user.pk, 'assigned_to': self.user.pk, 'due_at': (timezone.now()+timedelta(days=5)).isoformat()})
        case.refresh_from_db()
        self.assertEqual(case.cycles.get(number=2).snapshot['correction_hold']['paused_listing_ids'], [active.pk])
        appraisal = case.appraisal; appraisal.is_complete = True; appraisal.save(update_fields=['is_complete'])
        workflow.submit_property_for_review(case, self.user, {'version': case.version})
        active.refresh_from_db(); manual.refresh_from_db()
        self.assertEqual(active.status, 'PAUSED'); self.assertEqual(manual.status, 'PAUSED')
        self.assertEqual(case.cycles.get(number=2).snapshot['correction_hold']['paused_listing_ids'], [active.pk])

    def test_correction_rejects_unsuccessful_or_active_cases_even_with_approved_property(self):
        case = models.PropertyRegistrationRequest.objects.create(contact=self.contacts[0], assigned_to=self.user, case_owner=self.user, created_by=self.user, lead_status='ACCEPTED', acceptance_status='ACCEPTED', resulting_property=self.prop, due_at=timezone.now()+timedelta(days=5))
        for state in ['CLOSED', 'CANCELLED', 'DUPLICATE', 'ACTIVE']:
            case.status = state; case.save(update_fields=['status'])
            with self.subTest(state=state), self.assertRaises(ValidationError):
                workflow.reopen_appraisal(case, self.user, 'آزمایشی اصلاح', {'version': case.version, 'case_owner': self.user.pk, 'assigned_to': self.user.pk, 'due_at': (timezone.now()+timedelta(days=5)).isoformat()})
        self.assertEqual(case.cycles.count(), 0)
