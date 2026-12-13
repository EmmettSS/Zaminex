"""Single enforcement boundary for participant counts, identity and signature obligations."""
from django.core.exceptions import ValidationError
from apps.basics.deal_behaviors import policy_for_version, validate_party_counts


def validate_parties(contract, stage):
    policy = policy_for_version(contract.deal_type_version)
    parties = list(contract.parties.select_related('signature'))
    validate_party_counts(policy, [{'contact': p.contact_id, 'role': p.party_role} for p in parties], stage)
    roles = {r['code']: r for r in policy['roles']}
    if contract.status != 'FINALIZED':
        from ..models import PropertyParty
        owners = set(PropertyParty.objects.filter(property_id=contract.deal.property_file.property_id, role='OWNER', ended_at__isnull=True).values_list('contact_id', flat=True))
        for party in parties:
            role = roles[party.party_role]
            if role.get('locked') and role['source'] == 'owners' and party.contact_id not in owners:
                raise ValidationError({'parties': 'مخاطب نقش قفل‌شده باید از مالکان جاری همین ملک باشد.'})
    if stage in ('signature', 'finalize'):
        for party in parties:
            for key in roles[party.party_role].get('required_fields', []):
                if not (party.identity_snapshot or {}).get(key):
                    raise ValidationError({'parties': f"اطلاعات الزامی نقش «{roles[party.party_role]['label']}» تکمیل نشده است: {key}"})
    return parties, roles


def signatures_complete(contract):
    parties, roles = validate_parties(contract, 'signature')
    def signed(party):
        return getattr(getattr(party, 'signature', None), 'status', None) == 'SIGNED'
    from ..models import ContractRepresentation
    representatives = {}
    for link in ContractRepresentation.objects.filter(principal__contract=contract).select_related('principal', 'representative__signature'):
        if link.representative.contract_id != contract.pk or link.representative_id == link.principal_id or not link.authority.strip() or link.signature_policy not in ('principal', 'representative', 'both'):
            raise ValidationError({'parties': 'رابطه نمایندگی یا مشخصات اختیار معتبر نیست.'})
        representatives.setdefault(link.principal_id, []).append(link)
    for party in parties:
        if not roles[party.party_role]['signature']:
            continue
        reps = representatives.get(party.pk, [])
        substitutes = [p for p in reps if p.signature_policy in ('representative', 'both')]
        if substitutes:
            if not all(signed(rep.representative) and rep.authority.strip() for rep in substitutes):
                return False
            if any(rep.signature_policy == 'both' for rep in substitutes) and not signed(party):
                return False
        elif not signed(party):
            return False
    return True
