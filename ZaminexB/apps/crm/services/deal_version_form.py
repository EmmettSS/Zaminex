"""One final, atomic save for a version's form and local field definitions."""
from copy import deepcopy
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.exceptions import APIException
from apps.basics.models import DealTypeVersion, DealType
from apps.basics.identifiers import lock_identifier_graph
from apps.basics.terms import build_terms_schema
from apps.basics.version_usage import usage_for_version


class VersionConflict(APIException):
    status_code = 409
    default_detail = 'نسخه تغییر کرده یا استفاده شده است؛ اطلاعات قبلی بدون تغییر می‌مانند. نسخه را تازه‌سازی یا نسخه جدید بسازید.'


@transaction.atomic
def save_form(source_id, data, user):
    lock_identifier_graph()
    source = DealTypeVersion.objects.select_for_update().get(pk=source_id)
    expected = data.get('expected_updated_at')
    if not isinstance(expected, str) or parse_datetime(expected) != source.updated_at:
        raise VersionConflict({'code':'version_stale', 'detail':VersionConflict.default_detail})
    clone = data.get('create_new_version', False)
    if type(clone) is not bool:
        raise ValidationError({'create_new_version': 'انتخاب ساخت نسخه جدید معتبر نیست.'})
    if not clone and usage_for_version(source)['has_been_used']:
        raise VersionConflict({'code':'version_used', 'detail':VersionConflict.default_detail})
    from apps.basics.deal_type_availability import require_current_deal_type
    require_current_deal_type(source.deal_type)
    selections = data.get('fields')
    if not isinstance(selections, list):
        raise ValidationError({'fields': 'فهرست فیلدهای فرم معتبر نیست.'})
    resolved = []
    for selection in selections:
        if not isinstance(selection, dict):
            raise ValidationError({'fields': 'فیلد فرم معتبر نیست.'})
        selection = deepcopy(selection)
        if 'new_definition' in selection:
            if 'definition_id' in selection or not isinstance(selection['new_definition'], dict):
                raise ValidationError({'fields': 'یک تعریف فیلد انتخاب کنید.'})
            from apps.basics.serializers import TermFieldSerializer
            serializer = TermFieldSerializer(data=selection.pop('new_definition'))
            serializer.is_valid(raise_exception=True)
            selection['definition_id'] = serializer.save().pk
        resolved.append(selection)
    schema = build_terms_schema(resolved)
    target = source
    if clone:
        DealType.objects.select_for_update().get(pk=source.deal_type_id)
        target = DealTypeVersion(deal_type=source.deal_type, behavior_revision=source.behavior_revision,
            behavior_snapshot=deepcopy(source.behavior_snapshot), rules=deepcopy(source.rules), created_by=user)
    if 'behavior_revision' in data:
        revision_id = data['behavior_revision']
        if type(revision_id) is not int:
            raise ValidationError({'behavior_revision': 'نسخه رفتار معتبر را انتخاب کنید.'})
        from apps.basics.models import DealBehaviorRevision
        revision = DealBehaviorRevision.objects.filter(pk=revision_id).first()
        if revision is None:
            raise ValidationError({'behavior_revision': 'نسخه رفتار معتبر را انتخاب کنید.'})
        target.behavior_revision = revision
        target.behavior_snapshot = deepcopy(revision.policy)
    target.terms_schema = schema
    if clone or target.status == 'DRAFT':
        target.status = 'PUBLISHED'
    target.save()
    if clone:
        from apps.crm.models import ContractVersionConfiguration, ContractTermsTemplate
        from .contract_configuration import validate_general_terms
        from .contract_layout import layout_for_version, validate_layout
        config = ContractVersionConfiguration.objects.filter(deal_type_version=source).first()
        if config:
            layout = validate_layout(deepcopy(config.layout))
            general = validate_general_terms(deepcopy(config.general_terms))
            revision = config.revision
        else:
            layout = layout_for_version(source)
            template = ContractTermsTemplate.objects.filter(deal_type=source.deal_type, is_active=True).first()
            if template:
                general = validate_general_terms(dict(title=template.title, body=template.body, body_document=deepcopy(template.body_document)))
                for section in layout['sections']:
                    section['template'] = template.section_templates.get(section['key'], section['template'])
            else:
                from .contract_terms_defaults import default_general_terms
                defaults = default_general_terms(None) or {}
                general = validate_general_terms({key: defaults[key] for key in ('title', 'body', 'body_document') if key in defaults})
            layout = validate_layout(layout)
            revision = 1
        ContractVersionConfiguration.objects.create(deal_type_version=target, layout=layout, general_terms=general, revision=revision)
        # Source timestamp is a one-shot optimistic token, including repeated clones.
        from django.db import models
        models.QuerySet(model=DealTypeVersion).filter(pk=source.pk).update(updated_at=timezone.now())
    else:
        from .contract_layout import layout_for_version
        layout_for_version(target)
        configuration = getattr(target, "contract_configuration", None)
        if configuration:
            from .contract_configuration import validate_general_terms
            validate_general_terms(configuration.general_terms)
    return target, clone
