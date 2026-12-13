"""Typed search conditions, scoped to the form definitions of each selected type."""
import datetime
import json
from decimal import Decimal, InvalidOperation
from django.db.models import Q, DecimalField
from django.db.models.functions import Cast
from rest_framework.exceptions import ValidationError
from apps.basics.models import Attribute, PropertyTypeAttribute, DealTypeAttribute

_DIGITS = str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫٬', '01234567890123456789.,')


def normalize_number(raw):
    return str(raw).translate(_DIGITS).replace(',', '').strip()


def _value(attribute, raw):
    token = str(raw).strip()
    try:
        if attribute.data_type == 'boolean' or attribute.filter_type == 'exists':
            if token.lower() in ('true', '1', 'yes', 'بله'):
                return True
            if token.lower() in ('false', '0', 'no', 'خیر'):
                return False
            raise ValueError()
        if attribute.data_type in ('integer', 'decimal'):
            value = Decimal(normalize_number(token))
            if not value.is_finite() or abs(value) >= Decimal('1e18'):
                raise ValueError()
            if attribute.data_type == 'integer' and value != value.to_integral_value():
                raise ValueError()
            if (attribute.input_type == 'price' or 'تومان' in attribute.unit) and value < 0:
                raise ValueError()
            return int(value) if attribute.data_type == 'integer' else value
        if attribute.data_type == 'date': return datetime.date.fromisoformat(token)
        if attribute.data_type in ('select','multiselect'):
            selected = json.loads(token) if token.startswith('[') else [token]
            if not isinstance(selected, list) or not selected or len(selected) > 100 or not all(isinstance(v,str) for v in selected):
                raise ValueError()
            allowed = set(attribute.options.filter(is_active=True).values_list('value',flat=True))
            if not set(selected) <= allowed or attribute.data_type == 'select' and len(selected) != 1:
                raise ValueError()
            return selected if attribute.data_type == 'multiselect' else selected[0]
        return token
    except (ValueError, TypeError, InvalidOperation, OverflowError):
        raise ValidationError({attribute.name: f'مقدار «{attribute.display_name}» معتبر نیست.'})


def _apply_domain(queryset, params, *, prefix, entity, type_id, property_path):
    requested = {}
    for key, raw in params.items():
        if not key.startswith(prefix) or raw in ('',None): continue
        name = key[len(prefix):]
        operator = 'exact'
        for suffix, op in (('_min','gte'),('_max','lte')):
            if name.endswith(suffix): name, operator = name[:-len(suffix)], op; break
        requested.setdefault(name,{})[operator] = raw
    if not requested: return queryset
    type_tokens = str(type_id or '').split(',') if entity == 'property_file' else [str(type_id or '')]
    if len(type_tokens) > 50 or any(not token.strip().isdigit() or int(token.strip()) < 1 for token in type_tokens):
        raise ValidationError({'propertyTypeRef' if entity=='property' else 'dealType':'برای جست‌وجوی ویژگی، نوع مرتبط را انتخاب کنید.'})
    type_ids = [int(token.strip()) for token in type_tokens]
    links = PropertyTypeAttribute.objects.filter(property_type_id__in=type_ids) if entity=='property' else DealTypeAttribute.objects.filter(deal_type_id__in=type_ids)
    valid_ids = links.filter(is_active=True,attribute__is_active=True,attribute__deleted_at__isnull=True).exclude(attribute__filter_type='none').values('attribute_id')
    known = {a.name:a for a in Attribute.objects.filter(entity=entity,name__in=requested).prefetch_related('options')}
    eligible = set(Attribute.objects.filter(pk__in=valid_ids).values_list('name',flat=True))
    for name, raw_bounds in requested.items():
        attribute = known.get(name)
        if attribute is None: continue  # legacy clients may send obsolete unknown keys
        if name not in eligible:
            raise ValidationError({prefix+name:'این ویژگی برای نوع انتخاب‌شده قابل جست‌وجو نیست.'})
        if entity == 'property_file':
            bound_types = links.filter(attribute=attribute, is_active=True).values('deal_type_id')
            queryset = queryset.filter(deal_type_id__in=bound_types)
        if any(op!='exact' for op in raw_bounds) and (attribute.filter_type not in ('range','range_fast') or attribute.data_type not in ('integer','decimal','date')):
            raise ValidationError({prefix+name:'این ویژگی بازه‌ای نیست.'})
        bounds = {op:_value(attribute,raw) for op,raw in raw_bounds.items()}
        if 'gte' in bounds and 'lte' in bounds and bounds['gte'] > bounds['lte']:
            raise ValidationError({prefix+name:'حداکثر نباید کمتر از حداقل باشد.'})
        if attribute.filter_type == 'exists' and attribute.data_type != 'boolean':
            exists = bounds['exact']
            if attribute.is_core and attribute.core_field:
                queryset = queryset.filter(**{property_path + attribute.core_field + '__isnull': not exists})
            else:
                from apps.properties.models import PropertyAttributeValue
                from apps.listings.models import PropertyFileAttributeValue
                model = PropertyAttributeValue if entity == 'property' else PropertyFileAttributeValue
                owner = 'property_id' if entity == 'property' else 'property_file_id'
                rows = model.objects.filter(attribute=attribute, **{attribute.value_field + '__isnull': False})
                if attribute.data_type == 'text':
                    rows = rows.exclude(value_text='')
                lookup = {property_path + 'pk__in': rows.values(owner)}
                queryset = queryset.filter(**lookup) if exists else queryset.exclude(**lookup)
            continue
        if attribute.is_core and attribute.core_field:
            field = property_path + attribute.core_field
            if attribute.data_type in ('integer','decimal'):
                queryset = queryset.alias(_search_core_value=Cast(field, DecimalField(max_digits=22, decimal_places=4)))
                field = '_search_core_value'
            condition = Q()
            for op,value in bounds.items(): condition &= Q(**{field + ('__'+op if op!='exact' else ''):value})
            queryset = queryset.filter(condition)
            continue
        relation = property_path+'attribute_values'
        condition = Q(**{relation+'__attribute_id':attribute.pk})
        column = relation+'__'+attribute.value_field
        for op,value in bounds.items():
            if attribute.data_type=='multiselect':
                choices = Q()
                for option in value: choices |= Q(**{column+'__contains':[option]})
                condition &= choices
            else: condition &= Q(**{column+('__'+op if op!='exact' else ''):value})
        queryset = queryset.filter(condition)
    return queryset.distinct()


def apply_search_attributes(queryset, params, *, property_path=''):
    queryset = _apply_domain(queryset,params,prefix='attr_',entity='property',type_id=params.get('propertyTypeRef'),property_path=property_path)
    if property_path:
        queryset = _apply_domain(queryset,params,prefix='fileattr_',entity='property_file',type_id=params.get('dealType') or params.get('deal_type'),property_path='')
    return queryset


def apply_area_bounds(queryset, params, *, path=''):
    bounds = {}
    for key, op in (('areaMin','gte'),('areaMax','lte')):
        raw = params.get(key)
        if raw in ('',None): continue
        try:
            value=Decimal(normalize_number(raw))
            if not value.is_finite() or value<0 or value>=Decimal('1e18'): raise ValueError()
        except (ValueError,InvalidOperation):
            raise ValidationError({key:'متراژ باید عدد معتبر و نامنفی باشد.'})
        bounds[op]=value
    if 'gte' in bounds and 'lte' in bounds and bounds['gte']>bounds['lte']:
        raise ValidationError({'areaMax':'حداکثر متراژ نباید کمتر از حداقل باشد.'})
    queryset=queryset.alias(_search_area=Cast(path+'area',DecimalField(max_digits=22,decimal_places=4)))
    for op,value in bounds.items():queryset=queryset.filter(**{'_search_area__'+op:value})
    return queryset
