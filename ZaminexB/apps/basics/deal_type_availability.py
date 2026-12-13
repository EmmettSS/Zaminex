"""Availability is explicit; names never select behavior."""
from django.db.models import Q
from django.core.exceptions import ValidationError


def retired_deal_type_query(prefix=''):
    return Q(**{f'{prefix}is_active': False})


def selectable_deal_types(queryset):
    return queryset.filter(is_active=True)


def require_current_deal_type(deal_type):
    if not deal_type.is_active or deal_type.deleted_at:
        raise ValidationError({'deal_type': 'این نوع معامله برای ثبت جدید فعال نیست.'})
