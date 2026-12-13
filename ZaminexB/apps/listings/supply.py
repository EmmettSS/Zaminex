"""Automatic supply holds are property-wide and preserve manual file statuses."""
from django.db.models import Exists, OuterRef, Q


def completed_sales():
    from apps.crm.models import Contract
    return Contract.objects.filter(status="FINALIZED", content_history__contains=[{"action": "ownership_transfer"}])


def completed_supply_periods():
    from apps.crm.models import Contract
    return Contract.objects.filter(status='FINALIZED').filter(
        Q(content_history__contains=[{'action': 'ownership_transfer'}]) |
        Q(content_history__contains=[{'action': 'supply_period_end'}]))


def supply_period_ended(file):
    """Presentation uses the same period boundary as the write guard."""
    if hasattr(file, '_supply_period_ended'):
        return bool(file._supply_period_ended)
    return bool(file.created_at and completed_supply_periods().filter(
        deal__property_file__property_id=file.property_id,
        finalized_at__gte=file.created_at,
    ).exists())


def assert_current_supply(file):
    """An old file can never be reused after its ownership period has ended."""
    from django.core.exceptions import ValidationError
    if file.created_at and completed_supply_periods().filter(deal__property_file__property_id=file.property_id, finalized_at__gte=file.created_at).exists():
        raise ValidationError({"status": "دورهٔ عرضهٔ این فایل پایان یافته است؛ کارشناس باید فایل عرضه تازه‌ای برای همین ملک بسازد."})


def blocking_deals():
    from apps.crm.models import Deal, WorkflowSettings
    disabled = WorkflowSettings.objects.filter(pk=1, hide_supply_during_negotiation=False)
    closed_period = completed_supply_periods().filter(deal__property_file__property_id=OuterRef("property_file__property_id"), finalized_at__gte=OuterRef("property_file__created_at"))
    return Deal.objects.annotate(_closed_ownership_period=Exists(closed_period)).filter(_closed_ownership_period=False).filter(
        Q(stage='CONTRACT') |
        (Q(stage__in=('NEGOTIATION', 'AGREED')) & ~Exists(disabled))
    )


def with_supply_hold(queryset):
    deals = blocking_deals().filter(property_file__property_id=OuterRef('property_id'))
    return queryset.annotate(
        _supply_period_ended=Exists(completed_supply_periods().filter(
            deal__property_file__property_id=OuterRef('property_id'),
            finalized_at__gte=OuterRef('created_at'),
        )),
        _supply_held=Exists(deals),
        _supply_contract=Exists(deals.filter(stage__in=('CONTRACT', 'FINALIZED'))),
    )


def available_supply(queryset):
    return with_supply_hold(queryset).filter(_supply_held=False)


def supply_hold_reason(file):
    # Queryset annotations avoid one query per file in lists.
    if hasattr(file, '_supply_held'):
        return ('CONTRACT' if file._supply_contract else 'NEGOTIATION') if file._supply_held else ''
    deals = blocking_deals().filter(property_file__property_id=file.property_id)
    stages = set(deals.values_list('stage', flat=True))
    if stages & {'CONTRACT', 'FINALIZED'}:
        return 'CONTRACT'
    return 'NEGOTIATION' if stages else ''


def pause_property_supply(property_id):
    from django.db import transaction
    from .models import PropertyFile
    from apps.properties.models import Property
    with transaction.atomic():
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        Property.objects.select_for_update().get(pk=property_id)
        count = 0
        for file in PropertyFile.objects.select_for_update().filter(property_id=property_id, status='ACTIVE'):
            file.status = PropertyFile.Status.PAUSED
            file.save(update_fields=['status', 'updated_at'])
            count += 1
        return count


def complete_property_supply(property_id, at, *, contract=None):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    from .models import PropertyFile
    if contract is not None:
        if contract.status != 'FINALIZED' or contract.deal.property_file.property_id != property_id:
            from django.core.exceptions import ValidationError
            raise ValidationError({'contract': 'پایان دوره عرضه باید به قرارداد قطعی همین ملک متصل باشد.'})
        if not any(event.get('action') == 'supply_period_end' for event in contract.content_history or []):
            contract.content_history = [*(contract.content_history or []), {'action': 'supply_period_end',
                'contract': contract.pk, 'property': property_id, 'at': at.isoformat()}]
            contract.save(update_fields=['content_history', 'updated_at'])
    for file in PropertyFile.objects.select_for_update().filter(property_id=property_id).exclude(status="ARCHIVED"):
        file._completing_ownership_sale = True
        file.status = PropertyFile.Status.ARCHIVED
        file.end_date = at
        file.rejection_reason = "پایان دورهٔ عرضه طبق تنظیم قرارداد قطعی؛ برای عرضه مجدد فایل تازه بسازید."
        file.save(update_fields=["status", "end_date", "rejection_reason", "updated_at"])
