"""Office-wide relationship summaries; detail access remains scoped per resource."""
from apps.accounts.names import staff_display_name
from django.db.models import Q

from apps.accounts.permissions import has_permission
from apps.listings.models import PropertyFile
from apps.properties.models import Property

from .. import models
from .access import scoped_case_queryset, scoped_property_file_queryset, scoped_property_queryset
from .stages import pipeline_stage


def _name(user):
    return (staff_display_name(user)) if user else ''


def _summary(item, kind, code, responsible, allowed):
    # Explicit allowlist: never serialize a full private resource into this response.
    return {'id': item.pk, 'type': kind, 'code': code, 'status': item.status,
            'assigned_to': _name(responsible), 'can_view_detail': allowed}


def contact_relationships(user, contact):
    properties = Property.objects.filter(
        Q(contact_links__contact=contact) | Q(registration_case__contact=contact)
    ).select_related('consultant').distinct().order_by('-pk')
    files = PropertyFile.objects.filter(property__in=properties).select_related('assigned_to').order_by('-pk')
    cases = models.PropertyRegistrationRequest.objects.filter(contact=contact).select_related('assigned_to', 'created_by').order_by('-pk')
    inquiries = models.Inquiry.objects.filter(contact=contact).order_by('-pk')
    property_ids = set(scoped_property_queryset(user).filter(pk__in=properties).values_list('pk', flat=True)) if has_permission(user, 'property.view') else set()
    file_ids = set(scoped_property_file_queryset(user).filter(pk__in=files).values_list('pk', flat=True)) if has_permission(user, 'listing.view') else set()
    case_ids = set(scoped_case_queryset(user, cases, include_range_operations=False).values_list('pk', flat=True))
    inquiry_ids = set(scoped_case_queryset(user, inquiries, 'inquiry.view', include_range_operations=False).values_list('pk', flat=True))
    parties = {party.property_id: party for party in models.PropertyParty.objects.filter(contact=contact).order_by('pk')}
    property_rows = []
    for prop in properties:
        row = _summary(prop, 'PROPERTY', prop.internal_code, prop.consultant, prop.pk in property_ids)
        if row['can_view_detail']:
            row.update(title=prop.title, internal_code=prop.internal_code)
            party = parties.get(prop.pk)
            if party:
                row.update(role=party.role, share_percent=party.share_percent, is_primary=party.is_primary, ended_at=party.ended_at)
        property_rows.append(row)
    file_rows = [_summary(item, 'PROPERTY_FILE', str(item.pk), item.assigned_to, item.pk in file_ids) for item in files]
    result = {'properties': property_rows, 'property_files': file_rows}
    for key, items, kind, visible_ids in [('property_cases', cases, 'PROPERTY_CASE', case_ids), ('inquiries', inquiries, 'INQUIRY', inquiry_ids)]:
        rows = []
        for item in items:
            responsible = None if kind == 'INQUIRY' else item.assigned_to or item.created_by
            row = _summary(item, kind, item.code, responsible, item.pk in visible_ids)
            if kind == 'INQUIRY':
                from .range_routing import assigned_inquiry_routes
                row['assigned_to'] = '، '.join(sorted({_name(route.assigned_to)
                    for route in assigned_inquiry_routes(item).select_related('assigned_to')}))
            if row['can_view_detail']:
                row.update(stage=pipeline_stage(item), created_at=item.created_at)
            rows.append(row)
        result[key] = rows
    return result
