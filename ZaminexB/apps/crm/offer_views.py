from apps.accounts.names import staff_display_name
import json
from django.db import transaction
from django.middleware.csrf import get_token
from django.http import Http404, JsonResponse
from django.shortcuts import render
from django.views.decorators.http import require_GET, require_POST, require_safe
from django.views.static import serve
from django.conf import settings
from apps.accounts.models import StaffProfile
from apps.common.media import _safe_relative_path
from apps.listings.serializers import PublicPropertyFileSerializer, PublicPropertyFileDetailSerializer
from . import models
from apps.properties.models import PropertyImage
from .services.introduction_availability import introduction_state, can_respond
from .services.inquiry_shares import resolve_share, shared_files, shared_introductions, link_advisors


@require_GET
def offer_page(request, token):
    resolve_share(token)
    return render(request, 'listings/request_offers.html')


@require_GET
def offer_data(request, token):
    link = resolve_share(token)
    base = '/offers/' + token + '/'
    rows = []
    advisors = link_advisors(link)
    profiles = {profile.user_id: profile for profile in StaffProfile.objects.filter(user_id__in={user.pk for user in advisors.values()})}
    def advisor_data(intro_id, user):
        profile = profiles.get(user.pk)
        user._state.fields_cache["consultant_profile"] = profile
        return {'name': staff_display_name(user),
                'phone': profile.mobile or '' if profile else '',
                'image': base + f'advisor-photo/?introduction={intro_id}' if profile and profile.profile_image else None}
    files = {file.pk: file for file in shared_files(link)}
    for intro in shared_introductions(link).select_related('property_file__property').order_by('pk'):
        file = files.get(intro.property_file_id)
        if file is None or intro.pk not in advisors:
            continue
        # Reuse only public financial/location fields. Never expose free-text
        # descriptions, internal titles, addresses, owner identities or notes.
        public = PublicPropertyFileSerializer(file).data
        images = [{'id': image.pk, 'url': base + f'image/{image.pk}/'} for image in file.property.images.all() if image.image]
        detail = PublicPropertyFileDetailSerializer(file)
        details = detail.get_propertyAttributeDetails(file) + detail.get_propertyFileAttributeDetails(file)
        rows.append({'advisor': advisor_data(intro.pk, advisors[intro.pk]), 'id': intro.pk, 'property_file_id': file.pk, 'introduction_id': intro.pk, 'customer_interest': intro.customer_interest,
                     'version': intro.version, 'can_respond': can_respond(intro), 'introduction_state': introduction_state(intro),
                     'availability': 'SOLD' if file.status == 'SOLD' else 'ACTIVE',
                     'details': {'rooms': file.property.rooms, 'floor': file.property.floor, 'built_year': file.property.built_year, 'attributes': details}, 'propertyType': public['propertyType'], 'area': public['area'],
                     'district': public['district'], 'city': public['city'], 'dealTypeId': public['dealTypeId'], 'dealTypeDisplay': public['dealTypeDisplay'],
                     'salePrice': public['salePrice'], 'deposit': public['deposit'], 'monthlyRent': public['monthlyRent'],
                     'images': images, 'videos': [{'id': video.pk, 'url': base + f'video/{video.pk}/'} for video in file.property.videos.all()]})
    unique_advisors = {}
    for intro_id, user in advisors.items():
        unique_advisors.setdefault(user.pk, advisor_data(intro_id, user))
    contacts = list(unique_advisors.values())
    return JsonResponse({'csrf_token': get_token(request), 'expires_at': link.expires_at.isoformat(), 'results': rows,
                         'advisor': contacts[0] if len(contacts) == 1 else None, 'advisors': contacts})



def _image_response(request, field):
    relative = _safe_relative_path(field.name) if field else None
    if not relative:
        raise Http404
    return serve(request, relative, document_root=settings.MEDIA_ROOT)


@require_GET
def offer_image(request, token, image_id):
    link = resolve_share(token)
    image = PropertyImage.objects.filter(pk=image_id, property_id__in=shared_files(link).values('property_id')).first()
    if image is None:
        raise Http404
    return _image_response(request, image.image)


@require_GET
def advisor_photo(request, token):
    link = resolve_share(token)
    advisors = link_advisors(link)
    requested = request.GET.get('introduction')
    if requested:
        advisor = advisors.get(int(requested)) if requested.isascii() and requested.isdigit() else None
    else:
        advisor = next(iter(advisors.values())) if len({user.pk for user in advisors.values()}) == 1 else None
    if advisor is None:
        raise Http404
    profile = StaffProfile.objects.filter(user_id=advisor.pk).first()
    if not profile:
        raise Http404
    return _image_response(request, profile.profile_image)


@require_POST
@transaction.atomic
def offer_feedback(request, token, introduction_id):
    # The link is the authority; a logged-in session grants no additional scope.
    from apps.basics.identifiers import lock_identifier_graph
    lock_identifier_graph()
    candidate = resolve_share(token)
    models.Inquiry.objects.select_for_update().get(pk=candidate.inquiry_id)
    link = resolve_share(token)  # Recheck expiry/revocation after the inquiry lock.
    if request.content_type != 'application/json' or len(request.body) > 2048:
        return JsonResponse({'detail': 'درخواست نامعتبر است.'}, status=400)
    try:
        payload = json.loads(request.body)
    except (ValueError, UnicodeDecodeError):
        return JsonResponse({'detail': 'درخواست نامعتبر است.'}, status=400)
    if not isinstance(payload, dict) or payload.get('customer_interest') not in models.Introduction.Interest.values:
        return JsonResponse({'detail': 'نظر انتخاب‌شده معتبر نیست.'}, status=400)
    intro = models.Introduction.objects.select_for_update(of=('self',)).select_related('property_file__property').filter(
        pk=introduction_id, inquiry_id=link.inquiry_id, pk__in=shared_introductions(link).values('pk'),
        property_file_id__in=shared_files(link).values('pk')).first()
    if intro is None:
        raise Http404
    if not can_respond(intro):
        return JsonResponse({'detail': 'این معرفی بسته شده است؛ با مشاور راهنما تماس بگیرید.'}, status=409)
    if type(payload.get('version')) is not int or payload['version'] != intro.version:
        return JsonResponse({'detail': 'نظر این ملک تغییر کرده است؛ فهرست را تازه‌سازی کنید.'}, status=409)
    if intro.customer_interest != payload['customer_interest']:
        # Customer preference alone does not cancel scheduled visits or close a case.
        intro.customer_interest = payload['customer_interest']
        intro.status = models.Introduction.Status.OPEN
        intro.rejection_reason = ''
        intro.version += 1
        intro.save(update_fields=['customer_interest', 'status', 'rejection_reason', 'version', 'updated_at'])
        advisor = link_advisors(link).get(intro.pk)
        if intro.customer_interest == models.Introduction.Interest.INTERESTED and advisor:
            from .services.supply_workflow import notify_workflow_event
            notify_workflow_event(
                [advisor],
                title='علاقه‌مندی متقاضی به ملک',
                message=f'متقاضی درخواست {link.inquiry.code} به «{intro.property_file.title}» علاقه‌مند است؛ نتیجه را پیگیری کنید.',
                metadata={'subject_type': 'INTRODUCTION', 'subject_id': intro.pk,
                          'inquiry_id': link.inquiry_id},
                event_kind='public_interest', event_key_prefix=f'introduction-interest:{intro.pk}:{intro.version}',
            )
        from apps.activity.models import ActivityLog
        ActivityLog.objects.create(user=None, action='update', target_type='system', target_id=link.inquiry_id,
            description='متقاضی نظر خود درباره ملک را از لینک پیشنهادها ثبت کرد.',
            metadata={'entity_type': 'introduction', 'introduction_id': intro.pk,
                      'inquiry_id': link.inquiry_id, 'customer_interest': intro.customer_interest})
    from .services.introduction_followups import settle_introduction_response
    if payload['customer_interest'] in ('INTERESTED', 'NOT_INTERESTED'):
        settle_introduction_response(intro, actor=None, source='public', interest=payload['customer_interest'])
    from .services.introduction_steps import sync_introduction_steps
    sync_introduction_steps(intro)
    return JsonResponse({'introduction_id': intro.pk, 'customer_interest': intro.customer_interest, 'version': intro.version})


@require_safe
def offer_video(request, token, video_id):
    from django.shortcuts import get_object_or_404
    from apps.properties.models import PropertyVideo
    from apps.properties.video_media import video_response
    link = resolve_share(token)
    video = get_object_or_404(PropertyVideo, pk=video_id, property_id__in=shared_files(link).values('property_id'))
    return video_response(request, video.file)
