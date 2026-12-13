"""Explicit legacy workflow fixtures, never imported by product code.

These forms intentionally have no ``central_fields`` marker: existing workflow
tests exercise historical published files. Builder tests own central snapshots.
Keeping the fixtures here prevents a test from depending on a mutable catalog or
from bringing back the removed production family-to-form fallback.
"""
from copy import deepcopy
from decimal import Decimal


_FIELDS = {
    "sale_price": ("ثمن معامله", "integer", "تومان"),
    "deposit": ("ودیعه", "integer", "تومان"),
    "monthly_rent": ("اجاره ماهانه", "integer", "تومان"),
    "down_payment": ("پیش‌پرداخت", "integer", "تومان"),
    "installments": ("شرح اقساط", "text", ""),
    "owner_share": ("سهم مالک", "decimal", "درصد"),
    "contribution": ("آورده", "text", ""),
}
_FAMILIES = {
    "SALE": ("sale_price",),
    "RENT": ("deposit", "monthly_rent"),
    "PRE_SALE": ("down_payment", "installments"),
    "PARTNERSHIP": ("owner_share", "contribution"),
}


def schema_for_family(family):
    """Return a fresh, explicit test snapshot for one supported family."""
    return deepcopy({"fields": [
        {"key": key, "label": _FIELDS[key][0], "type": _FIELDS[key][1],
         "unit": _FIELDS[key][2], "required": True}
        for key in _FAMILIES[family]
    ]})


def historical_registry():
    """ORM without runtime hooks, for tests of historical data migrations only.

    Migration functions must receive historical models just as Django's executor
    supplies them. Passing the live application registry accidentally applies
    today's immutability guards while constructing deliberately old data.
    """
    from django.apps import apps
    from django.db.migrations.state import ProjectState
    return ProjectState.from_apps(apps).apps


def published_version_for_test(deal_type, preset="SALE"):
    """Select an explicit published test version, or provision its chosen policy.

    Presets are test data only; never infer behavior from the type's name.
    Rental fixtures must request RENT explicitly.
    """
    version = deal_type.versions.filter(status='PUBLISHED').order_by('-version_number').first()
    return version if version is not None else dynamic_version_fixture(deal_type, preset)


def terms_for_family(family, **values):
    """Complete unrelated legacy-fixture inputs explicitly for their chosen form."""
    terms = {}
    for field in schema_for_family(family)['fields']:
        value = values.get(field['key'])
        if value is None:
            value = 'آزمایشی' if field['type'] == 'text' else 1
        if isinstance(value, Decimal):
            value = int(value) if value.is_finite() and value == value.to_integral_value() else str(value)
        terms[field['key']] = value
    return terms


def versioned_listing_metadata(deal_type, preset="SALE", **values):
    return {'deal_type_version': published_version_for_test(deal_type, preset),
            'terms': terms_for_family(preset, **values)}


def versioned_listing_api_payload(payload):
    """Attach an explicit supported version to an otherwise-valid POST fixture."""
    from apps.basics.models import DealType
    deal_type, _ = DealType.objects.get_or_create(name='fixture-sale-api',
        defaults={'display_name': 'فروش آزمایشی API'})
    version = published_version_for_test(deal_type)
    return {**payload, 'dealType': deal_type.pk, 'dealTypeVersion': version.pk,
            'terms': terms_for_family('SALE', sale_price=payload.get('salePrice'))}


def behavior_policy_for_test(preset):
    """Pure explicit policy data for both ORM and in-memory fixtures."""
    rental = preset == 'RENT'
    owner, applicant = ('LANDLORD', 'TENANT') if rental else ('SELLER', 'BUYER')
    schema = schema_for_family(preset)
    mapping = {f['key']: f['key'] for f in schema['fields'] if f['key'] in ('sale_price', 'deposit', 'monthly_rent', 'down_payment', 'owner_share')}
    return {
        'roles': [{'code': code, 'label': 'آزمایشی طرف', 'group': group, 'source': source,
                   'minimum': 1, 'maximum': None, 'required_at': 'contract', 'signature': True,
                   'locked': source == 'owners', 'allow_multiple_groups': False, 'required_fields': []}
                  for code, group, source in [(owner, 'supplier', 'owners'), (applicant, 'applicant', 'inquiry')]],
        'ownership': {'enabled': preset == 'SALE', 'from_roles': [owner] if preset == 'SALE' else [],
                      'to_roles': [applicant] if preset == 'SALE' else [], 'require_positive': True},
        'supply': 'end_period' if preset == 'SALE' else 'stop_all', 'parallel': 'incompatible',
        'conflict_groups': ['آزمایشی ملک'], 'inquiry': 'complete', 'commission': {'enabled': False, 'debtors': []},
        'financial_mapping': mapping, 'duration': {}}


def dynamic_version_fixture(deal_type, preset, *, policy_overrides=None):
    """Explicit test configuration; presets never enter the product runtime."""
    from apps.basics.models import Attribute, DealBehavior, DealBehaviorRevision, DealPartyRole, DealTypeVersion
    policy = behavior_policy_for_test(preset)
    policy.update(deepcopy(policy_overrides or {}))
    schema = schema_for_family(preset)
    for role in policy['roles']:
        DealPartyRole.objects.get_or_create(code=role['code'], defaults={'display_name': role['label']})
    for f in schema['fields']:
        Attribute.objects.get_or_create(name=f['key'], entity='deal_term', defaults={'display_name': f['label'], 'data_type': f['type'], 'unit': f['unit']})
    base = DealBehavior.objects.create(display_name='آزمایشی پایه')
    revision = DealBehaviorRevision.objects.create(behavior=base, policy=policy, status='PUBLISHED')
    return DealTypeVersion.objects.create(deal_type=deal_type, behavior_revision=revision,
                                         status='PUBLISHED', terms_schema=schema)
