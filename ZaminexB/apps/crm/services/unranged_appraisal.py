"""One-shot delegated data entry; commercial responsibility stays with the manager."""
from contextvars import ContextVar
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils import timezone
from apps.accounts.permissions import has_permission, require_permission
from apps.basics.models import DealTypeVersion
from apps.basics.terms import scope_terms_schema, validate_terms
from ..models import UnrangedAppraisalInstruction, UnrangedAppraisalRequirement

_submitting = ContextVar('unranged_appraisal_submission', default=None)
_request_media = ContextVar('unranged_appraisal_request_media', default=None)


def cleanup_submission_media(func):
    # Must wrap the view's OUTERMOST atomic/idempotent layer: a serializer or
    # transaction commit can fail after the service's own savepoint succeeds.
    from functools import wraps
    @wraps(func)
    def wrapped(*args, **kwargs):
        written = []
        token = _request_media.set(written)
        try:
            return func(*args, **kwargs)
        except Exception:
            for storage, name in written:
                storage.delete(name)
            raise
        finally:
            _request_media.reset(token)
    return wrapped


def instruction_for(case):
    return UnrangedAppraisalInstruction.objects.filter(case_id=case.pk).first()


def guard_instruction_edit(case, user):
    instruction = instruction_for(case)
    if (instruction and instruction.submitted_at
            and user.pk in (case.assigned_to_id, instruction.submitted_by_id)):
        raise PermissionDenied('کارشناسی و عرضه‌های این مأموریت یک‌بار ثبت شده‌اند و برای کارشناس قابل ویرایش نیستند.')
    return instruction


def owner_ranges(owner, deal_type_id):
    from .supply_assignment import private_owner_ranges
    return private_owner_ranges(owner).filter(deal_types__pk=deal_type_id).distinct().order_by('pk')


def require_owner(owner):
    if not owner or not owner.is_active:
        raise PermissionDenied('مدیر مسئول عرضه فعال نیست.')
    for permission in ('listing.create', 'property_file.assign'):
        require_permission(owner, permission)


def create_instruction(case, user, deal_type_ids):
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    if case.sales_range_id is not None:
        raise ValidationError({'appraisal_deal_type_ids': 'تعیین عرضه در کارشناسی فقط برای پرونده بدون رنج است.'})
    for permission in ('case.accept_lead', 'case.assign'):
        require_permission(user, permission)
    require_owner(user)
    if (not isinstance(deal_type_ids, list) or not deal_type_ids or len(deal_type_ids) > 30
            or any(type(value) is not int or value < 1 for value in deal_type_ids)
            or len(set(deal_type_ids)) != len(deal_type_ids)):
        raise ValidationError({'appraisal_deal_type_ids': 'نوع معامله‌های لازم برای عرضه را انتخاب کنید.'})
    versions = []
    for deal_id in deal_type_ids:
        version = DealTypeVersion.objects.filter(deal_type_id=deal_id, status='PUBLISHED',
            deal_type__is_active=True, deal_type__deleted_at__isnull=True).order_by('-version_number').first()
        if version is None or not scope_terms_schema(version.terms_schema, 'listing').get('fields') or not owner_ranges(user, deal_id).exists():
            raise ValidationError({'appraisal_deal_type_ids': 'نوع معامله باید نسخه منتشرشده، فرم شرایط و رنج مجاز عرضه داشته باشد.'})
        versions.append(version)
    instruction = UnrangedAppraisalInstruction.objects.create(case=case, owner=user)
    for version in versions:
        UnrangedAppraisalRequirement.objects.create(instruction=instruction, deal_type_version=version)
        # The protected requirement itself records usage. Do not re-save a
        # published version: clean() may normalize historical policy fields.
    return instruction


def instruction_payload(case, user):
    instruction = instruction_for(case)
    if not instruction:
        return None
    from apps.accounts.names import staff_display_name
    requirements = []
    owner = instruction.owner
    for requirement in instruction.requirements.select_related('deal_type_version__deal_type').order_by('pk'):
        version = requirement.deal_type_version
        requirements.append({'deal_type_id': version.deal_type_id,
            'deal_type_name': version.deal_type.display_name or version.deal_type.name,
            'deal_type_version_id': version.pk, 'terms_schema': scope_terms_schema(version.terms_schema, 'listing'),
            'ranges': list(owner_ranges(owner, version.deal_type_id).values('id', 'name')) if owner.is_active
                and all(has_permission(owner, permission) for permission in ('listing.create', 'property_file.assign')) else []})
    return {'owner_id': owner.pk, 'owner_name': staff_display_name(owner),
        'submitted_at': instruction.submitted_at, 'submitted_by': instruction.submitted_by_id,
        'requirements': requirements}


def submission_in_progress(case):
    return _submitting.get() == case.pk


def submit_instruction(case, user, data, images=(), videos=()):
    """Keep DB records atomic; remove newly written storage objects on local failure."""
    written = []
    try:
        with transaction.atomic():
            return _submit(case, user, data, list(images), list(videos), written)
    except Exception:
        for storage, name in written:
            storage.delete(name)
        raise


def _submit(case, user, data, images, videos, written):
    from apps.basics.identifiers import lock_identifier_graph
    from apps.basics.channels import default_channel
    from apps.properties.models import PropertyImage, PropertyVideo
    from apps.properties.validators import validate_property_image, MAX_PROPERTY_IMAGES
    from apps.properties.video_media import validate_property_video, MAX_PROPERTY_VIDEOS
    from apps.listings.models import PropertyFile
    from . import supply_workflow as workflow
    from .range_routing import matching_ranges, _record
    from ..models import PropertyRegistrationRequest, RangeRoute
    lock_identifier_graph()
    case = PropertyRegistrationRequest.objects.select_for_update().get(pk=case.pk)
    workflow.ensure_case_version(case, data)
    instruction = UnrangedAppraisalInstruction.objects.select_for_update().select_related('owner').get(case=case)
    if case.sales_range_id is not None or instruction.submitted_at or user.pk != case.assigned_to_id:
        raise PermissionDenied('این مأموریت فقط یک‌بار توسط کارشناس تعیین‌شده ثبت می‌شود.')
    workflow.ensure_active_appraisal(case, user)
    require_owner(instruction.owner)
    if len(images) > MAX_PROPERTY_IMAGES or len(videos) > MAX_PROPERTY_VIDEOS:
        raise ValidationError({'media': 'تعداد تصاویر یا ویدئوها بیشتر از حد مجاز است.'})
    for file in images:
        validate_property_image(file)
    for file in videos:
        validate_property_video(file)
    requirements = {r.deal_type_version.deal_type_id: r.deal_type_version
        for r in instruction.requirements.select_related('deal_type_version__deal_type')}
    rows = data.get('appraisal_supplies')
    if (not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows)
            or any(type(row.get('deal_type_id')) is not int for row in rows)
            or len(rows) != len(requirements) or {row['deal_type_id'] for row in rows} != set(requirements)):
        raise ValidationError({'appraisal_supplies': 'اطلاعات تمام عرضه‌های تعیین‌شده را دقیقاً یک‌بار وارد کنید.'})
    prepared = []
    for row in rows:
        version = requirements[row['deal_type_id']]
        if not version.deal_type.is_active or version.deal_type.deleted_at or version.status != 'PUBLISHED':
            raise ValidationError({'appraisal_supplies': 'نوع معامله یا نسخه تعیین‌شده دیگر فعال نیست.'})
        schema = scope_terms_schema(version.terms_schema, 'listing')
        terms = row.get('terms')
        if not isinstance(terms, dict):
            raise ValidationError({'appraisal_supplies': 'شرایط عرضه معتبر نیست.'})
        validate_terms(schema, terms)
        if type(row.get('sales_range_id')) is not int:
            raise ValidationError({'appraisal_supplies': 'رنج مجاز هر عرضه را انتخاب کنید.'})
        prepared.append((row, version))
    token = _submitting.set(case.pk)
    try:
        case = workflow.save_workspace(case, user, {**data, 'is_complete': True})
        prop = case.resulting_property
        if prop.images.count() + len(images) > MAX_PROPERTY_IMAGES or prop.videos.count() + len(videos) > MAX_PROPERTY_VIDEOS:
            raise ValidationError({'media': 'تعداد رسانه‌های ملک بیشتر از حد مجاز است.'})
        # Every range must cover this exact transaction AND the supplied geography.
        for row, version in prepared:
            if not matching_ranges(deal_type_id=version.deal_type_id, district_id=prop.district_id).filter(
                    pk=row['sales_range_id'], pk__in=owner_ranges(instruction.owner, version.deal_type_id)).exists():
                raise ValidationError({'appraisal_supplies': 'رنج عرضه با نوع معامله، محله و قلمرو مدیر سازگار نیست.'})
        for model, field, uploads in ((PropertyImage, 'image', images), (PropertyVideo, 'file', videos)):
            for upload in uploads:
                obj = model(property=prop)
                stored = getattr(obj, field)
                stored.save(upload.name, upload, save=False)
                written.append((stored.storage, stored.name))
                request_media = _request_media.get()
                if request_media is not None:
                    request_media.append((stored.storage, stored.name))
                obj.save()
        workflow.submit_property_for_review(case, user, {'version': case.version})
        case.refresh_from_db()
        for row, version in prepared:
            listing = PropertyFile.objects.create(property=prop, deal_type_id=version.deal_type_id,
                deal_type_version=version, assigned_to=instruction.owner, created_by=user,
                title=f'{version.deal_type.display_name or version.deal_type.name} {prop.title}'[:255],
                status='DRAFT', terms=row['terms'], description=str(row.get('description') or '').strip(),
                publish_channel=default_channel('publish'))
            route = RangeRoute.objects.create(listing=listing, deal_type_id=version.deal_type_id,
                district_id=prop.district_id, sales_range_id=row['sales_range_id'], assigned_to=instruction.owner, state='ASSIGNED')
            _record(route, {}, user, 'تکمیل یک‌باره عرضه توسط کارشناس؛ مسئولیت برای مدیر ثبت‌کننده')
        instruction.submitted_at = timezone.now()
        instruction.submitted_by = user
        instruction.save(update_fields=['submitted_at', 'submitted_by'])
        return case
    finally:
        _submitting.reset(token)
