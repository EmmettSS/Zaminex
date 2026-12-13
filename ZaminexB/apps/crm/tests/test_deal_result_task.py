from datetime import timedelta
from unittest.mock import patch
from django.utils import timezone
from apps.crm import models
from apps.tasks.models import Task
from .test_inquiry_workflow import InquiryFlowBase


class DealResultTaskTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        self.inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent2,
            lead_status='ACCEPTED', acceptance_status='ACCEPTED', needs_confirmed_at=timezone.now())
        self.route_inquiry(self.inquiry, user=self.agent2)
        self.general = self.general_manager('general-result')
        self.intro = models.Introduction.objects.create(inquiry=self.inquiry, property_file=self.listing,
            preference=self.inquiry.preferences.get(), introduced_by=self.agent2,
            buyer_consultant=self.agent2, seller_consultant=self.agent2)
        self.deal = models.Deal.objects.create(inquiry=self.inquiry, introduction=self.intro,
            property_file=self.listing, assigned_to=self.agent2, deal_type_version=self.listing.deal_type_version,
            meeting_at=timezone.now()+timedelta(days=1), meeting_ends_at=timezone.now()+timedelta(days=1,hours=1))

    def general_manager(self, username):
        from django.contrib.auth.models import Group, Permission
        from apps.accounts.models import User, Role, RolePermission
        user=User.objects.create_user(username=username,role='GENERAL_MANAGER')
        group=Group.objects.get_or_create(name='GENERAL_MANAGER')[0]
        user.groups.set([group])
        codes=['deal.view','deal.manage','contract.view','contract.manage']
        group.permissions.add(*Permission.objects.filter(codename__in=codes))
        role=Role.objects.get(code='GENERAL_MANAGER')
        role.permissions.add(*RolePermission.objects.filter(code__in=codes))
        return user

    def sync(self):
        from apps.crm.services.inquiry_work_tasks import sync_deal_result_task
        return sync_deal_result_task(self.deal, self.agent2)

    def test_result_task_goes_to_authorized_manager_and_is_idempotent(self):
        task=self.sync()
        self.assertIsNotNone(task)
        self.assertEqual(task.assigned_to_id,self.agent2.pk)
        self.assertEqual(task.workflow_deal_id,self.deal.pk)
        self.assertEqual(task.workflow_purpose,Task.WorkflowPurpose.NEGOTIATION)
        self.assertEqual(task.due_at,self.deal.meeting_ends_at)
        self.assertEqual(self.sync().pk,task.pk)

    def test_no_permission_does_not_create_task(self):
        with patch('apps.accounts.permissions.has_permission',return_value=False):
            self.assertIsNone(self.sync())
        self.assertFalse(Task.objects.filter(workflow_deal=self.deal).exists())

    def test_finished_or_cancelled_meeting_resolves_task(self):
        task=self.sync()
        self.deal.meeting_at=None
        self.deal.meeting_ends_at=None
        self.sync()
        task.refresh_from_db()
        self.assertEqual(task.status,Task.Status.CANCELLED)

    def test_reschedule_updates_same_task_due(self):
        task=self.sync()
        self.deal.meeting_ends_at+=timedelta(days=2)
        self.assertEqual(self.sync().pk,task.pk)
        task.refresh_from_db()
        self.assertEqual(task.due_at,self.deal.meeting_ends_at)

    def test_out_of_contract_scope_does_not_create_task(self):
        from django.core.exceptions import PermissionDenied
        self.deal.stage='AGREED'
        with patch('apps.crm.services.access.require_contract_management', side_effect=PermissionDenied):
            self.assertIsNone(self.sync())
        self.assertFalse(Task.objects.filter(workflow_deal=self.deal).exists())

    def test_revoked_permission_cancels_existing_task(self):
        task=self.sync()
        with patch('apps.accounts.permissions.has_permission',return_value=False):
            self.assertIsNone(self.sync())
        task.refresh_from_db()
        self.assertEqual(task.status,Task.Status.CANCELLED)

    def test_agreement_completes_result_work(self):
        from apps.crm.services.inquiry_work_tasks import complete_negotiation_work
        task=self.sync()
        complete_negotiation_work(self.deal,self.gm)
        task.refresh_from_db()
        self.assertEqual(task.status,Task.Status.COMPLETED)

    def test_existing_system_manager_task_is_replaced_by_general_manager(self):
        self.deal.stage='AGREED'
        task=Task.objects.create(title='آزمایشی',assigned_to=self.gm,created_by=self.gm,inquiry=self.inquiry,
            workflow_deal=self.deal,source='workflow',workflow_purpose='CONTRACT_PREP',due_date=timezone.localdate())
        replacement=self.sync()
        self.assertEqual(replacement.assigned_to_id,self.general.pk)
        task.refresh_from_db()
        self.assertEqual(task.status,'CANCELLED')

    def test_no_general_manager_means_no_fallback_to_system_manager(self):
        self.deal.stage='AGREED'
        self.general.is_active=False
        self.general.save(update_fields=['is_active'])
        self.assertIsNone(self.sync())
        self.assertFalse(Task.objects.filter(workflow_deal=self.deal).exists())

    def test_shared_contract_work_for_all_general_managers_closes_together(self):
        from apps.crm.services.inquiry_work_tasks import resolve_deal_tasks
        other=self.general_manager('other-general-result')
        self.deal.stage='AGREED'
        self.sync()
        tasks=Task.objects.filter(workflow_deal=self.deal,workflow_purpose='CONTRACT_PREP')
        self.assertEqual(set(tasks.values_list('assigned_to_id',flat=True)),{self.general.pk,other.pk})
        self.sync()
        self.assertEqual(tasks.count(),2)
        resolve_deal_tasks(self.deal,['CONTRACT_PREP'],actor=other)
        self.assertFalse(tasks.filter(status__in=['PENDING','IN_PROGRESS']).exists())
        self.assertEqual(tasks.filter(status='COMPLETED').count(),2)
