"""Configured financial limits beyond the three legacy amount columns."""
from decimal import Decimal, InvalidOperation
from django.core.exceptions import ValidationError

EXTRA_TARGETS = {'down_payment', 'owner_share'}


def normalize_financial_limits(raw, version):
    if raw is None:
        return {}
    mapping = (version.behavior_snapshot or {}).get('financial_mapping', {})
    if not isinstance(raw, dict) or set(raw) - (EXTRA_TARGETS & set(mapping)):
        raise ValidationError({'financial_limits': 'محدودیت مالی باید با فیلدهای نوع معامله منطبق باشد.'})
    fields = {field['key']: field for field in (version.terms_schema or {}).get('fields', [])}
    result = {}
    for target, bounds in raw.items():
        if not isinstance(bounds, dict) or set(bounds) - {'min', 'max'}:
            raise ValidationError({'financial_limits': 'حداقل و حداکثر مالی معتبر را وارد کنید.'})
        field = fields.get(mapping[target], {})
        normalized = {}
        for key in ('min', 'max'):
            value = bounds.get(key)
            if value in (None, ''):
                normalized[key] = None
                continue
            try:
                amount = Decimal(str(value))
                valid = not isinstance(value, bool) and amount.is_finite() and 0 <= amount < Decimal('1e18')
                if target == 'owner_share':
                    valid = valid and amount <= 100
                if field.get('type') == 'integer' or field.get('unit') == 'تومان':
                    valid = valid and amount == amount.to_integral_value()
                if not valid:
                    raise ValueError()
            except (InvalidOperation, ValueError, TypeError):
                raise ValidationError({'financial_limits': 'مقدار مالی معتبر و نامنفی وارد کنید؛ درصد باید بین صفر و صد باشد.'})
            normalized[key] = format(amount, 'f')
        if normalized['min'] is not None and normalized['max'] is not None and Decimal(normalized['min']) > Decimal(normalized['max']):
            raise ValidationError({'financial_limits': 'حداکثر مالی نمی‌تواند کمتر از حداقل باشد.'})
        if any(value is not None for value in normalized.values()):
            result[target] = normalized
    return result


def financial_limits_match(limits, mapped_values):
    for target, bounds in limits.items():
        try:
            raw = mapped_values.get(target)
            if raw is None or isinstance(raw, bool):
                return False
            value = Decimal(str(raw))
            if not value.is_finite():
                return False
            if bounds.get('min') is not None and value < Decimal(str(bounds['min'])):
                return False
            if bounds.get('max') is not None and value > Decimal(str(bounds['max'])):
                return False
        except (InvalidOperation, TypeError, ValueError, AttributeError):
            return False
    return True
