"""Percent ownership transfers, recorded in the contract's existing audit log.

Plans never change owners. Only atomic sale finalization applies a validated plan.
"""
import re
from collections import defaultdict
from decimal import Decimal

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.accounts.permissions import require_permission, user_is_general_manager
from apps.properties.models import Property
from .. import models

TRANSFER_EVENT = "ownership_transfer"
PLAN_EVENT = "ownership_plan"


def percent(value):
    text = str(value).strip().translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫", "01234567890123456789."))
    if not re.fullmatch(r"[0-9]{1,3}(?:\.[0-9]{1,2})?", text):
        raise ValidationError({"ownership": "سهم را به درصد از کل ملک، با حداکثر دو رقم اعشار وارد کنید."})
    number = Decimal(text)
    if not 0 < number <= 100:
        raise ValidationError({"ownership": "سهم انتقال باید بیشتر از صفر و حداکثر ۱۰۰ درصد باشد."})
    return number


def number_text(value):
    return format(value.normalize(), "f")


def calculate_transfer(owners, parties, transfers, ownership):
    balances = {}
    for owner in owners:
        cid = owner["contact"]
        if cid in balances:
            raise ValidationError({"ownership": "مالک تکراری در اطلاعات ملک ثبت شده است."})
        balances[cid] = percent(owner.get("share_percent"))
    if not balances or sum(balances.values()) != 100:
        raise ValidationError({"ownership": "پیش از ثبت انتقال، سهم همه مالکان فعلی ملک باید مشخص و مجموع آن دقیقاً ۱۰۰٪ باشد."})
    if not isinstance(transfers, list) or not 1 <= len(transfers) <= 100:
        raise ValidationError({"ownership": "حداقل یک ردیف انتقال و حداکثر ۱۰۰ ردیف ثبت کنید."})
    sources = {p['id']: p for p in parties if p['role'] in ownership['from_roles']}
    targets = {p['id']: p for p in parties if p['role'] in ownership['to_roles']}
    taken, added, seen, cleaned = defaultdict(Decimal), defaultdict(Decimal), set(), []
    received = set()
    for row in transfers:
        if not isinstance(row, dict) or set(row) != {'from_party', 'to_party', 'share_percent'}:
            raise ValidationError({'ownership': 'هر انتقال باید به انتساب مشخص نقش در قرارداد متصل باشد.'})
        source, target = row['from_party'], row['to_party']
        if type(source) is not int or type(target) is not int or source not in sources or target not in targets or (source, target) in seen:
            raise ValidationError({'ownership': 'نقش انتقال‌دهنده یا گیرنده معتبر نیست یا ردیف تکراری است.'})
        seller, buyer = sources[source]['contact'], targets[target]['contact']
        seller_code = str(sources[source].get('national_code') or '').strip().translate(str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'))
        buyer_code = str(targets[target].get('national_code') or '').strip().translate(str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'))
        if seller not in balances or seller == buyer or (seller_code and seller_code == buyer_code):
            raise ValidationError({'ownership': 'انتقال‌دهنده باید مالک جاری باشد و انتقال به خود مجاز نیست.'})
        seen.add((source, target))
        received.add(target)
        amount = percent(row['share_percent'])
        taken[seller] += amount
        added[buyer] += amount
        cleaned.append({'from_party': source, 'to_party': target, 'share_percent': number_text(amount)})
    positive_roles = ownership.get('positive_roles', ownership['to_roles'] if ownership.get('require_positive', True) else [])
    required_targets = {pk for pk, row in targets.items() if row['role'] in positive_roles}
    if not required_targets <= received:
        raise ValidationError({'ownership': 'سهم مثبت هر انتساب گیرنده را مشخص کنید.'})
    if any(amount > balances[cid] for cid, amount in taken.items()):
        raise ValidationError({"ownership": "مجموع سهم فروخته‌شده از سهم فعلی فروشنده بیشتر است."})
    after = {cid: value - taken[cid] + added[cid] for cid, value in balances.items()}
    after.update({cid: value for cid, value in added.items() if cid not in balances})
    return {
        "transfers": cleaned,
        "before": [{**row, "share_percent": number_text(balances[row["contact"]])} for row in owners],
        "after": [{"contact": cid, "share_percent": number_text(value)} for cid, value in sorted(after.items()) if value > 0],
    }


def last_event(contract, action):
    return next((row for row in reversed(contract.content_history or []) if row.get("action") == action), None)


def is_sale(contract):
    from apps.basics.deal_behaviors import policy_for_version
    return policy_for_version(contract.deal_type_version)["ownership"]["enabled"]


def prepare_transfer(contract, *, allow_unused_sources=False):
    owners = list(models.PropertyParty.objects.filter(property_id=contract.deal.property_file.property_id, role="OWNER", ended_at__isnull=True).order_by("contact_id").values("contact_id", "share_percent", "contact__full_name"))
    parties = list(contract.parties.select_related("contact"))
    plan = last_event(contract, PLAN_EVENT)
    result = calculate_transfer(
        [{"contact": o["contact_id"], "name": o["contact__full_name"], "share_percent": o["share_percent"]} for o in owners],
        [{"id": p.pk, "contact": p.contact_id, "role": p.party_role, "national_code": p.contact.national_code} for p in parties],
        plan["transfers"] if plan else [],
        contract.deal_type_version.behavior_snapshot["ownership"],
    )
    used_sources = {row['from_party'] for row in result['transfers']}
    if not allow_unused_sources and any(p.party_role in contract.deal_type_version.behavior_snapshot['ownership']['from_roles'] and p.pk not in used_sources for p in parties):
        raise ValidationError({'ownership': 'طرف واگذارکننده بدون سهم انتقال در قرارداد وجود دارد؛ پیش از امضا درصدها را دوباره ذخیره کنید. برای قرارداد امضاشده ابتدا بازبینی و امضای مجدد را انجام دهید.'})
    owner_state = [{"contact": row["contact"], "share_percent": row["share_percent"]} for row in result["before"]]
    party_state = sorted((p.contact_id, p.party_role) for p in parties)
    if plan and (("owners" in plan and plan["owners"] != owner_state) or ("parties" in plan and plan["parties"] != [list(p) for p in party_state])):
        raise ValidationError({"ownership": "مالکان یا طرف‌های قرارداد پس از تنظیم انتقال تغییر کرده‌اند؛ درصدهای انتقال را دوباره بررسی و ذخیره کنید."})
    names = {o["contact_id"]: o["contact__full_name"] for o in owners}
    names.update({p.contact_id: (p.identity_snapshot or {}).get("full_name") or p.contact.full_name for p in parties})
    result["after"] = [{**row, "name": names[row["contact"]]} for row in result["after"]]
    result["party_names"] = {str(p.pk): f"{names[p.contact_id]} · {next(r['label'] for r in contract.deal_type_version.behavior_snapshot['roles'] if r['code'] == p.party_role)}" for p in parties}
    return result


def ownership_summary(contract):
    if not is_sale(contract):
        return None
    applied = last_event(contract, TRANSFER_EVENT)
    if applied:
        return {**applied, "applied": True, "ready": True, "error": ""}
    if contract.status in ("FINALIZED", "CANCELLED"):
        return {"applied": False, "ready": False, "transfers": [], "before": [], "after": [], "error": "برای این قرارداد تاریخی انتقال خودکار مالکیت ثبت نشده است."}
    owners = models.PropertyParty.objects.filter(property_id=contract.deal.property_file.property_id, role="OWNER", ended_at__isnull=True).order_by("contact_id")
    result = {"applied": False, "ready": False, "transfers": (last_event(contract, PLAN_EVENT) or {}).get("transfers", []), "before": [{"contact": o.contact_id, "name": o.contact.full_name, "share_percent": str(o.share_percent) if o.share_percent is not None else None} for o in owners.select_related("contact")], "after": [], "error": ""}
    try:
        return {**result, **prepare_transfer(contract), "ready": True}
    except ValidationError as exc:
        return {**result, "error": " ".join(exc.messages)}


@transaction.atomic
def save_transfer_plan(contract_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "contract.manage")
    contract = models.Contract.objects.select_for_update().get(pk=contract_id)
    from .access import require_contract_management
    require_contract_management(user, contract)
    from .supply_workflow import ensure_case_version
    if data.get("version") is None:
        raise ValidationError({"version": "نسخه قرارداد را ارسال کنید."})
    ensure_case_version(contract, data)
    if not is_sale(contract) or contract.status != "DRAFT" or contract.parties.filter(signature__status="SIGNED").exists():
        raise ValidationError({"ownership": "انتقال مالکیت فقط در قرارداد دارای انتقال مالکیت و پیش از اولین امضا قابل تنظیم است."})
    Property.objects.select_for_update().get(pk=contract.deal.property_file.property_id)
    # Validate without persisting an invalid plan or modifying any owners.
    contract.content_history = [*(contract.content_history or []), {"action": PLAN_EVENT, "transfers": data.get("transfers"), "version": contract.version, "changed_at": timezone.now().isoformat(), "changed_by": user.pk}]
    result = prepare_transfer(contract, allow_unused_sources=True)
    used_sources = {row['from_party'] for row in result['transfers']}
    from_roles = contract.deal_type_version.behavior_snapshot['ownership']['from_roles']
    unused = list(contract.parties.filter(party_role__in=from_roles).exclude(pk__in=used_sources).select_related('signature'))
    unused_ids = [party.pk for party in unused]
    if models.ContractRepresentation.objects.filter(Q(principal_id__in=unused_ids) | Q(representative_id__in=unused_ids)).exists():
        raise ValidationError({'ownership': 'واگذارکننده بدون سهم، رابطه نمایندگی دارد؛ ابتدا نمایندگی او را بازبینی و حذف کنید، سپس درصدهای انتقال را ذخیره کنید.'})
    contract.content_history[-1]['removed_parties'] = [
        {'id': p.pk, 'contact': p.contact_id, 'party_role': p.party_role, 'identity': p.identity_snapshot,
         'signature_status': getattr(getattr(p, 'signature', None), 'status', 'PENDING')}
        for p in unused
    ]
    # These are contract assignments, never the property's actual ownership links.
    contract.parties.filter(pk__in=unused_ids).delete()
    from .deal_policy import validate_parties
    validate_parties(contract, 'contract')
    contract.content_history[-1]["ownership_share_before"] = (contract.contract_details or {}).get("ownership_share")
    total = sum(Decimal(row["share_percent"]) for row in result["transfers"])
    contract.contract_details = {**(contract.contract_details or {}), "ownership_share": number_text(total) + "٪"}
    contract.content_history[-1]["transfers"] = result["transfers"]
    contract.content_history[-1]["owners"] = [{"contact": row["contact"], "share_percent": row["share_percent"]} for row in result["before"]]
    contract.content_history[-1]["parties"] = [list(p) for p in sorted(contract.parties.values_list("contact_id", "party_role"))]
    totals = defaultdict(Decimal)
    for row in result['transfers']:
        totals[row['from_party']] += Decimal(row['share_percent'])
        totals[row['to_party']] += Decimal(row['share_percent'])
    transfer_roles = set(from_roles) | set(contract.deal_type_version.behavior_snapshot['ownership']['to_roles'])
    for party in contract.parties.filter(party_role__in=transfer_roles):
        party.identity_snapshot = {**(party.identity_snapshot or {}), 'share': number_text(totals[party.pk]) + '٪'}
        party.save(update_fields=['identity_snapshot'])
    contract.version += 1
    contract.save(update_fields=["content_history", "contract_details", "version", "updated_at"])
    return contract


def apply_transfer(contract, user, at):
    """Caller holds contract/property locks and an atomic finalization transaction."""
    result = prepare_transfer(contract)
    prop = contract.deal.property_file.property
    current = {p.contact_id: p for p in models.PropertyParty.objects.select_for_update().filter(property=prop, role="OWNER", ended_at__isnull=True)}
    after = {row["contact"]: Decimal(row["share_percent"]) for row in result["after"]}
    primary = next((cid for cid, p in current.items() if p.is_primary and cid in after), min(after))
    models.PropertyParty.objects.filter(property=prop, is_primary=True).exclude(role="OWNER").update(is_primary=False)
    for cid, link in current.items():
        if cid not in after:
            link.ended_at = at
            link.share_percent = Decimal("0")
            link.is_primary = False
            link.save(update_fields=["ended_at", "share_percent", "is_primary"])
    for cid, share in after.items():
        models.PropertyParty.objects.update_or_create(property=prop, contact_id=cid, role="OWNER", defaults={"share_percent": share, "ended_at": None, "is_primary": cid == primary})
    prop.__dict__.pop("_primary_owner_contact", None)
    event = {"action": TRANSFER_EVENT, **result, "property": prop.pk, "contract": contract.pk, "contract_number": contract.contract_number, "changed_by": user.pk, "changed_at": at.isoformat()}
    contract.content_history = [*(contract.content_history or []), event]
    return event


def property_ownership_history(property_id):
    contracts = models.Contract.objects.filter(deal__property_file__property_id=property_id, status="FINALIZED", content_history__contains=[{"action": TRANSFER_EVENT}]).order_by("-finalized_at").only("id", "content_history")
    return [last_event(c, TRANSFER_EVENT) for c in contracts]


def ownership_version(property_id):
    from apps.listings.supply import completed_sales
    return completed_sales().filter(deal__property_file__property_id=property_id).order_by("-finalized_at", "-pk").values_list("pk", flat=True).first() or 0


def check_ownership_version(property_id, expected):
    current = ownership_version(property_id)
    if current and (type(expected) is not int or expected != current):
        raise ValidationError({"ownership": "مالکیت این ملک پس از بازشدن فرم تغییر کرده است؛ صفحه را تازه‌سازی و مالکان فعلی را بررسی کنید."})


@transaction.atomic
def reopen_transfer_plan(contract_id, user, data):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    require_permission(user, "contract.manage")
    contract = models.Contract.objects.select_for_update().get(pk=contract_id)
    from .access import require_contract_management
    require_contract_management(user, contract)
    from .supply_workflow import ensure_case_version
    if data.get("version") is None:
        raise ValidationError({"version": "نسخه قرارداد را ارسال کنید."})
    ensure_case_version(contract, data)
    reason = data.get("reason")
    if not isinstance(reason, str) or not reason.strip() or len(reason) > 2000:
        raise ValidationError({"reason": "دلیل بازبینی و امضای مجدد را بنویسید؛ حداکثر ۲۰۰۰ نویسه."})
    signatures = list(models.ContractSignature.objects.select_for_update().filter(contract_party__contract=contract))
    if not is_sale(contract) or contract.status not in ("DRAFT", "SIGNING") or not any(s.status == "SIGNED" for s in signatures):
        raise ValidationError({"ownership": "فقط قرارداد دارای انتقال مالکیت امضاشده و هنوز قطعی‌نشده قابل بازبینی است."})
    old_status = contract.status
    event = {"action": "ownership_reopen", "reason": reason.strip(), "version": contract.version, "changed_at": timezone.now().isoformat(), "changed_by": user.pk,
             "parties": [{"id": p.pk, "contact": p.contact_id, "role": p.party_role, "identity": p.identity_snapshot} for p in contract.parties.all()],
             "signatures": [{"party": s.contract_party_id, "status": s.status, "signed_at": s.signed_at.isoformat() if s.signed_at else None, "recorded_by": s.recorded_by_id} for s in signatures]}
    contract.content_history = [*(contract.content_history or []), event, {"action": PLAN_EVENT, "transfers": []}]
    models.ContractSignature.objects.filter(pk__in=[s.pk for s in signatures]).update(status="PENDING", signed_at=None, recorded_by=None)
    contract.status = "DRAFT"
    contract.signed_at = None
    contract.version += 1
    contract.save(update_fields=["content_history", "status", "signed_at", "version", "updated_at"])
    from . import record_transition
    record_transition("CONTRACT", contract.pk, old_status, "DRAFT", user, "بازبینی انتقال؛ امضای مجدد همه طرف‌ها الزامی است.")
    return contract
