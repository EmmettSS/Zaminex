import datetime

from django.contrib.auth.models import Group
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import GroupSettings, RolePermission, ScopeMembership, StaffProfile
from apps.basics.models import DealType, DealTypeVersion
from apps.accounts.permission_catalog import PERMISSION_CODES
from apps.accounts.permissions import permission_codes_for_user, require_permission
from apps.accounts.scoping import team_user_ids
from apps.accounts.serializers import ConsultantProfileSerializer

from .services.foundation import save_group, save_staff
from .views import CrmBase, execute_idempotently


APPLYABLE_FIELDS = ("full_name", "mobile", "branch", "hired_at", "notes")


class StaffSerializer(ConsultantProfileSerializer):
    def validate(self, attrs):
        if "role" in self.initial_data:
            raise serializers.ValidationError({"groups": "عنوان نقش قابل ویرایش نیست؛ گروه‌های کاربر را انتخاب کنید."})
        return super().validate(attrs)

    def create(self, validated_data):
        staff_code = validated_data.pop("staff_code", None)
        profile = super().create(validated_data)
        profile.staff_code = staff_code
        profile.save(update_fields=["staff_code"])
        return profile

    groups = serializers.SerializerMethodField()

    class Meta(ConsultantProfileSerializer.Meta):
        fields = [name for name in ConsultantProfileSerializer.Meta.fields if name != "role"] + ["staff_code", "version", "groups", "legacy_metadata"]
        read_only_fields = ["id", "version", "legacy_metadata"]

    def get_groups(self, obj):
        return [{"id": group.pk, "name": group.name} for group in sorted(obj.user.groups.all(), key=lambda group: group.name)]


class StaffViewSet(CrmBase):
    serializer_class = StaffSerializer
    queryset = StaffProfile.objects.select_related("user").prefetch_related("user__groups")
    search_fields = ("full_name", "mobile", "staff_code", "user__username")
    ordering_fields = ("id", "full_name", "hired_at", "staff_code")
    list_filter_fields = {"active": "is_active", "group": "user__groups__id"}
    allow_create = True
    allow_update = True

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        require_permission(request.user, "staff.manage")

    def get_queryset(self):
        queryset = super().get_queryset()
        ids = team_user_ids(self.request.user)
        return queryset if ids is None else queryset.filter(user_id__in=ids)

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "is_admin_request": True}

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
                    "reviewed_by": request.user.username,
                    "reviewed_at": timezone.now().isoformat(),
                }
                metadata["review_required"] = False
                profile.legacy_metadata = metadata
                profile.version += 1
                profile.save(update_fields=["legacy_metadata", "version", *updates.keys()])
                return Response(self.get_serializer(profile).data)
        return execute_idempotently(request, "crm.staff.review_legacy", perform)


class GroupSerializer(serializers.ModelSerializer):
    permission_codes = serializers.SerializerMethodField()
    version = serializers.SerializerMethodField()
    member_count = serializers.SerializerMethodField()

    class Meta:
        model = Group
        fields = ["id", "name", "permission_codes", "version", "member_count"]

    def get_permission_codes(self, obj):
        if obj.name == "GENERAL_MANAGER":
            return list(PERMISSION_CODES)
        return sorted({permission.codename for permission in obj.permissions.all()} & set(PERMISSION_CODES))

    def get_version(self, obj):
        settings = getattr(obj, "crm_settings", None)
        return settings.version if settings else 1

    def get_member_count(self, obj):
        return getattr(obj, "_member_count", None) if hasattr(obj, "_member_count") else obj.user_set.count()


class GroupViewSet(CrmBase):
    serializer_class = GroupSerializer
    queryset = Group.objects.select_related("crm_settings").prefetch_related("permissions").annotate(_member_count=Count("user", distinct=True)).order_by("name", "pk")
    search_fields = ("name",)
    allow_create = True
    allow_update = True

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        require_permission(request.user, "group.manage")

    def create(self, request, *args, **kwargs):
        return execute_idempotently(request, "crm.group.create", lambda: Response(self.get_serializer(save_group(request.user, request.data)).data, status=status.HTTP_201_CREATED))

    def update(self, request, *args, **kwargs):
        return execute_idempotently(request, "crm.group.update", lambda: Response(self.get_serializer(save_group(request.user, request.data, self.get_object())).data))


class PermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = RolePermission
        fields = ["id", "code", "name", "group", "group_order", "sort_order"]


class PermissionViewSet(CrmBase):
    serializer_class = PermissionSerializer
    queryset = RolePermission.objects.all()
    search_fields = ("code", "name", "group")
    list_filter_fields = {"group": "group"}

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        require_permission(request.user, "group.manage")


class MeViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def list(self, request):
        user = request.user
        now = timezone.now()
        memberships = ScopeMembership.objects.filter(user=user, started_at__lte=now).filter(Q(ended_at__isnull=True) | Q(ended_at__gt=now)).filter(sales_range__is_active=True)
        permissions = sorted(permission_codes_for_user(user))
        return Response({
            "user": {"id": user.pk, "username": user.username, "full_name": user.get_full_name() or user.username, "role": user.role},
            "groups": list(user.groups.order_by("name").values("id", "name")),
            "permissions": permissions,
            "scopes": list(memberships.values("id", "sales_range_id", "sales_range__name", "membership_role", "started_at", "ended_at")),
            "capabilities": {code: code in permissions for code in PERMISSION_CODES},
        })


class DealTypeSerializer(serializers.ModelSerializer):
    versions = serializers.SerializerMethodField()

    class Meta:
        model = DealType
        fields = ["id", "name", "display_name", "family", "is_active", "sort_order", "versions"]

    def get_versions(self, obj):
        from .serializers import DealTypeVersionSerializer
        return DealTypeVersionSerializer(obj.versions.all(), many=True).data


class DealTypeViewSet(CrmBase):
    serializer_class = DealTypeSerializer
    queryset = DealType.objects.all().prefetch_related("versions").order_by("sort_order", "pk")
    search_fields = ("name", "display_name", "family")
    list_filter_fields = {"behavior": "family", "active": "is_active"}
    ordering_fields = ("id", "display_name", "sort_order")
    allow_create = True
    allow_update = True

    def perform_create(self, serializer):
        require_permission(self.request.user, "dealtype.manage")
        serializer.save()

    def perform_update(self, serializer):
        require_permission(self.request.user, "dealtype.manage")
        if serializer.instance.versions.filter(status=DealTypeVersion.Status.PUBLISHED).exists():
            if any(key in serializer.validated_data and serializer.validated_data[key] != getattr(serializer.instance, key) for key in ["name", "family"]):
                raise serializers.ValidationError({"name": "کد و رفتار نوع منتشرشده قابل تغییر نیست."})
        serializer.save()
