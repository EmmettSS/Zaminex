from datetime import timedelta
from django.utils import timezone
from apps.crm import models
from .test_inquiry_workflow import InquiryFlowBase


class AdvisorDealProgressTests(InquiryFlowBase):
    def test_positive_viewing_schedule_agreement_and_contract_persist(self):
        inquiry = self.create_accepted_inquiry()
        self.assertEqual(self.save_needs(inquiry).status_code, 200)
        intro = self.introduced(inquiry)
        viewing = self.completed_viewing(intro)
        self.auth(self.agent2)
        response = self.client.post('/crm/api/deals/', {'viewing': viewing.pk}, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        deal = models.Deal.objects.get(pk=response.data['id'])
        start = (timezone.now() + timedelta(days=3)).replace(microsecond=0)
        end = start + timedelta(hours=1)
        response = self.client.post(f'/crm/api/deals/{deal.pk}/schedule_meeting/', {
            'version': deal.version, 'meeting_at': start.isoformat(), 'meeting_ends_at': end.isoformat(),
        }, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        deal.refresh_from_db()
        self.assertEqual(deal.meeting_at, start)
        self.assertEqual(deal.meeting_ends_at, end)
        fetched = self.client.get(f'/crm/api/deals/{deal.pk}/')
        self.assertEqual(fetched.status_code, 200, fetched.content)
        self.assertEqual(fetched.data['version'], deal.version)
        self.assertIsNotNone(fetched.data['meeting_at'])
        result = self.client.post(f'/crm/api/deals/{deal.pk}/succeed/', {
            'version': deal.version, 'result_notes': 'توافق آزمایشی پس از ثبت جلسه',
        }, format='json')
        self.assertEqual(result.status_code, 200, result.content)
        deal.refresh_from_db()
        self.assertEqual(deal.stage, models.Deal.Stage.AGREED)
        self.assertEqual(deal.meeting_at, start)
        self.auth(self.gm)
        contract = self.client.post('/crm/api/contracts/', {'deal': deal.pk}, format='json')
        self.assertEqual(contract.status_code, 201, contract.content)
        self.assertTrue(models.Contract.objects.filter(pk=contract.data['id'], deal=deal).exists())
        deal.refresh_from_db()
        self.assertEqual(deal.stage, models.Deal.Stage.CONTRACT)
