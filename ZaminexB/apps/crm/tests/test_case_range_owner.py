from datetime import timedelta
from unittest.mock import patch
from django.test import TestCase
from django.contrib.auth.models import Group, Permission
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import PermissionDenied, ValidationError
from django.utils import timezone
from apps.accounts.models import User, SalesRange, ScopeTransferHistory
from apps.crm import models, services
from apps.crm.services import supply_workflow as workflow
from apps.followups.models import FollowUp, FollowUpStatus
from apps.tasks.models import Task
from apps.common.testing import CRMAPIClient


class CaseRangeOwnerTests(TestCase):
    def grant(self, user, *codes):
        group = Group.objects.create(name=f'case-range-{user.pk}-{Group.objects.count()}')
        for code in codes:
            permission, _ = Permission.objects.get_or_create(content_type=ContentType.objects.get_for_model(User), codename=code, defaults={'name': code})
            group.permissions.add(permission)
        user.groups.add(group)
        return group

    def setUp(self):
        self.manager = User.objects.create_user(username='range-change-manager')
        self.manager.groups.add(Group.objects.get_or_create(name='RANGE_MANAGER')[0])
        self.grants = self.grant(self.manager, 'case.assign_owner', 'case.view')
        self.old = User.objects.create_user(username='old-agent')
        self.new = User.objects.create_user(username='new-agent')
        self.grant(self.old, 'case.appraise', 'case.view')
        self.grant(self.new, 'case.appraise', 'case.view')
        self.source = SalesRange.objects.create(name='آزمایشی مبدأ')
        self.target = SalesRange.objects.create(name='آزمایشی مقصد')
        self.outside = SalesRange.objects.create(name='آزمایشی خارج قلمرو')
        for scope in [self.source, self.target]: scope.managers.add(self.manager)
        self.source.members.add(self.old)
        self.target.members.add(self.new)
        self.outside.members.add(self.new, self.manager)
        self.contact = models.Contact.objects.create(full_name='مالک آزمایشی', created_by=self.manager)
        self.case = models.PropertyRegistrationRequest.objects.create(contact=self.contact, created_by=self.manager, sales_range=self.source, assigned_to=self.old, case_owner=self.old, lead_status='ACCEPTED', acceptance_status='ACCEPTED', status='ACTIVE', due_at=timezone.now()+timedelta(days=2))
        self.task = services.make_task(f'کارشناسی ملک {self.case.code}', self.old, self.manager, self.case.due_at, property_case=self.case, status=Task.Status.IN_PROGRESS)
        self.followup_task = Task.objects.create(title='پیگیری آزمایشی', assigned_to=self.old, created_by=self.manager, property_case=self.case, due_date=timezone.localdate())
        self.followup = FollowUp.objects.create(title='پیگیری آزمایشی', contact=self.contact, contact_name=self.contact.full_name, consultant=self.old, property_case=self.case, scheduled_at=self.case.due_at, linked_task=self.followup_task)
        self.client = CRMAPIClient(); self.client.force_authenticate(self.manager)

    def payload(self, **values):
        return {'version':self.case.version, 'sales_range':self.target.pk, 'case_owner':self.new.pk, 'assigned_to':self.new.pk, 'due_at':(timezone.now()+timedelta(days=3)).isoformat(), 'reason':'انتقال آزمایشی', **values}

    def change(self, **values):
        data = self.payload(**values)
        return workflow.change_case_owner(self.case, self.manager, self.new, data['reason'], data)

    def test_atomic_transfer_history_cycle_tasks_followup_and_dispatch(self):
        with patch.object(workflow, 'notify_workflow_event') as notify, patch('apps.crm.services.sms_notifications.queue_assignment') as sms: self.change()
        self.case.refresh_from_db(); self.task.refresh_from_db(); self.followup.refresh_from_db(); self.followup_task.refresh_from_db()
        self.assertEqual(self.case.sales_range_id,self.target.pk)
        self.assertEqual(self.case.assigned_to_id,self.new.pk)
        self.assertEqual(self.case.case_owner_id,self.new.pk)
        self.assertEqual(self.case.version,2)
        self.assertEqual(self.case.cycles.get().appraiser_id,self.new.pk)
        self.assertEqual(self.task.status,'CANCELLED')
        self.assertEqual(self.followup.consultant_id,self.new.pk)
        self.assertEqual(self.followup_task.assigned_to_id,self.new.pk)
        self.assertEqual(Task.objects.get(appraisal_cycle__case=self.case,status='IN_PROGRESS').assigned_to_id,self.new.pk)
        transfer=ScopeTransferHistory.objects.get(subject_id=self.case.pk)
        self.assertEqual((transfer.from_sales_range_id,transfer.to_sales_range_id),(self.source.pk,self.target.pk))
        self.assertTrue(self.case.assignment_history.filter(action='SCOPE_TRANSFERRED',actor=self.manager).exists())
        notify.assert_called_once(); self.assertEqual(notify.call_args.args[0],[self.new]); sms.assert_called_once()

    def test_manager_multiple_ranges_options_and_api(self):
        response=self.client.get(f'/crm/api/property-cases/{self.case.pk}/owner-options/')
        self.assertEqual(response.status_code,200,response.content)
        self.assertEqual({row['id'] for row in response.data},{self.source.pk,self.target.pk})
        self.assertEqual(next(row for row in response.data if row['id']==self.target.pk)['staff'][0]['id'],self.new.pk)
        response=self.client.post(f'/crm/api/property-cases/{self.case.pk}/change-owner/',self.payload(),format='json')
        self.assertEqual(response.status_code,200,response.content)
        self.assertEqual(response.data['sales_range'],self.target.pk)
        from apps.notifications.models import Notification
        self.assertTrue(Notification.objects.filter(user=self.new,metadata__event_kind='property_reassigned').exists())

    def test_internal_manager_requires_permission(self):
        self.manager.groups.add(Group.objects.get_or_create(name='INTERNAL_MANAGER')[0])
        self.assertEqual(workflow.case_owner_ranges(self.case,self.manager).count(),3)
        self.manager.groups.clear()
        internal = Group.objects.get(name='INTERNAL_MANAGER'); internal.permissions.clear()
        self.manager.groups.add(internal)
        self.assertFalse(workflow.case_owner_ranges(self.case,self.manager).exists())
        with self.assertRaises(PermissionDenied): self.change()
        self.case.refresh_from_db(); self.assertEqual(self.case.sales_range_id,self.source.pk)

    def test_outside_range_membership_does_not_grant_transfer(self):
        with self.assertRaises((PermissionDenied,ValidationError)): self.change(sales_range=self.outside.pk)
        self.case.refresh_from_db(); self.assertEqual(self.case.sales_range_id,self.source.pk)
        self.assertFalse(ScopeTransferHistory.objects.filter(subject_id=self.case.pk).exists())

    def test_wrong_range_and_revoked_expert_permission(self):
        self.target.members.remove(self.new)
        with self.assertRaises(ValidationError): self.change()
        self.target.members.add(self.new); self.new.groups.clear()
        with self.assertRaises(ValidationError): self.change()

    def test_invalid_due_rolls_back_range_and_history(self):
        with self.assertRaises(ValidationError): self.change(due_at=(timezone.now()-timedelta(days=1)).isoformat())
        self.case.refresh_from_db(); self.assertEqual(self.case.sales_range_id,self.source.pk)
        self.assertFalse(ScopeTransferHistory.objects.filter(subject_id=self.case.pk).exists())
        self.assertFalse(self.case.assignment_history.filter(action='SCOPE_TRANSFERRED').exists())

    def test_stale_version_and_revoked_destination_scope(self):
        with self.assertRaises(workflow.CaseVersionConflict): self.change(version=0)
        self.target.managers.remove(self.manager)
        with self.assertRaises((PermissionDenied,ValidationError)): self.change()

    def test_completed_followup_stays_with_old_expert(self):
        self.followup.status='completed'; self.followup.save(); self.change(); self.followup.refresh_from_db()
        self.assertEqual(self.followup.consultant_id,self.old.pk)

    def test_inactive_target_and_source_outside_scope(self):
        self.target.is_active=False; self.target.save(update_fields=['is_active'])
        with self.assertRaises(ValidationError): self.change()
        self.target.is_active=True; self.target.save(update_fields=['is_active'])
        self.source.managers.remove(self.manager)
        with self.assertRaises(PermissionDenied): self.change()

    def test_same_range_direct_request_cannot_bypass_staff_scope(self):
        data=self.payload(sales_range=self.source.pk)
        with self.assertRaises(ValidationError):
            workflow.change_case_owner(self.case,self.manager,self.new,data['reason'],data)
        data.pop('sales_range')
        with self.assertRaises(ValidationError):
            workflow.change_case_owner(self.case,self.manager,self.new,data['reason'],data)

    def test_same_expert_in_two_ranges_keeps_one_task_and_sends_referral(self):
        self.target.members.add(self.old)
        data=self.payload(case_owner=self.old.pk,assigned_to=self.old.pk)
        with patch('apps.crm.services.sms_notifications.queue_assignment') as sms:
            workflow.change_case_owner(self.case,self.manager,self.old,data['reason'],data)
        sms.assert_called_once()
        self.assertEqual(Task.objects.filter(appraisal_cycle__case=self.case,status='IN_PROGRESS').count(),1)

    def test_read_only_manager_cannot_fetch_candidates_or_post(self):
        self.manager.groups.clear()
        self.grant(self.manager,'case.view')
        for suffix in ['owner-options','assignable-staff']:
            response=self.client.get(f'/crm/api/property-cases/{self.case.pk}/{suffix}/')
            self.assertEqual(response.status_code,200,response.content)
            self.assertEqual(response.data,[])
        response=self.client.post(f'/crm/api/property-cases/{self.case.pk}/change-owner/',self.payload(),format='json')
        self.assertEqual(response.status_code,403,response.content)


    def test_close_cancels_linked_work_and_rejects_fresh_followup(self):
        from apps.crm.services.followup_workflow import create_follow_up

        self.grant(self.manager, "followup.manage", "case.assign")
        workflow.change_case_status(self.case, self.manager, "CLOSED", reason="پایان آزمایشی")
        self.followup.refresh_from_db()
        self.followup_task.refresh_from_db()
        self.assertEqual(self.followup.status, FollowUpStatus.CANCELLED)
        self.assertEqual(self.followup_task.status, Task.Status.CANCELLED)
        self.assertEqual(self.followup.resolved_by_id, self.manager.pk)
        with self.assertRaisesMessage(ValidationError, "برای پرونده بسته امکان ادامه پیگیری وجود ندارد."):
            create_follow_up(self.manager, {
                "property_case": self.case,
                "title": "پیگیری آزمایشی",
                "scheduled_at": timezone.now() + timedelta(days=1),
            })

    def test_legacy_assignee_change_moves_open_followup_and_linked_task(self):
        self.source.members.add(self.new)
        self.grant(self.manager, "case.assign_appraiser")
        workflow.change_assignee(
            self.case, self.manager, self.new, timezone.now() + timedelta(days=1),
            payload={"version": self.case.version},
        )
        self.followup.refresh_from_db()
        self.followup_task.refresh_from_db()
        self.assertEqual(self.followup.consultant_id, self.new.pk)
        self.assertEqual(self.followup_task.assigned_to_id, self.new.pk)

    def test_acceptance_only_completes_workflow_intake_task_for_case(self):
        self.case.lead_status = models.LeadStatus.PENDING
        self.case.save(update_fields=["lead_status"])
        title = f"بررسی سرنخ {self.case.code}"
        tasks = [
            Task.objects.create(title=title, property_case=case, source=source,
                assigned_to=self.manager, created_by=self.manager, due_date=timezone.localdate())
            for case, source in (
                (self.case, Task.Source.WORKFLOW),
                (self.case, Task.Source.MANUAL),
                (None, Task.Source.WORKFLOW),
            )
        ]
        services.accept_lead(self.case, self.manager, {"version": self.case.version})
        for task in tasks:
            task.refresh_from_db()
        self.assertEqual([task.status for task in tasks], [
            Task.Status.COMPLETED, Task.Status.PENDING, Task.Status.PENDING,
        ])
