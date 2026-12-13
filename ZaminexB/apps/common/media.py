from __future__ import annotations

from apps.basics.channels import default_channel

import posixpath
from pathlib import PurePosixPath

from django.conf import settings
from django.http import Http404, HttpResponseForbidden
from django.views.static import serve

from apps.accounts.models import AdminProfile, ConsultantProfile
from apps.accounts.permissions import has_permission
from apps.properties.models import PropertyAppraisalReport, PropertyImage


def _safe_relative_path(path: str) -> str | None:
    if not path:
        return None
    
    if "\x00" in path or path.startswith(("/", "\\")) or ":\\" in path:
        return None
    normalized = posixpath.normpath(path).replace("\\", "/")
    if normalized in (".", "..") or normalized.startswith("../") or "/../" in normalized:
        return None
    return normalized


def _can_access_media(user, rel_path: str) -> bool:
    parts = PurePosixPath(rel_path).parts
    if not parts:
        return False

    authenticated = bool(user and getattr(user, "is_authenticated", False))
    if not authenticated:
        if parts[0] != "properties" or len(parts) < 2 or parts[1] != "images":
            return False
        image = (
            PropertyImage.objects.select_related("property")
            .filter(image=rel_path)
            .only("property_id")
            .first()
        )
        if image is None:
            return False
        from apps.listings.models import PropertyFile

        from rest_framework.exceptions import ValidationError
        try:
            public_channel = default_channel("publish")
        except ValidationError:
            return False
        return PropertyFile.objects.filter(
            property_id=image.property_id,
            status=PropertyFile.Status.ACTIVE,
            publish_channel=public_channel,
            property__review_status="APPROVED",
        ).exists()

    if parts[0] == "company":
        from .models import CompanySettings
        return len(parts) == 3 and parts[1] == "letterhead" and CompanySettings.objects.filter(print_logo=rel_path).exists()

    if parts[0] == "contracts":
        if not has_permission(user, "contract.view") or len(parts) < 3 or parts[1] != "attachments":
            return False
        from apps.crm.models import ContractAttachment
        from apps.crm.services.access import scoped_contract_queryset
        return ContractAttachment.objects.filter(
            file=rel_path, contract__in=scoped_contract_queryset(user)
        ).exists()

    if parts[0] == "properties":
        if not any(has_permission(user, code) for code in ("property.view", "listing.view")):
            return False
        from .access import can_access_property
        if len(parts) > 1 and parts[1] == "appraisals":
            report = PropertyAppraisalReport.objects.select_related("property").filter(file=rel_path).first()
            return bool(report and can_access_property(user, report.property))
        image = PropertyImage.objects.select_related("property").filter(image=rel_path).first()
        if not image:
            return False
        if can_access_property(user, image.property):
            return True
        # Staff explorer remains a separate, explicitly granted read surface.
        if has_permission(user, "listing.view"):
            from apps.listings.explorer import active_property_file_queryset
            return active_property_file_queryset().filter(property_id=image.property_id).exists()
        return False

    if parts[0] == "consultants":
        profiles = ConsultantProfile.objects.filter(profile_image=rel_path)
        if profiles.filter(user=user).exists():
            return True
        if not has_permission(user, "staff.manage"):
            return False
        from apps.accounts.scoping import staff_profiles_at_or_below, team_user_ids
        profiles = staff_profiles_at_or_below(user, profiles)
        ids = team_user_ids(user)
        return (profiles if ids is None else profiles.filter(user_id__in=ids)).exists()
    if parts[0] == "admins":
        return AdminProfile.objects.filter(user=user, profile_image=rel_path).exists()
    
    return False


def serve_media(request, path):
    rel_path = _safe_relative_path(path)
    if rel_path is None:
        raise Http404("مسیر فایل نامعتبر است.")
    if not _can_access_media(request.user, rel_path):
        return HttpResponseForbidden("شما به این فایل دسترسی ندارید.")
    response = serve(request, rel_path, document_root=settings.MEDIA_ROOT)
    if rel_path.startswith("company/letterhead/"):
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "private, max-age=3600"
    if rel_path.startswith("contracts/"):
        response["Content-Disposition"] = "attachment"
        response["Cache-Control"] = "private, no-store, max-age=0"
        response["Pragma"] = "no-cache"
        response["X-Content-Type-Options"] = "nosniff"
        response["Content-Security-Policy"] = "sandbox; default-src 'none'"
    return response
