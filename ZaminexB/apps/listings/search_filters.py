"""Shared file search predicates; type selection never widens the caller's ACL."""
from django.db.models import Q
from rest_framework.exceptions import ValidationError
from apps.common.search_attributes import normalize_number


def deal_type_selection(params):
    raw = str(params.get('dealType') or params.get('deal_type') or '').strip()
    if not raw:
        return []
    if ',' not in raw and not raw.isdigit():
        return raw  # scalar names remain compatible with existing callers
    tokens = raw.split(',')
    if len(tokens) > 50 or any(not token.strip().isdigit() or int(token.strip()) < 1 for token in tokens):
        raise ValidationError({'dealType': 'نوع‌های معامله معتبر را انتخاب کنید.'})
    return list(dict.fromkeys(int(token.strip()) for token in tokens))


def apply_deal_type_selection(queryset, params):
    selected = deal_type_selection(params)
    if isinstance(selected, str):
        return queryset.filter(Q(deal_type__name__iexact=selected) | Q(deal_type__display_name__iexact=selected))
    return queryset.filter(deal_type_id__in=selected) if selected else queryset


def apply_financial_ranges(queryset, params):
    targets = {'sale': 'sale_price', 'deposit': 'deposit', 'rent': 'monthly_rent'}
    conditions = {}
    for prefix, target in targets.items():
        bounds = {}
        for suffix, operator in (('Min', 'gte'), ('Max', 'lte')):
            parameter = prefix + suffix
            raw = normalize_number(params.get(parameter) or '')
            if not raw:
                continue
            try:
                value = int(raw)
                if value < 0 or value >= 10 ** 18:
                    raise ValueError()
            except (ValueError, TypeError):
                raise ValidationError({parameter: 'مبلغ باید عدد صحیح نامنفی معتبر باشد.'})
            bounds[operator] = value
        if bounds.get('gte', 0) > bounds.get('lte', 10 ** 18):
            raise ValidationError({prefix + 'Max': 'حداکثر مبلغ نباید کمتر از حداقل باشد.'})
        if bounds:
            conditions[target] = Q(**{f'{target}__{operator}': value for operator, value in bounds.items()})
    if not conditions:
        return queryset
    selected = deal_type_selection(params)
    if isinstance(selected, list) and len(selected) > 1:
        from apps.basics.models import DealTypeVersion
        branches = Q(pk__in=[])
        versions = DealTypeVersion.objects.filter(deal_type_id__in=selected, status__in=('PUBLISHED', 'ARCHIVED'))
        for version in versions.only('id', 'terms_schema', 'behavior_snapshot'):
            fields = {f.get('key') for f in version.terms_schema.get('fields', []) if f.get('usage', 'both') in ('listing', 'both')}
            mapping = version.behavior_snapshot.get('financial_mapping', {})
            branch = Q(deal_type_version_id=version.pk)
            for target, condition in conditions.items():
                if mapping.get(target) in fields:
                    branch &= condition
            branches |= branch
        return queryset.filter(branches)
    for condition in conditions.values():
        queryset = queryset.filter(condition)
    return queryset
