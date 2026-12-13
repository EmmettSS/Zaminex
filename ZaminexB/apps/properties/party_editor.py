"""Validated, atomic owner-link updates for the property edit form."""
from decimal import Decimal, InvalidOperation
from django.db.models import Q
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from apps.accounts.permissions import has_permission, user_is_general_manager
from apps.crm import models

OWNER_ROLES = ('OWNER','OWNER_REPRESENTATIVE','REPRESENTATIVE')


def validate_parties(raw, prop, actor):
    if not isinstance(raw,list) or not 1 <= len(raw) <= 100:
        raise ValidationError({'partiesInput':'حداقل یک مالک و حداکثر ۱۰۰ ردیف شخص ثبت کنید.'})
    linked = set(prop.contact_links.filter(ended_at__isnull=True).values_list('contact_id',flat=True))
    from apps.crm.services.access import scoped_contact_queryset
    visible = scoped_contact_queryset(actor)
    visible = models.Contact.objects.filter(Q(pk__in=linked) | Q(pk__in=visible.values('pk')))
    seen, cleaned, total, primary = set(), [], Decimal('0'), 0
    for item in raw:
        if not isinstance(item,dict) or set(item)-{'contact','role','share_percent','is_primary'}:
            raise ValidationError({'partiesInput':'ساختار اشخاص ملک معتبر نیست.'})
        cid, role = item.get('contact'), item.get('role')
        if type(cid) is not int or role not in OWNER_ROLES or (cid,role) in seen or not visible.filter(pk=cid).exists():
            raise ValidationError({'partiesInput':'شخص یا نقش نامعتبر، تکراری یا خارج از دسترسی است.'})
        seen.add((cid,role))
        share = item.get('share_percent')
        if share not in (None,''):
            try:
                share = Decimal(str(share))
                if not share.is_finite() or not Decimal(0) <= share <= Decimal(100) or share.as_tuple().exponent < -2:
                    raise ValueError()
            except (InvalidOperation,ValueError):
                raise ValidationError({'partiesInput':'سهم باید بین صفر و صد و حداکثر با دو رقم اعشار باشد.'})
        else:
            share = None
        if role == 'OWNER' and share is not None:
            total += share
        is_primary = item.get('is_primary',False)
        if not isinstance(is_primary,bool):
            raise ValidationError({'partiesInput':'وضعیت شخص اصلی معتبر نیست.'})
        primary += int(is_primary)
        cleaned.append({'contact':cid,'role':role,'share_percent':share,'is_primary':is_primary})
    if total > 100 or primary != 1:
        raise ValidationError({'partiesInput':'حداقل یک مالک یا نماینده، دقیقاً یک شخص اصلی و مجموع سهم مالکان حداکثر ۱۰۰ درصد لازم است.'})
    return cleaned


@transaction.atomic
def save_parties(prop, rows, ownership_version=None):
    type(prop).objects.select_for_update().get(pk=prop.pk)
    from apps.crm.services.ownership_transfer import check_ownership_version
    from django.core.exceptions import ValidationError as DjangoValidationError
    try:
        check_ownership_version(prop.pk, ownership_version)
    except DjangoValidationError as exc:
        raise ValidationError(exc.message_dict) from exc
    prop.contact_links.filter(role__in=OWNER_ROLES,ended_at__isnull=True).update(ended_at=timezone.now(),is_primary=False)
    for item in rows:
        models.PropertyParty.objects.update_or_create(property=prop,contact_id=item['contact'],role=item['role'],defaults={key:item[key] for key in ('share_percent','is_primary')}|{'ended_at':None})
    prop.__dict__.pop('_primary_owner_contact',None)
    getattr(prop,'_prefetched_objects_cache',{}).pop('contact_links',None)
