"""One server-owned rule for introduction cards and capability links."""
from django.db.models import Exists, OuterRef, Q, Value, BigIntegerField
from django.db.models.functions import Coalesce
from .. import models


def with_introduction_state(queryset):
    from apps.listings.supply import blocking_deals
    queryset = queryset.alias(_need_identity=Coalesce('preference_id_snapshot', Value(0), output_field=BigIntegerField()))
    deals = models.Deal.objects.alias(_need_identity=Coalesce('introduction__preference_id_snapshot', Value(0), output_field=BigIntegerField())).filter(
        property_file__property_id=OuterRef('property_file__property_id'), stage__in=('NEGOTIATION', 'AGREED', 'CONTRACT', 'FINALIZED'))
    blockers = blocking_deals().alias(_need_identity=Coalesce('introduction__preference_id_snapshot', Value(0), output_field=BigIntegerField())).filter(
        property_file__property_id=OuterRef('property_file__property_id'))
    peers = models.Introduction.objects.alias(_need_identity=Coalesce('preference_id_snapshot', Value(0), output_field=BigIntegerField())).filter(
        inquiry_id=OuterRef('inquiry_id'), _need_identity=OuterRef('_need_identity'),
        property_file__property_id=OuterRef('property_file__property_id'), property_file__deal_type_id=OuterRef('property_file__deal_type_id'))
    newer = peers.filter(Q(created_at__gt=OuterRef('created_at')) | Q(created_at=OuterRef('created_at'), pk__gt=OuterRef('pk')))
    own = Q(inquiry_id=OuterRef('inquiry_id'), _need_identity=OuterRef('_need_identity'),
        property_file__deal_type_id=OuterRef('property_file__deal_type_id'))
    return queryset.annotate(
        _superseded=Exists(newer),
        _open_peer=Exists(peers.filter(status='OPEN').exclude(pk=OuterRef('pk'))),
        _own_contract=Exists(deals.filter(own, stage__in=('CONTRACT', 'FINALIZED'))),
        _own_negotiation=Exists(deals.filter(own, stage__in=('NEGOTIATION', 'AGREED'))),
        _other_progress=Exists(blockers.exclude(own)),
    )



def introduction_state(intro):
    if not hasattr(intro, '_superseded'):
        prepared = with_introduction_state(models.Introduction.objects.select_related('property_file__property')).get(pk=intro.pk)
        for name in ('_superseded', '_open_peer', '_own_contract', '_own_negotiation', '_other_progress'):
            setattr(intro, name, getattr(prepared, name))
    if intro._superseded:
        return 'SUPERSEDED'
    if intro._own_contract:
        return 'CONTRACT'
    if intro._own_negotiation:
        return 'NEGOTIATION'
    file = intro.property_file
    if intro._other_progress or file.status != 'ACTIVE' or file.property.review_status != 'APPROVED' or file.property.status not in ('AVAILABLE', 'RESERVED'):
        return 'UNAVAILABLE'
    return 'AVAILABLE'


def can_respond(intro):
    return introduction_state(intro) == 'AVAILABLE' and (
        intro.status == models.Introduction.Status.OPEN or
        (intro.status == models.Introduction.Status.CLOSED and intro.customer_interest == models.Introduction.Interest.NOT_INTERESTED and not intro._open_peer))
