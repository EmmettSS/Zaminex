from apps.accounts.names import staff_display_name
from decimal import Decimal, InvalidOperation, ROUND_DOWN, localcontext

from django.core.exceptions import PermissionDenied, ValidationError
from django.db.models import Q, Sum

from apps.accounts.permissions import has_permission, user_is_general_manager
from apps.notifications.models import Notification
from apps.notifications.services import admin_recipients, notify_users, permission_recipients

from .. import models
from . import commission_amount, refresh_commission_status, refresh_share_status
from .commission_policy import role_budgets, validate_policy_shares_and_limits

SETTLED_PAYMENT_STATUSES = (
    models.Payment.Status.CONFIRMED,
    models.Payment.Status.REVERSED,
)


def _fa_amount(value):
    try:
        return f"{int(Decimal(value)):,}".replace(",", "٬")
    except (InvalidOperation, TypeError, ValueError):
        return "۰"


def _notify_finance(recipients, *, notification_type, title, message, event_key, metadata, event_kind=None):
    notify_users(
        recipients,
        notification_type=notification_type,
        title=title,
        message=message,
        metadata=metadata,
        event_key_prefix=event_key,
        event_kind=event_kind,
    )


def settled_allocations():
    return models.PaymentAllocation.objects.filter(
        payment__status__in=SETTLED_PAYMENT_STATUSES
    )


def commission_received(commission):
    total = settled_allocations().filter(
        commission=commission,
        payment__direction=models.Payment.Direction.IN,
    ).aggregate(total=Sum("amount"))["total"]
    return total or Decimal("0")


def commission_share_total(commission):
    total = commission.shares.aggregate(total=Sum("amount"))["total"]
    return total or Decimal("0")


def commission_balance(commission):
    received = commission_received(commission)
    return {
        "final_amount": commission.final_amount,
        "received_amount": received,
        "remaining_amount": commission.final_amount - received,
        "shares_total": commission_share_total(commission),
    }


def share_paid(share):
    total = settled_allocations().filter(
        commission_share=share,
        payment__direction=models.Payment.Direction.OUT,
    ).aggregate(total=Sum("amount"))["total"]
    return total or Decimal("0")


def share_collected_entitlement(share, received=None):
    commission = share.commission
    if commission.status == models.Commission.Status.CANCELLED:
        return Decimal("0")
    received = commission_received(commission) if received is None else received
    if commission.final_amount <= 0:
        return Decimal("0")
    collected = max(Decimal("0"), min(received, commission.final_amount))
    with localcontext() as context:
        context.prec = 50
        return (share.amount * collected / commission.final_amount).quantize(Decimal("1"), rounding=ROUND_DOWN)


def share_balance(share):
    paid = share_paid(share)
    return {
        "amount": share.amount,
        "paid_amount": paid,
        "remaining_amount": share.amount - paid,
        "payable_amount": max(Decimal("0"), share_collected_entitlement(share) - paid),
    }


def payment_allocated(payment):
    total = payment.allocations.aggregate(total=Sum("amount"))["total"]
    return total or Decimal("0")


def contract_base_amount(contract):
    from apps.basics.deal_behaviors import policy_for_version
    policy = policy_for_version(contract.deal_type_version)
    key = policy['financial_mapping'].get('commission_base')
    if not key:
        return None
    value = (contract.terms_snapshot or {}).get(key)
    if value in (None, ''):
        return None
    return _decimal(value, 'base_amount', allow_zero=False)


def policy_snapshot(policy, base_amount):
    return {
        "policy_version_id": policy.pk,
        "policy_name": policy.name,
        "version_number": policy.version_number,
        "calculation_method": policy.calculation_method,
        "parameters": policy.parameters,
        "rounding_rule": policy.rounding_rule,
        "base_amount": str(base_amount),
    }


def calculate_commission(policy, base_amount):
    validate_policy_shares_and_limits(policy.parameters)
    base = Decimal(base_amount or 0)
    if not base.is_finite() or base < 0 or base == 0 and policy.calculation_method != "FLAT":
        raise ValidationError({"base_amount": "مبلغ مبنا باید مثبت باشد."})
    if policy.status != models.CommissionPolicyVersion.Status.PUBLISHED:
        raise ValidationError({"policy_version": "سیاست کمیسیون باید منتشرشده باشد."})
    try:
        amount = commission_amount(policy, base)
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError({"policy_version": "پارامتر سیاست منتشرشده معتبر نیست."})
    amount = Decimal(amount)
    params = policy.parameters or {}
    minimum = params.get("min_amount")
    maximum = params.get("max_amount")
    if minimum not in (None, ""):
        amount = max(amount, Decimal(str(minimum)))
    if maximum not in (None, ""):
        amount = min(amount, Decimal(str(maximum)))
    amount = amount.quantize(Decimal("1"))
    if not amount.is_finite() or amount <= 0 or amount > Decimal("999999999999999999"):
        raise ValidationError({"final_amount": "مبلغ محاسبه‌شده باید مثبت و حداکثر ۱۸ رقم باشد."})
    return amount


def _decimal(value, field, *, allow_zero=True):
    try:
        parsed = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError({field: "مقدار عددی معتبر وارد کنید."})
    if not parsed.is_finite():
        raise ValidationError({field: "مقدار عددی معتبر وارد کنید."})
    if parsed < 0 or (not allow_zero and parsed == 0):
        raise ValidationError({field: "مبلغ باید مثبت باشد."})
    return parsed


def _signed_decimal(value, field):
    try:
        parsed = Decimal(str(value))
        if not parsed.is_finite():
            raise ValueError
        return parsed
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError({field: "مقدار عددی معتبر وارد کنید."})


def _normalize_shares(payload, amount, user):
    shares = payload.get("shares") or []
    if not isinstance(shares, list) or len(shares) > 100:
        raise ValidationError({"shares": "فهرست سهم‌ها باید آرایه‌ای با حداکثر ۱۰۰ مورد باشد."})
    from apps.accounts.models import UserRole

    team_ids = None
    if not user_is_general_manager(user) and getattr(user, "role", "") != UserRole.FINANCE:
        team_ids = _team_ids(user)
    normalized = []
    for share in shares:
        if not isinstance(share, dict):
            raise ValidationError({"shares": "ساختار سهم نامعتبر است."})
        beneficiary_type = share.get("beneficiary_type") or models.CommissionShare.BeneficiaryType.USER
        if beneficiary_type not in (models.CommissionShare.BeneficiaryType.USER, models.CommissionShare.BeneficiaryType.COMPANY):
            raise ValidationError({"shares": "نوع ذی‌نفع سهم معتبر نیست."})
        raw_percent = share.get("share_percent")
        percent = None
        if raw_percent not in (None, ""):
            percent = _decimal(raw_percent, "shares", allow_zero=False)
            if percent > 100:
                raise ValidationError({"shares": "درصد سهم باید بیشتر از صفر و حداکثر ۱۰۰ باشد."})
        raw_amount = share.get("amount")
        share_amount = _decimal(raw_amount, "shares") if raw_amount not in (None, "") else Decimal("0")
        if percent is not None:
            calculated = (amount * percent / Decimal("100")).quantize(Decimal("1"))
            if share_amount and share_amount != calculated:
                raise ValidationError({"shares": "مبلغ سهم با درصد ثبت‌شده هم‌خوانی ندارد."})
            share_amount = calculated
        if share_amount <= 0:
            raise ValidationError({"shares": "مبلغ هر سهم باید مثبت باشد."})
        beneficiary = None
        if beneficiary_type == models.CommissionShare.BeneficiaryType.USER:
            from apps.accounts.models import User

            beneficiary = User.objects.filter(is_active=True, pk=share.get("beneficiary_user")).first()
            if beneficiary is None:
                raise ValidationError({"shares": "ذی‌نفع سهم در فهرست کاربران فعال نیست."})
            if team_ids is not None and beneficiary.pk not in team_ids:
                raise PermissionDenied("ذی‌نفع سهم باید در حوزه مجاز شما باشد.")
        normalized.append(
            {
                "beneficiary_type": beneficiary_type,
                "beneficiary_user": beneficiary,
                "share_percent": percent,
                "amount": share_amount,
            }
        )
    if sum((item["amount"] for item in normalized), Decimal("0")) > amount:
        raise ValidationError({"shares": "جمع سهم‌ها از مبلغ مطالبه بیشتر است."})
    return normalized


def _team_ids(user):
    from . import scope_team_ids

    return scope_team_ids(user)


def create_commission(contract, debtor_contact, user, payload):
    if not (has_permission(user, "finance.manage")):
        raise PermissionDenied("شما اجازه ساخت مطالبه کمیسیون را ندارید.")
    if contract.status != models.Contract.Status.FINALIZED:
        raise ValidationError({"contract": "مطالبه فقط از قرارداد قطعی ساخته می‌شود."})
    from .contract_party_contacts import validate_contract_party_links
    validate_contract_party_links(contract)
    if not contract.parties.filter(contact=debtor_contact).exists():
        raise ValidationError({"debtor_contact": "بدهکار باید از طرف‌های همین قرارداد باشد."})
    from apps.basics.deal_behaviors import commission_for_version
    prior_finance = frozen_contract_finance(contract)
    if contract.deal_type_version_id and (prior_finance.get('enabled') if prior_finance is not None else commission_for_version(contract.deal_type_version)['enabled']):
        frozen = frozen_contract_finance(contract)
        if frozen is None or not any(row['contact'] == debtor_contact.pk and Decimal(row['amount']) > 0 for row in frozen.get('allocations', [])):
            raise ValidationError({'debtor_contact': 'این مخاطب در تقسیم بدهی ثابت قرارداد بدهکار نیست.'})
        if any(payload.get(key) not in (None, '', [], {}) for key in ('base_amount', 'agreed_amount', 'shares', 'beneficiaries', 'role_shares')) or payload.get('calculation_mode') not in (None, '', 'POLICY'):
            raise ValidationError({'commission': 'مبلغ و تقسیم بدهی این قرارداد پیش از امضا ثابت شده است.'})
        if payload.get('policy_version') not in (None, '', frozen['policy']['policy_version_id']):
            raise ValidationError({'policy_version': 'سیاست کمیسیون این قرارداد پیش از امضا ثابت شده است.'})
        return next(claim for claim in auto_create_commissions(contract, user) if claim.debtor_contact_id == debtor_contact.pk)
    existing = models.Commission.objects.filter(contract=contract, debtor_contact=debtor_contact).exclude(status=models.Commission.Status.CANCELLED).first()
    if existing:
        return existing
    base_raw = payload.get("base_amount")
    base = _decimal(base_raw, "base_amount", allow_zero=False) if base_raw not in (None, "") else contract_base_amount(contract)
    if base is None:
        if payload.get("calculation_mode") == "AGREED":
            base = Decimal("0")
        else:
            raise ValidationError({"base_amount": "مبلغ مبنای قرارداد مشخص نیست؛ مبلغ مبنا را وارد کنید."})
    available = models.CommissionPolicyVersion.objects.filter(
        status=models.CommissionPolicyVersion.Status.PUBLISHED,
        deal_type_id=contract.deal.property_file.deal_type_id,
    )
    policy_id = payload.get("policy_version")
    if policy_id not in (None, ""):
        try:
            policy = available.filter(pk=int(policy_id)).first()
        except (TypeError, ValueError):
            policy = None
    else:
        policy = available.order_by("-version_number").first()
    if policy is None:
        raise ValidationError({"policy_version": "یک سیاست منتشرشده مربوط به همین نوع معامله انتخاب کنید."})
    mode = payload.get("calculation_mode") or "POLICY"
    if mode not in ("POLICY", "AGREED"):
        raise ValidationError({"calculation_mode": "روش ساخت مطالبه معتبر نیست."})
    if payload.get("final_amount") not in (None, ""):
        raise ValidationError({"final_amount": "برای مبلغ توافقی، روش عرفی/توافقی و مبلغ توافق را مشخص کنید."})
    snapshot = policy_snapshot(policy, base)
    snapshot["calculation_mode"] = mode
    if mode == "AGREED":
        reason = str(payload.get("agreement_reason") or "").strip()
        if not reason or len(reason) > 2000:
            raise ValidationError({"agreement_reason": "شرح توافق را با حداکثر ۲۰۰۰ نویسه وارد کنید."})
        amount = _decimal(payload.get("agreed_amount"), "agreed_amount", allow_zero=False)
        if amount != amount.to_integral_value() or amount > Decimal("999999999999999999"):
            raise ValidationError({"agreed_amount": "مبلغ توافق باید به تومان کامل و حداکثر ۱۸ رقم باشد."})
        snapshot.update({"agreement_reason": reason, "agreed_amount": str(amount), "agreed_by": user.pk})
    else:
        if payload.get("agreed_amount") not in (None, "") or payload.get("agreement_reason"):
            raise ValidationError({"agreed_amount": "مبلغ توافقی فقط در روش عرفی/توافقی مجاز است."})
        amount = calculate_commission(policy, base)
    if payload.get("role_shares"):
        raise ValidationError({"role_shares": "درصد نقش‌ها از سیاست انتخابی تعیین می‌شود."})
    if "role_shares" in policy.parameters or mode == "AGREED":
        if payload.get("shares"):
            raise ValidationError({"shares": "سهم‌ها از سیاست تعیین می‌شوند؛ فقط افراد ذی‌نفع را انتخاب کنید."})
        if mode == "AGREED" and "role_shares" not in snapshot["parameters"]:
            snapshot["parameters"] = {**snapshot["parameters"], "role_shares": []}
        shares, role_members = role_budgets(snapshot["parameters"], payload.get("beneficiaries") or [], amount, user)
        snapshot["role_beneficiaries"] = role_members
    else:
        if payload.get("beneficiaries"):
            raise ValidationError({"beneficiaries": "سیاست این مطالبه سهم نقش ندارد."})
        shares = _normalize_shares(payload, amount, user)
    due_at = payload.get("due_at")
    commission = models.Commission.objects.create(
        contract=contract,
        debtor_contact=debtor_contact,
        policy_version=policy,
        calculation_snapshot=snapshot,
        calculated_amount=amount,
        final_amount=amount,
        due_at=due_at,
    )
    for share in shares:
        models.CommissionShare.objects.create(commission=commission, **share)
    _notify_finance(
        [*permission_recipients("finance.manage", user), *admin_recipients(user)],
        notification_type=Notification.NotificationType.COMMISSION_PENDING,
        title="مطالبه کمیسیون در انتظار تأیید",
        message=f"برای قرارداد {contract.contract_number} مطالبه‌ای به مبلغ {_fa_amount(amount)} تومان ثبت شد.",
        event_key=f"commission-created:{commission.pk}",
        metadata={"subject_type": "COMMISSION", "subject_id": commission.pk, "contract_id": contract.pk},
    )
    return commission


def cancel_commission(commission, user, payload):
    if not (has_permission(user, "finance.manage")):
        raise PermissionDenied("شما اجازه لغو مطالبه را ندارید.")
    if commission.status == models.Commission.Status.CANCELLED:
        return commission
    if commission_received(commission) != 0 or any(share_paid(share) != 0 for share in commission.shares.all()):
        raise ValidationError({"status": "مطالبه دارای دریافت یا پرداخت سهم را نمی‌توان لغو کرد؛ ابتدا وجوه وابسته را برگشت دهید."})
    reason = str(payload.get("reason") or "").strip()
    if not reason or len(reason) > 2000:
        raise ValidationError({"reason": "دلیل لغو را با حداکثر ۲۰۰۰ نویسه وارد کنید."})
    from django.utils import timezone
    commission.calculation_snapshot = {**(commission.calculation_snapshot or {}), "cancellation": {"reason": reason, "by": user.pk, "at": timezone.now().isoformat()}}
    commission.status = models.Commission.Status.CANCELLED
    commission.save(update_fields=["status", "calculation_snapshot", "updated_at"])
    return commission


def approve_commission(commission, user, payload):
    if not (has_permission(user, "finance.manage")):
        raise PermissionDenied("شما اجازه تأیید مطالبه را ندارید.")
    if commission.status != models.Commission.Status.PENDING:
        raise ValidationError({"status": "مطالبه‌ای که از حالت انتظار خارج شده قابل تأیید مجدد نیست."})
    if commission.calculation_snapshot.get("manual_pending"):
        raise ValidationError({"commission": "ابتدا مبلغ کمیسیون و پرداخت‌کننده را دستی تکمیل کنید."})
    adjustment = _signed_decimal(payload.get("adjustment_amount") or 0, "adjustment_amount")
    reason = str(payload.get("adjustment_reason") or "").strip()
    if adjustment and not reason:
        raise ValidationError({"adjustment_reason": "برای تعدیل مبلغ، ثبت دلیل الزامی است."})
    final_amount = commission.calculated_amount + adjustment
    if final_amount <= 0:
        raise ValidationError({"adjustment_amount": "مبلغ نهایی باید مثبت باشد."})
    role_based = "role_beneficiaries" in (commission.calculation_snapshot or {})
    if role_based:
        pools = commission.calculation_snapshot["role_beneficiaries"]
        if any(not pool.get("members") for pool in pools):
            raise ValidationError({"beneficiaries": "برای هر نقش دارای سهم، افراد ذی‌نفع را پیش از تأیید انتخاب کنید."})
        for share in commission.shares.all():
            if share.beneficiary_type == models.CommissionShare.BeneficiaryType.ROLE:
                share.amount = (final_amount * share.share_percent / 100).quantize(Decimal("1"), rounding=ROUND_DOWN)
                share.save(update_fields=["amount"])
    if commission_share_total(commission) > final_amount:
        raise ValidationError({"adjustment_amount": "مبلغ نهایی نمی‌تواند از مجموع سهم‌های ثبت‌شده کمتر باشد."})
    if final_amount < commission_received(commission):
        raise ValidationError({"adjustment_amount": "مبلغ نهایی از وجه وصول‌شده کمتر نمی‌تواند باشد."})
    commission.adjustment_amount = adjustment
    commission.adjustment_reason = reason
    commission.final_amount = final_amount
    commission.status = models.Commission.Status.APPROVED
    commission.save()
    commission.shares.filter(status=models.CommissionShare.Status.PENDING).update(
        status=models.CommissionShare.Status.APPROVED
    )
    _notify_finance(
        [*permission_recipients("finance.view", user), *admin_recipients(user)],
        notification_type=Notification.NotificationType.COMMISSION_APPROVED,
        title="تأیید مطالبه کمیسیون",
        message=f"مطالبه قرارداد {(commission.contract.contract_number if commission.contract_id else f'نتیجه موفق #{commission.result_deal_id}')} به مبلغ {_fa_amount(commission.final_amount)} تومان تأیید شد.",
        event_key=f"commission-approved:{commission.pk}",
        metadata={"subject_type": "COMMISSION", "subject_id": commission.pk, "contract_id": commission.contract_id},
    )
    return commission


def record_payment(user, validated_data):
    if not (has_permission(user, "finance.manage")):
        raise PermissionDenied("شما اجازه ثبت وجه را ندارید.")
    data = dict(validated_data)
    allocation_items = data.pop("allocations", None) or []
    adjustment = data.pop("commission_adjustment_amount", Decimal("0"))
    adjustment_reason = data.pop("commission_adjustment_reason", "")
    if (adjustment or adjustment_reason) and (data.get("direction") != models.Payment.Direction.IN or len(allocation_items) != 1):
        raise ValidationError({"commission_adjustment_amount": "تعدیل مبلغ فقط همراه اولین دریافت یک مطالبه مجاز است."})
    amount = Decimal(str(data.get("amount") or 0))
    if amount <= 0:
        raise ValidationError({"amount": "مبلغ وجه باید مثبت باشد."})
    if payment_allocated_amount(allocation_items) > amount:
        raise ValidationError({"allocations": "جمع تخصیص‌ها از مبلغ وجه بیشتر است."})
    direction = data.get("direction")
    contact = data.get("contact")
    payment_user = data.get("user")
    commissions = set()
    shares = set()
    seen = set()
    for item in allocation_items:
        item_amount = Decimal(str(item.get("amount") or 0))
        commission = item.get("commission")
        share = item.get("commission_share")
        target = (
            ("commission", commission.pk)
            if commission is not None
            else ("share", share.pk)
            if share is not None
            else None
        )
        if target is None:
            raise ValidationError({"allocations": "هر تخصیص باید یک مطالبه یا سهم داشته باشد."})
        if target in seen:
            raise ValidationError({"allocations": "هر مطالبه یا سهم را فقط یک‌بار در هر وجه تخصیص دهید."})
        seen.add(target)
        if item_amount <= 0:
            raise ValidationError({"allocations": "هر تخصیص وجه باید مبلغ مثبت داشته باشد."})
        if direction == models.Payment.Direction.IN:
            if commission is None or share is not None:
                raise ValidationError({"allocations": "وجه دریافتی باید فقط به یک مطالبه کمیسیون تخصیص یابد."})
            locked = models.Commission.objects.select_for_update().get(pk=commission.pk)
            if locked.status == models.Commission.Status.PENDING:
                approve_commission(locked, user, {"adjustment_amount": adjustment, "adjustment_reason": adjustment_reason})
            elif adjustment or adjustment_reason:
                raise ValidationError({"commission_adjustment_amount": "پس از اولین دریافت یا تأیید، مبلغ مطالبه از این مسیر تغییر نمی‌کند."})
            if locked.status not in (
                models.Commission.Status.APPROVED,
                models.Commission.Status.PARTIALLY_PAID,
            ):
                raise ValidationError({"allocations": "وصول فقط برای مطالبه تأییدشده ثبت می‌شود."})
            if contact is None or contact.pk != locked.debtor_contact_id:
                raise ValidationError({"contact": "شخص پرداخت‌کننده باید با بدهکار مطالبه یکسان باشد."})
            if commission_received(locked) + item_amount > locked.final_amount:
                raise ValidationError({"allocations": "تخصیص از مانده مطالبه بیشتر است."})
            commissions.add(locked.pk)
        elif direction == models.Payment.Direction.OUT:
            if contact is not None:
                raise ValidationError({"contact": "وجه پرداختی به ذی‌نفع سهم تخصیص می‌یابد، نه شخص بدهکار."})
            if share is None or commission is not None:
                raise ValidationError({"allocations": "وجه پرداختی باید فقط به یک سهم کمیسیون تخصیص یابد."})
            models.Commission.objects.select_for_update().get(pk=share.commission_id)
            locked_share = models.CommissionShare.objects.select_for_update().select_related("commission").get(pk=share.pk)
            if locked_share.commission.status == models.Commission.Status.CANCELLED:
                raise ValidationError({"allocations": "برای مطالبه لغوشده پرداخت سهم ثبت نمی‌شود."})
            if locked_share.status not in (
                models.CommissionShare.Status.APPROVED,
                models.CommissionShare.Status.PARTIALLY_PAID,
            ):
                raise ValidationError({"allocations": "پرداخت فقط برای سهم تأییدشده ثبت می‌شود."})
            if locked_share.beneficiary_type == models.CommissionShare.BeneficiaryType.USER:
                if payment_user is None or payment_user.pk != locked_share.beneficiary_user_id:
                    raise ValidationError({"user": "دریافت‌کننده وجه باید با ذی‌نفع سهم یکسان باشد."})
            elif locked_share.beneficiary_type == models.CommissionShare.BeneficiaryType.ROLE:
                pools = locked_share.commission.calculation_snapshot.get("role_beneficiaries", [])
                members = next((p.get("members", []) for p in pools if p["role"] == locked_share.beneficiary_role), [])
                if payment_user is not None and payment_user.pk not in {m["id"] for m in members}:
                    raise ValidationError({"user": "دریافت‌کننده باید از ذی‌نفع‌های ثبت‌شده این سهم جمعی باشد."})
            elif payment_user is not None:
                raise ValidationError({"user": "برای سهم مجموعه، کاربر دریافت‌کننده انتخاب نمی‌شود."})
            if share_paid(locked_share) + item_amount > locked_share.amount:
                raise ValidationError({"allocations": "پرداخت از مبلغ سهم بیشتر است."})
            if item_amount > share_balance(locked_share)["payable_amount"]:
                raise ValidationError({"allocations": "پرداخت سهم فقط به نسبت کمیسیون وصول‌شده و پس از کسر پرداخت‌های قبلی مجاز است."})
            shares.add(locked_share.pk)
        else:
            raise ValidationError({"direction": "جهت وجه باید دریافت یا پرداخت باشد."})
    payment = models.Payment.objects.create(recorded_by=user, **data)
    for item in allocation_items:
        models.PaymentAllocation.objects.create(payment=payment, **item)
    for commission_id in commissions:
        refresh_commission_status(models.Commission.objects.get(pk=commission_id))
    for share_id in shares:
        refresh_share_status(models.CommissionShare.objects.get(pk=share_id))
    direction_label = "دریافت" if payment.direction == models.Payment.Direction.IN else "پرداخت"
    _notify_finance(
        [*permission_recipients("finance.view", user), *admin_recipients(user)],
        notification_type=Notification.NotificationType.PAYMENT_RECORDED,
        event_kind="payment_received" if payment.direction == models.Payment.Direction.IN else "payment_paid",
        title=f"ثبت وجه {direction_label}",
        message=f"وجه {direction_label} به مبلغ {_fa_amount(payment.amount)} تومان ثبت و تخصیص داده شد.",
        event_key=f"payment-recorded:{payment.pk}",
        metadata={"subject_type": "PAYMENT", "subject_id": payment.pk},
    )
    return payment


def payment_allocated_amount(allocations):
    total = Decimal("0")
    for item in allocations:
        if hasattr(item, "get"):
            total += Decimal(str(item.get("amount") or 0))
        else:
            total += Decimal(str(getattr(item, "amount", 0) or 0))
    return total


def reverse_payment(payment, user):
    if not (has_permission(user, "finance.manage")):
        raise PermissionDenied("شما اجازه برگشت وجه را ندارید.")
    if payment.reversal_of_id is not None:
        raise ValidationError({"reversal_of": "سند برگشت را نمی‌توان دوباره برگشت زد."})
    if payment.status == models.Payment.Status.REVERSED:
        existing = models.Payment.objects.filter(reversal_of=payment).first()
        if existing is not None:
            return existing
        raise ValidationError({"status": "این وجه قبلاً برگشت خورده است."})
    # Use the same parent lock as receipts and payouts so collection cannot
    # disappear while its proportional share is being paid.
    allocations = list(payment.allocations.all())
    parent_ids = {a.commission_id or a.commission_share.commission_id for a in allocations}
    parents = {c.pk: c for c in models.Commission.objects.select_for_update().filter(pk__in=parent_ids).order_by("pk")}
    if payment.direction == models.Payment.Direction.IN:
        for commission_id, commission in parents.items():
            removed = sum((a.amount for a in allocations if a.commission_id == commission_id), Decimal("0"))
            received_after = commission_received(commission) - removed
            if any(share_paid(s) > share_collected_entitlement(s, received_after) for s in commission.shares.all()):
                raise ValidationError({"allocations": "ابتدا پرداخت سهم‌های وابسته به این دریافت را برگشت بزنید، سپس دریافت را برگشت دهید."})
    from django.utils import timezone

    reversal = models.Payment.objects.create(
        direction=payment.direction,
        contact=payment.contact,
        user=payment.user,
        amount=payment.amount,
        paid_at=timezone.now(),
        method=payment.method,
        reference_number=f"REV-{payment.pk}",
        recorded_by=user,
        reversal_of=payment,
    )
    for allocation in payment.allocations.all():
        models.PaymentAllocation.objects.create(
            payment=reversal,
            commission=allocation.commission,
            commission_share=allocation.commission_share,
            amount=-allocation.amount,
        )
    payment.status = models.Payment.Status.REVERSED
    payment.save(update_fields=["status"])
    for commission_id in set(payment.allocations.values_list("commission_id", flat=True)) - {None}:
        refresh_commission_status(models.Commission.objects.get(pk=commission_id))
    for share_id in set(payment.allocations.values_list("commission_share_id", flat=True)) - {None}:
        refresh_share_status(models.CommissionShare.objects.get(pk=share_id))
    _notify_finance(
        [*permission_recipients("finance.view", user), *admin_recipients(user)],
        notification_type=Notification.NotificationType.PAYMENT_REVERSED,
        event_kind="payment_receipt_reversed" if payment.direction == models.Payment.Direction.IN else "payment_payout_reversed",
        title="برگشت وجه",
        message=f"وجه شماره {payment.pk} به مبلغ {_fa_amount(payment.amount)} تومان با سند برگشت شماره {reversal.pk} برگشت خورد.",
        event_key=f"payment-reversed:{reversal.pk}",
        metadata={"subject_type": "PAYMENT", "subject_id": reversal.pk, "reversal_of": payment.pk},
    )
    return reversal


def _claim_row(commission):
    balance = commission_balance(commission)
    return {
        "id": commission.pk,
        "status": commission.status,
        "status_label": commission.get_status_display(),
        "calculated_amount": str(commission.calculated_amount),
        "adjustment_amount": str(commission.adjustment_amount),
        "final_amount": str(balance["final_amount"]),
        "received_amount": str(balance["received_amount"]),
        "remaining_amount": "0" if commission.status == models.Commission.Status.CANCELLED else str(balance["remaining_amount"]),
        "shares_total": str(balance["shares_total"]),
        "company_net_amount": str(balance["final_amount"] - sum((s.amount for s in commission.shares.all() if s.beneficiary_type != models.CommissionShare.BeneficiaryType.COMPANY), Decimal("0"))),
        "due_at": commission.due_at.isoformat() if commission.due_at else None,
        "policy_version": commission.policy_version_id,
        "calculation_snapshot": commission.calculation_snapshot,
        "debtor_contact": commission.debtor_contact_id,
    }


def _share_row(share):
    balance = share_balance(share)
    pool = next((p for p in (share.commission.calculation_snapshot or {}).get("role_beneficiaries", []) if p["role"] == share.beneficiary_role), {})
    return {
        "id": share.pk,
        "beneficiary_type": share.beneficiary_type,
        "beneficiary_user": share.beneficiary_user_id,
        "beneficiary_role": share.beneficiary_role,
        "beneficiary_members": pool.get("members", []),
        "beneficiary_name": pool.get("name") or (
            staff_display_name(share.beneficiary_user)
            if share.beneficiary_user_id
            else "مجموعه"
        ),
        "share_percent": str(share.share_percent) if share.share_percent is not None else None,
        "amount": str(balance["amount"]),
        "paid_amount": str(balance["paid_amount"]),
        "remaining_amount": str(balance["remaining_amount"]),
        "payable_amount": str(balance["payable_amount"]),
        "status": share.status,
        "status_label": share.get_status_display(),
    }


def _payment_row(payment):
    return {
        "id": payment.pk,
        "direction": payment.direction,
        "amount": str(payment.amount),
        "paid_at": payment.paid_at.isoformat() if payment.paid_at else None,
        "method": payment.method,
        "reference_number": payment.reference_number,
        "status": payment.status,
        "status_label": payment.get_status_display(),
        "reversal_of": payment.reversal_of_id,
        "allocations": [
            {
                "id": allocation.pk,
                "commission": allocation.commission_id,
                "commission_share": allocation.commission_share_id,
                "amount": str(allocation.amount),
            }
            for allocation in payment.allocations.all()
        ],
    }


def finance_overview(user):
    from .access import (
        scoped_commission_queryset,
        scoped_contract_queryset,
        scoped_payment_queryset,
    )

    contracts = (
        scoped_contract_queryset(user)
        .filter(status=models.Contract.Status.FINALIZED)
        .select_related("deal__property_file", "deal__property_file__deal_type")
        .prefetch_related("commissions__shares", "commissions__allocations__payment")
        .order_by("-finalized_at", "-created_at")
    )
    rows = []
    totals = {"claimed": Decimal("0"), "received": Decimal("0"), "shares_paid": Decimal("0")}
    for contract in contracts[:200]:
        claims = [claim for claim in contract.commissions.all() if claim.status != models.Commission.Status.CANCELLED]
        claimed = sum((claim.final_amount for claim in claims), Decimal("0"))
        received = sum((commission_received(claim) for claim in claims), Decimal("0"))
        shares = [share for claim in claims for share in claim.shares.all()]
        shares_paid = sum((share_paid(share) for share in shares), Decimal("0"))
        totals["claimed"] += claimed
        totals["received"] += received
        totals["shares_paid"] += shares_paid
        file_obj = contract.deal.property_file
        rows.append(
            {
                "id": contract.pk,
                "contract_number": contract.contract_number,
                "status": contract.status,
                "finalized_at": contract.finalized_at.isoformat() if contract.finalized_at else None,
                "deal_type": file_obj.deal_type.display_name if file_obj.deal_type_id else "نامشخص",
                "title": file_obj.title,
                "deal_value": str(contract_base_amount(contract) or 0),
                "claims_count": len(claims),
                "claimed": str(claimed),
                "received": str(received),
                "remaining": str(claimed - received),
                "shares_total": str(sum((share.amount for share in shares), Decimal("0"))),
                "shares_paid": str(shares_paid),
            }
        )
    for claim in scoped_commission_queryset(user).filter(result_deal__isnull=False).select_related("result_deal__property_file__deal_type").prefetch_related("shares").order_by("-created_at")[:200]:
        deal = claim.result_deal
        active = claim.status != models.Commission.Status.CANCELLED
        claimed = claim.final_amount if active else Decimal("0")
        received = commission_received(claim) if active else Decimal("0")
        paid = sum((share_paid(share) for share in claim.shares.all()), Decimal("0")) if active else Decimal("0")
        totals["claimed"] += claimed
        totals["received"] += received
        totals["shares_paid"] += paid
        rows.append({"id": -deal.pk, "contract_number": f"نتیجه موفق #{deal.pk}",
                     "status": "FINALIZED", "finalized_at": deal.closed_at.isoformat() if deal.closed_at else None,
                     "deal_type": deal.property_file.deal_type.display_name, "title": deal.property_file.title,
                     "deal_value": "", "claims_count": int(active), "claimed": str(claimed),
                     "received": str(received), "remaining": str(claimed - received),
                     "shares_total": str(commission_share_total(claim) if active else 0), "shares_paid": str(paid)})
    totals["outstanding"] = totals["claimed"] - totals["received"]
    return {
        "contracts": rows,
        "totals": {key: str(value) for key, value in totals.items()},
        "claim_count": scoped_commission_queryset(user).exclude(status=models.Commission.Status.CANCELLED).count(),
        "payment_count": scoped_payment_queryset(user).count(),
    }


def finance_contract_detail(contract, user):
    from django.db.models import Sum

    from .access import scoped_commission_queryset

    claims = list(
        scoped_commission_queryset(user)
        .filter(contract=contract)
        .select_related("policy_version")
        .prefetch_related("shares__beneficiary_user", "allocations__payment")
    )
    claim_ids = [claim.pk for claim in claims]
    payments = (
        models.Payment.objects.filter(
            Q(allocations__commission_id__in=claim_ids)
            | Q(allocations__commission_share__commission_id__in=claim_ids)
        )
        .distinct()
        .prefetch_related("allocations")
        .order_by("-paid_at")
    )
    file_obj = contract.deal.property_file
    policies = models.CommissionPolicyVersion.objects.filter(
        deal_type_id=file_obj.deal_type_id
    ).order_by("-version_number")
    current_policy = policies.filter(status="PUBLISHED").first()
    previews = []
    base_amount = contract_base_amount(contract)
    if base_amount:
        from .commission_policy import validate_role_rules
        for candidate in policies.filter(status="PUBLISHED"):
            try:
                quoted = calculate_commission(candidate, base_amount)
                quoted_shares = sum(((quoted * Decimal(r["percent"]) / 100).quantize(Decimal("1"), rounding=ROUND_DOWN) for r in validate_role_rules(candidate.parameters)), Decimal("0"))
                previews.append({"policy_version": candidate.pk, "amount": str(quoted), "shares_total": str(quoted_shares), "company_net_amount": str(quoted - quoted_shares)})
            except ValidationError:
                continue
    preview = next((p for p in previews if current_policy and p["policy_version"] == current_policy.pk), None)
    from .contract_details import schema_for, contract_details_schema
    party_schema = schema_for(contract) if contract.deal_type_version_id else contract_details_schema(None)
    party_labels = party_schema.get("party_roles", {})
    debtor_options = {}
    for party in contract.parties.select_related("contact").order_by("pk"):
        role_label = party_labels.get(party.party_role, "طرف قرارداد")
        if party.contact_id in debtor_options:
            debtor_options[party.contact_id]["label"] += f"، {role_label}"
        else:
            debtor_options[party.contact_id] = {
                "contact": party.contact_id,
                "role": party.party_role,
                "label": f"{(party.identity_snapshot or {}).get('full_name') or party.contact.full_name} · {role_label}",
            }
    return {
        "debtor_options": list(debtor_options.values()),
        "policy_preview": preview,
        "policy_previews": previews,
        "contract": {
            "id": contract.pk,
            "contract_number": contract.contract_number,
            "status": contract.status,
            "deal_value": str(contract_base_amount(contract) or 0),
            "deal_type": file_obj.deal_type.display_name if file_obj.deal_type_id else "نامشخص",
            "title": file_obj.title,
            "terms_snapshot": contract.terms_snapshot,
        },
        "claims": [
            {
                **_claim_row(claim),
                "shares": [_share_row(share) for share in claim.shares.all()],
                "payments": [
                    _payment_row(allocation.payment)
                    for allocation in claim.allocations.all()
                ],
            }
            for claim in claims
        ],
        "payments": [_payment_row(payment) for payment in payments[:200]],
        "policies": [
            {
                "id": policy.pk,
                "name": policy.name,
                "version_number": policy.version_number,
                "status": policy.status,
                "calculation_method": policy.calculation_method,
                "parameters": policy.parameters,
            }
            for policy in policies
        ],
        "totals": {
            "claimed": str(sum((claim.final_amount for claim in claims if claim.status != models.Commission.Status.CANCELLED), Decimal("0"))),
            "received": str(sum((commission_received(claim) for claim in claims), Decimal("0"))),
        },
        "can_manage": has_permission(user, "finance.manage"),
        "can_policy": has_permission(user, "finance.policy"),
    }


def set_commission_beneficiaries(commission, user, payload):
    if not (has_permission(user, "finance.manage")):
        raise PermissionDenied("شما اجازه تعیین ذی‌نفع‌ها را ندارید.")
    if commission.status != models.Commission.Status.PENDING or commission.shares.filter(allocations__isnull=False).exists():
        raise ValidationError({"status": "ذی‌نفع‌ها فقط پیش از تأیید و ثبت پرداخت قابل تغییرند."})
    snapshot = dict(commission.calculation_snapshot or {})
    params = snapshot.get("parameters", {})
    if "role_shares" not in params:
        raise ValidationError({"policy_version": "سیاست ثبت‌شده این مطالبه سهم نقش ندارد؛ سوابق قبلی بازنویسی نمی‌شوند."})
    shares, pools = role_budgets(params, payload.get("beneficiaries") or [], commission.final_amount, user)
    commission.shares.all().delete()
    for share in shares:
        models.CommissionShare.objects.create(commission=commission, **share)
    snapshot["role_beneficiaries"] = pools
    commission.calculation_snapshot = snapshot
    commission.save(update_fields=["calculation_snapshot", "updated_at"])
    return commission


def frozen_contract_finance(contract):
    from copy import deepcopy
    return next((deepcopy(event) for event in reversed(contract.content_history or [])
                 if event.get('action') == 'frozen_finance'), None)


def _finance_parties(contract):
    return [{'id': party.pk, 'contact': party.contact_id, 'role': party.party_role,
             'percent': (party.identity_snapshot or {}).get('commission_percent')}
            for party in contract.parties.order_by('pk')]


def _finance_fingerprint(contract, parties):
    import hashlib
    import json
    return hashlib.sha256(json.dumps({'terms': contract.terms_snapshot, 'parties': parties},
                                   sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def freeze_contract_finance(contract, user):
    """Caller holds the contract lock; the first signature fixes policy and debtor amounts."""
    from copy import deepcopy
    from django.utils import timezone
    from apps.basics.deal_behaviors import commission_for_version, policy_for_version
    from .commission_policy import allocate_debtors
    parties = _finance_parties(contract)
    fingerprint = _finance_fingerprint(contract, parties)
    existing = frozen_contract_finance(contract)
    has_signed = contract.parties.filter(signature__status='SIGNED').exists()
    if existing and has_signed:
        if existing.get('fingerprint') != fingerprint:
            raise ValidationError({'commission': 'شرایط یا تقسیم بدهی پس از امضا تغییر کرده است؛ ابتدا امضاها را از مسیر بازبینی باز کنید.'})
        return existing
    config = (policy_for_version(contract.deal_type_version)['commission']
              if has_signed or contract.status == models.Contract.Status.FINALIZED
              else commission_for_version(contract.deal_type_version))
    frozen = {'action': 'frozen_finance', 'enabled': config['enabled'], 'fingerprint': fingerprint,
              'at': timezone.now().isoformat(), 'by': user.pk}
    if config['enabled']:
        policy = models.CommissionPolicyVersion.objects.select_for_update().filter(
            pk=config.get('policy_version'), status='PUBLISHED',
            deal_type_id=contract.deal_type_version.deal_type_id).first()
        if policy is None:
            raise ValidationError({'commission': 'سیاست منتشرشدهٔ کمیسیون همین نوع معامله را در تنظیم رفتار انتخاب کنید.'})
        base = contract_base_amount(contract)
        amount = calculate_commission(policy, base)
        pools, members = role_budgets(policy.parameters, [], amount, user)
        allocations = allocate_debtors(config['debtors'], parties, amount, mode=config.get('allocation_mode', 'shared_total'))
        total = sum(Decimal(row['amount']) for row in allocations)
        frozen.update(policy=deepcopy(policy_snapshot(policy, base or 0)), amount=str(total),
                      allocations=allocations,
                      role_shares=[{'role': p['beneficiary_role'], 'percent': str(p['share_percent'])} for p in pools],
                      role_beneficiaries=members, due_days=config.get('due_days', 30))
    contract.content_history = [*(contract.content_history or []), frozen]
    contract.save(update_fields=['content_history', 'updated_at'])
    return frozen


def auto_create_commissions(contract, user):
    """Use frozen financial facts only, within the enclosing finalization transaction."""
    from copy import deepcopy
    from django.utils import timezone
    frozen = frozen_contract_finance(contract)
    if frozen is None:
        frozen = freeze_contract_finance(contract, user)
    if frozen.get('fingerprint') != _finance_fingerprint(contract, _finance_parties(contract)):
        raise ValidationError({'commission': 'شرایط مالی با تصویر ثابت زمان امضا یکسان نیست.'})
    if not frozen.get('enabled'):
        return []
    claims = []
    for allocation in frozen['allocations']:
        amount = Decimal(allocation['amount'])
        if amount == 0:
            continue
        snapshot = {**deepcopy(frozen['policy']), 'calculation_mode': 'POLICY',
                    'total_commission': frozen['amount'], 'debtor_sources': deepcopy(allocation['sources']),
                    'role_beneficiaries': deepcopy(frozen['role_beneficiaries'])}
        claim, created = models.Commission.objects.exclude(status='CANCELLED').get_or_create(
            contract=contract, debtor_contact_id=allocation['contact'],
            defaults={'policy_version_id': frozen['policy']['policy_version_id'],
                      'calculated_amount': amount, 'final_amount': amount,
                      'calculation_snapshot': snapshot,
                      'due_at': timezone.now() + timezone.timedelta(days=frozen['due_days'])})
        if created:
            for share in frozen['role_shares']:
                models.CommissionShare.objects.create(commission=claim, beneficiary_type='ROLE',
                    beneficiary_role=share['role'], share_percent=Decimal(share['percent']),
                    amount=(amount * Decimal(share['percent']) / 100).quantize(Decimal('1'), rounding=ROUND_DOWN))
        elif claim.calculation_snapshot != snapshot or claim.calculated_amount != amount:
            raise ValidationError({'commission': 'مطالبه موجود با تقسیم بدهی ثابت قرارداد یکسان نیست.'})
        claims.append(claim)
    return claims


def result_commission_contacts(deal):
    """Only the recorded participants and the inquiry applicant can pay this result."""
    return models.Contact.objects.filter(Q(deal_participations__deal=deal) | Q(pk=deal.inquiry.contact_id)).distinct()


def complete_manual_commission(commission, user, payload):
    if not (has_permission(user, "finance.manage")):
        raise PermissionDenied("شما اجازه تکمیل کمیسیون را ندارید.")
    if not commission.result_deal_id or not commission.calculation_snapshot.get("manual_pending") or commission.status != "PENDING":
        raise ValidationError({"commission": "این رکورد در انتظار تکمیل دستی نیست."})
    if payload.get("calculation_mode") not in (None, "", "AGREED"):
        raise ValidationError({"calculation_mode": "مبلغ این کمیسیون فقط دستی ثبت می‌شود."})
    amount = _decimal(payload.get("agreed_amount"), "agreed_amount", allow_zero=False)
    if amount != amount.to_integral_value() or amount > Decimal("999999999999999999"):
        raise ValidationError({"agreed_amount": "مبلغ باید تومان کامل و حداکثر ۱۸ رقم باشد."})
    reason = str(payload.get("agreement_reason") or "").strip()
    if not reason or len(reason) > 2000:
        raise ValidationError({"agreement_reason": "شرح مبلغ دستی را با حداکثر ۲۰۰۰ نویسه وارد کنید."})
    try:
        debtor_id = int(payload.get("debtor_contact"))
    except (TypeError, ValueError, OverflowError):
        raise ValidationError({"debtor_contact": "پرداخت‌کننده را انتخاب کنید."})
    debtor = result_commission_contacts(commission.result_deal).filter(pk=debtor_id).first()
    if debtor is None:
        raise ValidationError({"debtor_contact": "پرداخت‌کننده را از طرف‌های همین معامله انتخاب کنید."})
    commission.debtor_contact = debtor
    commission.calculated_amount = commission.final_amount = amount
    commission.calculation_snapshot = {**commission.calculation_snapshot, "manual_pending": False,
        "calculation_mode": "AGREED", "agreement_reason": reason, "agreed_amount": str(amount), "agreed_by": user.pk}
    commission.save(update_fields=["debtor_contact", "calculated_amount", "final_amount", "calculation_snapshot", "updated_at"])
    return commission


def finance_result_detail(commission, user):
    deal = commission.result_deal
    payments = models.Payment.objects.filter(Q(allocations__commission=commission) | Q(allocations__commission_share__commission=commission)).distinct().prefetch_related("allocations")
    return {"contract": {"id": -deal.pk, "contract_number": f"نتیجه موفق #{deal.pk}", "status": "FINALIZED",
                "deal_value": "", "deal_type": deal.property_file.deal_type.display_name,
                "title": deal.property_file.title, "terms_snapshot": {}, "result_only": True},
            "claims": [{**_claim_row(commission), "shares": [_share_row(share) for share in commission.shares.all()], "payments": []}],
            "payments": [_payment_row(payment) for payment in payments], "policies": [],
            "debtor_options": [{"contact": contact.pk, "role": "", "label": contact.full_name} for contact in result_commission_contacts(deal)],
            "totals": {"claimed": str(commission.final_amount), "received": str(commission_received(commission))},
            "can_manage": has_permission(user, "finance.manage"),
            "can_policy": False}
