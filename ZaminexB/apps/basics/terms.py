"""Validation is generic; field definitions live in Attribute and version snapshots."""
from copy import deepcopy
from decimal import Decimal, InvalidOperation
import re
from django.core.exceptions import ValidationError

SUPPORTED_TYPES = {'integer', 'decimal', 'text', 'boolean', 'date', 'select', 'multiselect'}
# Explicit financial identities, not a catalog or a family-to-form fallback.
SEMANTIC_KEYS = {'sale_price': 'sale_price', 'deposit': 'deposit', 'monthly_rent': 'monthly_rent',
                 'down_payment': 'down_payment', 'owner_share': 'owner_share'}


def scope_terms_schema(schema, usage):
    result = deepcopy(schema)
    result['fields'] = [field for field in result.get('fields', []) if field.get('usage', 'both') in ('both', usage)]
    return result


def build_terms_schema(selections):
    from .models import Attribute
    if not isinstance(selections, list):
        raise ValidationError({'fields': 'فهرست فیلدهای فرم معتبر نیست.'})
    ids = []
    for item in selections:
        if not isinstance(item, dict) or not isinstance(item.get('definition_id'), int) or isinstance(item.get('definition_id'), bool):
            raise ValidationError({'fields': 'فیلد مرکزی را از فهرست انتخاب کنید.'})
        ids.append(item['definition_id'])
    if len(ids) != len(set(ids)):
        raise ValidationError({'fields': 'فیلد تکراری در فرم مجاز نیست.'})
    definitions = {field.pk: field for field in Attribute.objects.filter(pk__in=ids, entity='deal_term', is_active=True).prefetch_related('options')}
    fields = []
    for item in selections:
        definition = definitions.get(item['definition_id'])
        if definition is None:
            raise ValidationError({'fields': 'یکی از فیلدهای انتخاب‌شده غیرفعال یا نامعتبر است.'})
        usage = item.get('usage', definition.usage)
        if usage not in ('both', 'listing', 'final') or definition.usage != 'both' and usage != definition.usage:
            raise ValidationError({'fields': 'کاربرد انتخاب‌شده با دامنه فیلد مرکزی سازگار نیست.'})
        unit = item.get('unit', definition.unit)
        if unit != definition.unit:
            raise ValidationError({'fields': 'واحد باید با تعریف مرکزی یکسان باشد؛ برای واحد متفاوت فیلد مستقل بسازید.'})
        field = dict(definition_id=definition.pk, key=definition.name, label=item.get("label", definition.display_name),
                     type=definition.data_type, unit=unit, required=item.get('required', False),
                     help_text=item.get('help_text', definition.help_text), usage=usage,
                     semantic=SEMANTIC_KEYS.get(definition.name, ''),
                     options=[dict(value=option.value, label=option.display_name) for option in definition.options.all() if option.is_active and not option.deleted_at])
        fields.append(field)
    schema = {'fields': fields, 'central_fields': True}
    validate_terms_schema(schema, allow_empty=True)
    return schema


def validate_terms_schema(schema, *, allow_empty=False):
    if not isinstance(schema, dict) or not isinstance(schema.get('fields'), list) or not schema['fields'] and not allow_empty:
        raise ValidationError({'terms_schema': 'تعریف حداقل یک فیلد شرایط الزامی است.'})
    keys = set()
    for field in schema['fields']:
        if not isinstance(field, dict):
            raise ValidationError({'terms_schema': 'ساختار فیلد شرایط معتبر نیست.'})
        key = field.get('key')
        if not isinstance(key, str) or not re.fullmatch(r'[a-z][a-z0-9_]{0,63}', key) or key in keys:
            raise ValidationError({'terms_schema': 'کلید فیلد باید معتبر و غیرتکراری باشد.'})
        keys.add(key)
        if field.get('type') not in SUPPORTED_TYPES:
            raise ValidationError({'terms_schema': 'نوع داده فیلد پشتیبانی نمی‌شود.'})
        if not isinstance(field.get('required'), bool) or not isinstance(field.get('label'), str) or not field['label'].strip() or not isinstance(field.get('unit', ''), str):
            raise ValidationError({'terms_schema': 'برچسب، واحد و الزام فیلد معتبر نیست.'})
        if not isinstance(field.get('help_text', ''), str) or field.get('usage', 'both') not in ('both', 'listing', 'final'):
            raise ValidationError({'terms_schema': 'راهنما یا کاربرد فیلد معتبر نیست.'})
        if field['type'] in ('select', 'multiselect'):
            options = field.get('options')
            if not isinstance(options, list) or not options or any(not isinstance(option, dict) or not isinstance(option.get('value'), str) or not isinstance(option.get('label'), str) for option in options):
                raise ValidationError({'terms_schema': 'فیلد انتخابی باید گزینه معتبر داشته باشد.'})
            if len({option['value'] for option in options}) != len(options):
                raise ValidationError({'terms_schema': 'گزینه تکراری مجاز نیست.'})
    return schema


def validate_terms(schema, terms, usage=None):
    validate_terms_schema(schema, allow_empty=True)
    if usage is not None:
        schema = scope_terms_schema(schema, usage)
    if not isinstance(terms, dict):
        raise ValidationError({'terms': 'شرایط معامله باید یک شیء باشد.'})
    allowed = {field['key'] for field in schema['fields']}
    errors = {str(key): 'این فیلد در تعریف شرایط معامله وجود ندارد.' for key in set(terms) - allowed}
    for field in schema['fields']:
        value = terms.get(field['key'])
        if value is None or value == '' or value == []:
            if field['required']:
                errors[field['key']] = f"وارد کردن {field['label']} الزامی است."
            continue
        field_type = field['type']
        if field_type in {'integer', 'decimal'}:
            try:
                amount = Decimal(str(value))
                valid = not isinstance(value, bool) and amount.is_finite() and -Decimal('1e18') < amount < Decimal('1e18')
                if field['key'] in set(schema.get('financial_mapping', {}).values()):
                    valid = valid and amount >= 0
                if field.get('unit') == 'درصد':
                    valid = valid and 0 <= amount <= 100
                if field_type == 'integer':
                    valid = valid and amount == amount.to_integral_value()
                if not valid:
                    raise ValueError()
            except (InvalidOperation, TypeError, ValueError):
                errors[field['key']] = 'مقدار عددی در بازه مجاز وارد کنید.'
        elif field_type == 'boolean' and not isinstance(value, bool):
            errors[field['key']] = 'مقدار بله یا خیر معتبر نیست.'
        elif field_type == 'text' and not isinstance(value, str):
            errors[field['key']] = 'مقدار متنی معتبر نیست.'
        elif field_type == 'date':
            from datetime import date
            try:
                if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
                    raise ValueError()
                date.fromisoformat(value)
            except (TypeError, ValueError):
                errors[field['key']] = 'تاریخ معتبر نیست.'
        elif field_type in ('select', 'multiselect'):
            values = {option['value'] for option in field['options']}
            valid = isinstance(value, str) and value in values if field_type == 'select' else isinstance(value, list) and all(isinstance(item, str) and item in values for item in value) and len(value) == len(set(value))
            if not valid:
                errors[field['key']] = 'گزینه انتخاب‌شده معتبر نیست.'
    duration = schema.get('duration', {})
    start, end = terms.get(duration.get('start')), terms.get(duration.get('end'))
    if start and end and str(start) >= str(end):
        errors['duration'] = 'تاریخ پایان باید پس از شروع مدت باشد.'
    if errors:
        raise ValidationError(errors)
    return terms
