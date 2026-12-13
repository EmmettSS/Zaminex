from django.utils import timezone

from apps.tasks.models import Task
from .test_inquiry_workflow import InquiryFlowBase


class InquiryWorkTaskCommandTests(InquiryFlowBase):
    def setUp(self):
        from apps.common.thread_locals import set_current_user
        set_current_user(None)
        super().setUp()

    def tearDown(self):
        from apps.common.thread_locals import set_current_user
        set_current_user(None)
        super().tearDown()

    def workflow_task(self):
        task = Task.objects.create(title='آزمایشی پیگیری اصلی', source='workflow',
            assigned_to=self.agent2, created_by=self.agent2, due_date=timezone.localdate())
        # An unsaved attribute lets these command regressions run red before the schema exists.
        task.workflow_purpose = 'MAIN_INQUIRY'
        return task

    def test_workflow_main_cannot_be_completed_outside_case_command(self):
        from rest_framework.test import APIRequestFactory, force_authenticate
        from unittest.mock import patch
        from apps.tasks.views import TaskViewSet
        task = self.workflow_task()
        request = APIRequestFactory().post(f'/tasks/api/tasks/{task.pk}/complete/', {}, format='json')
        force_authenticate(request, user=self.agent2)
        with patch.object(TaskViewSet, 'get_object', return_value=task):
            response = TaskViewSet.as_view({'post': 'complete'})(request, pk=task.pk)
        self.assertEqual(response.status_code, 400)
        task.refresh_from_db()
        self.assertEqual(task.status, 'PENDING')

    def test_workflow_main_rejects_direct_status_or_assignee_patch(self):
        from apps.tasks.serializers import TaskSerializer
        from rest_framework.test import APIRequestFactory
        task = self.workflow_task()
        request = APIRequestFactory().patch('/tasks/api/tasks/', {}, format='json')
        request.user = self.agent2
        serializer = TaskSerializer(task, data={'status': 'COMPLETED'}, partial=True, context={'request': request})
        self.assertFalse(serializer.is_valid())
        self.assertIn('status', serializer.errors)

    def test_normal_manual_task_can_still_complete(self):
        from rest_framework.test import APIRequestFactory, force_authenticate
        from unittest.mock import patch
        from apps.tasks.views import TaskViewSet
        task = self.workflow_task()
        task.source = 'manual'; task.workflow_purpose = ''; task.save(update_fields=['source'])
        request = APIRequestFactory().post('/tasks/api/tasks/complete/', {}, format='json')
        force_authenticate(request, user=self.agent2)
        with patch.object(TaskViewSet, 'get_object', return_value=task):
            response = TaskViewSet.as_view({'post': 'complete'})(request, pk=task.pk)
        self.assertEqual(response.status_code, 200)
