"""Exact lookup of issued numbers; never searches or changes document contents."""
from django.apps import apps
from django.db.models import Q

from .models import BusinessNumber


DOCUMENT_TYPES = {
    'properties.property': ('ملک', 'property-detail', ()),
    'crm.propertyregistrationrequest': ('پرونده ثبت ملک', 'crm-property-register', ('contact',)),
    'crm.inquiry': ('درخواست متقاضی', 'crm-inquiry-register', ('contact',)),
    'crm.contract': ('قرارداد', 'crm-contracts', ('deal__property_file',)),
    'tickets.ticket': ('تیکت', 'tickets-all', ()),
}
DIGITS = str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789')


def can_view_document(user, entity_type, obj):
    from apps.accounts.permissions import has_permission, user_is_system_manager
    required = {
        'properties.property': 'property.view',
        'crm.propertyregistrationrequest': 'case.view',
        'crm.inquiry': 'inquiry.view',
        'crm.contract': 'contract.view',
        'tickets.ticket': 'ticket.view',
    }.get(entity_type)
    if required is None or not has_permission(user, required):
        return False
    if obj is None:
        return user_is_system_manager(user)
    if entity_type == 'properties.property':
        from .access import can_access_property
        return can_access_property(user, obj)
    if entity_type in ('crm.propertyregistrationrequest', 'crm.inquiry'):
        from apps.crm.services import can_view_case
        return can_view_case(user, obj)
    if entity_type == 'tickets.ticket':
        from apps.tickets.access import can_view_ticket
        return can_view_ticket(user, obj)
    if entity_type == 'crm.contract':
        from apps.crm.views import ContractViewSet
        from types import SimpleNamespace
        view = ContractViewSet()
        view.request = SimpleNamespace(user=user, query_params={})
        view.action = 'retrieve'
        return view.get_queryset().filter(pk=obj.pk).exists()
    return False


def find_documents(query, *, user):
    query = query.translate(DIGITS).strip().upper()
    for marker in '\u200e\u200f\u202a\u202b\u202c\u2066\u2067\u2068\u2069':
        query = query.replace(marker, '')
    filters = Q(number__iexact=query) | Q(previous_number__iexact=query)
    if query.isascii() and query.isdecimal() and len(query) <= 19:
        value = int(query)
        if value <= 9223372036854775807:
            filters |= Q(sequence_value=value)
    entries = BusinessNumber.objects.filter(filters).order_by('sequence_value')[:20]
    results = []
    for entry in entries:
        kind = DOCUMENT_TYPES.get(entry.target_model)
        if not kind:
            continue
        label, page, related = kind
        # Only explicitly supported models can be dereferenced, even if the registry is corrupt.
        model = apps.get_model(entry.target_model)
        obj = model._base_manager.select_related(*related).filter(pk=entry.target_id).first()
        if not can_view_document(user, entry.target_model, obj):
            continue
        title = 'این رکورد حذف شده است.'
        if obj is not None:
            if entry.target_model in ('crm.propertyregistrationrequest', 'crm.inquiry'):
                title = obj.contact.full_name
            elif entry.target_model == 'crm.contract':
                title = obj.display_name or obj.deal.property_file.title
            else:
                title = obj.title or label
        results.append({'number':entry.number, 'previous_number':entry.previous_number,
                        'entity_type':entry.target_model, 'type_label':label, 'title':title,
                        'target_id':entry.target_id, 'target_page':page if obj is not None else None,
                        'available':obj is not None})
    return {'query':query, 'results':results}
