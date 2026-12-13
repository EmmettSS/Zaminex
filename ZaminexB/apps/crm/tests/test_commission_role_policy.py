from decimal import Decimal

from django.test import TestCase
from apps.crm import models
from apps.crm.tests.phase4_support import Phase4FixtureMixin


class CommissionRolePolicyTests(Phase4FixtureMixin, TestCase):
    def build_finalized_contract(self):
        case = self.make_approved_case()
        listing = self.make_listing(case)
        inquiry = self.make_assigned_inquiry()
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=listing)
        deal = models.Deal.objects.create(introduction=intro, property_file=listing, inquiry=inquiry, assigned_to=self.agent)
        contract = models.Contract.objects.create(deal=deal, deal_type_version=self.sale_version,
            status='FINALIZED', sale_price=1000000, terms_snapshot={'sale_price': '1000000'})
        models.ContractParty.objects.create(contract=contract, contact=self.buyer, party_role='BUYER')
        models.ContractParty.objects.create(contract=contract, contact=self.owner, party_role='SELLER')
        return contract, case, listing, inquiry

    def policy(self):
        return models.CommissionPolicyVersion.objects.create(
            name="سیاست آزمایشی سهم نقش‌ها", deal_type=self.deal_type, version_number=10,
            calculation_method="PERCENT", status="PUBLISHED",
            parameters={"percent": "10", "role_shares": [
                {"role": "AGENT", "percent": "30"},
                {"role": "RANGE_MANAGER", "percent": "10"},
            ]},
        )

    def create_claim(self, contract, policy, beneficiaries):
        self.auth(self.finance)
        return self.client.post('/crm/api/commissions/create_from_contract/', {
            'contract': contract.pk, 'debtor_contact': self.buyer.pk,
            'policy_version': policy.pk, 'base_amount': '1000000',
            'beneficiaries': beneficiaries,
        }, format='json')

    def test_role_percentages_are_enforced_and_net_is_returned(self):
        contract, *_ = self.build_finalized_contract()
        policy = self.policy()
        response = self.create_claim(contract, policy, [
            {'role': 'AGENT', 'user': self.agent.pk, 'percent': '100'},
            {'role': 'RANGE_MANAGER', 'user': self.manager.pk},
        ])
        self.assertEqual(response.status_code, 201, response.content)
        claim = models.Commission.objects.get(pk=response.data['id'])
        self.assertEqual(claim.shares.get(beneficiary_role="AGENT").amount, Decimal('30000'))
        self.assertEqual(claim.shares.get(beneficiary_role="RANGE_MANAGER").amount, Decimal('10000'))
        detail = self.client.get(f'/crm/api/finance/contracts/{contract.pk}/')
        self.assertEqual(Decimal(detail.data['claims'][0]['company_net_amount']), Decimal('60000'))

    def test_wrong_role_and_duplicate_beneficiaries_are_rejected_atomically(self):
        contract, *_ = self.build_finalized_contract()
        policy = self.policy()
        for beneficiaries in [
            [{'role': 'AGENT', 'user': self.manager.pk}],
            [{'role': 'AGENT', 'user': self.agent.pk}, {'role': 'AGENT', 'user': self.agent.pk}],
        ]:
            response = self.create_claim(contract, policy, beneficiaries)
            self.assertEqual(response.status_code, 400, response.content)
        self.assertFalse(models.Commission.objects.filter(contract=contract).exists())

    def test_pending_claim_can_receive_beneficiaries_and_adjustment_recalculates(self):
        contract, *_ = self.build_finalized_contract()
        policy = self.policy()
        response = self.create_claim(contract, policy, [])
        self.assertEqual(response.status_code, 201, response.content)
        claim_id = response.data['id']
        response = self.client.post(f'/crm/api/commissions/{claim_id}/set_beneficiaries/', {
            'beneficiaries': [{'role': 'AGENT', 'user': self.agent.pk}, {'role': 'RANGE_MANAGER', 'user': self.manager.pk}],
        }, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        response = self.client.post(f'/crm/api/commissions/{claim_id}/approve/', {
            'adjustment_amount': '-10000', 'adjustment_reason': 'تخفیف آزمایشی',
        }, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(models.CommissionShare.objects.get(commission_id=claim_id, beneficiary_role='AGENT').amount, Decimal('27000'))
        response = self.client.post(f'/crm/api/commissions/{claim_id}/set_beneficiaries/', {
            'beneficiaries': [],
        }, format='json')
        self.assertEqual(response.status_code, 400, response.content)

    def test_policy_publish_rejects_overallocation_and_duplicate_roles(self):
        self.auth(self.admin)
        for rules in [
            [{'role': 'AGENT', 'percent': '90'}, {'role': 'RANGE_MANAGER', 'percent': '20'}],
            [{'role': 'AGENT', 'percent': '10'}, {'role': 'AGENT', 'percent': '20'}],
            [{'role': 'AGENT', 'percent': 'NaN'}],
        ]:
            policy = self.policy()
            policy.status = 'DRAFT'
            policy.parameters['role_shares'] = rules
            policy.save()
            response = self.client.post(f'/crm/api/commission-policies/{policy.pk}/publish/', {}, format='json')
            self.assertEqual(response.status_code, 400, response.content)
            policy.delete()

    def test_ten_experts_share_one_fixed_budget_without_personal_division(self):
        from apps.accounts.models import User
        contract, *_ = self.build_finalized_contract()
        people = [self.agent, self.agent2] + [User.objects.create_user(username=f'expert-pool-{i}', role='AGENT') for i in range(8)]
        response = self.create_claim(contract, self.policy(), [{'role': 'AGENT', 'user': person.pk} for person in people])
        self.assertEqual(response.status_code, 201, response.content)
        claim = models.Commission.objects.get(pk=response.data['id'])
        pool = claim.shares.get(beneficiary_role='AGENT')
        self.assertEqual(pool.amount, Decimal('30000'))
        self.assertEqual(pool.share_percent, Decimal('30'))
        self.assertEqual(pool.beneficiary_type, 'ROLE')
        self.assertIsNone(pool.beneficiary_user_id)
        self.assertEqual(claim.shares.filter(beneficiary_role='AGENT').count(), 1)
        selected = next(p for p in claim.calculation_snapshot['role_beneficiaries'] if p['role'] == 'AGENT')
        self.assertEqual(len(selected['members']), 10)

    def test_missing_members_prevent_approval_but_do_not_change_role_budgets(self):
        contract, *_ = self.build_finalized_contract()
        response = self.create_claim(contract, self.policy(), [])
        claim = models.Commission.objects.get(pk=response.data['id'])
        self.assertEqual(sum(s.amount for s in claim.shares.all()), Decimal('40000'))
        response = self.client.post(f'/crm/api/commissions/{claim.pk}/approve/', {}, format='json')
        self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(models.Commission.objects.get(pk=claim.pk).status, 'PENDING')
        from django.utils import timezone
        receipt = self.client.post('/crm/api/payments/', {
            'direction': 'IN', 'contact': self.buyer.pk, 'amount': '1000',
            'paid_at': timezone.now().isoformat(), 'allocations': [{'commission': claim.pk, 'amount': '1000'}],
        }, format='json')
        self.assertEqual(receipt.status_code, 400, receipt.content)
        self.assertEqual(models.Commission.objects.get(pk=claim.pk).status, 'PENDING')
        self.assertFalse(models.Payment.objects.exists())

    def test_pool_payment_and_reversal_preserve_budget_and_members(self):
        from django.utils import timezone
        contract, *_ = self.build_finalized_contract()
        response = self.create_claim(contract, self.policy(), [
            {'role': 'AGENT', 'user': self.agent.pk}, {'role': 'RANGE_MANAGER', 'user': self.manager.pk},
        ])
        claim = models.Commission.objects.get(pk=response.data['id'])
        response = self.client.post(f'/crm/api/commissions/{claim.pk}/approve/', {}, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        pool = claim.shares.get(beneficiary_role='AGENT')
        funded = self.client.post('/crm/api/payments/', {
            'direction': 'IN', 'contact': self.buyer.pk, 'amount': '100000',
            'paid_at': timezone.now().isoformat(), 'allocations': [{'commission': claim.pk, 'amount': '100000'}],
        }, format='json')
        self.assertEqual(funded.status_code, 201, funded.content)
        response = self.client.post('/crm/api/payments/', {
            'direction': 'OUT', 'amount': '10000', 'paid_at': timezone.now().isoformat(),
            'allocations': [{'commission_share': pool.pk, 'amount': '10000'}],
        }, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(models.CommissionShare.objects.get(pk=pool.pk).status, 'PARTIALLY_PAID')
        reverse = self.client.post(f"/crm/api/payments/{response.data['id']}/reverse/", {}, format='json')
        self.assertEqual(reverse.status_code, 201, reverse.content)
        pool.refresh_from_db()
        self.assertEqual(pool.amount, Decimal('30000'))
        self.assertEqual(pool.status, 'APPROVED')

    def test_non_financial_user_cannot_set_beneficiaries_or_read_options(self):
        contract, *_ = self.build_finalized_contract()
        response = self.create_claim(contract, self.policy(), [])
        self.auth(self.agent)
        result = self.client.get('/crm/api/commission-policies/options/')
        self.assertEqual(result.status_code, 403, result.content)
        result = self.client.post(f"/crm/api/commissions/{response.data['id']}/set_beneficiaries/", {'beneficiaries': []}, format='json')
        self.assertIn(result.status_code, (403, 404))

    def test_default_policy_and_preview_use_same_caps_and_rounding(self):
        contract, *_ = self.build_finalized_contract()
        policy = self.policy()
        policy.parameters['max_amount'] = '50000'
        policy.save()
        self.auth(self.finance)
        detail = self.client.get(f'/crm/api/finance/contracts/{contract.pk}/')
        self.assertEqual(detail.data['policy_preview']['amount'], '50000')
        self.assertEqual(detail.data['policy_preview']['company_net_amount'], '30000')
        response = self.client.post('/crm/api/commissions/create_from_contract/', {
            'contract': contract.pk, 'debtor_contact': self.buyer.pk,
        }, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(Decimal(response.data['final_amount']), Decimal('50000'))
        self.assertEqual(response.data['policy_version'], policy.pk)

    def test_automatic_claim_uses_same_global_policy_and_collective_budgets(self):
        from apps.crm.services.inquiry_workflow import _create_commission
        contract, *_ = self.build_finalized_contract()
        policy = self.policy()
        # Automatic claims require an explicit debtor/policy configuration in
        # the contract's published behavior; they no longer infer a global type.
        from apps.common.test_deal_schemas import dynamic_version_fixture
        version = dynamic_version_fixture(self.deal_type, "SALE", policy_overrides={
            "financial_mapping": {"sale_price": "sale_price", "commission_base": "sale_price"},
            "commission": {"enabled": True, "policy_version": policy.pk,
                           "debtors": [{"role": "BUYER", "percent": 100, "split": "equal"}]},
        })
        contract.deal_type_version = version
        contract.save(update_fields=["deal_type_version"])
        claims = _create_commission(contract, contract.deal, self.admin)
        self.assertEqual(len(claims), 1)
        claim = claims[0]
        self.assertEqual(claim.debtor_contact_id, self.buyer.pk)
        self.assertEqual(claim.policy_version_id, policy.pk)
        self.assertEqual(claim.shares.get(beneficiary_role='AGENT').amount, Decimal('30000'))
        self.assertIn('role_beneficiaries', claim.calculation_snapshot)
        replayed = _create_commission(contract, contract.deal, self.admin)
        self.assertEqual([row.pk for row in replayed], [claim.pk])

    def test_legacy_personal_share_and_snapshot_are_not_reinterpreted(self):
        contract, *_ = self.build_finalized_contract()
        policy, response = self.create_finance_commission(contract, shares=[{'beneficiary_user': self.agent.pk, 'share_percent': '40'}])
        self.assertEqual(response.status_code, 201, response.content)
        claim = models.Commission.objects.get(pk=response.data['id'])
        snapshot = claim.calculation_snapshot.copy()
        self.policy()
        claim.refresh_from_db()
        self.assertEqual(claim.calculation_snapshot, snapshot)
        self.assertEqual(claim.shares.get().beneficiary_type, 'USER')
        self.assertEqual(claim.shares.get().amount, Decimal('40000'))

    def test_invalid_limits_and_nonfinite_adjustments_are_rejected(self):
        self.auth(self.admin)
        for limits in [{'min_amount': '500', 'max_amount': '100'}, {'max_amount': 'NaN'}]:
            policy = self.policy()
            policy.status = 'DRAFT'
            policy.parameters.update(limits)
            policy.save()
            result = self.client.post(f'/crm/api/commission-policies/{policy.pk}/publish/', {}, format='json')
            self.assertEqual(result.status_code, 400, result.content)
            policy.delete()
        contract, *_ = self.build_finalized_contract()
        result = self.create_claim(contract, self.policy(), [])
        result = self.client.post(f"/crm/api/commissions/{result.data['id']}/approve/", {'adjustment_amount': 'NaN'}, format='json')
        self.assertEqual(result.status_code, 400, result.content)

    def test_global_policy_can_be_created_and_published_without_a_contract(self):
        self.auth(self.admin)
        created = self.client.post('/crm/api/commission-policies/', {
            'name': 'سیاست کلی آزمایشی', 'deal_type': self.deal_type.pk,
            'version_number': 1, 'calculation_method': 'PERCENT',
            'parameters': {'percent': '2', 'role_shares': [{'role': 'AGENT', 'percent': '40'}]},
        }, format='json')
        self.assertEqual(created.status_code, 201, created.content)
        self.assertEqual(created.data['status'], 'DRAFT')
        published = self.client.post(f"/crm/api/commission-policies/{created.data['id']}/publish/", {}, format='json')
        self.assertEqual(published.status_code, 200, published.content)
        self.assertEqual(published.data['status'], 'PUBLISHED')
        self.assertEqual(published.data['parameters']['role_shares'][0]['percent'], '40')
        self.assertEqual(models.Contract.objects.count(), 0)

    def test_policy_mode_rejects_manual_amount_but_accepts_any_published_policy(self):
        contract, *_ = self.build_finalized_contract()
        old_policy = self.policy()
        models.CommissionPolicyVersion.objects.create(
            name='سیاست جدید آزمایشی', deal_type=self.deal_type, version_number=11,
            calculation_method='PERCENT', parameters=old_policy.parameters, status='PUBLISHED',
        )
        self.auth(self.finance)
        for extra in [{'final_amount': '1000'}]:
            result = self.client.post('/crm/api/commissions/create_from_contract/', {
                'contract': contract.pk, 'debtor_contact': self.buyer.pk, **extra,
            }, format='json')
            self.assertEqual(result.status_code, 400, result.content)
        self.assertFalse(models.Commission.objects.filter(contract=contract).exists())
        result = self.create_claim(contract, old_policy, [])
        self.assertEqual(result.status_code, 201, result.content)
        self.assertEqual(result.data['policy_version'], old_policy.pk)

    def test_same_person_in_two_contract_roles_creates_one_claim_and_one_debtor_option(self):
        from apps.common.test_deal_schemas import behavior_policy_for_test, dynamic_version_fixture
        roles = behavior_policy_for_test("SALE")["roles"]
        roles[1]["label"] = "خریدار"
        roles.append({"code": "REPRESENTATIVE", "label": "نماینده", "group": "independent",
                      "source": "manual", "minimum": 0, "maximum": None,
                      "required_at": "contract", "signature": False, "locked": False,
                      "allow_multiple_groups": False, "required_fields": []})
        self.sale_version = dynamic_version_fixture(self.deal_type, "SALE", policy_overrides={
            "roles": roles,
            "financial_mapping": {"sale_price": "sale_price", "commission_base": "sale_price"},
        })
        contract, *_ = self.build_finalized_contract()
        models.ContractParty.objects.create(contract=contract, contact=self.buyer, party_role='REPRESENTATIVE')
        policy = self.policy()
        response = self.create_claim(contract, policy, [])
        self.assertEqual(response.status_code, 201, response.content)
        repeated = self.create_claim(contract, policy, [])
        self.assertEqual(repeated.status_code, 201, repeated.content)
        self.assertEqual(repeated.data['id'], response.data['id'])
        self.assertEqual(models.Commission.objects.filter(contract=contract, debtor_contact=self.buyer).count(), 1)
        detail = self.client.get(f'/crm/api/finance/contracts/{contract.pk}/')
        self.assertEqual(detail.status_code, 200, detail.content)
        debtors = [item for item in detail.data['debtor_options'] if item['contact'] == self.buyer.pk]
        self.assertEqual(len(debtors), 1)
        self.assertIn('خریدار', debtors[0]['label'])
        self.assertIn('نماینده', debtors[0]['label'])

    def test_debtor_from_another_contract_is_not_accepted(self):
        contract, *_ = self.build_finalized_contract()
        policy = self.policy()
        outsider = models.Contact.objects.create(full_name='شخص خارج قرارداد آزمایشی', created_by=self.admin)
        other = models.Contract.objects.create(deal=contract.deal, status='CANCELLED')
        models.ContractParty.objects.create(contract=other, contact=outsider, party_role='BUYER')
        self.auth(self.finance)
        response = self.client.post('/crm/api/commissions/create_from_contract/', {
            'contract': contract.pk, 'debtor_contact': outsider.pk, 'policy_version': policy.pk,
        }, format='json')
        self.assertEqual(response.status_code, 404, response.content)
        self.assertFalse(models.Commission.objects.filter(contract=contract).exists())

    def test_claim_with_idempotency_key_persists_decimal_response_and_replays(self):
        contract, *_ = self.build_finalized_contract()
        policy = self.policy()
        self.auth(self.finance)
        payload = {'contract': contract.pk, 'debtor_contact': self.buyer.pk,
                   'policy_version': policy.pk,
                   'beneficiaries': [{'role': 'AGENT', 'user': self.agent.pk}]}
        url = '/crm/api/commissions/create_from_contract/'
        first = self.client.post(url, payload, format='json', HTTP_IDEMPOTENCY_KEY='claim-decimal-test')
        self.assertEqual(first.status_code, 201, first.content)
        receipt = models.CommandReceipt.objects.get(actor=self.finance, action='crm.commission.create', idempotency_key='claim-decimal-test')
        self.assertEqual(receipt.result['data'], first.json())
        self.assertEqual(Decimal(str(first.json()['shares'][0]['remaining_amount'])), Decimal('30000'))
        second = self.client.post(url, payload, format='json', HTTP_IDEMPOTENCY_KEY='claim-decimal-test')
        self.assertEqual(second.status_code, 201, second.content)
        self.assertEqual(first.json(), second.json())
        self.assertEqual(models.Commission.objects.filter(contract=contract).count(), 1)
        changed = self.client.post(url, {**payload, 'debtor_contact': self.owner.pk}, format='json', HTTP_IDEMPOTENCY_KEY='claim-decimal-test')
        self.assertEqual(changed.status_code, 400, changed.content)
        self.assertEqual(models.Commission.objects.filter(contract=contract).count(), 1)

    def test_role_payout_follows_collected_proportion_and_receipt_reversal_is_guarded(self):
        from django.utils import timezone
        contract, *_ = self.build_finalized_contract()
        response = self.create_claim(contract, self.policy(), [
            {'role': 'AGENT', 'user': self.agent.pk}, {'role': 'RANGE_MANAGER', 'user': self.manager.pk},
        ])
        claim = models.Commission.objects.get(pk=response.data['id'])
        self.assertEqual(claim.status, 'PENDING')
        pool = claim.shares.get(beneficiary_role='AGENT')
        def pay(direction, amount, **extra):
            allocation = {'commission': claim.pk} if direction == 'IN' else {'commission_share': pool.pk}
            return self.client.post('/crm/api/payments/', {'direction': direction, 'amount': str(amount),
                'paid_at': timezone.now().isoformat(), 'allocations': [{**allocation, 'amount': str(amount)}], **extra}, format='json')
        self.assertEqual(pay('OUT', 1).status_code, 400)
        receipt = pay('IN', 20000, contact=self.buyer.pk)
        self.assertEqual(receipt.status_code, 201, receipt.content)
        claim.refresh_from_db()
        self.assertEqual(claim.status, 'PARTIALLY_PAID')
        self.assertEqual(pay('OUT', 6001).status_code, 400)
        payout = pay('OUT', 4000)
        self.assertEqual(payout.status_code, 201, payout.content)
        detail = self.client.get(f'/crm/api/finance/contracts/{contract.pk}/').data
        row = next(s for s in detail['claims'][0]['shares'] if s['id'] == pool.pk)
        self.assertEqual(Decimal(row['payable_amount']), Decimal('2000'))
        self.assertEqual(pay('OUT', 2001).status_code, 400)
        self.assertEqual(self.client.post(f"/crm/api/payments/{receipt.data['id']}/reverse/", {}, format='json').status_code, 400)
        self.assertEqual(self.client.post(f"/crm/api/payments/{payout.data['id']}/reverse/", {}, format='json').status_code, 201)
        self.assertEqual(self.client.post(f"/crm/api/payments/{receipt.data['id']}/reverse/", {}, format='json').status_code, 201)
        self.assertEqual(pay('OUT', 1).status_code, 400)
        self.assertEqual(pay('IN', 100000, contact=self.buyer.pk).status_code, 201)
        self.assertEqual(pay('OUT', 30000).status_code, 201)
        self.assertEqual(pay('OUT', 1).status_code, 400)

    def test_payable_amount_uses_actual_share_ratio_and_rounds_down(self):
        from apps.crm.services.finance_workflow import share_balance
        from django.utils import timezone
        contract, *_ = self.build_finalized_contract()
        claim = models.Commission.objects.create(contract=contract, debtor_contact=self.buyer,
            policy_version=self.policy(), calculated_amount=3, final_amount=3, status='APPROVED')
        share = models.CommissionShare.objects.create(commission=claim, beneficiary_type='USER',
            beneficiary_user=self.agent, amount=2, share_percent=None, status='APPROVED')
        payment = models.Payment.objects.create(direction='IN', contact=self.buyer, amount=2, paid_at=timezone.now(), recorded_by=self.finance)
        models.PaymentAllocation.objects.create(payment=payment, commission=claim, amount=2)
        self.assertEqual(share_balance(share)['payable_amount'], Decimal('1'))

    def test_first_receipt_applies_optional_discount_and_rolls_back_failed_confirmation(self):
        from django.utils import timezone
        contract, *_ = self.build_finalized_contract()
        response = self.create_claim(contract, self.policy(), [
            {'role': 'AGENT', 'user': self.agent.pk}, {'role': 'RANGE_MANAGER', 'user': self.manager.pk},
        ])
        claim = models.Commission.objects.get(pk=response.data['id'])
        payload = {'direction': 'IN', 'contact': self.buyer.pk, 'amount': '100000',
            'paid_at': timezone.now().isoformat(), 'commission_adjustment_amount': '-20000',
            'commission_adjustment_reason': 'تخفیف آزمایشی',
            'allocations': [{'commission': claim.pk, 'amount': '100000'}]}
        failed = self.client.post('/crm/api/payments/', payload, format='json')
        self.assertEqual(failed.status_code, 400, failed.content)
        claim.refresh_from_db()
        self.assertEqual(claim.status, 'PENDING')
        self.assertEqual(claim.final_amount, Decimal('100000'))
        self.assertFalse(models.Payment.objects.exists())
        payload['amount'] = '20000'
        payload['allocations'][0]['amount'] = '20000'
        success = self.client.post('/crm/api/payments/', payload, format='json', HTTP_IDEMPOTENCY_KEY='first-receipt-discount')
        self.assertEqual(success.status_code, 201, success.content)
        repeated = self.client.post('/crm/api/payments/', payload, format='json', HTTP_IDEMPOTENCY_KEY='first-receipt-discount')
        self.assertEqual(repeated.status_code, 201, repeated.content)
        self.assertEqual(success.json(), repeated.json())
        self.assertEqual(models.Payment.objects.count(), 1)
        claim.refresh_from_db()
        self.assertEqual(claim.final_amount, Decimal('80000'))
        self.assertEqual(claim.status, 'PARTIALLY_PAID')
        self.assertEqual(claim.shares.get(beneficiary_role='AGENT').amount, Decimal('24000'))
        invalid_adjustment = self.client.post('/crm/api/payments/', payload, format='json')
        self.assertEqual(invalid_adjustment.status_code, 400, invalid_adjustment.content)

    def test_cancel_unreceived_claim_keeps_history_and_allows_replacement(self):
        from apps.crm.services.finance_workflow import finance_contract_detail, finance_overview
        contract, *_ = self.build_finalized_contract()
        policy = self.policy()
        created = self.create_claim(contract, policy, [{'role': 'AGENT', 'user': self.agent.pk}, {'role': 'RANGE_MANAGER', 'user': self.manager.pk}])
        claim = models.Commission.objects.get(pk=created.data['id'])
        self.assertEqual(self.client.post(f'/crm/api/commissions/{claim.pk}/approve/', {}, format='json').status_code, 200)
        self.assertEqual(self.client.post(f'/crm/api/commissions/{claim.pk}/cancel/', {}, format='json').status_code, 400)
        result = self.client.post(f'/crm/api/commissions/{claim.pk}/cancel/', {'reason': 'ثبت اشتباه آزمایشی'}, format='json', HTTP_IDEMPOTENCY_KEY='cancel-claim')
        self.assertEqual(result.status_code, 200, result.content)
        repeated = self.client.post(f'/crm/api/commissions/{claim.pk}/cancel/', {'reason': 'ثبت اشتباه آزمایشی'}, format='json', HTTP_IDEMPOTENCY_KEY='cancel-claim')
        self.assertEqual(result.json(), repeated.json())
        claim.refresh_from_db()
        self.assertEqual(claim.status, 'CANCELLED')
        self.assertEqual(claim.calculation_snapshot['cancellation']['reason'], 'ثبت اشتباه آزمایشی')
        self.assertEqual(claim.calculation_snapshot['cancellation']['by'], self.finance.pk)
        self.assertTrue(claim.shares.exists())
        self.assertEqual(finance_contract_detail(contract, self.finance)['totals']['claimed'], '0')
        self.assertEqual(finance_overview(self.finance)['claim_count'], 0)
        from django.utils import timezone
        for direction, allocation, extra in [
            ('IN', {'commission': claim.pk}, {'contact': self.buyer.pk}),
            ('OUT', {'commission_share': claim.shares.first().pk}, {}),
        ]:
            result = self.client.post('/crm/api/payments/', {'direction': direction, 'amount': '1000', 'paid_at': timezone.now().isoformat(), 'allocations': [{**allocation, 'amount': '1000'}], **extra}, format='json')
            self.assertEqual(result.status_code, 400, result.content)
        self.assertFalse(models.Payment.objects.exists())
        replacement = self.create_claim(contract, policy, [])
        self.assertEqual(replacement.status_code, 201, replacement.content)
        self.assertNotEqual(replacement.data['id'], claim.pk)
        self.assertEqual(models.Commission.objects.filter(contract=contract).count(), 2)

    def test_received_claim_cannot_be_cancelled_and_advisor_cannot_cancel(self):
        from django.utils import timezone
        contract, *_ = self.build_finalized_contract()
        created = self.create_claim(contract, self.policy(), [{'role': 'AGENT', 'user': self.agent.pk}, {'role': 'RANGE_MANAGER', 'user': self.manager.pk}])
        claim = models.Commission.objects.get(pk=created.data['id'])
        receipt = self.client.post('/crm/api/payments/', {'direction': 'IN', 'contact': self.buyer.pk, 'amount': '1000', 'paid_at': timezone.now().isoformat(), 'allocations': [{'commission': claim.pk, 'amount': '1000'}]}, format='json')
        self.assertEqual(receipt.status_code, 201, receipt.content)
        result = self.client.post(f'/crm/api/commissions/{claim.pk}/cancel/', {'reason': 'آزمایشی'}, format='json')
        self.assertEqual(result.status_code, 400, result.content)
        self.auth(self.agent)
        result = self.client.post(f'/crm/api/commissions/{claim.pk}/cancel/', {'reason': 'آزمایشی'}, format='json')
        self.assertIn(result.status_code, [403, 404])
        claim.refresh_from_db()
        self.assertEqual(claim.status, 'PARTIALLY_PAID')

    def test_agreed_amount_uses_selected_policy_roles_without_floor_or_personal_splits(self):
        contract, *_ = self.build_finalized_contract()
        selected = self.policy()
        selected.parameters['min_amount'] = '10000000'
        selected.save()
        models.CommissionPolicyVersion.objects.create(name='سیاست دیگر آزمایشی', deal_type=self.deal_type, version_number=11, calculation_method='PERCENT', parameters={'percent': '2', 'role_shares': []}, status='PUBLISHED')
        self.auth(self.finance)
        response = self.client.post('/crm/api/commissions/create_from_contract/', {
            'contract': contract.pk, 'debtor_contact': self.buyer.pk, 'policy_version': selected.pk,
            'calculation_mode': 'AGREED', 'agreed_amount': '200000', 'agreement_reason': 'توافق آزمایشی طرف قرارداد',
            'beneficiaries': [{'role': 'AGENT', 'user': self.agent.pk}, {'role': 'AGENT', 'user': self.agent2.pk}, {'role': 'RANGE_MANAGER', 'user': self.manager.pk}],
        }, format='json', HTTP_IDEMPOTENCY_KEY='agreed-claim')
        self.assertEqual(response.status_code, 201, response.content)
        claim = models.Commission.objects.get(pk=response.data['id'])
        self.assertEqual(claim.policy_version_id, selected.pk)
        self.assertEqual(claim.final_amount, Decimal('200000'))
        self.assertEqual(claim.shares.get(beneficiary_role='AGENT').amount, Decimal('60000'))
        self.assertEqual(claim.calculation_snapshot['calculation_mode'], 'AGREED')
        self.assertEqual(claim.calculation_snapshot['agreement_reason'], 'توافق آزمایشی طرف قرارداد')

    def test_agreed_amount_rejects_invalid_input_and_policy_role_overrides(self):
        contract, *_ = self.build_finalized_contract()
        policy = self.policy()
        self.auth(self.finance)
        payload = {'contract': contract.pk, 'debtor_contact': self.buyer.pk, 'policy_version': policy.pk,
                   'calculation_mode': 'AGREED', 'agreed_amount': '200000', 'agreement_reason': 'توافق آزمایشی'}
        for extra in [{'agreed_amount': 'NaN'}, {'agreed_amount': '-1'}, {'agreed_amount': '1.5'},
                      {'agreed_amount': '1000000000000000000'}, {'agreement_reason': ''}, {'policy_version': 999999},
                      {'role_shares': [{'role': 'AGENT', 'percent': '99'}]}, {'shares': [{'beneficiary_user': self.agent.pk, 'share_percent': '99'}]}]:
            with self.subTest(extra=extra):
                result = self.client.post('/crm/api/commissions/create_from_contract/', {**payload, **extra}, format='json')
                self.assertEqual(result.status_code, 400, result.content)
                self.assertFalse(models.Commission.objects.exists())
        policy.status = 'DRAFT'
        policy.save()
        result = self.client.post('/crm/api/commissions/create_from_contract/', payload, format='json')
        self.assertEqual(result.status_code, 400, result.content)

    def test_receipt_prints_actual_collection_and_contract_identity_with_access_guard(self):
        from django.utils import timezone
        contract, *_ = self.build_finalized_contract()
        contract.parties.filter(party_role='BUYER').update(identity_snapshot={'full_name': 'پرداخت‌کننده قرارداد آزمایشی'})
        created = self.create_claim(contract, self.policy(), [{'role': 'AGENT', 'user': self.agent.pk}, {'role': 'RANGE_MANAGER', 'user': self.manager.pk}])
        claim = models.Commission.objects.get(pk=created.data['id'])
        url = f'/crm/api/commissions/{claim.pk}/receipt/'
        self.assertEqual(self.client.get(url).status_code, 400)
        payment = self.client.post('/crm/api/payments/', {'direction': 'IN', 'contact': self.buyer.pk,
            'amount': '20000', 'paid_at': timezone.now().isoformat(), 'method': 'کارت آزمایشی',
            'allocations': [{'commission': claim.pk, 'amount': '12000'}]}, format='json')
        self.assertEqual(payment.status_code, 201, payment.content)
        receipt = self.client.get(url)
        self.assertEqual(receipt.status_code, 200, receipt.content)
        self.assertEqual(receipt.data['amount'], '12000')
        self.assertEqual(receipt.data['payer_name'], 'پرداخت‌کننده قرارداد آزمایشی')
        self.assertEqual(receipt.data['contract_number'], contract.contract_number)
        self.assertEqual(receipt.data['payments'][0]['amount'], '12000')
        self.assertNotEqual(receipt.data['amount'], str(claim.final_amount))
        self.auth(self.agent)
        self.assertIn(self.client.get(url).status_code, [403, 404])
        self.auth(self.finance)
        self.assertEqual(self.client.post(f"/crm/api/payments/{payment.data['id']}/reverse/", {}, format='json').status_code, 201)
        self.assertEqual(self.client.get(url).status_code, 400)
