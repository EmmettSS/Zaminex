from datetime import timedelta
from django.utils import timezone
from apps.crm import models
from apps.crm.tests.test_inquiry_workflow import InquiryFlowBase
from apps.tasks.models import Task


class MainInquiryWorkTests(InquiryFlowBase):
    def create_accepted_inquiry(self):
        """Use a real need/range assignment, never the removed global owner path."""
        from apps.crm.services.range_routing import sync_inquiry_routes, decide_route
        inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent2,
            lead_status='ACCEPTED', acceptance_status='ACCEPTED',
            needs_confirmed_at=timezone.now(), due_at=timezone.now()+timedelta(days=3))
        preference = models.InquiryPreference.objects.create(
            inquiry=inquiry, deal_type=self.deal_type, max_amount=1500000, min_area=80)
        preference.districts.add(self.district)
        sync_inquiry_routes(inquiry.pk, self.gm)
        route = inquiry.range_routes.get()
        decide_route(route.pk, self.gm, version=route.version, assigned_to_id=self.agent2.pk)
        inquiry.refresh_from_db()
        return inquiry

    def search_task(self, inquiry):
        return inquiry.responsibilities.get(active=True).task

    def test_assignment_creates_one_need_range_task_and_sync_is_idempotent(self):
        from apps.crm.services.inquiry_work_tasks import sync_main_inquiry_task
        inquiry = self.create_accepted_inquiry()
        task = self.search_task(inquiry)
        self.assertEqual(task.workflow_purpose, 'INQUIRY_ROUTE')
        self.assertEqual(task.assigned_to, self.agent2)
        sync_main_inquiry_task(inquiry, self.gm)
        self.assertEqual(self.search_task(inquiry).pk, task.pk)
        self.assertEqual(Task.objects.filter(inquiry=inquiry, workflow_purpose='INQUIRY_ROUTE',
            status__in=['PENDING', 'IN_PROGRESS']).count(), 1)
        self.assertFalse(Task.objects.filter(inquiry=inquiry, workflow_purpose='MAIN_INQUIRY').exists())

    def test_terminal_closure_cancels_need_work_but_preserves_manual(self):
        from apps.crm.services.supply_workflow import change_case_status
        inquiry = self.create_accepted_inquiry()
        manual = Task.objects.create(title='کار دستی', inquiry=inquiry, created_by=self.gm,
            assigned_to=self.agent2, task_type=Task.TaskType.CONTRACT, due_date=timezone.localdate())
        change_case_status(inquiry, self.gm, 'CLOSED', reason='آزمایشی', payload={'version': inquiry.version})
        main = self.search_task(inquiry)
        self.assertEqual(main.status, Task.Status.CANCELLED)
        self.assertIsNone(main.completed_at)
        manual.refresh_from_db()
        self.assertEqual(manual.status, Task.Status.PENDING)

    def test_reassignment_replaces_only_automatic_responsibility_work(self):
        from apps.crm.services.range_routing import decide_route
        inquiry = self.create_accepted_inquiry()
        old = self.search_task(inquiry)
        manual = Task.objects.create(title=f'تکمیل نیاز متقاضی {inquiry.code}', inquiry=inquiry,
            created_by=self.gm, assigned_to=self.agent2, due_date=timezone.localdate())
        route = inquiry.range_routes.get()
        decide_route(route.pk, self.gm, version=route.version, assigned_to_id=self.agent.pk)
        task = self.search_task(inquiry)
        self.assertEqual(task.assigned_to, self.agent)
        self.assertNotEqual(task.pk, old.pk)
        self.assertEqual(Task.objects.filter(inquiry=inquiry, workflow_purpose='INQUIRY_ROUTE',
            status__in=['PENDING', 'IN_PROGRESS']).count(), 1)
        old.refresh_from_db(); manual.refresh_from_db()
        self.assertEqual(old.status, 'CANCELLED')
        self.assertEqual(manual.status, 'PENDING')
        self.assertEqual(manual.assigned_to, self.agent2)

    def test_deal_resolution_is_exact_and_never_matches_manual_type(self):
        from apps.crm.services.inquiry_work_tasks import resolve_deal_tasks
        inquiry = self.create_accepted_inquiry()
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=self.listing)
        deal = models.Deal.objects.create(inquiry=inquiry, introduction=intro, property_file=self.listing,
            assigned_to=self.agent2, deal_type_version=self.sale_version)
        manual = Task.objects.create(title='دستی', inquiry=inquiry, created_by=self.gm,
            due_date=timezone.localdate(), task_type='CONTRACT')
        automatic = Task.objects.create(title='آزمایشی', inquiry=inquiry, created_by=self.gm,
            due_date=timezone.localdate(), task_type='CONTRACT', source='workflow',
            workflow_purpose='CONTRACT_PREP', workflow_deal=deal, status='IN_PROGRESS')
        resolve_deal_tasks(deal, ['CONTRACT_PREP'], actor=self.gm)
        automatic.refresh_from_db(); manual.refresh_from_db()
        self.assertEqual(automatic.status, 'COMPLETED')
        self.assertEqual(manual.status, 'PENDING')

    def pending_deal(self):
        inquiry = self.create_accepted_inquiry()
        inquiry.needs_confirmed_at = timezone.now()
        inquiry.save(update_fields=['needs_confirmed_at'])
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=self.listing)
        deal = models.Deal.objects.create(inquiry=inquiry, introduction=intro, property_file=self.listing,
            assigned_to=self.agent2, deal_type_version=self.sale_version)
        models.ContractVersionConfiguration.objects.create(deal_type_version=self.sale_version, result_only=True)
        return deal

    def test_result_only_success_applies_complete_policy_honestly(self):
        from apps.crm.services.inquiry_workflow import succeed_deal
        deal = self.pending_deal()
        untouched = Task.objects.create(title='دستی مالی', inquiry=deal.inquiry, created_by=self.gm,
            due_date=timezone.localdate(), task_type='CONTRACT')
        succeed_deal(deal.pk, self.gm, {'version': deal.version, 'result_notes': 'موفق آزمایشی'})
        deal.inquiry.refresh_from_db(); untouched.refresh_from_db()
        self.assertEqual(deal.inquiry.status, 'COMPLETED')
        self.assertEqual(self.search_task(deal.inquiry).status, 'COMPLETED')
        self.assertEqual(untouched.status, 'PENDING')
        deal.refresh_from_db()
        _, changed = succeed_deal(deal.pk, self.gm, {'version': deal.version, 'result_notes': 'موفق آزمایشی'})
        self.assertFalse(changed)

    def test_result_only_failure_requires_next_action_then_keeps_request_open(self):
        from django.core.exceptions import ValidationError
        from apps.crm.services.inquiry_workflow import close_deal
        deal = self.pending_deal()
        with self.assertRaises(ValidationError):
            close_deal(deal.pk, self.gm, {'version': deal.version, 'reason': 'عدم توافق'})
        deal.refresh_from_db(); self.assertEqual(deal.stage, 'NEGOTIATION')
        close_deal(deal.pk, self.gm, {'version': deal.version, 'reason': 'عدم توافق',
            'next_action': 'CONTINUE_SEARCH', 'followup_at': (timezone.now()+timedelta(days=1)).isoformat()})
        deal.inquiry.refresh_from_db()
        self.assertEqual(deal.inquiry.status, 'ACTIVE')
        self.assertEqual(Task.objects.filter(inquiry=deal.inquiry, workflow_purpose='CONTINUE_SEARCH', status='PENDING').count(), 1)

    def test_new_introduction_completes_continue_search_without_touching_manual(self):
        from apps.crm.services.inquiry_workflow import close_deal
        from apps.crm.services.range_work import complete_introduction_search
        from apps.followups.models import FollowUp
        deal = self.pending_deal()
        original = deal.introduction
        original.preference = deal.inquiry.preferences.get()
        original.preference_id_snapshot = original.preference.pk
        original.buyer_consultant = self.agent2
        original.save(update_fields=['preference','preference_id_snapshot','buyer_consultant'])
        close_deal(deal.pk, self.gm, {'version':deal.version,'reason':'عدم توافق',
            'next_action':'CONTINUE_SEARCH','followup_at':(timezone.now()+timedelta(days=1)).isoformat()})
        work = Task.objects.get(inquiry=deal.inquiry,workflow_purpose='CONTINUE_SEARCH',status='PENDING')
        followup = FollowUp.objects.get(linked_task=work)
        manual = Task.objects.create(title='دستی مستقل',inquiry=deal.inquiry,created_by=self.gm,
            due_date=timezone.localdate(),task_type='CONTRACT',source='manual')
        old = deal.introduction
        old.status='CLOSED';old.save(update_fields=['status'])
        intro=models.Introduction.objects.create(inquiry=deal.inquiry,property_file=deal.property_file,
            preference=old.preference,preference_id_snapshot=old.preference_id_snapshot,
            introduced_by=self.agent2,buyer_consultant=self.agent2)
        complete_introduction_search(intro,self.agent2)
        work.refresh_from_db();followup.refresh_from_db();manual.refresh_from_db()
        self.assertEqual(work.status,'COMPLETED')
        self.assertEqual(followup.status,'completed')
        self.assertEqual(manual.status,'PENDING')

    def test_cancel_draft_restores_negotiation_without_resurrecting_search(self):
        from apps.crm.services.inquiry_workflow import cancel_contract_draft
        deal = self.pending_deal()
        search = self.search_task(deal.inquiry)
        original_status = search.status
        deal.stage = 'CONTRACT'; deal.save(update_fields=['stage'])
        contract = models.Contract.objects.create(deal=deal, deal_type_version=self.sale_version, created_by=self.gm)
        cancel_contract_draft(contract.pk, self.gm, {'version': contract.version, 'reason': 'بازگشت آزمایشی'})
        deal.refresh_from_db(); search.refresh_from_db()
        self.assertEqual(deal.stage, 'NEGOTIATION')
        self.assertEqual(self.search_task(deal.inquiry).pk, search.pk)
        self.assertEqual(search.status, original_status)
        self.assertFalse(Task.objects.filter(inquiry=deal.inquiry, workflow_purpose='MAIN_INQUIRY').exists())

    def test_success_keep_policy_leaves_need_and_other_introduction_work_open(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import succeed_deal
        self.sale_version = dynamic_version_fixture(self.deal_type, 'SALE', policy_overrides={'inquiry': 'keep'})
        deal = self.pending_deal()
        other = Task.objects.create(title='معرفی مستقل آزمایشی', inquiry=deal.inquiry, source='workflow',
            workflow_purpose='INTRO_COORDINATION', created_by=self.gm, due_date=timezone.localdate())
        succeed_deal(deal.pk, self.gm, {'version':deal.version, 'result_notes':'موفق آزمایشی'})
        deal.inquiry.refresh_from_db(); other.refresh_from_db()
        self.assertEqual(deal.inquiry.status, 'ACTIVE')
        self.assertIn(self.search_task(deal.inquiry).status, ['PENDING', 'IN_PROGRESS'])
        self.assertEqual(other.status, 'PENDING')

    def test_reopen_creates_fresh_need_work_without_reviving_viewing(self):
        from apps.crm.services.supply_workflow import change_case_status
        inquiry = self.create_accepted_inquiry()
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=self.listing)
        viewing_task = Task.objects.create(title='بازدید آزمایشی', source='workflow',
            inquiry=inquiry, created_by=self.gm, due_date=timezone.localdate())
        viewing = models.Viewing.objects.create(introduction=intro, assigned_to=self.agent2,
            scheduled_at=timezone.now()+timedelta(days=1), task=viewing_task)
        old_main = self.search_task(inquiry)
        change_case_status(inquiry, self.gm, 'CLOSED', reason='بستن آزمایشی', payload={'version':inquiry.version})
        change_case_status(inquiry, self.gm, 'REOPEN', reason='بازگشایی آزمایشی', payload={'version':inquiry.version})
        self.assertEqual(inquiry.status, 'ACTIVE')
        active = Task.objects.filter(inquiry=inquiry, workflow_purpose='INQUIRY_ROUTE', status__in=['PENDING','IN_PROGRESS'])
        self.assertEqual(active.count(), 1)
        main = active.get()
        self.assertNotEqual(main.pk, old_main.pk)
        self.assertEqual(main.assigned_to, self.agent2)
        self.assertIn(main.status, ['PENDING', 'IN_PROGRESS'])
        old_main.refresh_from_db(); viewing.refresh_from_db(); viewing_task.refresh_from_db()
        self.assertEqual(old_main.status, 'CANCELLED')
        self.assertEqual(viewing.result, 'CANCELLED')
        self.assertEqual(viewing_task.status, 'CANCELLED')
        change_case_status(inquiry, self.gm, 'ACTIVE', payload={'version':inquiry.version})
        self.assertEqual(active.count(), 1)

    def test_reopen_preserves_completed_responsibility_history(self):
        from apps.crm.services.supply_workflow import change_case_status
        inquiry = self.create_accepted_inquiry()
        task = self.search_task(inquiry)
        completed_at = timezone.now()
        Task.objects.filter(pk=task.pk).update(status='COMPLETED', completed_at=completed_at)
        change_case_status(inquiry, self.gm, 'CLOSED', reason='بستن آزمایشی', payload={'version': inquiry.version})
        change_case_status(inquiry, self.gm, 'REOPEN', reason='بازگشایی آزمایشی', payload={'version': inquiry.version})
        current = self.search_task(inquiry)
        self.assertEqual(current.pk, task.pk)
        self.assertEqual(current.status, 'COMPLETED')
        self.assertEqual(current.completed_at, completed_at)
        self.assertFalse(Task.objects.filter(inquiry=inquiry,
            workflow_purpose='INQUIRY_ROUTE', status__in=['PENDING', 'IN_PROGRESS']).exists())

    def test_global_extension_rejected_without_changing_need_or_manual_deadlines(self):
        from django.core.exceptions import ValidationError
        from apps.crm.services import request_extension
        inquiry = self.create_accepted_inquiry()
        task = self.search_task(inquiry)
        manual = Task.objects.create(title=f'تکمیل نیاز متقاضی {inquiry.code}', inquiry=inquiry,
            created_by=self.gm, assigned_to=self.agent2, due_date=timezone.localdate(), due_at=inquiry.due_at)
        old_due = inquiry.due_at
        task_due = task.due_at
        with self.assertRaisesMessage(ValidationError, 'کل درخواست'):
            request_extension(inquiry, self.gm, timezone.now()+timedelta(days=7),
                'تمدید آزمایشی', payload={'version': inquiry.version})
        task.refresh_from_db(); manual.refresh_from_db(); inquiry.refresh_from_db()
        self.assertEqual(inquiry.due_at, old_due)
        self.assertEqual(manual.due_at, old_due)
        self.assertEqual(task.due_at, task_due)
