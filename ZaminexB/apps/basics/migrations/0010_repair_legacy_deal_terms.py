"""Publish corrected schemas without modifying historical published versions or their links."""
from django.db import migrations
from django.utils import timezone


# Frozen historical aliases: these never participate in runtime form rendering.
LEGACY_FAMILIES = {
    'sale': 'SALE', 'sell': 'SALE',
    'rent': 'RENT', 'lease': 'RENT', 'mortgage_rent': 'RENT',
    'full_mortgage': 'FULL_MORTGAGE', 'mortgage': 'FULL_MORTGAGE',
    'pre_sale': 'PRE_SALE', 'presale': 'PRE_SALE',
    'partnership': 'PARTNERSHIP', 'exchange': 'EXCHANGE', 'swap': 'EXCHANGE',
}
DEFINITIONS = {
    'sale_price': ('ثمن معامله', 'integer', 'تومان'),
    'deposit': ('ودیعه', 'integer', 'تومان'),
    'monthly_rent': ('اجاره ماهانه', 'integer', 'تومان'),
    'down_payment': ('پیش‌پرداخت', 'integer', 'تومان'),
    'installments': ('شرح اقساط', 'text', ''),
    'owner_share': ('سهم مالک', 'decimal', 'درصد'),
    'contribution': ('آورده', 'text', ''),
    'exchange_asset': ('عوض معامله', 'text', ''),
    'cash_difference': ('مابه‌التفاوت', 'integer', 'تومان'),
}
FAMILY_FIELDS = {
    'SALE': ['sale_price'], 'RENT': ['deposit', 'monthly_rent'],
    'FULL_MORTGAGE': ['deposit'], 'PRE_SALE': ['down_payment', 'installments'],
    'PARTNERSHIP': ['owner_share', 'contribution'], 'EXCHANGE': ['exchange_asset', 'cash_difference'],
}


def forwards(apps, schema_editor):
    alias = schema_editor.connection.alias if schema_editor else 'default'
    DealType = apps.get_model('basics', 'DealType')
    Version = apps.get_model('basics', 'DealTypeVersion')
    for deal_type in DealType.objects.using(alias).all().iterator():
        versions = Version.objects.using(alias).filter(deal_type_id=deal_type.pk)
        latest = versions.filter(status='PUBLISHED').order_by('-version_number').first()
        if latest is None or latest.terms_schema:
            continue
        family = LEGACY_FAMILIES.get(deal_type.name.strip().lower(), latest.family)
        keys = FAMILY_FIELDS.get(family)
        if not keys:
            continue
        schema = {'fields': [dict(key=key, label=DEFINITIONS[key][0], type=DEFINITIONS[key][1],
                                  unit=DEFINITIONS[key][2], required=True) for key in keys]}
        max_number = versions.order_by('-version_number').values_list('version_number', flat=True).first()
        Version.objects.using(alias).create(
            deal_type_id=deal_type.pk, version_number=max_number + 1, family=family,
            terms_schema=schema,
            financial_fields=[key for key in keys if DEFINITIONS[key][1] in ('integer', 'decimal')],
            required_roles=['TENANT', 'LANDLORD'] if family in ('RENT', 'FULL_MORTGAGE') else ['BUYER', 'SELLER'],
            rules=latest.rules, status='PUBLISHED', published_at=timezone.now(), created_by_id=None,
        )
        DealType.objects.using(alias).filter(pk=deal_type.pk).update(family=family)


class Migration(migrations.Migration):
    dependencies = [('basics', '0009_alter_district_city')]
    # Reversing must not delete versions that new files/contracts may already reference.
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
