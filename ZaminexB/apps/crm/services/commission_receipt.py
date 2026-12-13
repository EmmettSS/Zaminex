"""Read-only receipt data from confirmed allocations, never from the claim amount."""
from decimal import Decimal
from django.core.exceptions import ValidationError
from django.utils import timezone
from .. import models


def commission_receipt(commission):
    if commission.status == models.Commission.Status.CANCELLED:
        raise ValidationError({'receipt': 'برای مطالبه لغوشده رسید دریافت صادر نمی‌شود.'})
    allocations = models.PaymentAllocation.objects.filter(
        commission=commission, amount__gt=0,
        payment__direction=models.Payment.Direction.IN,
        payment__status=models.Payment.Status.CONFIRMED,
        payment__reversal_of__isnull=True,
    ).select_related('payment').order_by('payment__paid_at', 'payment_id', 'pk')
    payments = {}
    for allocation in allocations:
        payment = allocation.payment
        row = payments.setdefault(payment.pk, {
            'id': payment.pk, 'amount': Decimal('0'), 'paid_at': payment.paid_at.isoformat(),
            'method': payment.method, 'reference_number': payment.reference_number,
        })
        row['amount'] += allocation.amount
    total = sum((row['amount'] for row in payments.values()), Decimal('0'))
    if total <= 0:
        raise ValidationError({'receipt': 'ابتدا دریافت کمیسیون را ثبت کنید؛ وجه برگشت‌خورده قابل چاپ نیست.'})
    party = commission.contract.parties.filter(contact_id=commission.debtor_contact_id).order_by('pk').first() if commission.contract_id else None
    payer = (party.identity_snapshot or {}).get('full_name') if party else None
    return {
        'commission': commission.pk,
        'receipt_number': f'CR-{commission.pk}',
        'contract_number': commission.contract.contract_number if commission.contract_id else f"نتیجه موفق #{commission.result_deal_id}",
        'payer_name': payer or commission.debtor_contact.full_name,
        'amount': str(total), 'issued_at': timezone.now().isoformat(),
        'payments': [{**row, 'amount': str(row['amount'])} for row in payments.values()],
    }
