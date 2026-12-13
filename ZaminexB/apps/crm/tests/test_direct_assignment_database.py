from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from apps.accounts.models import User, SalesRange, CRMEntrySettings
from apps.crm import models, services
from apps.tasks.models import Task


class DirectAssignmentDatabaseTests(TestCase):
    def setUp(self):
        self.manager = User.objects.create_user(username='direct-manager', role='ADMIN')
        self.agent = User.objects.create_user(username='direct-agent', role='AGENT')
        self.other = User.objects.create_user(username='direct-other', role='AGENT')
        self.scope = SalesRange.objects.create(name='رنج آزمایشی ارجاع مستقیم')
        self.scope.members.add(self.agent, self.other)
        self.contact = models.Contact.objects.create(full_name='شخص آزمایشی', created_by=self.manager)
        self.client = APIClient()
        self.client.get('/' + CRMEntrySettings.get_solo().path + '/')
        self.client.force_authenticate(self.manager)

    def make_subject(self, model):
        return model.objects.create(contact=self.contact, sales_range=self.scope,
                                    created_by=self.manager, lead_status='ACCEPTED', status='ACTIVE')

    def test_reassignment_never_waits_for_expert_for_either_resource(self):
        for model in (models.PropertyRegistrationRequest, models.Inquiry):
            with self.subTest(model=model.__name__):
                subject = self.make_subject(model)
                due = timezone.now()+timedelta(days=2)
                services.assign_case(subject, self.manager, self.agent, due)
                # Even historical waiting assignments may be reassigned immediately.
                subject.acceptance_status = 'PENDING'
                subject.save(update_fields=['acceptance_status'])
                services.change_assignee(subject, self.manager, self.other, due)
                subject.refresh_from_db()
                self.assertEqual(subject.acceptance_status, 'ACCEPTED')
                self.assertIsNotNone(subject.accepted_at)
                self.assertEqual(subject.assigned_to, self.other)
                self.assertFalse(Task.objects.filter(assigned_to=self.other, title=f'پذیرش ارجاع {subject.code}').exists())

    def test_deadline_endpoint_is_manager_only_and_atomic_with_tasks(self):
        for model, resource in ((models.PropertyRegistrationRequest,'property-cases'),(models.Inquiry,'inquiries')):
            with self.subTest(resource=resource):
                subject = self.make_subject(model)
                services.assign_case(subject,self.manager,self.agent,timezone.now()+timedelta(days=2))
                url = f'/crm/api/{resource}/{subject.pk}/change_deadline/'
                due = timezone.now()+timedelta(days=5)
                body = {'due_at':due.isoformat(),'version':subject.version}
                self.client.force_authenticate(self.agent)
                self.assertEqual(self.client.post(url,body,format='json').status_code,403)
                self.assertFalse(subject.reschedule_requests.exists())
                withdrawal_url = f'/crm/api/{resource}/{subject.pk}/request_withdrawal/'
                self.assertEqual(self.client.post(withdrawal_url, {'reason':'آزمایشی','version':subject.version}, format='json').status_code,403)
                self.assertFalse(subject.withdrawal_requests.exists())
                self.client.force_authenticate(self.manager)
                response = self.client.post(url,body,format='json')
                self.assertEqual(response.status_code,200,response.content)
                subject.refresh_from_db()
                self.assertEqual(subject.due_at,due)
                self.assertEqual(subject.reschedule_requests.get().status,'APPROVED')
                task = Task.objects.get(**({'property_case':subject} if resource=='property-cases' else {'inquiry':subject}), assigned_to=self.agent)
                self.assertEqual(task.due_at,due)
                self.assertEqual(task.due_date,timezone.localtime(due).date())
                self.assertEqual(self.client.post(url,body,format='json').status_code,409)
                self.assertEqual(subject.reschedule_requests.count(),1)
