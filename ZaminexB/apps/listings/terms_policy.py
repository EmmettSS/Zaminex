"""Lossless version policy shared by all supply write paths."""
from django.core.exceptions import ValidationError


def _value(record, key):
    return record.get(key) if isinstance(record, dict) else getattr(record, key, None)


def has_commercial_values(record):
    return bool(_value(record, 'terms') or _value(record, 'price_details')) or any(
        _value(record, key) is not None for key in ('sale_price', 'deposit', 'monthly_rent')
    )


def validate_version_change(previous, deal_type_id, version_id):
    if previous is not None and has_commercial_values(previous) and (
        _value(previous, 'deal_type_id') != deal_type_id
        or _value(previous, 'deal_type_version_id') != version_id
    ):
        raise ValidationError({'dealTypeVersion': 'نوع یا نسخه فایل دارای شرایط یا مبلغ قابل تغییر نیست؛ فایل تازه بسازید.'})


def validate_legacy_schema_write(version, previous=None, updates=None, *, publishing=False):
    """Undefined historical snapshots permit unchanged metadata, never new supply."""
    from apps.basics.deal_behaviors import policy_for_version
    if getattr(version, 'behavior_snapshot', None):
        policy = policy_for_version(version)
        if previous is None and not version.behavior_revision.behavior.is_active:
            raise ValidationError({'dealTypeVersion': 'نوع پایه غیرفعال برای عرضه تازه قابل انتخاب نیست.'})
        if previous is None:
            from apps.basics.models import DealPartyRole
            role_codes = {role['code'] for role in policy['roles']}
            active_codes = set(DealPartyRole.objects.filter(code__in=role_codes, is_active=True).values_list('code', flat=True))
            if active_codes != role_codes:
                raise ValidationError({'dealTypeVersion': 'یکی از نقش‌های این نسخه غیرفعال است؛ برای عرضه تازه نسخه معتبر انتخاب کنید.'})
        return
    schema = version.terms_schema or {}
    if isinstance(schema.get('fields'), list) and schema['fields']:
        return
    if previous is not None and not publishing:
        incoming = updates or {}
        watched = ('terms', 'price_details', 'sale_price', 'deposit', 'monthly_rent', 'status')
        if all(key not in incoming or incoming[key] == _value(previous, key) for key in watched):
            return
    raise ValidationError({'dealTypeVersion': 'این نسخه قدیمی تعریف فرم ندارد؛ اطلاعات موجود حفظ شد. برای ثبت یا تغییر شرایط، نسخه معتبر و فایل تازه بسازید.'})


FINANCIAL_KEYS = ('sale_price', 'deposit', 'monthly_rent')


def normalize_supply_financials(schema, terms, scalar_values, explicit_scalar_keys=(), terms_submitted=True):
    """Map reserved semantics to indexed money columns without float conversion.

    The caller supplies the selected version snapshot and existing merged terms
    for omitted PATCH data. Only explicitly submitted scalar inputs can override
    a term; otherwise the versioned term is authoritative.
    """
    from decimal import Decimal, InvalidOperation
    from apps.basics.terms import scope_terms_schema
    if not isinstance(terms, dict):
        raise ValidationError({'terms': 'شرایط معامله باید یک شیء باشد.'})
    allowed = {field['key'] for field in scope_terms_schema(schema, 'listing').get('fields', [])}
    explicit = set(explicit_scalar_keys)
    result = dict(terms)
    scalars = {}

    def amount(value, key):
        if value is None or value == '':
            return None
        try:
            parsed = Decimal(str(value))
            if isinstance(value, bool) or not parsed.is_finite():
                raise ValueError()
            return parsed
        except (InvalidOperation, ValueError, TypeError):
            raise ValidationError({key: 'مبلغ معتبر وارد کنید.'})

    mapping = schema.get('financial_mapping', {})
    for key in FINANCIAL_KEYS:
        source = mapping.get(key)
        if not source:
            if key in explicit and scalar_values.get(key) not in (None, ''):
                raise ValidationError({key: 'برای این مبلغ نگاشت صریح مالی تنظیم نشده است.'})
            scalars[key] = None
            continue
        if key in explicit:
            incoming = amount(scalar_values.get(key), key)
            if incoming is not None and source not in allowed:
                raise ValidationError({key: 'این مبلغ در فرم عرضهٔ نسخه انتخاب‌شده تعریف نشده است.'})
            if terms_submitted and source in result:
                if incoming != amount(result[source], key):
                    raise ValidationError({key: 'مبلغ مستقل با مقدار همین فیلد در شرایط عرضه یکسان نیست.'})
            elif incoming is None:
                result.pop(source, None)
            else:
                result[source] = str(incoming)
        scalars[key] = amount(result.get(source), key) if source in allowed else None
    return result, scalars
