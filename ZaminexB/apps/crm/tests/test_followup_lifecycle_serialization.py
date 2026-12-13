from django.contrib.auth.models import Group, Permission
from django.utils import timezone

from apps.crm import models
from apps.followups.models import FollowUp
from .test_inquiry_workflow import InquiryFlowBase


class FollowUpLifecycleSerializationTests(InquiryFlowBase):
    def test_read_response_exposes_exact_target_and_resolution_without_changing_origin_filter(self):
        # Read permission is independent of followup.manage and creator scope.
        readers = Group.objects.create(name='lifecycle-followup-reader-tests')
        readers.permissions.add(Permission.objects.get(codename='followup.view'))
        self.agent2.groups.add(readers)
        inquiry = models.Inquiry.objects.create(
            contact=self.buyer, created_by=self.agent2, assigned_to=self.agent2,
            lead_status='ACCEPTED', acceptance_status='ACCEPTED',
        )
        followup = FollowUp.objects.create(
            title='آزمایشی ارتباط دقیق', consultant=self.agent2, created_by=self.agent2,
            inquiry=inquiry, contact=self.buyer, contact_name=self.buyer.full_name,
            scheduled_at=timezone.now(),
        )
        self.auth(self.agent2)
        response = self.client.get(f'/followups/api/followups/{followup.pk}/')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data['origin'], 'self')
        self.assertIn('workflowOrigin', response.data)
        self.assertIsNone(response.data['introductionId'])
        for field in ['purpose', 'result_source', 'resolved_at', 'resolvedById', 'cancelled_at', 'cancellation_reason']:
            self.assertIn(field, response.data)

    def test_manual_creation_cannot_claim_cancelled_lifecycle(self):
        self.auth(self.agent2)
        response = self.client.post('/followups/api/followups/', {
            'title': 'آزمایشی وضعیت پایان جعلی', 'type': 'Call', 'contact': self.buyer.full_name,
            'date': timezone.now().isoformat(), 'consultantId': self.agent2.pk,
            'status': 'cancelled',
        }, format='json')
        self.assertEqual(response.status_code, 400, response.content)
        self.assertFalse(FollowUp.objects.filter(title='آزمایشی وضعیت پایان جعلی').exists())
