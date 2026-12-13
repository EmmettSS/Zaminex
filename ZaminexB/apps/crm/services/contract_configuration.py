"""Mutable presentation settings per immutable deal version."""
from copy import deepcopy
from django.core.exceptions import ValidationError
from .contract_layout import layout_for_version
from .contract_rich_text import validate_contract_document, document_text


def validate_general_terms(raw):
    if not isinstance(raw,dict) or set(raw)-{'title','body','body_document'}:
        raise ValidationError({'general_terms':'ساختار بندهای عمومی معتبر نیست.'})
    title, body = raw.get('title',''), raw.get('body','')
    if not isinstance(title,str) or len(title)>200 or not isinstance(body,str) or len(body)>50000:
        raise ValidationError({'general_terms':'عنوان یا متن عمومی بیش از حد مجاز است.'})
    doc = validate_contract_document(raw.get('body_document',{}))
    return {'title':title.strip(), 'body':document_text(doc) if doc else body, 'body_document':doc}


def configuration_data(version, template=None):
    config = getattr(version,'contract_configuration',None)
    layout = layout_for_version(version)
    if config:
        general = config.general_terms
    elif template and template.is_active:
        general = {'title':template.title,'body':template.body,'body_document':template.body_document}
        for section in layout['sections']:
            section['template'] = template.section_templates.get(section['key'],section['template'])
    else:
        from .contract_terms_defaults import default_general_terms
        general = default_general_terms(None) or {'title':'بندهای عمومی قرارداد','body':''}
    preview = {}
    if layout.get('document'):
        from .contract_details import contract_details_schema, field
        from apps.basics.deal_roles import version_role_policy
        preview = contract_details_schema(version)
        preview.update(version_role_policy(version))
        preview['layout'] = deepcopy(layout)
        preview['party_fields'].append(field('identity_issue_place','صادره از'))
    from .company_contract_text import resolve_company_name
    return resolve_company_name({
        'preview_schema':preview, 'result_only':bool(config and config.result_only),
        'id':version.pk,'number':version.version_number,'status':version.get_status_display(),
        'behavior':version.behavior_snapshot,'revision':config.revision if config else 0,
        'layout':deepcopy(layout),'general_terms':deepcopy(general),
    })


def deal_result_only(deal):
    """Completed results keep their recorded mode; pending deals use their version."""
    if deal.stage in ('LOST', 'FINALIZED', 'CONTRACT'):
        return deal.result_only
    version = deal.deal_type_version or deal.property_file.deal_type_version
    config = getattr(version, 'contract_configuration', None) if version else None
    return bool(config and config.result_only)


def ensure_result_mode(deal, data):
    current = deal_result_only(deal)
    if 'result_only' in data:
        expected = data['result_only']
        if type(expected) is not bool:
            raise ValidationError({'result_only': 'حالت ثبت نتیجه معتبر نیست.'})
        if expected != current:
            from .supply_workflow import CaseVersionConflict
            raise CaseVersionConflict('تنظیم ثبت نتیجه تغییر کرده است؛ وضعیت تازه را دریافت و بازبینی کنید.')
    return current
