"""Keep a contract party's person reference aligned with its own identity, not the deal."""
from django.core.exceptions import ValidationError
from django.db import transaction
from .. import models


def _code(value):
    return str(value or '').strip().translate(str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'))


def _name(value):
    return ' '.join(str(value or '').replace('ي', 'ی').replace('ك', 'ک').split())


def ensure_other_contract_side(contract, contact, role):
    from apps.basics.deal_behaviors import policy_for_version
    policy = policy_for_version(contract.deal_type_version)
    roles = {r['code']: r for r in policy['roles']}
    if role not in roles:
        raise ValidationError({'party_role': 'نقش در نسخه قرارداد تعریف نشده است.'})
    existing = list(contract.parties.filter(contact=contact).values_list('party_role', flat=True))
    for other in existing:
        opposite = {roles[role]['group'], roles[other]['group']} == {'supplier', 'applicant'}
        if opposite and not (roles[role].get('allow_multiple_groups') and roles[other].get('allow_multiple_groups')):
            if policy['ownership']['enabled'] and models.PropertyParty.objects.filter(property_id=contract.deal.property_file.property_id, contact=contact, role='OWNER', ended_at__isnull=True).exists():
                continue
            raise ValidationError({'party_details': 'حضور این مخاطب در دو گروه متضاد مجاز نیست.'})


def validate_contract_party_links(contract):
    for party in contract.parties.select_related('contact'):
        ensure_other_contract_side(contract, party.contact, party.party_role)


def contact_for_identity(party, identity, actor):
    """Never rename a shared person when a contract switches to somebody else."""
    current = party.contact
    full_name = str(identity.get('full_name') or current.full_name).strip()
    code = _code(identity.get('national_code'))
    current_code = _code(current.national_code)
    if code and code == current_code:
        return current
    if code:
        variants = {code, code.translate(str.maketrans('0123456789', '۰۱۲۳۴۵۶۷۸۹')), code.translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))}
        matches = list(models.Contact.objects.filter(national_code__in=variants)[:2])
        if len(matches) > 1:
            raise ValidationError({'party_details': 'برای این کد ملی چند شخص موجود است؛ شخص درست را از مسیر افزودن طرف قرارداد انتخاب کنید.'})
        if matches:
            return matches[0]
    if _name(full_name) == _name(current.full_name) and (not code or not current_code):
        return current
    contact = models.Contact.objects.create(
        full_name=full_name, national_code=code, email=str(identity.get('email') or '').strip(), created_by=actor,
    )
    phone = str(identity.get('phone') or '').strip()
    if phone:
        models.ContactPhone.objects.create(contact=contact, phone=phone, is_primary=True)
    return contact


@transaction.atomic
def sync_party_contact(party, identity, actor, *, fixed_roles=()):
    if party.party_role in fixed_roles:
        return False
    contact = contact_for_identity(party, identity, actor)
    ensure_other_contract_side(party.contract, contact, party.party_role)
    if party.contract.parties.filter(contact=contact, party_role=party.party_role).exclude(pk=party.pk).exists():
        raise ValidationError({'party_details': 'این شخص قبلاً با همین نقش در قرارداد ثبت شده است.'})
    if party.contact_id == contact.pk:
        return False
    party.contact = contact
    party.save(update_fields=['contact'])
    return True
