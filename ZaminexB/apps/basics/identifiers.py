"""User-chosen English keys remain independent of localized labels and behavior."""
import re
from django.db.models import Q
from django.core.exceptions import ValidationError


def english_identifier(value):
    value = str(value).strip()
    if not re.fullmatch(r'[A-Za-z][A-Za-z0-9_]{0,63}', value):
        raise ValidationError('نام انگلیسی باید با حرف شروع شود و فقط حرف انگلیسی، عدد و زیرخط، حداکثر ۶۴ نویسه داشته باشد.')
    return value


def field_identifier_used(field):
    from .models import DealBehaviorRevision, DealTypeVersion
    versions = Q(terms_schema__fields__contains=[{'key': field.name}]) | Q(terms_schema__fields__contains=[{'definition_id': field.pk}])
    if DealTypeVersion.objects.filter(versions).exists():
        return True
    paths = ['financial_mapping__' + target for target in ('sale_price', 'deposit', 'monthly_rent', 'down_payment', 'owner_share', 'commission_base')]
    paths += ['duration__start', 'duration__end']
    query = Q()
    for path in paths:
        query |= Q(**{'policy__' + path: field.name})
    return DealBehaviorRevision.objects.filter(query).exists()


def role_identifier_used(role):
    from .models import DealBehaviorRevision, DealTypeVersion
    from apps.crm.models import ContractParty, DealParticipant
    return (DealBehaviorRevision.objects.filter(policy__roles__contains=[{'code': role.code}]).exists()
            or DealTypeVersion.objects.filter(behavior_snapshot__roles__contains=[{'code': role.code}]).exists()
            or ContractParty.objects.filter(party_role=role.code).exists()
            or DealParticipant.objects.filter(participant_role=role.code).exists())


def lock_identifier_graph():
    """All definition/reference writers acquire this before individual row locks."""
    from django.db import connection
    if not connection.in_atomic_block:
        raise RuntimeError('Definition writes require an atomic transaction')
    with connection.cursor() as cursor:
        cursor.execute('SELECT pg_advisory_xact_lock(%s, %s)', [184602, 6124])
