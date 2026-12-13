from unittest.mock import Mock, patch
from django.test import SimpleTestCase
from django.utils import timezone
from django.db.models.query import QuerySet
from apps.crm import models
from apps.crm.views import InquiryViewSet
from apps.accounts.models import User
from apps.tasks.models import Task
from apps.followups.models import FollowUp


class TimelineActivityPairsTests(SimpleTestCase):
    def events(self, subject, histories=(), tasks=(), followups=(), reviews=(), transitions=()):
        view = InquiryViewSet()
        view.get_object = Mock(return_value=subject)
        view.check_view = Mock()
        view.paginate_queryset = Mock(return_value=None)
        rows = {models.AssignmentHistory: histories, Task: tasks, FollowUp: followups, models.PropertyReview:reviews, models.StageTransitionHistory:transitions}
        with patch('apps.crm.views.exact_deadline', return_value=None), patch('apps.crm.services.read_access.resource_read_queryset', side_effect=lambda cls, user: ({ 'TaskViewSet': Task, 'FollowUpViewSet': FollowUp, 'IntroductionViewSet': models.Introduction, 'ViewingViewSet': models.Viewing, 'DealViewSet': models.Deal, 'ContractViewSet': models.Contract }[cls.__name__]).objects.all()), patch.object(QuerySet, '__iter__', lambda qs: iter(rows.get(qs.model, ()))):
            return view.timeline(Mock()).data

    def test_visible_followup_replaces_its_linked_task_in_both_cases(self):
        now = timezone.now()
        task = Task(pk=12, title='آزمایشی', updated_at=now, status='PENDING')
        consultant = User(pk=2, username='staff4', first_name='کیمیا', last_name='یزدانی')
        consultant._state.fields_cache['consultant_profile'] = None
        followup = FollowUp(pk=13, title='آزمایشی', updated_at=now, linked_task_id=12, consultant=consultant)
        for cls in (models.Inquiry, models.PropertyRegistrationRequest):
            with self.subTest(subject=cls.__name__):
                subject = cls(pk=6, code='آزمایشی', created_at=now)
                events = self.events(subject, tasks=[task], followups=[followup])
                self.assertNotIn('task-12', [row['id'] for row in events])
                self.assertIn('followup-13', [row['id'] for row in events])

    def test_task_survives_when_followup_is_not_readable(self):
        now = timezone.now()
        subject = models.Inquiry(pk=6, code='آزمایشی', created_at=now)
        task = Task(pk=12, title='آزمایشی', updated_at=now, status='PENDING')
        self.assertIn('task-12', [row['id'] for row in self.events(subject, tasks=[task])])

    def test_distinct_unlinked_tasks_are_preserved(self):
        now = timezone.now()
        subject = models.Inquiry(pk=6, code='آزمایشی', created_at=now)
        tasks = [Task(pk=pk, title='آزمایشی', updated_at=now, status='PENDING') for pk in (12, 14)]
        self.assertEqual(sum(row['type'] == 'task' for row in self.events(subject, tasks=tasks)), 2)

    def test_responsibility_is_visible_for_old_separate_history(self):
        now = timezone.now()
        subject = models.PropertyRegistrationRequest(pk=6, code='آزمایشی', created_at=now)
        histories = [models.AssignmentHistory(pk=pk, action='REASSIGNED', responsibility=kind, created_at=now) for pk, kind in [(1, 'APPRAISER'), (2, 'CASE_OWNER')]]
        events = self.events(subject, histories=histories)
        titles = [row['title'] for row in events if row['type'].startswith('assignment.')]
        self.assertEqual(set(titles), {'تغییر مسئول کارشناسی', 'تغییر مسئول پرونده'})

    def test_synchronizing_same_operation_does_not_write_second_history(self):
        from apps.crm.services.supply_workflow import sync_case_responsible
        case = Mock(case_owner=Mock())
        with patch('apps.crm.models.AssignmentHistory.objects.create') as create, patch('apps.crm.services.supply_workflow.current_cycle'):
            sync_case_responsible(case, Mock(), Mock(), record_history=False)
        create.assert_not_called()
        case.save.assert_called_once()


    def completion_fixture(self, *, human=False, pk=10):
        now = timezone.now()
        actor = User(pk=2, username='آزمایشی', first_name='کارشناس')
        actor._state.fields_cache['consultant_profile'] = None
        reason = 'تأیید خودکار پس از تکمیل معتبر کارشناسی'
        review = models.PropertyReview(pk=pk, version=pk, decision='APPROVED',
            submitted_at=now, reviewed_at=now, submitted_by=actor,
            reviewed_by=actor if human else None, reason=reason)
        transition = models.StageTransitionHistory(pk=pk, from_stage='appraisal',to_stage='completed',
            changed_at=now, changed_by=actor, reason=reason, operation_id=f'appraisal-review:{pk}')
        return review, transition

    def test_automatic_appraisal_completion_has_one_clear_event(self):
        review, transition = self.completion_fixture()
        transition.operation_id = ''  # Historical records used no operation identifier.
        subject = models.PropertyRegistrationRequest(pk=6, code='آزمایشی',created_at=review.submitted_at)
        events = self.events(subject,reviews=[review],transitions=[transition])
        self.assertEqual([row['type'] for row in events].count('appraisal.completed'),1)
        self.assertFalse(any(row['type'] in ('review.submitted','review.decided','stage.changed') for row in events))

    def test_manual_review_preserves_submission_decision_and_stage(self):
        review, transition = self.completion_fixture(human=True)
        subject = models.PropertyRegistrationRequest(pk=6,code='آزمایشی',created_at=review.submitted_at)
        types = {row['type'] for row in self.events(subject,reviews=[review],transitions=[transition])}
        self.assertTrue({'review.submitted','review.decided','stage.changed'} <= types)
        self.assertNotIn('appraisal.completed',types)

    def test_separate_completions_and_unrelated_stage_survive(self):
        one, stage = self.completion_fixture(pk=10)
        two, other = self.completion_fixture(pk=11)
        unrelated = models.StageTransitionHistory(pk=12,from_stage='lead',to_stage='reception',reason='اقدام مستقل',changed_at=one.reviewed_at)
        subject = models.PropertyRegistrationRequest(pk=6,code='آزمایشی',created_at=one.submitted_at)
        events=self.events(subject,reviews=[one,two],transitions=[stage,other,unrelated])
        self.assertEqual(sum(row['type']=='appraisal.completed' for row in events),2)
        self.assertIn('stage-12',[row['id'] for row in events])

    def test_stage_without_its_automatic_review_is_not_hidden(self):
        review, stage = self.completion_fixture()
        subject = models.PropertyRegistrationRequest(pk=6,code='آزمایشی',created_at=review.submitted_at)
        self.assertIn('stage-10',[row['id'] for row in self.events(subject,transitions=[stage])])


    def test_ambiguous_legacy_stage_remains_visible(self):
        one, stage = self.completion_fixture(pk=10)
        two, _ = self.completion_fixture(pk=11)
        two.reviewed_at = one.reviewed_at
        stage.operation_id = ''
        subject = models.PropertyRegistrationRequest(pk=6,code='آزمایشی',created_at=one.submitted_at)
        events = self.events(subject,reviews=[one,two],transitions=[stage])
        self.assertIn('stage-10',[row['id'] for row in events])

    def test_distant_legacy_or_different_operation_stage_remains_visible(self):
        from datetime import timedelta
        review, stage = self.completion_fixture()
        subject = models.PropertyRegistrationRequest(pk=6,code='آزمایشی',created_at=review.submitted_at)
        for operation, delay in [('',6),('different-operation',0)]:
            stage.operation_id = operation
            stage.changed_at = review.reviewed_at + timedelta(seconds=delay)
            self.assertIn('stage-10',[row['id'] for row in self.events(subject,reviews=[review],transitions=[stage])])

    def test_lead_creation_is_not_a_second_stage_event_and_acceptance_is_named(self):
        now = timezone.now()
        for cls in (models.PropertyRegistrationRequest, models.Inquiry):
            with self.subTest(subject=cls.__name__):
                subject = cls(pk=6, code='آزمایشی', created_at=now)
                initial = models.StageTransitionHistory(pk=21, from_stage='', to_stage='PENDING', changed_at=now)
                acceptance = models.StageTransitionHistory(pk=22, from_stage='PENDING', to_stage='ACCEPTED', changed_at=now, reason='پذیرش خودکار بر اساس تنظیمات')
                events = self.events(subject, transitions=[initial, acceptance])
                self.assertNotIn('stage-21', [row['id'] for row in events])
                row = next(row for row in events if row['id'] == 'stage-22')
                self.assertEqual(row['type'], 'lead.accepted')
                self.assertEqual(row['title'], 'سرنخ پذیرفته شد')
                self.assertEqual(row['detail'], acceptance.reason)

    def test_initial_workflow_stage_is_preserved(self):
        now = timezone.now()
        subject = models.PropertyRegistrationRequest(pk=6, code='آزمایشی', created_at=now)
        stage = models.StageTransitionHistory(pk=23, from_stage='', to_stage='appraisal', changed_at=now)
        self.assertIn('stage-23', [row['id'] for row in self.events(subject, transitions=[stage])])

    def test_completed_appraisal_task_is_represented_by_its_completion_event(self):
        review, _ = self.completion_fixture()
        subject = models.PropertyRegistrationRequest(pk=6, code='آزمایشی', created_at=review.reviewed_at)
        task = Task(pk=40, title=f'کارشناسی ملک {subject.code}', task_type='SITE_VISIT',
                    status='COMPLETED', completed_at=review.reviewed_at, updated_at=review.reviewed_at,
                    assigned_to=review.submitted_by)
        events = self.events(subject, tasks=[task], reviews=[review])
        self.assertNotIn('task-40', [row['id'] for row in events])
        self.assertIn(f'appraisal-completed-{review.pk}', [row['id'] for row in events])
        for change in ({'status':'IN_PROGRESS'}, {'title':'کار مستقل'}, {'note':'یادداشت مستقل'}, {'assigned_to':None}, {'completed_at':None}):
            with self.subTest(change=change):
                original = {key:getattr(task,key) for key in change}
                for key,value in change.items(): setattr(task,key,value)
                self.assertIn('task-40', [row['id'] for row in self.events(subject,tasks=[task],reviews=[review])])
                for key,value in original.items(): setattr(task,key,value)
        self.assertIn('task-40', [row['id'] for row in self.events(subject,tasks=[task])])

    def test_automatic_referral_displays_delegation_without_relabeling_manual_self_assignment(self):
        now=timezone.now()
        user=User(pk=2,username='staff',first_name='کارشناس')
        user._state.fields_cache['consultant_profile']=None
        subject=models.PropertyRegistrationRequest(pk=6,code='آزمایشی',created_at=now,
            created_by=user,assigned_to=user,assigned_at=now,lead_auto_accepted=True)
        history=models.AssignmentHistory(pk=55,action='ASSIGNED',created_at=now,
            actor=user,to_user=user,reason='ارجاع خودکار بر اساس تنظیمات؛ از طرف مدیر رنج: مدیر آزمایشی')
        row=next(row for row in self.events(subject,histories=[history]) if row['id']=='assignment-55')
        self.assertEqual(row['actor'],'از طرف مدیر آزمایشی')
        self.assertEqual(row['title'],'ارجاع خودکار')
        history.reason='';subject.lead_auto_accepted=False
        row=next(row for row in self.events(subject,histories=[history]) if row['id']=='assignment-55')
        self.assertEqual(row['actor'],'کارشناس')
        self.assertEqual(row['title'],'ارجاع')
