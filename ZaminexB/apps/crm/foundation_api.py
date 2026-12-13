from apps.accounts.names import staff_display_name
import datetime

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError, PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import RolePermission, ScopeMembership, StaffProfile
from apps.basics.models import DealType, DealTypeVersion
from apps.accounts.permission_catalog import PERMISSION_CODES
from apps.accounts.permissions import staff_operation_permission, has_permission, permission_codes_for_user, require_permission
from apps.accounts.scoping import team_user_ids, user_is_admin, can_manage_team_member, staff_profiles_at_or_below
from apps.accounts.serializers import ConsultantProfileSerializer

from .services.foundation import save_staff
from .views import CrmBase, execute_idempotently


APPLYABLE_FIELDS = ("full_name", "mobile", "branch", "hired_at", "notes")


class StaffSerializer(ConsultantProfileSerializer):
    def validate(self, attrs):
        if "role" in self.initial_data:
            raise serializers.ValidationError({"role": "نقش کارمند از نقش‌های تعریف‌شده در تنظیمات دسترسی خوانده می‌شود."})
        return super().validate(attrs)

    def create(self, validated_data):
        staff_code = validated_data.pop("staff_code", None)
        profile = super().create(validated_data)
        profile.staff_code = staff_code
        profile.save(update_fields=["staff_code"])
        return profile

    class Meta(ConsultantProfileSerializer.Meta):
        fields = [name for name in ConsultantProfileSerializer.Meta.fields if name not in {"role", "extra_roles"}] + ["staff_code", "version", "legacy_metadata"]
        read_only_fields = ["id", "version", "legacy_metadata"]


class StaffViewSet(CrmBase):
    serializer_class = StaffSerializer
    queryset = StaffProfile.objects.select_related("user")
    search_fields = ("full_name", "mobile", "staff_code", "user__username")
    ordering_fields = ("id", "full_name", "hired_at", "staff_code")
    list_filter_fields = {"active": "is_active"}
    allow_create = True
    allow_update = True

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        require_permission(request.user, staff_operation_permission(self.action, request.data))

    def get_queryset(self):
        queryset = staff_profiles_at_or_below(self.request.user, super().get_queryset())
        ids = team_user_ids(self.request.user)
        return queryset if ids is None else queryset.filter(user_id__in=ids)

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "is_admin_request": user_is_admin(self.request.user), "can_change_staff_status": has_permission(self.request.user, "staff.status")}

    def perform_create(self, serializer):
        save_staff(self.request.user, serializer, self.request.data)

    def update(self, request, *args, **kwargs):
        def perform():
            instance = self.get_object()
            serializer = self.get_serializer(instance, data=request.data, partial=kwargs.get("partial", False))
            serializer.is_valid(raise_exception=True)
            save_staff(request.user, serializer, request.data)
            return Response(serializer.data)
        return execute_idempotently(request, "crm.staff.update", perform)

    @action(detail=True, methods=["post"], url_path="review_legacy")
    def review_legacy(self, request, pk=None):
        def perform():
            with transaction.atomic():
                profile = StaffProfile.objects.select_for_update().get(pk=self.get_object().pk)
                if not can_manage_team_member(request.user, profile.user):
                    raise PermissionDenied("شما اجازه تغییر این حساب مدیریتی را ندارید.")
                from apps.accounts.profile_history import ensure_profile_writable
                ensure_profile_writable(profile, request)
                metadata = dict(profile.legacy_metadata or {})
                if not metadata.get("review_required"):
                    raise ValidationError({"detail": "این پروفایل تعارض بازبینی‌نشده ندارد."})
                decision = str(request.data.get("decision") or "").strip()
                if decision not in ("KEEP_CURRENT", "APPLY_ARCHIVE"):
                    raise ValidationError({"decision": "تصمیم بازبینی معتبر نیست."})
                notes = str(request.data.get("notes") or "").strip()[:5000]
                snapshot = metadata.get("admin_profile") or {}
                conflicting = [field for field in metadata.get("conflicting_fields") or [] if field in APPLYABLE_FIELDS]
                applied = []
                updates = {}
                if decision == "APPLY_ARCHIVE":
                    requested = request.data.get("fields", conflicting)
                    if not isinstance(requested, list) or not requested:
                        raise ValidationError({"fields": "حداقل یک فیلد برای اعمال انتخاب کنید."})
                    fields = [str(field) for field in requested]
                    invalid = [field for field in fields if field not in conflicting]
                    if invalid:
                        raise ValidationError({"fields": "فیلد انتخاب‌شده تعارض قابل اعمال ندارد."})
                    for field in fields:
                        value = snapshot.get(field)
                        if value in (None, ""):
                            continue
                        if field == "hired_at":
                            try:
                                value = datetime.date.fromisoformat(str(value))
                            except ValueError:
                                raise ValidationError({"fields": "تاریخ استخدام آرشیو معتبر نیست."})
                        updates[field] = value
                    mobile = updates.get("mobile")
                    if mobile and StaffProfile.objects.exclude(pk=profile.pk).filter(mobile=mobile).exists():
                        raise ValidationError({"mobile": "شماره آرشیو برای پروفایل دیگری ثبت شده است؛ تصمیم هویتی دستی لازم است."})
                    for field, value in updates.items():
                        setattr(profile, field, value)
                        applied.append(field)
                metadata["review"] = {
                    "decision": decision,
                    "fields": applied,
                    "notes": notes,
                    "reviewed_by": staff_display_name(request.user),
                    "reviewed_at": timezone.now().isoformat(),
                }
                metadata["review_required"] = False
                profile.legacy_metadata = metadata
                profile.version += 1
                profile.save(update_fields=["legacy_metadata", "version", *updates.keys()])
                return Response(self.get_serializer(profile).data)
        return execute_idempotently(request, "crm.staff.review_legacy", perform)


class MeViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def list(self, request):
        user = request.user
        now = timezone.now()
        memberships = ScopeMembership.objects.filter(user=user, started_at__lte=now).filter(Q(ended_at__isnull=True) | Q(ended_at__gt=now)).filter(sales_range__is_active=True)
        permissions = sorted(permission_codes_for_user(user))
        return Response({
            "user": {"id": user.pk, "username": user.username, "full_name": staff_display_name(user), "role": user.role},
            "groups": list(user.groups.order_by("name").values("id", "name")),
            "permissions": permissions,
            "scopes": list(memberships.values("id", "sales_range_id", "sales_range__name", "membership_role", "started_at", "ended_at")),
            "capabilities": {code: code in permissions for code in PERMISSION_CODES},
        })


class DealTypeSerializer(serializers.ModelSerializer):
    inquiry_display_name = serializers.SerializerMethodField()

    def get_inquiry_display_name(self, obj):
        return obj.display_name

    versions = serializers.SerializerMethodField()
    published_version = serializers.SerializerMethodField()
    published_versions = serializers.SerializerMethodField()

    class Meta:
        model = DealType
        fields = ["id", "name", "display_name", "inquiry_display_name", "is_active", "sort_order", "versions", "published_version", "published_versions"]

    def get_published_versions(self, obj):
        from .serializers import DealTypeVersionSerializer
        return DealTypeVersionSerializer(
            [version for version in obj.versions.all() if version.status == DealTypeVersion.Status.PUBLISHED], many=True,
        ).data

    def get_versions(self, obj):
        from .serializers import DealTypeVersionSerializer
        rows = list(obj.versions.all())
        request = self.context.get("request")
        if request and "dealtype.manage" not in permission_codes_for_user(request.user):
            rows = [version for version in rows if version.status == DealTypeVersion.Status.PUBLISHED]
        return DealTypeVersionSerializer(rows, many=True).data

    def get_published_version(self, obj):
        """Latest released version of this deal type, or null when nothing is released yet.

        The registration wizard and the supply form must only offer a deal type once its terms
        are publishable, so the released version is resolved on the server (a newer draft never
        wins) instead of being guessed from the ``versions`` list by the client.
        """
        from .serializers import DealTypeVersionSerializer

        published = [
            version
            for version in obj.versions.all()
            if version.status == DealTypeVersion.Status.PUBLISHED
        ]
        if not published:
            return None
        latest = max(published, key=lambda version: version.version_number)
        return DealTypeVersionSerializer(latest).data


class DealTypeViewSet(CrmBase):
    serializer_class = DealTypeSerializer
    queryset = DealType.objects.all().prefetch_related("versions").order_by("sort_order", "pk")
    search_fields = ("name", "display_name")
    list_filter_fields = {"active": "is_active"}
    ordering_fields = ("id", "display_name", "sort_order")
    allow_create = True
    allow_update = True

    def list(self, request, *args, **kwargs):
        from apps.basics.definition_cache import cached_public
        # Shared cache contains definitions only; request authentication has
        # already run and search/paging are applied outside the cached payload.
        def compute():
            from apps.basics.deal_type_availability import selectable_deal_types
            queryset = selectable_deal_types(DealType.objects.all()).prefetch_related("versions").order_by("sort_order", "pk")
            rows = DealTypeSerializer(queryset, many=True).data
            for row in rows:
                for version in row["versions"]:
                    version.pop("created_by", None)
                for version in row["published_versions"]:
                    version.pop("created_by", None)
                if row["published_version"]:
                    row["published_version"].pop("created_by", None)
            return rows
        rows = cached_public("deal-types", compute)
        if "dealtype.manage" not in permission_codes_for_user(request.user):
            for row in rows:
                row["versions"] = row["published_versions"]
        search = str(request.query_params.get("search", "")).strip().casefold()[:120]
        if search:
            rows = [row for row in rows if any(search in str(row[key]).casefold() for key in ("name", "display_name"))]
        for parameter, field in (("active", "is_active"),):
            value = request.query_params.get(parameter)
            if value is not None:
                if field == "is_active":
                    if value not in ("true", "false", "1", "0"):
                        raise ValidationError({parameter: "وضعیت فعال معتبر نیست."})
                    value = value in ("true", "1")
                rows = [row for row in rows if row[field] == value]
        ordering = request.query_params.get("ordering", "")
        if ordering.lstrip("-") in self.ordering_fields:
            key = ordering.lstrip("-")
            rows.sort(key=lambda row: (row[key], row["id"]), reverse=ordering.startswith("-"))
        page = self.paginate_queryset(rows)
        return self.get_paginated_response(page) if page is not None else Response(rows)

    def get_queryset(self):
        from apps.basics.deal_type_availability import selectable_deal_types
        queryset = super().get_queryset()
        return selectable_deal_types(queryset) if self.action == "list" else queryset

    def perform_create(self, serializer):
        require_permission(self.request.user, "dealtype.manage")
        serializer.save()

    def perform_update(self, serializer):
        require_permission(self.request.user, "dealtype.manage")
        if serializer.instance.versions.filter(status=DealTypeVersion.Status.PUBLISHED).exists():
            if any(key in serializer.validated_data and serializer.validated_data[key] != getattr(serializer.instance, key) for key in ["name"]):
                raise serializers.ValidationError({"name": "کد و رفتار نوع منتشرشده قابل تغییر نیست."})
        serializer.save()
