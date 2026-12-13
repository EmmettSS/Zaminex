"""Authoritative usage metadata, independent of the public definition cache."""
from django.db.models import Q


def snapshot_query(field, version_id):
    query = Q()
    for key in ('deal_type_version_id', 'terms_schema_version'):
        for value in (version_id, str(version_id)):
            query |= Q(**{f'{field}__{key}': value})
    return query


def usage_for_version(version):
    from apps.listings.models import PropertyFile, PropertyFileVersion
    from apps.crm.models import InquiryPreference, Introduction, Deal, Contract, UnrangedAppraisalRequirement
    counts = dict(
        unranged_appraisal_requirements=UnrangedAppraisalRequirement.objects.filter(deal_type_version_id=version.pk).count(),
        property_files=PropertyFile.objects.filter(deal_type_version_id=version.pk).count(),
        history=PropertyFileVersion.objects.filter(snapshot_query('snapshot', version.pk)).count()
                + Introduction.objects.filter(snapshot_query('introduced_terms_snapshot', version.pk)).count(),
        inquiry_preferences=InquiryPreference.objects.filter(deal_type_version_id=version.pk).count(),
        deals=Deal.objects.filter(deal_type_version_id=version.pk).count(),
        contracts=Contract.objects.filter(deal_type_version_id=version.pk).count(),
    )
    used = version.has_been_used or any(counts.values())
    return dict(id=version.pk, has_been_used=used, can_edit_in_place=not used,
                usage_counts=counts, updated_at=version.updated_at)
