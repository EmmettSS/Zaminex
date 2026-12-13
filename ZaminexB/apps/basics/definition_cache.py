"""Shared definition cache with a transactional database epoch.

A revision read is intentional: no failed Redis eviction can serve an old catalog
in another process. Only public definitions are cached, never file values or ACLs.
"""
from copy import deepcopy
from django.db import transaction
from django.db.models import F
from apps.common import cache_utils


def revision(using='default'):
    from .models import DefinitionRevision
    value = DefinitionRevision.objects.using(using).filter(name='commercial').values_list('revision', flat=True).first()
    return value or 0


def bump_revision(using='default'):
    from .models import DefinitionRevision
    with transaction.atomic(using=using):
        DefinitionRevision.objects.using(using).get_or_create(name='commercial')
        DefinitionRevision.objects.using(using).filter(name='commercial').update(revision=F('revision') + 1)


def definition_changed(sender, instance, using='default', **kwargs):
    bump_revision(using=using)


def cached_public(kind, compute, *, using='default'):
    from django.db import connections
    # Never place uncommitted state in a cache shared by other workers.
    if connections[using].in_atomic_block:
        return compute()
    key = cache_utils.make_key('commercial-definitions-v2', using, kind, revision(using))
    return deepcopy(cache_utils.cache_or_compute(key, compute, 3600))


def get_field_catalog(*, include_inactive=False):
    from .models import Attribute
    from .serializers import TermFieldSerializer
    def compute():
        fields = Attribute.objects.filter(entity='deal_term').prefetch_related('options')
        if not include_inactive:
            fields = fields.filter(is_active=True)
        return TermFieldSerializer(fields, many=True).data
    return cached_public('fields-all' if include_inactive else 'fields-active', compute)


def get_public_catalog():
    from .models import DealTypeVersion
    def compute():
        from .deal_type_availability import retired_deal_type_query
        from apps.crm.serializers import DealTypeVersionSerializer
        rows = DealTypeVersion.objects.select_related('deal_type').filter(deal_type__deleted_at__isnull=True).order_by('deal_type_id', '-version_number')
        return list(DealTypeVersionSerializer(rows, many=True).data)
    return cached_public('versions', compute)


def get_version_schema(version):
    """Uses already-related version identity; callers may memoize on their request."""
    key = cache_utils.make_key('commercial-snapshot', version.status, version.pk, version.updated_at.isoformat())
    from django.db import connections
    if connections[version._state.db or 'default'].in_atomic_block:
        return deepcopy(version.terms_schema)
    return deepcopy(cache_utils.cache_or_compute(key, lambda: version.terms_schema, 86400))
