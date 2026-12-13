from datetime import timedelta
from django.utils import timezone
from apps.crm import models
from apps.crm.services.contract_layout import default_layout
from apps.tasks.models import Task
from .test_inquiry_workflow import InquiryFlowBase


class ResultOnlyContractTests(InquiryFlowBase):
    def pending(self):
        # This suite starts at negotiation; acceptance/introduction have their own suites.
        inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent2,
            assigned_to=self.agent2, lead_status="ACCEPTED", acceptance_status="ACCEPTED",
            needs_confirmed_at=timezone.now())
        self.route_inquiry(inquiry, user=self.agent2)
        from apps.crm.services.inquiry_work_tasks import sync_main_inquiry_task
        sync_main_inquiry_task(inquiry, self.agent2)
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=self.listing, preference=inquiry.preferences.get(),
            buyer_consultant=self.agent2, seller_consultant=self.agent, introduced_by=self.agent2)
        deal = models.Deal.objects.create(inquiry=inquiry, introduction=intro,
            property_file=self.listing, assigned_to=self.agent2, deal_type_version=self.sale_version)
        models.DealParticipant.objects.create(deal=deal, contact=self.buyer, participant_role="BUYER")
        models.DealParticipant.objects.create(deal=deal, contact=self.owner, participant_role="SELLER")
        return deal

    def configure(self, enabled=True, revision=0):
        self.auth(self.gm)
        return self.client.post('/crm/api/contract-templates/configuration/', {
            'version_id': self.sale_version.pk, 'revision': revision,
            'result_only': enabled, 'layout': default_layout(None),
            'general_terms': {'title': 'آزمایشی', 'body': 'متن محفوظ آزمایشی'},
        }, format='json')

    def test_setting_default_validation_revision_and_permission(self):
        self.auth(self.gm)
        catalog = self.client.get('/crm/api/contract-templates/catalog/')
        row = next(r for r in catalog.data if r['deal_type'] == self.deal_type.pk)
        self.assertIs(row['versions'][0]['result_only'], False)
        saved = self.configure()
        self.assertEqual(saved.status_code, 200, saved.content)
        self.assertIs(saved.data['result_only'], True)
        self.assertEqual(self.configure(False).status_code, 409)
        self.assertEqual(self.configure('false', 1).status_code, 400)
        self.auth(self.agent2)
        denied = self.client.post('/crm/api/contract-templates/configuration/', {
            'version_id': self.sale_version.pk, 'revision': 1, 'result_only': False,
        }, format='json')
        self.assertEqual(denied.status_code, 403)

    def test_success_creates_manual_commission_without_contract_or_tasks(self):
        deal = self.pending()
        self.assertEqual(self.configure().status_code, 200)
        self.auth(self.agent2)
        before = Task.objects.count()
        response = self.client.post(f'/crm/api/deals/{deal.pk}/succeed/', {
            'result_notes': 'نتیجه موفق آزمایشی', 'version': deal.version,
        }, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data['stage'], 'FINALIZED')
        self.assertIs(response.data['result_only'], True)
        self.assertTrue(response.data['closed_at'])
        self.assertEqual(Task.objects.count(), before)
        self.assertFalse(models.Contract.objects.filter(deal=deal).exists())
        claim = models.Commission.objects.get(result_deal=deal)
        self.assertIsNone(claim.contract_id)
        self.assertIsNone(claim.debtor_contact_id)
        self.assertEqual(claim.final_amount, 0)
        self.assertTrue(claim.calculation_snapshot['manual_pending'])
        self.auth(self.gm)
        overview = self.client.get('/crm/api/finance/overview/')
        self.assertTrue(any(row['id'] == -deal.pk for row in overview.data['contracts']))
        detail = self.client.get(f'/crm/api/finance/contracts/{-deal.pk}/')
        self.assertEqual(detail.status_code, 200, detail.content)
        saved = self.client.post(f'/crm/api/commissions/{claim.pk}/complete_manual/', {
            'debtor_contact': self.buyer.pk, 'agreed_amount': '150000',
            'agreement_reason': 'کمیسیون دستی آزمایشی',
        }, format='json')
        self.assertEqual(saved.status_code, 200, saved.content)
        claim.refresh_from_db()
        self.assertEqual(claim.final_amount, 150000)
        self.assertFalse(claim.calculation_snapshot['manual_pending'])
        payment = self.client.post('/crm/api/payments/', {
            'direction': 'IN', 'amount': '50000', 'contact': self.buyer.pk, 'method': 'نقد آزمایشی',
            'paid_at': '2026-11-20T09:00:00Z', 'allocations': [{'commission': claim.pk, 'amount': '50000'}],
        }, format='json')
        self.assertEqual(payment.status_code, 201, payment.content)
        receipt = self.client.get(f'/crm/api/commissions/{claim.pk}/receipt/')
        self.assertEqual(receipt.status_code, 200, receipt.content)
        self.assertEqual(receipt.data['amount'], '50000')
        self.assertEqual(models.Commission.objects.filter(result_deal=deal).count(), 1)
        deal.inquiry.refresh_from_db(); self.assertEqual(deal.inquiry.status, 'COMPLETED')
        self.listing.refresh_from_db(); self.assertEqual(self.listing.status, 'ACTIVE')
        from apps.listings.supply import supply_hold_reason
        self.assertEqual(supply_hold_reason(self.listing), '')
        self.assertEqual(self.configure(False, 1).status_code, 200)
        response = self.client.get(f'/crm/api/deals/{deal.pk}/')
        self.assertIs(response.data['result_only'], True)
        self.auth(self.gm)
        denied = self.client.post('/crm/api/contracts/', {'deal': deal.pk}, format='json')
        self.assertEqual(denied.status_code, 400)

    def test_failure_requires_next_action_and_keeps_inquiry_open(self):
        deal = self.pending(); self.assertEqual(self.configure().status_code, 200)
        self.auth(self.agent2)
        before = Task.objects.count()
        response = self.client.post(f'/crm/api/deals/{deal.pk}/close/', {
            'closure_reason': 'نتیجه ناموفق آزمایشی', 'version': deal.version,
            'next_action': 'CONTINUE_SEARCH', 'followup_at': (timezone.now() + timedelta(days=1)).isoformat(),
        }, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data['stage'], 'LOST')
        self.assertFalse(models.Commission.objects.filter(result_deal=deal).exists())
        self.assertIs(response.data['result_only'], True)
        self.assertEqual(response.data['result_notes'], 'نتیجه ناموفق آزمایشی')
        self.assertEqual(Task.objects.count(), before + 1)
        deal.inquiry.refresh_from_db(); self.assertEqual(deal.inquiry.status, 'ACTIVE')

    def test_empty_description_and_stale_version_do_not_complete(self):
        deal = self.pending(); self.assertEqual(self.configure().status_code, 200)
        self.auth(self.agent2)
        empty = self.client.post(f'/crm/api/deals/{deal.pk}/succeed/', {'version': deal.version}, format='json')
        self.assertEqual(empty.status_code, 400)
        stale = self.client.post(f'/crm/api/deals/{deal.pk}/succeed/', {'version': deal.version + 1, 'result_notes': 'آزمایشی'}, format='json')
        self.assertEqual(stale.status_code, 409)
        deal.refresh_from_db(); self.assertEqual(deal.stage, 'NEGOTIATION')

    def test_full_mode_still_agrees_and_existing_contract_is_preserved(self):
        deal = self.pending()
        self.auth(self.gm)
        response = self.client.post(f'/crm/api/deals/{deal.pk}/succeed/', {'version': deal.version}, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data['stage'], 'CONTRACT')
        self.assertEqual(models.Contract.objects.filter(deal=deal, status=models.Contract.Status.DRAFT).count(), 1)
        self.assertIs(response.data['result_only'], False)
        self.auth(self.gm)
        created = self.client.post('/crm/api/contracts/', {'deal': deal.pk}, format='json')
        self.assertEqual(created.status_code, 200, created.content)
        self.assertEqual(self.configure().status_code, 200)
        repeated = self.client.post('/crm/api/contracts/', {'deal': deal.pk}, format='json')
        self.assertEqual(repeated.status_code, 200, repeated.content)
        self.assertEqual(repeated.data['id'], created.data['id'])

    def test_enabling_for_already_agreed_deal_blocks_new_contract(self):
        deal = self.pending()
        self.auth(self.agent2)
        self.client.post(f'/crm/api/deals/{deal.pk}/succeed/', {'version': deal.version}, format='json')
        self.assertEqual(self.configure().status_code, 200)
        self.auth(self.gm)
        denied = self.client.post('/crm/api/contracts/', {'deal': deal.pk}, format='json')
        self.assertEqual(denied.status_code, 400)
        self.assertFalse(models.Contract.objects.filter(deal=deal).exists())

    def test_mode_change_after_opening_form_requires_review_in_both_directions(self):
        deal = self.pending()
        self.assertEqual(self.configure().status_code, 200)
        self.auth(self.agent2)
        for endpoint, body in [('succeed', {'result_notes': 'آزمایشی'}), ('close', {'closure_reason': 'آزمایشی'})]:
            before = Task.objects.count()
            response = self.client.post(f'/crm/api/deals/{deal.pk}/{endpoint}/', {
                'version': deal.version, 'result_only': False, **body,
            }, format='json')
            self.assertEqual(response.status_code, 409, response.content)
            self.assertEqual(Task.objects.count(), before)
        self.assertEqual(self.configure(False, 1).status_code, 200)
        self.auth(self.agent2)
        response = self.client.post(f'/crm/api/deals/{deal.pk}/succeed/', {
            'version': deal.version, 'result_only': True, 'result_notes': 'آزمایشی',
        }, format='json')
        self.assertEqual(response.status_code, 409, response.content)
        deal.refresh_from_db(); self.assertEqual(deal.stage, 'NEGOTIATION')

    def test_manual_completion_rejects_bad_amount_and_unrelated_payer(self):
        from apps.crm.services.finance_workflow import complete_manual_commission, approve_commission
        from django.core.exceptions import ValidationError, PermissionDenied
        deal = self.pending()
        deal.stage = "FINALIZED"
        deal.result_only = True
        deal.save()
        claim = models.Commission.objects.create(result_deal=deal,
            calculation_snapshot={"manual_pending": True, "calculation_mode": "AGREED"})
        with self.assertRaises(ValidationError):
            approve_commission(claim, self.gm, {"adjustment_amount": "150000", "adjustment_reason": "آزمایشی"})
        for amount in ("0", "-1", "1.5", "NaN", "Infinity", "1000000000000000000"):
            with self.subTest(amount=amount), self.assertRaises(ValidationError):
                complete_manual_commission(claim, self.gm, {"agreed_amount": amount,
                    "agreement_reason": "آزمایشی", "debtor_contact": self.buyer.pk})
        other = models.Contact.objects.create(full_name="شخص نامرتبط آزمایشی")
        with self.assertRaises(ValidationError):
            complete_manual_commission(claim, self.gm, {"agreed_amount": "100", "agreement_reason": "آزمایشی", "debtor_contact": other.pk})
        with self.assertRaises(PermissionDenied):
            complete_manual_commission(claim, self.agent, {})
        claim.refresh_from_db()
        self.assertEqual(claim.final_amount, 0)
        self.assertIsNone(claim.debtor_contact_id)

    def test_success_retry_keeps_one_pending_record(self):
        deal = self.pending()
        self.configure()
        self.auth(self.agent2)
        for _ in range(2):
            response = self.client.post(f'/crm/api/deals/{deal.pk}/succeed/', {
                'result_notes': 'آزمایشی', 'version': deal.version}, format='json')
            self.assertEqual(response.status_code, 200, response.content)
            deal.refresh_from_db()
        self.assertEqual(models.Commission.objects.filter(result_deal=deal).count(), 1)
