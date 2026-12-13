from datetime import timedelta
from django.utils import timezone
from .test_inquiry_workflow import InquiryFlowBase
from apps.crm import models


class InquiryDirectAssignmentTests(InquiryFlowBase):
    def payload(self):
        return {'contact': self.buyer.pk, 'sales_range': self.scope.pk, 'description': 'درخواست آزمایشی'}

    def test_manager_creates_and_assigns_atomically_without_agent_acceptance(self):
        self.auth(self.manager)
        response = self.client.post('/crm/api/inquiries/', {**self.payload(), 'assigned_to':self.agent.pk, 'due_at':(timezone.now()+timedelta(days=1)).isoformat()}, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.data['acceptance_status'], 'ACCEPTED')
        self.assertEqual(response.data['stage'], 'needs')

    def test_agent_cannot_set_assignment_during_creation(self):
        self.auth(self.agent)
        before = models.Inquiry.objects.count()
        response = self.client.post('/crm/api/inquiries/', {**self.payload(), 'assigned_to':self.agent.pk, 'due_at':(timezone.now()+timedelta(days=1)).isoformat()}, format='json')
        self.assertEqual(response.status_code, 403, response.content)
        self.assertEqual(models.Inquiry.objects.count(), before)

    def test_agent_saves_initial_needs_then_manager_accepts_and_assigns(self):
        self.auth(self.agent)
        response = self.client.post('/crm/api/inquiries/', {**self.payload(), 'preferences':[{'deal_type':self.deal_type.pk,'max_amount':'2000000'}]}, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.data['stage'], 'reception')
        self.assertEqual(len(response.data['preferences']), 1)
        self.assertFalse(response.data['can_edit_needs'])
        inquiry_id = response.data['id']
        for user in (self.agent, self.manager):
            self.auth(user)
            changed = self.client.post(f'/crm/api/inquiries/{inquiry_id}/save_needs/', {'version':response.data['version'], 'initial_submission':True, 'preferences':[{'deal_type':self.deal_type.pk,'max_amount':'1'}]}, format='json')
            self.assertEqual(changed.status_code, 403, changed.content)
        self.assertEqual(models.InquiryPreference.objects.get(inquiry_id=inquiry_id).max_amount, 2000000)
        self.auth(self.manager)
        accepted = self.client.post(f"/crm/api/inquiries/{response.data['id']}/accept_lead/", {'version':response.data['version'], 'assigned_to':self.agent.pk, 'due_at':(timezone.now()+timedelta(days=1)).isoformat()}, format='json')
        self.assertEqual(accepted.status_code, 200, accepted.content)
        self.assertEqual(accepted.data['acceptance_status'], 'ACCEPTED')
        self.assertEqual(accepted.data['assigned_to'], self.agent.pk)
        self.assertEqual(accepted.data['stage'], 'matching')

    def test_invalid_initial_assignment_rolls_back_creation(self):
        self.auth(self.manager)
        before = models.Inquiry.objects.count()
        response = self.client.post('/crm/api/inquiries/', {**self.payload(), 'assigned_to':self.agent.pk, 'due_at':(timezone.now()-timedelta(days=1)).isoformat()}, format='json')
        self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(models.Inquiry.objects.count(), before)

    def test_manager_cannot_accept_without_assignment(self):
        self.auth(self.agent)
        created = self.client.post('/crm/api/inquiries/', self.payload(), format='json')
        self.auth(self.manager)
        response = self.client.post(f"/crm/api/inquiries/{created.data['id']}/accept_lead/", {'version':created.data['version']}, format='json')
        self.assertEqual(response.status_code, 400, response.content)
        inquiry = models.Inquiry.objects.get(pk=created.data['id'])
        self.assertEqual(inquiry.lead_status, 'PENDING')

    def test_old_pending_assignment_continues_without_acceptance_or_rejection(self):
        inquiry = models.Inquiry.objects.create(code='I-LEGACY-DIRECT', contact=self.buyer, created_by=self.agent, sales_range=self.scope, assigned_to=self.agent, acceptance_status='PENDING', lead_status='ACCEPTED')
        self.auth(self.agent)
        detail = self.client.get(f'/crm/api/inquiries/{inquiry.pk}/')
        self.assertEqual(detail.data['stage'], 'needs')
        rejected = self.client.post(f'/crm/api/inquiries/{inquiry.pk}/reject_assignment/', {'version':inquiry.version,'reason':'آزمایشی'}, format='json')
        self.assertEqual(rejected.status_code, 400, rejected.content)
        saved = self.client.post(f'/crm/api/inquiries/{inquiry.pk}/save_needs/', {'version':inquiry.version,'preferences':[{'deal_type':self.deal_type.pk}]}, format='json')
        self.assertEqual(saved.status_code, 200, saved.content)
        self.assertEqual(saved.data['acceptance_status'], 'ACCEPTED')
        self.assertEqual(saved.data['stage'], 'matching')
