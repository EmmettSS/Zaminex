from apps.crm.staff_names import staff_display_name
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Exists, Q, Sum, OuterRef, Subquery, Prefetch, Value
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import MethodNotAllowed, PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import SalesRange, ScopeMembership, ScopeTransferHistory, User, UserRole
from apps.accounts.permissions import has_permission, require_permission, user_is_general_manager, restricted_permission_codes, user_is_internal_manager
from apps.accounts.scoping import team_user_ids
from apps.basics.models import DealType, DealTypeVersion, District, PropertyType, PropertyUsage
from apps.listings.models import PropertyFile, PropertyFilePriceHistory
from apps.properties.models import Property
from apps.tasks.models import Task
from apps.tasks.deadlines import with_deadline, exact_deadline

from . import models, serializers, services
from .services import inquiry_workflow
from .services.stages import pipeline_stage
from .services.access import (
    active_scope_listings_queryset,
    scoped_commission_queryset,
    scoped_contract_queryset,
    scoped_deal_queryset,
    scoped_listing_queryset,
    scoped_payment_queryset,
    scoped_property_file_queryset,
    scoped_property_queryset,
)
from .files import validate_contract_attachment
from .services.unranged_appraisal import cleanup_submission_media


def convert_errors(func):
    def wrapped(*args, **kwargs):
        try:
            return func(*args, **kwargs)
        except DjangoValidationError as exc:
            raise ValidationError(getattr(exc, "message_dict", {"detail": exc.messages}))
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc))

    wrapped.__name__ = func.__name__
    return wrapped


def _finite_decimal(value, field_name):
    try:
        result = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError({field_name: "مقدار عددی معتبر نیست."})
    if not result.is_finite() or result.copy_abs() >= Decimal("1e18"):
        raise ValidationError({field_name: "مقدار باید محدود و در بازهٔ مجاز باشد."})
    return result


def _parse_datetime(value, field_name):
    if value in (None, ""):
        return None
    if isinstance(value, str):
        from django.utils.dateparse import parse_datetime

        parsed = parse_datetime(value)
    elif hasattr(value, "tzinfo"):
        parsed = value
    else:
        parsed = None
    if parsed is None:
        raise ValidationError({field_name: "تاریخ و ساعت معتبر نیست."})
    if timezone.is_naive(parsed):
        parsed = timezone.make_aware(parsed, timezone.get_current_timezone())
    return parsed


def _integer(value, field_name, default=None, minimum=None, maximum=None):
    if value in (None, ""):
        return default
    if isinstance(value, bool):
        raise ValidationError({field_name: "عدد معتبر نیست."})
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        raise ValidationError({field_name: "عدد معتبر نیست."})
    if isinstance(value, (float, Decimal)) and value != parsed:
        raise ValidationError({field_name: "عدد باید صحیح باشد."})
    if minimum is not None and parsed < minimum:
        raise ValidationError({field_name: f"مقدار باید حداقل {minimum} باشد."})
    if maximum is not None and parsed > maximum:
        raise ValidationError({field_name: f"مقدار باید حداکثر {maximum} باشد."})
    return parsed


def _text(value, field_name, default="", max_length=None):
    if value is None:
        value = default
    if not isinstance(value, str):
        raise ValidationError({field_name: "متن معتبر نیست."})
    if max_length is not None and len(value) > max_length:
        raise ValidationError({field_name: f"حداکثر {max_length} نویسه مجاز است."})
    return value


def _foreign_key_id(value, field_name, queryset):
    if value in (None, ""):
        return None
    pk = _integer(value, field_name, minimum=1)
    if not queryset.filter(pk=pk).exists():
        raise ValidationError({field_name: "شناسهٔ انتخاب‌شده یافت نشد."})
    return pk


def _idempotency_payload(data):
    def normalize(value):
        if hasattr(value, "chunks") and hasattr(value, "size"):
            import hashlib

            digest = hashlib.sha256()
            try:
                position = value.tell()
            except (AttributeError, OSError):
                position = 0
            try:
                value.seek(0)
                for chunk in value.chunks():
                    digest.update(chunk)
            finally:
                value.seek(position)
            return {
                "filename": str(getattr(value, "name", "")),
                "size": value.size,
                "sha256": digest.hexdigest(),
            }
        if isinstance(value, (list, tuple)):
            return [normalize(item) for item in value]
        return value

    if hasattr(data, "lists"):
        items = data.lists()
    else:
        items = ((key, [value]) for key, value in data.items())
    return {key: normalize(values[0] if len(values) == 1 else values) for key, values in sorted(items)}


def execute_idempotently(request, action_key, callback):
    if not hasattr(request.data, "get"):
        raise ValidationError({"detail": "دادهٔ درخواست باید یک شیء معتبر باشد."})
    key = str(
        request.headers.get("Idempotency-Key")
        or request.data.get("idempotency_key", "")
        or ""
    ).strip()
    if not key:
        return callback()
    if len(key) > 120:
        raise ValidationError({"idempotency_key": "کلید تکرار امن حداکثر ۱۲۰ نویسه است."})

    payload = {
        "method": request.method.upper(),
        "path": request.path,
        "data": _idempotency_payload(request.data),
    }
    request_hash = services.request_hash(payload)
    with transaction.atomic():
        models.CommandReceipt.objects.filter(
            actor=request.user,
            action=action_key,
            created_at__lt=timezone.now() - timedelta(hours=24),
        ).delete()
        receipt, created = models.CommandReceipt.objects.select_for_update().get_or_create(
            actor=request.user,
            action=action_key,
            idempotency_key=key,
            defaults={"request_hash": request_hash, "result": {"_pending": True}},
        )
        if not created:
            if receipt.request_hash != request_hash:
                raise ValidationError({"idempotency_key": "این کلید قبلاً با درخواست دیگری استفاده شده است."})
            if receipt.result.get("_pending"):
                raise ValidationError({"idempotency_key": "این فرمان هنوز در حال اجرا است؛ کمی بعد دوباره تلاش کنید."})
            return Response(
                receipt.result.get("data"),
                status=receipt.result.get("status", status.HTTP_200_OK),
            )

        response = callback()
        if response.status_code >= 400:
            receipt.delete()
            return response
        services.save_receipt(
            request.user,
            action_key,
            key,
            payload,
            {"status": response.status_code, "data": response.data},
        )
        return response


def idempotent_action(action_key):
    def decorate(func):
        def wrapped(self, request, *args, **kwargs):
            return execute_idempotently(
                request,
                action_key,
                lambda: func(self, request, *args, **kwargs),
            )

        wrapped.__name__ = func.__name__
        return wrapped

    return decorate


class CrmListPagination(PageNumberPagination):
    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 100


class CrmBase(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    pagination_class = CrmListPagination
    search_fields = ()
    list_filter_fields = {}
    allow_create = False
    allow_update = False
    allow_destroy = False
    ordering_fields = ("id",)

    boundary_permission = None
    read_permissions = ()
    public_read_actions = ()
    write_permissions = {}
    default_write_permissions = ()

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method in {"GET", "HEAD"} and self.read_permissions and self.action not in self.public_read_actions:
            if not any(has_permission(request.user, code) for code in self.read_permissions):
                raise PermissionDenied("شما مجوز مشاهده این بخش را ندارید.")
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            codes = self.write_permissions.get(self.action, self.default_write_permissions)
            if codes and not any(has_permission(request.user, code) for code in codes):
                raise PermissionDenied("شما مجوز انجام این عملیات را ندارید.")
        if self.boundary_permission in restricted_permission_codes(request.user):
            raise PermissionDenied("این بخش برای نقش شما مجاز نیست.")

    def apply_list_query(self, queryset):
        params = self.request.query_params
        search = str(params.get("search", "")).strip()[:120]
        if search and self.search_fields:
            search_query = Q()
            for field in self.search_fields:
                search_query |= Q(**{f"{field}__icontains": search})
            queryset = queryset.filter(search_query).distinct()
        for parameter, field in self.list_filter_fields.items():
            value = str(params.get(parameter, "")).strip()
            if value and len(value) <= 80:
                if field == "is_active":
                    if value not in {"true", "false", "1", "0"}:
                        raise ValidationError({parameter: "وضعیت فعال معتبر نیست."})
                    value = value in {"true", "1"}
                elif field.endswith("_id") or field.endswith("__id"):
                    value = _integer(value, parameter, minimum=1)
                queryset = queryset.filter(**{field: value})
        ordering = params.get("ordering", "")
        if ordering and ordering.lstrip("-") in self.ordering_fields:
            queryset = queryset.order_by(ordering, "pk")
        return queryset

    def filter_queryset(self, queryset):
        queryset = super().filter_queryset(queryset)
        if getattr(self, "action", None) == "list":
            queryset = self.apply_list_query(queryset)
        return queryset

    def create(self, request, *args, **kwargs):
        if not self.allow_create:
            raise MethodNotAllowed(request.method)
        action_key = f"crm.{getattr(self, 'basename', self.__class__.__name__.lower())}.create"
        return execute_idempotently(
            request,
            action_key,
            lambda: super(CrmBase, self).create(request, *args, **kwargs),
        )

    def update(self, request, *args, **kwargs):
        if not self.allow_update:
            raise MethodNotAllowed(request.method)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        if not self.allow_update:
            raise MethodNotAllowed(request.method)
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        if not self.allow_destroy:
            raise MethodNotAllowed(request.method)
        return super().destroy(request, *args, **kwargs)

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["request"] = self.request
        return ctx


def add_deal_participant(deal, payload, user):
    if not isinstance(payload, dict):
        raise ValidationError({"participants": "ساختار طرف مذاکره معتبر نیست."})
    contact = get_object_or_404(models.Contact, pk=payload.get("contact"))
    allowed_contact_ids = {deal.inquiry.contact_id}
    allowed_contact_ids.update(
        models.PropertyContact.objects.filter(property_id=deal.property_file.property_id)
        .values_list("contact_id", flat=True)
    )
    if not user_is_general_manager(user) and contact.pk not in allowed_contact_ids:
        raise PermissionDenied("طرف مذاکره باید با پرونده متقاضی یا اشخاص مرتبط با ملک مرتبط باشد.")
    role = payload.get("participant_role")
    from apps.basics.deal_roles import version_role_policy
    if role not in version_role_policy(deal.deal_type_version)["party_roles"]:
        raise ValidationError({"participant_role": "نقش طرف مذاکره معتبر نیست."})
    is_primary = payload.get("is_primary", False)
    if not isinstance(is_primary, bool):
        raise ValidationError({"is_primary": "مقدار طرف اصلی باید درست یا نادرست باشد."})
    if is_primary and models.DealParticipant.objects.filter(
        deal=deal, participant_role=role, is_primary=True
    ).exclude(contact=contact).exists():
        raise ValidationError({"is_primary": "برای این نقش، طرف اصلی دیگری ثبت شده است."})
    participant, _ = models.DealParticipant.objects.get_or_create(
        deal=deal,
        contact=contact,
        participant_role=role,
        defaults={"is_primary": is_primary},
    )
    if is_primary and not participant.is_primary:
        participant.is_primary = True
        participant.save(update_fields=["is_primary"])
    from apps.basics.deal_behaviors import policy_for_version, validate_party_counts
    validate_party_counts(policy_for_version(deal.deal_type_version), [{'role': p.participant_role, 'contact': p.contact_id} for p in deal.participants.all()], 'negotiation')
    return participant


def _national_code_variants(value):
    to_ascii = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
    normalized = str(value or "").strip().translate(to_ascii)
    if not normalized:
        return set()
    return {
        normalized,
        normalized.translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")),
        normalized.translate(str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")),
    }


class ContactViewSet(CrmBase):
    default_write_permissions = ("contact.manage",)
    read_permissions = ("contact.view",)
    def get_serializer_context(self):
        return {**super().get_serializer_context(), "visible_contact_ids": self.get_queryset().values_list("pk", flat=True)}

    allow_create = True
    allow_update = True
    search_fields = ("full_name", "national_code", "email", "phones__phone")
    serializer_class = serializers.ContactSerializer
    queryset = models.Contact.objects.all().prefetch_related("phones")

    def get_queryset(self):
        from .services.access import scoped_contact_queryset
        return scoped_contact_queryset(self.request.user, super().get_queryset())

    @action(detail=False, methods=["get"])
    def phone_matches(self, request):
        from .phones import normalize_phone
        from .workflow_policy import cached_settings
        require_permission(request.user, "contact.view")
        number = normalize_phone(request.query_params.get("phone", ""))
        # An exact phone supplied by an authorized employee may reveal matching identity,
        # without opening the directory, internal notes or related cases.
        matches = models.Contact.objects.prefetch_related("phones").filter(phones__normalized_phone=number).distinct() if number else models.Contact.objects.none()
        return Response(self.get_serializer(matches, many=True).data, headers={
            "X-Contact-Mobile-Unique": str(cached_settings().prevent_duplicate_contact_mobile).lower(),
        })

    @action(detail=False, methods=["get"])
    def national_code_matches(self, request):
        require_permission(request.user, "contact.view")
        variants = _national_code_variants(request.query_params.get("national_code", ""))
        if not variants:
            return Response([])
        matches = models.Contact.objects.prefetch_related("phones").filter(national_code__in=variants)
        return Response(self.get_serializer(matches, many=True).data)

    def perform_create(self, serializer):
        require_permission(self.request.user, "contact.manage")
        serializer.save(created_by=self.request.user)

    @transaction.atomic
    def perform_update(self, serializer):
        from .services.foundation import require_version

        require_permission(self.request.user, "contact.manage")
        locked = models.Contact.objects.select_for_update().get(pk=serializer.instance.pk)
        require_version(locked, self.request.data)
        serializer.instance = locked
        serializer.save(version=locked.version + 1)

    @idempotent_action("crm.contact.update")
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)

    @action(detail=True, methods=["get"])
    def related(self, request, pk=None):
        from .services.contact_relationships import contact_relationships
        require_permission(request.user, "contact.view")
        # Matching a shared identity permits only these explicitly limited summaries.
        # Directory, contact updates and each detail endpoint retain their own scope.
        contact = get_object_or_404(models.Contact, pk=pk)
        return Response(contact_relationships(request.user, contact))

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contact.review_legacy")
    def review_legacy(self, request, pk=None):
        require_permission(request.user, "contact.manage")
        contact = self.get_object()
        if not self.get_serializer(contact).can_access_internal(contact):
            raise ValidationError({"notes": "شما به بازبینی داخلی این شخص دسترسی ندارید."})
        if not contact.is_legacy_placeholder:
            raise ValidationError({"legacy_review_status": "این شخص به‌عنوان جایگزین داده قدیمی نشان‌گذاری نشده است."})
        review_status = request.data.get("legacy_review_status", models.LegacyReviewStatus.REVIEWED)
        if review_status not in (models.LegacyReviewStatus.NEEDS_REVIEW, models.LegacyReviewStatus.REVIEWED):
            raise ValidationError({"legacy_review_status": "وضعیت بازبینی معتبر نیست."})
        notes = _text(request.data.get("notes", contact.legacy_review_notes), "notes", max_length=5000)
        contact.legacy_review_status = review_status
        contact.legacy_review_notes = notes
        contact.legacy_reviewed_by = request.user if review_status == models.LegacyReviewStatus.REVIEWED else None
        contact.legacy_reviewed_at = timezone.now() if review_status == models.LegacyReviewStatus.REVIEWED else None
        contact.save(update_fields=["legacy_review_status", "legacy_review_notes", "legacy_reviewed_by", "legacy_reviewed_at", "updated_at"])
        return Response(self.get_serializer(contact).data)


class ManagementScopeViewSet(CrmBase):
    read_permissions = ("scope.view",)
    public_read_actions = ("assignable_staff", "all_assignable_staff", "form_options", "registration_options")
    ordering_fields = ("id", "name", "created_at")
    search_fields = ("name",)
    list_filter_fields = {"active": "is_active"}
    serializer_class = serializers.ManagementScopeSerializer
    queryset = SalesRange.objects.all()

    def get_queryset(self):
        ids = services.user_sales_range_ids(self.request.user)
        if ids is None:
            return super().get_queryset()
        return super().get_queryset().filter(pk__in=ids)


    @action(detail=False, methods=["get"], url_path="form-options")
    def form_options(self, request):
        if not any(has_permission(request.user, code) for code in ("case.view", "case.create", "inquiry.view", "inquiry.manage", "case.assign", "pipeline.view")):
            raise PermissionDenied("مجوز استفاده از فرم یا فهرست مربوط لازم است.")
        return Response(list(self.get_queryset().filter(is_active=True).values("id", "name", "is_active")))

    @action(detail=False, methods=["get"], url_path="registration-options")
    def registration_options(self, request):
        if not any(has_permission(request.user, code) for code in ("case.create", "case.appraise", "property.create", "property.edit", "inquiry.manage", "listing.create", "listing.edit")):
            raise PermissionDenied("مجوز ثبت یا ویرایش مربوط لازم است.")
        from .services.registration_policy import registration_options
        return Response(registration_options(request.user))

    @action(detail=False, methods=["get"], url_path="assignable-staff")
    def all_assignable_staff(self, request):
        require_permission(request.user, "case.assign")
        users = services.assignable_property_staff_users(None, actor=request.user)
        return Response(serializers.AssignableStaffSerializer(users, many=True).data)

    @action(detail=True, methods=["get"], url_path="assignable-staff")
    def assignable_staff(self, request, pk=None):
        scope = self.get_object()
        require_permission(request.user, "case.assign")
        if not services.can_manage_sales_range(request.user, scope.pk):
            raise ValidationError({"sales_range": "فقط مدیر همین رنج یا مدیرکل می‌تواند کارشناس انتخاب کند."})
        users = services.assignable_property_staff_users(scope.pk, actor=request.user)
        return Response(serializers.AssignableStaffSerializer(users, many=True).data)


class ScopeMembershipViewSet(CrmBase):
    read_permissions = ("scope.view",)
    public_read_actions = ("form_options",)
    search_fields = ("sales_range__name", "user__username", "user__first_name", "user__last_name")
    list_filter_fields = {"sales_range": "sales_range_id", "role": "membership_role"}
    serializer_class = serializers.ScopeMembershipSerializer
    queryset = ScopeMembership.objects.all().select_related("user", "sales_range")

    def get_queryset(self):
        ids = services.user_sales_range_ids(self.request.user)
        qs = super().get_queryset()
        if ids is None:
            return qs
        return qs.filter(sales_range_id__in=ids)

    @action(detail=False, methods=["get"], url_path="form-options")
    def form_options(self, request):
        require_permission(request.user, "inquiry.view")
        require_permission(request.user, "scope.view")
        from apps.accounts.scope_memberships import active_memberships
        return Response([{"id": item.pk, "user": item.user_id,
                          "full_name": staff_display_name(item.user)}
                         for item in self.get_queryset().filter(pk__in=active_memberships().values("pk"))])


class DealTypeVersionViewSet(CrmBase):
    allow_create = True
    allow_update = True
    search_fields = ("deal_type__name", "deal_type__display_name", "status")
    list_filter_fields = {"status": "status", "deal_type": "deal_type_id"}
    serializer_class = serializers.DealTypeVersionSerializer
    queryset = DealTypeVersion.objects.all().select_related("deal_type")

    @action(detail=False, methods=["get"])
    def usage(self, request):
        require_permission(request.user, "dealtype.manage")
        from apps.basics.version_usage import usage_for_version
        response = Response([usage_for_version(version) for version in self.get_queryset()])
        response['Cache-Control'] = 'no-store'
        return response

    @action(detail=True, methods=["post"])
    @convert_errors
    def save_form(self, request, pk=None):
        require_permission(request.user, "dealtype.manage")
        from .services.deal_version_form import save_form
        source = self.get_object()
        version, created = save_form(source.pk, request.data, request.user)
        return Response(self.get_serializer(version).data, status=201 if created else 200)

    def list(self, request, *args, **kwargs):
        from apps.basics.definition_cache import get_public_catalog
        from apps.accounts.permissions import has_permission
        rows = get_public_catalog()
        if not has_permission(request.user, "dealtype.manage"):
            rows = [row for row in rows if row["status"] == DealTypeVersion.Status.PUBLISHED]
        search = str(request.query_params.get("search", "")).strip().casefold()[:120]
        if search:
            rows = [row for row in rows if any(search in str(row[key]).casefold() for key in ("deal_type_name", "status"))]
        for parameter in ("status", "deal_type"):
            value = request.query_params.get(parameter)
            if value:
                rows = [row for row in rows if str(row[parameter]) == value]
        page = self.paginate_queryset(rows)
        return self.get_paginated_response(page) if page is not None else Response(rows)

    def get_queryset(self):
        from apps.basics.deal_type_availability import retired_deal_type_query
        queryset = super().get_queryset()
        if self.action == "list":
            queryset = queryset.exclude(retired_deal_type_query("deal_type__"))
        from apps.accounts.permissions import has_permission
        if not has_permission(self.request.user, "dealtype.manage"):
            queryset = queryset.filter(status=DealTypeVersion.Status.PUBLISHED)
        return queryset

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        from django.utils.dateparse import parse_datetime
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        instance = DealTypeVersion.objects.select_for_update().get(pk=self.get_object().pk)
        expected = request.data.get('expected_updated_at')
        if not isinstance(expected, str) or parse_datetime(expected) != instance.updated_at:
            return Response({'expected_updated_at': 'پیش‌نویس تغییر کرده است؛ تازه‌سازی و دوباره بررسی کنید.'}, status=409)
        serializer = self.get_serializer(instance, data=request.data, partial=kwargs.get('partial', False))
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(serializer.data)

    @action(detail=False, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.deal_types.create")
    def create_deal_type(self, request):
        require_permission(request.user, "dealtype.manage")
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        name = str(request.data.get("name") or "").strip()
        display = str(request.data.get("display_name") or "").strip()
        if not display or len(display) > 255:
            raise ValidationError({"display_name": "عنوان فارسی تا ۲۵۵ نویسه الزامی است."})
        if not name:
            from uuid import uuid4
            name = "deal_" + uuid4().hex
        if DealType.objects.filter(name=name).exists():
            raise ValidationError({"name": "این نام سیستمی قبلاً ثبت شده است."})
        financial_fields = request.data.get("financial_fields", [])
        required_roles = request.data.get("required_roles", [])
        rules = request.data.get("rules", {})
        if not isinstance(financial_fields, list) or not isinstance(required_roles, list) or not isinstance(rules, dict):
            raise ValidationError({"rules": "ساختار قواعد و فهرست فیلدها معتبر نیست."})
        deal_type = DealType.objects.create(name=name, display_name=display)
        version = DealTypeVersion.objects.create(
            deal_type=deal_type,
            version_number=1,
            behavior_revision_id=request.data.get("behavior_revision"),
            financial_fields=financial_fields,
            required_roles=required_roles,
            rules=rules,
            terms_schema={"fields": [], "central_fields": True},
            created_by=request.user,
        )
        return Response(serializers.DealTypeVersionSerializer(version).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.deal_type_version.copy")
    def copy(self, request, pk=None):
        from copy import deepcopy
        require_permission(request.user, "dealtype.manage")
        source = self.get_object()
        from apps.basics.deal_type_availability import require_current_deal_type
        require_current_deal_type(source.deal_type)
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        DealType.objects.select_for_update().get(pk=source.deal_type_id)
        version = DealTypeVersion.objects.create(
            deal_type=source.deal_type, behavior_revision=source.behavior_revision, behavior_snapshot=deepcopy(source.behavior_snapshot),
            terms_schema=deepcopy(source.terms_schema), required_roles=list(source.required_roles),
            rules=deepcopy(source.rules), created_by=request.user,
        )
        return Response(serializers.DealTypeVersionSerializer(version).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.deal_type_version.publish")
    def publish(self, request, pk=None):
        require_permission(request.user, "dealtype.manage")
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        version = DealTypeVersion.objects.select_for_update().get(pk=self.get_object().pk)
        from django.utils.dateparse import parse_datetime
        expected = request.data.get('expected_updated_at')
        if not isinstance(expected, str) or parse_datetime(expected) != version.updated_at:
            return Response({'expected_updated_at': 'پیش‌نویس تغییر کرده است؛ نسخه تازه را بررسی کنید.'}, status=409)
        if version.status == DealTypeVersion.Status.PUBLISHED:
            return Response(serializers.DealTypeVersionSerializer(version).data)
        if version.status != DealTypeVersion.Status.DRAFT:
            raise ValidationError({"status": "نسخه بایگانی‌شده قابل انتشار نیست."})
        version.status = DealTypeVersion.Status.PUBLISHED
        version.published_at = timezone.now()
        version.save(update_fields=["status", "published_at", "updated_at"])
        return Response(serializers.DealTypeVersionSerializer(version).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.deal_type_version.archive")
    def archive(self, request, pk=None):
        require_permission(request.user, "dealtype.manage")
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        version = DealTypeVersion.objects.select_for_update().get(pk=self.get_object().pk)
        if version.status == DealTypeVersion.Status.ARCHIVED:
            return Response(serializers.DealTypeVersionSerializer(version).data)
        if version.status != DealTypeVersion.Status.DRAFT:
            raise ValidationError({"status": "نسخه منتشرشده قابل بایگانی نیست؛ نسخه تازه ایجاد کنید."})
        version.status = DealTypeVersion.Status.ARCHIVED
        version.save(update_fields=["status", "updated_at"])
        return Response(serializers.DealTypeVersionSerializer(version).data)

    @convert_errors
    def perform_create(self, serializer):
        require_permission(self.request.user, "dealtype.manage")
        serializer.save(
            created_by=self.request.user,
            status=DealTypeVersion.Status.DRAFT,
            published_at=None,
        )

    @convert_errors
    def perform_update(self, serializer):
        require_permission(self.request.user, "dealtype.manage")
        if serializer.instance.status != DealTypeVersion.Status.DRAFT:
            raise ValidationError({"status": "فقط نسخه پیش‌نویس قابل ویرایش است."})
        serializer.save()


class CaseMixin:
    write_permissions = {
        "accept_lead": ("case.accept_lead",),
        "assign": ("case.assign",), "assign_case_alias": ("case.assign",),
        "change_assignee": ("case.assign_appraiser", "case.assign"),
        "change_owner": ("case.assign_owner", "case.assign"),
        "change_appraiser": ("case.assign_appraiser", "case.assign"),
        "reopen_appraisal": ("case.reopen",), "reopen_for_correction": ("case.reopen",),
        "review": ("property.review_decide",), "review_property_alias": ("property.review_decide",),
        "create": ("case.create",), "review_legacy": ("case.assign",),
        "save_workspace": ("case.appraise",), "submit_review": ("case.appraise",),
        "submit_property_for_review_alias": ("case.appraise",), "finalize_appraisal": ("case.appraise",),
        "decide_withdrawal": ("case.assign",), "change_deadline": ("case.assign",),
        "decide_extension": ("case.assign",), "transfer_scope": ("case.assign",),
        "mark_duplicate": ("case.assign",), "change_status": ("case.assign",),
        "change_case_status_alias": ("case.assign",),
    }
    @action(detail=True, methods=["post"], url_path="personal-name")
    def personal_name(self, request, pk=None):
        obj = self.get_object()
        self.check_view(obj)
        name = request.data.get("name", "")
        if not isinstance(name, str) or len(name.strip()) > 100:
            raise ValidationError({"name": "نام نمایشی باید متن و حداکثر ۱۰۰ نویسه باشد."})
        field = "inquiry" if isinstance(obj, models.Inquiry) else "property_case"
        lookup = {"user": request.user, field: obj}
        if name.strip():
            models.PersonalCaseName.objects.update_or_create(**lookup, defaults={"name": name.strip()})
        else:
            models.PersonalCaseName.objects.filter(**lookup).delete()
        return Response({"personal_name": name.strip()})

    def scoped_queryset(self, qs, permission_code="case.view"):
        user = self.request.user
        field = "inquiry_id" if qs.model is models.Inquiry else "property_case_id"
        qs = qs.annotate(personal_name=Subquery(models.PersonalCaseName.objects.filter(user=user, **{field: OuterRef("pk")}).values("name")[:1]))
        from .services.access import scoped_case_queryset
        return scoped_case_queryset(
            user, qs, permission_code,
            include_range_operations=getattr(self.request, "method", "GET") not in {"GET", "HEAD", "OPTIONS"},
        )

    def check_view(self, obj):
        if not services.can_view_case(self.request.user, obj):
            raise PermissionDenied("شما به این پرونده دسترسی ندارید.")

    @action(detail=True, methods=["get"], url_path="assignable-staff")
    def assignable_staff(self, request, pk=None):
        """Staff the server would accept as the responsible consultant of this case.

        A viewer who may open the case but may not assign it gets an empty list instead of a 403:
        the page loads its detail and its candidates together, and ``assign`` is still refused by
        the workflow itself, so an error here would only break the screen for a read-only viewer.
        """
        obj = self.get_object()
        self.check_view(obj)
        if not (
            user_is_general_manager(request.user)
            or services.can_manage_sales_range(request.user, obj.sales_range_id)
            or (isinstance(obj, models.PropertyRegistrationRequest) and (services.supply_workflow.can_manage_case(obj, request.user, "case.assign_owner") or services.supply_workflow.can_manage_case(obj, request.user, "case.assign_appraiser") or services.supply_workflow.can_manage_case(obj, request.user, "case.reopen")))
        ):
            return Response([])
        if isinstance(obj, models.PropertyRegistrationRequest) and not any(
            services.supply_workflow.can_manage_case(obj, request.user, permission)
            for permission in ("case.assign_owner", "case.assign_appraiser", "case.reopen")
        ):
            return Response([])
        users = (
            services.assignable_property_staff_users(obj.sales_range_id, actor=request.user)
            if isinstance(obj, (models.PropertyRegistrationRequest, models.Inquiry))
            else services.assignable_staff_users(obj.sales_range_id)
        )
        return Response(serializers.AssignableStaffSerializer(users, many=True).data)

    def _locked_subject(self):
        model = models.PropertyRegistrationRequest if self.basename == "property-cases" else models.Inquiry
        return model.objects.select_for_update().get(pk=self.get_object().pk)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.accept_lead")
    def accept_lead(self, request, pk=None):
        obj = self._locked_subject()
        self.check_view(obj)
        if isinstance(obj, models.Inquiry) and (not request.data.get("assigned_to") or not request.data.get("due_at")):
            raise ValidationError({"assigned_to": "پذیرش درخواست باید همراه تعیین کارشناس و مهلت پیگیری باشد."})
        if isinstance(obj, models.PropertyRegistrationRequest):
            from .services.supply_workflow import case_responsible_id
            responsible_id = case_responsible_id(request.data)
        else:
            responsible_id = request.data.get("assigned_to")
        services.accept_lead(obj, request.user, request.data)
        if isinstance(obj, (models.PropertyRegistrationRequest, models.Inquiry)) and responsible_id:
            require_permission(request.user, "case.assign")
            assignee_id = _integer(responsible_id, "assigned_to", minimum=1)
            assignee = services.assignable_property_staff_users(obj.sales_range_id, actor=request.user).filter(pk=assignee_id).first()
            if assignee is None:
                raise ValidationError({"assigned_to": "مسئول پرونده انتخاب‌شده فعال نیست یا برای این ارجاع مجاز نیست." if isinstance(obj, models.PropertyRegistrationRequest) else "کارشناس انتخاب‌شده فعال نیست یا برای این ارجاع مجاز نیست."})
            services.assign_case(obj, request.user, assignee, request.data.get("due_at"), payload={"version": obj.version}, require_explicit_due=True)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.assign")
    def assign(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        obj = self._locked_subject()
        self.check_view(obj)
        from .services.supply_workflow import case_responsible_id
        responsible_id = case_responsible_id(request.data) if isinstance(obj, models.PropertyRegistrationRequest) else request.data.get("assigned_to")
        assignee = get_object_or_404(User, pk=responsible_id)
        due_at = _parse_datetime(request.data.get("due_at"), "due_at")
        if due_at is None:
            raise ValidationError({"due_at": "انتخاب موعد انجام برای ارجاع الزامی است."})
        services.assign_case(
            obj,
            request.user,
            assignee,
            due_at,
            request.data.get("reason", ""),
            payload=request.data,
            require_explicit_due=True,
        )
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"], url_path="assign_case")
    def assign_case_alias(self, request, pk=None):
        return self.assign(request, pk=pk)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.accept_assignment")
    def accept_assignment(self, request, pk=None):
        obj = self._locked_subject()
        services.accept_assignment(obj, request.user, request.data)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.reject_assignment")
    def reject_assignment(self, request, pk=None):
        obj = self._locked_subject()
        services.reject_assignment(obj, request.user, request.data.get("reason", ""), payload=request.data)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.change_assignee")
    def change_assignee(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        obj = self._locked_subject()
        self.check_view(obj)
        assignee = get_object_or_404(User, pk=request.data.get("assigned_to"))
        due_at = _parse_datetime(request.data.get("due_at"), "due_at")
        services.change_assignee(
            obj,
            request.user,
            assignee,
            due_at,
            request.data.get("reason", ""),
            payload=request.data,
        )
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.withdrawal")
    def request_withdrawal(self, request, pk=None):
        obj = self._locked_subject()
        self.check_view(obj)
        req = services.request_withdrawal(obj, request.user, request.data.get("reason", ""), payload=request.data)
        return Response(serializers.WithdrawalSerializer(req).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.decide_withdrawal")
    def decide_withdrawal(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        obj = self._locked_subject()
        self.check_view(obj)
        req_id = request.data.get("request_id")
        qs = obj.withdrawal_requests.select_for_update()
        req = get_object_or_404(qs, pk=req_id) if req_id else qs.filter(status=models.ConsultantWithdrawalRequest.Status.PENDING).order_by("-requested_at").first()
        if req is None:
            raise ValidationError({"request_id": "درخواست انصراف در انتظار تصمیم یافت نشد."})
        approve_val = bool(request.data.get("approve"))
        decided = services.decide_withdrawal(req, request.user, approve_val, request.data.get("reason", ""))
        return Response(serializers.WithdrawalSerializer(decided).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.extension")
    def request_extension(self, request, pk=None):
        obj = self._locked_subject()
        self.check_view(obj)
        due = _parse_datetime(request.data.get("requested_due_at"), "requested_due_at")
        req = services.request_extension(
            obj, request.user, due, request.data.get("reason", ""), payload=request.data
        )
        return Response(serializers.RescheduleSerializer(req).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.change_deadline")
    def change_deadline(self, request, pk=None):
        obj = self._locked_subject()
        self.check_view(obj)
        services.request_extension(obj, request.user, request.data.get("due_at"),
                                   request.data.get("reason", ""), payload=request.data)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.decide_extension")
    def decide_extension(self, request, pk=None):
        obj = self._locked_subject()
        self.check_view(obj)
        req_id = request.data.get("request_id")
        qs = obj.reschedule_requests.select_for_update()
        req = get_object_or_404(qs, pk=req_id) if req_id else qs.filter(status=models.AssignmentRescheduleRequest.Status.PENDING).order_by("-requested_at").first()
        if req is None:
            raise ValidationError({"request_id": "درخواست تمدید در انتظار تصمیم یافت نشد."})
        approve_val = bool(request.data.get("approve"))
        decided = services.decide_extension(
            req,
            request.user,
            approve_val,
            request.data.get("reason", ""),
            new_due_at=request.data.get("new_due_at"),
        )
        return Response(serializers.RescheduleSerializer(decided).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.transfer_scope")
    def transfer_scope(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        obj = self._locked_subject()
        services.check_version(obj, request.data)
        requested_range_id = request.data.get("sales_range", request.data.get("scope"))
        sales_range = get_object_or_404(SalesRange, pk=requested_range_id)
        services.transfer_sales_range(obj, request.user, sales_range, request.data.get("reason", ""), payload=request.data)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.mark_duplicate")
    def mark_duplicate(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        obj = self._locked_subject()
        services.check_version(obj, request.data)
        dup_id = request.data.get("duplicate_of") or request.data.get("original_id")
        if not dup_id:
            raise ValidationError({"duplicate_of": "انتخاب پرونده اصلی الزامی است."})
        duplicate = get_object_or_404(self.get_queryset(), pk=dup_id)
        reason = request.data.get("closure_reason") or request.data.get("reason") or ""
        services.mark_duplicate(obj, request.user, duplicate, reason, payload=request.data)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.change_status")
    def change_status(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        obj = self._locked_subject()
        services.check_version(obj, request.data)
        duplicate = None
        dup_id = request.data.get("duplicate_of") or request.data.get("original_id")
        if dup_id:
            duplicate = get_object_or_404(self.get_queryset(), pk=dup_id)
        services.change_case_status(
            obj,
            request.user,
            request.data.get("status"),
            request.data.get("closure_reason", "") or request.data.get("reason", ""),
            duplicate,
            due_at=request.data.get("due_at"),
            payload=request.data,
        )
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"], url_path="change_case_status")
    def change_case_status_alias(self, request, pk=None):
        return self.change_status(request, pk=pk)

    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        obj = self.get_object()
        self.check_view(obj)
        kind = services.subject_kind(obj)
        transitions = models.StageTransitionHistory.objects.select_related("changed_by").filter(
            subject_type=kind, subject_id=obj.pk
        )
        assignments = obj.assignment_history.select_related("actor", "from_user", "to_user").all()
        reschedules = obj.reschedule_requests.select_related("requested_by", "decided_by").all()
        withdrawals = obj.withdrawal_requests.select_related("requested_by", "decided_by").all()
        reviews = []
        archived_appraisals = []
        if isinstance(obj, models.PropertyRegistrationRequest):
            reviews = serializers.PropertyReviewSerializer(
                obj.property_reviews.select_related("submitted_by", "reviewed_by", "property", "registration_request").all(),
                many=True,
            ).data
            appraisal = getattr(obj, "appraisal", None)
            if appraisal is not None:
                archived_appraisals = list(appraisal.archived_reports or [])
        return Response(
            {
                "assignments": serializers.AssignmentHistorySerializer(assignments, many=True).data,
                "transitions": [
                    {
                        "id": item.pk,
                        "from_stage": item.from_stage,
                        "to_stage": item.to_stage,
                        "reason": item.reason,
                        "actor_name": (staff_display_name(item.changed_by))
                        if item.changed_by
                        else "سامانه",
                        "changed_at": item.changed_at,
                    }
                    for item in transitions
                ],
                "reviews": reviews,
                "reschedules": serializers.RescheduleSerializer(reschedules, many=True).data,
                "withdrawals": serializers.WithdrawalSerializer(withdrawals, many=True).data,
                "archived_appraisals": archived_appraisals,
            }
        )

    @action(detail=True, methods=["get"])
    def timeline(self, request, pk=None):
        obj = self.get_object()
        self.check_view(obj)
        is_property_case = isinstance(obj, models.PropertyRegistrationRequest)
        kind = services.subject_kind(obj)
        from .services.timeline import is_automatic_appraisal_review, automatic_appraisal_transition, completed_appraisal_task_review
        reviews = [review for review in models.PropertyReview.objects.filter(registration_request=obj).select_related("submitted_by", "reviewed_by")] if is_property_case else []
        automatic_reviews = [review for review in reviews if is_automatic_appraisal_review(review)]
        events = []

        from .services.read_access import resource_read_queryset

        def readable(view_class):
            return resource_read_queryset(view_class, request.user)

        from apps.tasks.views import TaskViewSet
        from apps.followups.views import FollowUpViewSet

        def add(event_id, event_type, title, at, detail="", **extra):
            if at is None:
                return
            events.append({
                "id": str(event_id),
                "type": event_type,
                "title": title,
                "at": at,
                "detail": detail or "",
                **extra,
            })

        add(
            f"case-created-{obj.pk}",
            "case.created",
            "پرونده ایجاد شد",
            obj.created_at,
            obj.code,
        )
        for transition in models.StageTransitionHistory.objects.filter(
            subject_type=kind, subject_id=obj.pk
        ).select_related("changed_by"):
            if is_property_case and automatic_appraisal_transition(transition, automatic_reviews):
                continue
            # Lead intake statuses are not workflow stages. Creation already has
            # its own event; keep later acceptance as a distinct, readable action.
            if transition.to_stage in models.LeadStatus.values:
                if not transition.from_stage:
                    continue
                add(f"stage-{transition.pk}", "lead.accepted" if transition.to_stage == models.LeadStatus.ACCEPTED else "lead.status_changed",
                    "سرنخ پذیرفته شد" if transition.to_stage == models.LeadStatus.ACCEPTED else "وضعیت پذیرش سرنخ تغییر کرد",
                    transition.changed_at, transition.reason,
                    actor=("از طرف " + transition.reason.split("از طرف مدیر رنج:", 1)[1].split(" · ", 1)[0].strip())
                    if "از طرف مدیر رنج:" in transition.reason else
                    "سیستم، از طرف مدیریت رنج" if transition.reason.startswith("پذیرش خودکار بر اساس تنظیمات") else
                    staff_display_name(transition.changed_by) if transition.changed_by else "")
                continue
            add(
                f"stage-{transition.pk}",
                "stage.changed",
                "مرحله تغییر کرد",
                transition.changed_at,
                f"{transition.from_stage or '—'} ← {transition.to_stage or '—'} · {transition.reason}",
                actor=(staff_display_name(transition.changed_by))
                if transition.changed_by else "",
            )

        assignment_filter = {"property_case": obj} if is_property_case else {"inquiry": obj}
        for history in models.AssignmentHistory.objects.filter(**assignment_filter).select_related(
            "actor", "from_user", "to_user"
        ):
            people = []
            if history.from_user:
                people.append(f"از: {staff_display_name(history.from_user)}")
            if history.to_user:
                people.append(f"به: {staff_display_name(history.to_user)}")
            if history.reason:
                people.append(history.reason)
            automatic_assignment = history.reason.startswith("ارجاع خودکار بر اساس تنظیمات")
            legacy_self_assignment = (is_property_case and obj.lead_auto_accepted
                and history.action == "ASSIGNED" and history.from_user_id is None
                and history.actor_id == history.to_user_id == obj.created_by_id
                and obj.assigned_at is not None
                and 0 <= (history.created_at - obj.assigned_at).total_seconds() <= 5)
            automatic_assignment = automatic_assignment or legacy_self_assignment
            assignment_actor = staff_display_name(history.actor) if history.actor else ""
            if automatic_assignment:
                if "از طرف مدیر رنج:" in history.reason:
                    assignment_actor = "از طرف " + history.reason.split("از طرف مدیر رنج:", 1)[1].split(" · ", 1)[0].strip()
                else:
                    assignment_actor = "سیستم، از طرف مدیریت رنج"
            add(
                f"assignment-{history.pk}",
                "assignment." + history.action.lower(),
                ("تغییر مسئول پرونده" if history.responsibility == "CASE_OWNER" else "تغییر مسئول کارشناسی")
                if is_property_case and history.action == "REASSIGNED" else "ارجاع خودکار" if automatic_assignment else history.get_action_display(),
                history.created_at,
                " · ".join(people),
                actor=assignment_actor,
            )

        if is_property_case:
            for review in reviews:
                if is_automatic_appraisal_review(review):
                    add(f"appraisal-completed-{review.pk}", "appraisal.completed", "کارشناسی تکمیل شد",
                        review.reviewed_at, f"نسخه {review.version} · ملک ثبت و تأیید شد.",
                        actor=staff_display_name(review.submitted_by) if review.submitted_by else "")
                    continue
                add(
                    f"review-submitted-{review.pk}",
                    "review.submitted",
                    "نسخه برای بررسی ارسال شد",
                    review.submitted_at,
                    f"نسخه {review.version}",
                    actor=(staff_display_name(review.submitted_by))
                    if review.submitted_by else "",
                )
                if review.reviewed_at:
                    add(
                        f"review-decided-{review.pk}",
                        "review.decided",
                        review.get_decision_display(),
                        review.reviewed_at,
                        review.reason,
                        actor=(staff_display_name(review.reviewed_by))
                        if review.reviewed_by else "",
                    )

        task_filter = {"property_case": obj} if is_property_case else {"inquiry": obj}
        # Only readable followups may replace their task in this response.
        # A hidden followup must never suppress an otherwise readable task.
        followups = [followup for followup in readable(FollowUpViewSet).filter(**task_filter).select_related("consultant")]
        linked_task_ids = {followup.linked_task_id for followup in followups if followup.linked_task_id}
        for task in with_deadline(readable(TaskViewSet).filter(**task_filter).select_related("assigned_to")):
            if task.pk in linked_task_ids:
                continue
            if is_property_case and completed_appraisal_task_review(task, obj, automatic_reviews) is not None:
                continue
            add(
                f"task-{task.pk}",
                "task",
                task.title,
                task.updated_at,
                task.description or task.note,
                status=task.get_status_display(),
                work_open=task.status in ("PENDING", "IN_PROGRESS"),
                due=exact_deadline(task) or task.due_date,
                assigned_to=(staff_display_name(task.assigned_to))
                if task.assigned_to else "",
            )

        from apps.followups.models import FollowUp
        for followup in followups:
            add(
                f"followup-{followup.pk}",
                "followup",
                followup.title,
                followup.updated_at,
                followup.outcome or followup.notes or "",
                status=followup.get_status_display(),
                work_open=followup.status == "scheduled" and not followup.is_archived,
                due=followup.scheduled_at,
                assigned_to=staff_display_name(followup.consultant),
            )

        if not is_property_case:
            for introduction in readable(IntroductionViewSet).filter(inquiry=obj).select_related("property_file"):
                add(
                    f"introduction-{introduction.pk}",
                    "introduction",
                    f"فایل معرفی شد: {introduction.property_file.title}",
                    introduction.created_at,
                    introduction.feedback,
                    status=introduction.get_status_display(),
                )
            for viewing in readable(ViewingViewSet).filter(introduction__inquiry=obj).select_related("assigned_to"):
                add(
                    f"viewing-{viewing.pk}",
                    "viewing",
                    "بازدید برنامه‌ریزی شد",
                    viewing.completed_at or viewing.scheduled_at,
                    viewing.notes,
                    status=viewing.get_result_display(),
                    due=viewing.scheduled_at,
                    assigned_to=(staff_display_name(viewing.assigned_to))
                    if viewing.assigned_to else "",
                )
            for deal in readable(DealViewSet).filter(inquiry=obj).prefetch_related("contracts"):
                add(
                    f"deal-{deal.pk}",
                    "deal",
                    "مذاکره",
                    deal.closed_at or deal.started_at,
                    deal.closure_reason or deal.result_notes,
                    status=deal.get_stage_display(),
                )
            for contract in readable(ContractViewSet).filter(deal__inquiry=obj):
                add(
                    f"contract-{contract.pk}",
                    "contract",
                    f"قرارداد {contract.contract_number}",
                    contract.finalized_at or contract.created_at,
                    "",
                    status=contract.get_status_display(),
                )

        events.sort(key=lambda item: (bool(item.get("work_open")) if not is_property_case else False, item["at"]), reverse=True)
        page = self.paginate_queryset(events)
        return self.get_paginated_response(page) if page is not None else Response(events)

    @action(detail=False, methods=["get"])
    def inbox(self, request):
        user = request.user
        from .workflow_policy import cached_settings
        policy = cached_settings()
        field = "auto_accept_property_leads" if self.basename == "property-cases" else "auto_accept_inquiries"
        if getattr(policy, field):
            return Response([])
        qs = self.apply_list_query(self.get_queryset())
        items = []
        for obj in qs:
            if obj.status in (
                models.CaseStatus.CLOSED,
                models.CaseStatus.CANCELLED,
                models.CaseStatus.DUPLICATE,
            ):
                continue
            kind = None
            if (isinstance(obj, models.Inquiry) and obj.lead_status == models.LeadStatus.PENDING
                    and inquiry_workflow.inquiry_stage(obj) == "routing"):
                continue
            if obj.lead_status == models.LeadStatus.PENDING and (user_is_general_manager(user) or services.can_manage_sales_range(user, obj.sales_range_id)):
                kind = "LEAD_ACCEPTANCE"
            elif not isinstance(obj, (models.PropertyRegistrationRequest, models.Inquiry)) and obj.acceptance_status == models.AcceptanceStatus.PENDING and obj.assigned_to_id == user.pk:
                kind = "ASSIGNMENT_ACCEPTANCE"
            elif obj.acceptance_status == models.AcceptanceStatus.WITHDRAWAL_PENDING and (user_is_general_manager(user) or services.can_manage_sales_range(user, obj.sales_range_id)):
                kind = "WITHDRAWAL_REVIEW"
            elif obj.reschedule_requests.filter(status=models.AssignmentRescheduleRequest.Status.PENDING).exists() and (user_is_general_manager(user) or services.can_manage_sales_range(user, obj.sales_range_id)):
                kind = "EXTENSION_REVIEW"
            if kind:
                data = self.get_serializer(obj).data
                data["inbox_kind"] = kind
                if kind == "WITHDRAWAL_REVIEW":
                    pending_request = obj.withdrawal_requests.filter(
                        status=models.ConsultantWithdrawalRequest.Status.PENDING
                    ).order_by("requested_at").first()
                    if pending_request:
                        data["workflow_request_id"] = pending_request.pk
                        data["request_reason"] = pending_request.reason
                elif kind == "EXTENSION_REVIEW":
                    pending_request = obj.reschedule_requests.filter(
                        status=models.AssignmentRescheduleRequest.Status.PENDING
                    ).order_by("requested_at").first()
                    if pending_request:
                        data["workflow_request_id"] = pending_request.pk
                        data["request_reason"] = pending_request.reason
                        data["requested_due_at"] = pending_request.requested_due_at
                items.append(data)
        page = self.paginate_queryset(items)
        return self.get_paginated_response(page) if page is not None else Response(items)

    @action(detail=False, methods=["get"])
    def pipeline(self, request):
        queryset = self.apply_list_query(self.get_queryset())
        page = self.paginate_queryset(queryset)
        subjects = page if page is not None else queryset
        data = []
        for obj in subjects:
            stage = pipeline_stage(obj)
            item = self.get_serializer(obj).data
            item["pipeline_stage"] = stage
            data.append(item)
        return self.get_paginated_response(data) if page is not None else Response(data)


class PropertyCaseViewSet(CaseMixin, CrmBase):
    @action(detail=True, methods=["get", "post"], url_path="supply-referrals")
    @convert_errors
    def supply_referrals(self, request, pk=None):
        require_permission(request.user, "case.view")
        require_permission(request.user, "listing.view")
        obj = self.get_object()
        from .services.case_supply_referrals import referral_options, create_referral
        if request.method == "GET":
            return Response(referral_options(request.user, obj))
        values = {}
        for field in ("deal_type", "sales_range", "assigned_to"):
            value = _integer(request.data.get(field), field, minimum=1, maximum=9223372036854775807)
            if value is None and field != "assigned_to":
                raise ValidationError({field: "انتخاب این مورد الزامی است."})
            values[field + "_id"] = value
        if request.data.get('create_for_self') is True:
            from .services.appraisal_supply import create_selected_appraisal_supply
            return Response(create_selected_appraisal_supply(obj.pk, request.user, **values), status=201)
        return Response(create_referral(request.user, obj, **values), status=201)

    read_permissions = ("case.view",)
    allow_create = True
    search_fields = (
        "personal_name",
        "code",
        "contact__full_name",
        "contact__national_code",
        "contact__phones__phone",
        "property_title",
        "description",
        "assigned_to__username",
        "assigned_to__first_name",
        "assigned_to__last_name",
    )
    list_filter_fields = {
        "status": "status",
        "lead_status": "lead_status",
        "acceptance_status": "acceptance_status",
        "sales_range": "sales_range_id",
        "scope": "sales_range_id",
        "assigned_to": "assigned_to_id",
        "lead_source": "lead_source",
    }
    serializer_class = serializers.PropertyCaseSerializer
    queryset = (
        models.PropertyRegistrationRequest.objects.all()
        .select_related(
            "contact",
            "sales_range",
            "created_by",
            "lead_accepted_by",
            "assigned_to",
            "resulting_property",
            "resulting_property__district",
            "resulting_property__district__city",
            "resulting_property__property_type_ref",
            "resulting_property__property_usage",
            "appraisal",
        )
        .prefetch_related(
            "contact__phones",
            "reschedule_requests",
            "withdrawal_requests",
            "resulting_property__property_files__deal_type",
            "resulting_property__contact_links__contact__phones",
        )
    )

    def get_queryset(self):
        qs = self.scoped_queryset(super().get_queryset())
        stage = (self.request.query_params.get("stage") or "").strip().lower()
        closed_q = Q(
            status__in=(
                models.CaseStatus.CLOSED,
                models.CaseStatus.CANCELLED,
                models.CaseStatus.DUPLICATE,
            )
        )
        if stage == "completed":
            qs = qs.filter(status=models.CaseStatus.COMPLETED)
        elif stage == "closed":
            qs = qs.filter(closed_q)
        elif stage == "reception":
            qs = qs.exclude(closed_q).exclude(status=models.CaseStatus.COMPLETED).filter(lead_status=models.LeadStatus.PENDING)
        elif stage == "assignment":
            qs = qs.exclude(closed_q).exclude(status=models.CaseStatus.COMPLETED).filter(lead_status=models.LeadStatus.ACCEPTED).filter(
                Q(acceptance_status__in=(models.AcceptanceStatus.UNASSIGNED, models.AcceptanceStatus.REJECTED))
                | Q(assigned_to__isnull=True)
            )
        elif stage == "acceptance":
            qs = qs.exclude(closed_q).exclude(status=models.CaseStatus.COMPLETED).filter(
                lead_status=models.LeadStatus.ACCEPTED,
                acceptance_status=models.AcceptanceStatus.PENDING,
                assigned_to__isnull=False,
            )
        elif stage == "review":
            qs = qs.exclude(closed_q).exclude(status=models.CaseStatus.COMPLETED).filter(
                lead_status=models.LeadStatus.ACCEPTED,
                acceptance_status__in=(models.AcceptanceStatus.ACCEPTED, models.AcceptanceStatus.WITHDRAWAL_PENDING),
                resulting_property__review_status=Property.ReviewStatus.PENDING,
            )
        elif stage == "listing":
            qs = qs.exclude(closed_q).exclude(status=models.CaseStatus.COMPLETED).filter(
                lead_status=models.LeadStatus.ACCEPTED,
                acceptance_status__in=(models.AcceptanceStatus.ACCEPTED, models.AcceptanceStatus.WITHDRAWAL_PENDING),
                resulting_property__review_status=Property.ReviewStatus.APPROVED,
            )
        elif stage == "appraisal":
            qs = qs.exclude(closed_q).exclude(status=models.CaseStatus.COMPLETED).filter(
                lead_status=models.LeadStatus.ACCEPTED,
                acceptance_status__in=(models.AcceptanceStatus.ACCEPTED, models.AcceptanceStatus.WITHDRAWAL_PENDING),
            ).filter(
                Q(resulting_property__isnull=True)
                | ~Q(resulting_property__review_status__in=(Property.ReviewStatus.PENDING, Property.ReviewStatus.APPROVED))
            )
        if self.action == "list" and not stage:
            qs = qs.exclude(closed_q)
        return qs

    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.property_case.create")
    def create(self, request, *args, **kwargs):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        case = services.create_property_case(request.user, request.data)
        refreshed = self.get_queryset().get(pk=case.pk)
        return Response(self.get_serializer(refreshed).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.property_case.review_legacy")
    def review_legacy(self, request, pk=None):
        require_permission(request.user, "case.assign")
        obj = self.get_object()
        self.check_view(obj)
        if not obj.is_legacy:
            raise ValidationError({"legacy_review_status": "این پرونده از داده‌های قدیمی انتقال نیافته است."})
        review_status = request.data.get("legacy_review_status", models.LegacyReviewStatus.REVIEWED)
        if review_status not in (models.LegacyReviewStatus.NEEDS_REVIEW, models.LegacyReviewStatus.REVIEWED):
            raise ValidationError({"legacy_review_status": "وضعیت بازبینی معتبر نیست."})
        notes = _text(request.data.get("notes", obj.legacy_review_notes), "notes", max_length=5000)
        obj.legacy_review_status = review_status
        obj.legacy_review_notes = notes
        obj.legacy_reviewed_by = request.user if review_status == models.LegacyReviewStatus.REVIEWED else None
        obj.legacy_reviewed_at = timezone.now() if review_status == models.LegacyReviewStatus.REVIEWED else None
        obj.save(update_fields=["legacy_review_status", "legacy_review_notes", "legacy_reviewed_by", "legacy_reviewed_at", "updated_at"])
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.property_case.set_title")
    def set_title(self, request, pk=None):
        obj = models.PropertyRegistrationRequest.objects.select_for_update().get(pk=self.get_object().pk)
        self.check_view(obj)
        services.set_property_title(
            obj,
            request.user,
            request.data.get("property_title"),
            reason=request.data.get("reason", ""),
            payload=request.data,
        )
        refreshed = self.get_queryset().get(pk=obj.pk)
        return Response(self.get_serializer(refreshed).data)

    @action(detail=True, methods=["post"], url_path="set_property_title")
    def set_property_title_alias(self, request, pk=None):
        return self.set_title(request, pk=pk)

    @action(detail=True, methods=["post"])
    @cleanup_submission_media
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.property_case.save_workspace")
    def save_workspace(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_permission(request.user, "case.appraise")
        obj = models.PropertyRegistrationRequest.objects.select_for_update().get(pk=self.get_object().pk)
        self.check_view(obj)
        from .services.unranged_appraisal import instruction_for, submit_instruction
        data = request.data
        if 'workspace' in request.data:
            import json
            try:
                data = json.loads(request.data['workspace'])
            except (TypeError, ValueError):
                raise ValidationError({'workspace': 'اطلاعات کارشناسی معتبر نیست.'})
            if not isinstance(data, dict) or not instruction_for(obj):
                raise ValidationError({'workspace': 'ثبت یکپارچه فقط برای مأموریت کارشناسی بدون رنج است.'})
        if request.FILES:
            if not instruction_for(obj):
                raise ValidationError({'media': 'این مسیر فقط برای ثبت یکپارچه کارشناسی بدون رنج است.'})
            submit_instruction(obj, request.user, data, request.FILES.getlist('images'), request.FILES.getlist('videos'))
        else:
            services.save_workspace(obj, request.user, data)
        refreshed = self.get_queryset().get(pk=obj.pk)
        case_data = self.get_serializer(refreshed).data
        appraisal_data = (
            serializers.PropertyAppraisalSerializer(refreshed.appraisal).data
            if getattr(refreshed, "appraisal", None)
            else None
        )
        return Response(
            {
                **case_data,
                "case": case_data,
                "property_id": refreshed.resulting_property_id,
                "appraisal": appraisal_data,
            }
        )

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.property_case.submit_review")
    def submit_review(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        obj = models.PropertyRegistrationRequest.objects.select_for_update(of=("self",)).select_related("resulting_property", "appraisal").get(pk=self.get_object().pk)
        self.check_view(obj)
        review = services.submit_property_for_review(obj, request.user, payload=request.data)
        completed = self.get_queryset().get(pk=obj.pk)
        supplies = []
        supply_flow = completed.assigned_to_id == request.user.pk and bool(completed.sales_range_id or completed.created_by_id == request.user.pk)
        if supply_flow and has_permission(request.user, "listing.view"):
            from .services.case_supply_referrals import referral_options
            supplies = referral_options(request.user, completed)["routes"]
        result = dict(serializers.PropertyReviewSerializer(review).data)
        result["completion"] = {"case_id": completed.pk, "status": completed.status,
            "property_id": completed.resulting_property_id, "supplies": supplies,
            "supply_flow": supply_flow}
        return Response(result, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="submit_property_for_review")
    def submit_property_for_review_alias(self, request, pk=None):
        return self.submit_review(request, pk=pk)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.property_case.review")
    def review(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        obj = models.PropertyRegistrationRequest.objects.select_for_update(of=("self",)).select_related("resulting_property").get(pk=self.get_object().pk)
        self.check_view(obj)
        review_obj = services.review_property(obj, request.user, request.data)
        return Response(serializers.PropertyReviewSerializer(review_obj).data)

    @action(detail=True, methods=["post"], url_path="review_property")
    def review_property_alias(self, request, pk=None):
        return self.review(request, pk=pk)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.property_case.reopen_appraisal")
    def reopen_appraisal(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        obj = models.PropertyRegistrationRequest.objects.select_for_update().get(pk=self.get_object().pk)
        self.check_view(obj)
        services.reopen_appraisal(
            obj,
            request.user,
            request.data.get("reason", ""),
            payload=request.data,
        )
        refreshed = self.get_queryset().get(pk=obj.pk)
        return Response(self.get_serializer(refreshed).data)

    @action(detail=True, methods=["post"], url_path="finalize-appraisal")
    def finalize_appraisal(self, request, pk=None):
        if "version" not in request.data:
            return Response({"version": "نسخه پرونده الزامی است."}, status=400)
        return self.submit_review(request, pk=pk)

    @action(detail=True, methods=["post"], url_path="reopen-for-correction")
    def reopen_for_correction(self, request, pk=None):
        return self.reopen_appraisal(request, pk=pk)

    @action(detail=True, methods=["get"], url_path="owner-options")
    @convert_errors
    def owner_options(self, request, pk=None):
        from .services.supply_workflow import case_owner_ranges, case_owner_staff
        obj = self.get_object()
        self.check_view(obj)
        options = [{
            "id": sales_range.pk, "name": sales_range.name,
            "staff": serializers.AssignableStaffSerializer(
                case_owner_staff(obj, request.user, sales_range.pk), many=True,
            ).data,
        } for sales_range in case_owner_ranges(obj, request.user)]
        if user_is_general_manager(request.user) and services.supply_workflow.can_manage_case(obj, request.user, "case.assign_owner") and obj.status == models.CaseStatus.ACTIVE:
            options.insert(0, {"id": None, "name": "بدون رنج — فقط کارشناسی", "staff": serializers.AssignableStaffSerializer(case_owner_staff(obj, request.user, None), many=True).data})
        return Response(options)

    @action(detail=True, methods=["post"], url_path="change-owner")
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.property_case.change_owner")
    def change_owner(self, request, pk=None):
        from .services.supply_workflow import change_case_owner
        obj = self.get_object()
        self.check_view(obj)
        owner = get_object_or_404(User, pk=request.data.get("case_owner"))
        obj = change_case_owner(obj, request.user, owner, request.data.get("reason", ""), request.data)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"], url_path="change-appraiser")
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.property_case.change_appraiser")
    def change_appraiser(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        from .services.supply_workflow import can_manage_case, current_cycle

        lock_identifier_graph()
        obj = models.PropertyRegistrationRequest.objects.select_for_update().get(pk=self.get_object().pk)
        self.check_view(obj)
        if "version" not in request.data:
            return Response({"version": "نسخه پرونده الزامی است."}, status=400)
        if not can_manage_case(obj, request.user, "case.assign_appraiser"):
            raise PermissionDenied("اجازه تغییر مسئول پرونده ندارید.")
        person = get_object_or_404(User, pk=request.data.get("assigned_to"))
        services.change_assignee(obj, request.user, person, request.data.get("due_at"), request.data.get("reason", ""), request.data)
        cycle = current_cycle(obj)
        cycle.appraiser = person
        cycle.due_at = obj.due_at
        cycle.save(update_fields=["appraiser", "due_at"])
        return Response(self.get_serializer(obj).data)


class InquiryViewSet(CaseMixin, CrmBase):
    read_permissions = ("inquiry.view",)
    allow_create = True
    search_fields = ()
    inquiry_search_fields = ("personal_name", "code", "contact__full_name", "contact__national_code", "contact__phones__phone", "description")
    list_filter_fields = {"status": "status", "lead_status": "lead_status", "acceptance_status": "acceptance_status"}
    serializer_class = serializers.InquirySerializer
    queryset = models.Inquiry.objects.all().select_related("contact", "sales_range").prefetch_related(Prefetch("preferences", queryset=models.InquiryPreference.objects.select_related("deal_type", "deal_type_version")))

    def get_queryset(self):
        from .services.range_routing import visible_inquiry_preferences
        preferences = visible_inquiry_preferences(self.request.user,
            models.InquiryPreference.objects.select_related("deal_type", "deal_type_version")
            .prefetch_related("districts", "property_types"))
        return self.scoped_queryset(super().get_queryset(), "inquiry.view").annotate(
            _visible_preferences_user_id=Value(self.request.user.pk)).prefetch_related(None).prefetch_related(
            Prefetch("preferences", queryset=preferences, to_attr="_visible_preferences"))

    @action(detail=False, methods=["get"], url_path="filter-options")
    def filter_options(self, request):
        require_permission(request.user, "inquiry.view")
        from apps.accounts.scope_memberships import active_memberships
        memberships = active_memberships()
        own = memberships.filter(user=request.user)
        managed = own.filter(membership_role="MANAGER").values("sales_range_id")
        can_filter_assignee = has_permission(request.user, "scope.view") and (
            user_is_general_manager(request.user) or managed.exists()
        )
        if can_filter_assignee and user_is_general_manager(request.user):
            ranges = SalesRange.objects.filter(is_active=True)
        else:
            ranges = SalesRange.objects.filter(is_active=True, pk__in=own.values("sales_range_id"))
        staff = memberships.none()
        if can_filter_assignee:
            staff = memberships if user_is_general_manager(request.user) else memberships.filter(sales_range_id__in=managed)
        return Response({
            "can_filter_assignee": can_filter_assignee,
            "scopes": list(ranges.order_by("name", "pk").values("id", "name")),
            "memberships": [{"id": item.pk, "user": item.user_id, "sales_range": item.sales_range_id,
                             "full_name": staff_display_name(item.user)}
                            for item in staff.select_related("user").filter(user__is_active=True)],
        })

    def apply_list_query(self, queryset):
        queryset = super().apply_list_query(queryset)
        params = self.request.query_params
        from .services.range_routing import eligible_assigned_routes
        routes = eligible_assigned_routes(models.RangeRoute.objects.filter(inquiry__isnull=False))
        for parameter, field in (("assigned_to", "assigned_to_id"), ("sales_range", "sales_range_id")):
            raw = str(params.get(parameter, "")).strip()
            if raw:
                routes = routes.filter(**{field: _integer(raw, parameter, minimum=1)})
        if params.get("assigned_to") or params.get("sales_range"):
            queryset = queryset.filter(pk__in=routes.values("inquiry_id"))
        search = str(params.get("search", "")).strip()[:120]
        if search:
            search_query = Q(pk__in=routes.filter(assigned_to__username__icontains=search).values("inquiry_id"))
            for field in self.inquiry_search_fields:
                search_query |= Q(**{f"{field}__icontains": search})
            queryset = queryset.filter(search_query).distinct()
        deal_type = str(params.get("deal_type", "")).strip()
        if deal_type:
            if not deal_type.isdigit():
                raise ValidationError({"deal_type": "نوع معامله انتخاب‌شده معتبر نیست."})
            queryset = queryset.filter(preferences__deal_type_id=int(deal_type)).distinct()
        for parameter, lookup in (("created_after", "created_at__date__gte"), ("created_before", "created_at__date__lte")):
            raw = str(params.get(parameter, "")).strip()
            if not raw:
                continue
            try:
                date.fromisoformat(raw)
            except ValueError:
                raise ValidationError({parameter: "تاریخ فیلتر معتبر نیست."})
            queryset = queryset.filter(**{lookup: raw})
        return queryset

    @action(detail=True, methods=["get", "post"], url_path="routing-setup")
    @convert_errors
    @idempotent_action("crm.inquiry.routing_setup")
    def routing_setup(self, request, pk=None):
        from .services.inquiry_intake import saved_needs_routing, managed_needs_routing, update_managed_needs_routing
        if request.method == 'GET':
            inquiry = self.get_object()
            self.check_view(inquiry)
            return Response({'routes': managed_needs_routing(inquiry, request.user),
                             'inquiry': {'id': inquiry.pk, 'version': inquiry.version}})
        if request.data.get('mode') == 'manage':
            inquiry = update_managed_needs_routing(self.get_object().pk, request.user, request.data)
            return Response({'routes': [], 'inquiry': {'id': inquiry.pk, 'version': inquiry.version}})
        inquiry,options=saved_needs_routing(self.get_object().pk,request.user,request.data)
        return Response({'routes':options,'inquiry':serializers.InquirySerializer(inquiry,context=self.get_serializer_context()).data})

    @action(detail=False, methods=["post"], url_path="intake-options")
    @convert_errors
    def intake_options(self, request):
        from .services.inquiry_intake import intake_options
        return Response({'routes': intake_options(request.user, request.data.get('preferences'))})

    @convert_errors
    def create(self, request, *args, **kwargs):
        def run():
            inquiry = inquiry_workflow.create_inquiry(request.user, request.data)
            return Response(serializers.InquirySerializer(inquiry, context=self.get_serializer_context()).data, status=status.HTTP_201_CREATED)

        return execute_idempotently(request, "crm.inquiry.create", run)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.inquiry.save_needs")
    def save_needs(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_permission(request.user, "inquiry.manage")
        inquiry = inquiry_workflow.save_inquiry_needs(self.get_object().pk, request.user, request.data)
        return Response(serializers.InquirySerializer(inquiry, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["get"])
    def matches(self, request, pk=None):
        inquiry = self.get_object()
        self.check_view(inquiry)
        return Response(inquiry_workflow.match_listings(inquiry.pk, user=request.user))

    @action(detail=True, methods=["get"], url_path="available-listings")
    def available_listings(self, request, pk=None):
        inquiry = self.get_object()
        self.check_view(inquiry)
        queryset = inquiry_workflow.introduction_listing_candidates(inquiry, request.user, request.query_params.get("search", ""))
        listing_id = request.query_params.get("listing_id")
        if listing_id is not None:
            if not listing_id.isdecimal() or len(listing_id) > 19 or not 0 < int(listing_id) <= 9223372036854775807:
                raise ValidationError({"listing_id": "شناسه فایل عرضه معتبر نیست."})
            queryset = queryset.filter(pk=int(listing_id))
        page = self.paginate_queryset(queryset)
        items = page if page is not None else queryset
        results = inquiry_workflow.match_listings(inquiry.pk, user=request.user, listing_ids=[item.pk for item in items])
        return self.get_paginated_response(results) if page is not None else Response(results)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.inquiry.introduce")
    def introduce(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_permission(request.user, "introduction.manage")
        intro, created = inquiry_workflow.introduce_listing(self.get_object().pk, request.user, request.data)
        return Response(
            serializers.IntroductionSerializer(intro).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    @action(detail=True, methods=["get", "post", "delete"], url_path="share-link")
    @convert_errors
    def share_link(self, request, pk=None):
        from .services.inquiry_shares import create_share, revoke_shares, customer_link_url, require_manager, manageable_share_links, selected_share_preference, share_is_active
        inquiry = self.get_object()
        require_manager(inquiry, request.user)
        preference = selected_share_preference(inquiry, request.user, request.query_params.get("preference", request.data.get("preference")))
        if request.method == "DELETE":
            revoke_shares(inquiry.pk, request.user, preference=preference)
            return Response({"revoked": True})
        if request.method == "POST":
            link = create_share(inquiry.pk, request.user, str(request.headers.get("Idempotency-Key") or ""), preference=preference)
        else:
            link = next((candidate for candidate in manageable_share_links(inquiry, request.user, preference=preference).filter(revoked_at__isnull=True, expires_at__gt=timezone.now()).order_by("-created_at") if share_is_active(candidate)), None)
        return Response({"url": customer_link_url(link), "expires_at": link.expires_at.isoformat(), "count": link.introductions.count()} if link else {"url": None})


class WithdrawalViewSet(CrmBase):
    search_fields = ("property_case__code", "inquiry__code", "requested_by__username", "reason", "status")
    list_filter_fields = {"status": "status"}
    serializer_class = serializers.WithdrawalSerializer
    queryset = models.ConsultantWithdrawalRequest.objects.all()

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if user_is_general_manager(user):
            return qs
        return qs.filter(Q(requested_by=user) | Q(property_case__sales_range_id__in=services.managed_sales_range_ids(user) or set()) | Q(inquiry__sales_range_id__in=services.managed_sales_range_ids(user) or set()))

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.withdrawal.decide")
    def decide(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        visible_req = self.get_object()
        subject_model = models.PropertyRegistrationRequest if visible_req.property_case_id else models.Inquiry
        subject_id = visible_req.property_case_id or visible_req.inquiry_id
        subject_model.objects.select_for_update().get(pk=subject_id)
        req = models.ConsultantWithdrawalRequest.objects.select_for_update().get(pk=visible_req.pk)
        approve = request.data.get("approve")
        if not isinstance(approve, bool):
            raise ValidationError({"approve": "تصمیم باید درست یا نادرست باشد."})
        services.review_withdrawal(req, request.user, approve, request.data.get("reason", ""))
        return Response(serializers.WithdrawalSerializer(req).data)


class RescheduleViewSet(CrmBase):
    search_fields = ("property_case__code", "inquiry__code", "requested_by__username", "reason", "status")
    list_filter_fields = {"status": "status"}
    serializer_class = serializers.RescheduleSerializer
    queryset = models.AssignmentRescheduleRequest.objects.all()

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if user_is_general_manager(user):
            return qs
        return qs.filter(Q(requested_by=user) | Q(property_case__sales_range_id__in=services.managed_sales_range_ids(user) or set()) | Q(inquiry__sales_range_id__in=services.managed_sales_range_ids(user) or set()))

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.reschedule.decide")
    def decide(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        visible_req = self.get_object()
        subject_model = models.PropertyRegistrationRequest if visible_req.property_case_id else models.Inquiry
        subject_id = visible_req.property_case_id or visible_req.inquiry_id
        subject_model.objects.select_for_update().get(pk=subject_id)
        req = models.AssignmentRescheduleRequest.objects.select_for_update().get(pk=visible_req.pk)
        approve = request.data.get("approve")
        if not isinstance(approve, bool):
            raise ValidationError({"approve": "تصمیم باید درست یا نادرست باشد."})
        services.review_extension(req, request.user, approve, request.data.get("reason", ""))
        return Response(serializers.RescheduleSerializer(req).data)


class IntroductionViewSet(CrmBase):
    default_write_permissions = ("introduction.manage",)
    read_permissions = ("introduction.view",)
    search_fields = ("property_file__title", "inquiry__code", "inquiry__contact__full_name", "feedback", "status")
    list_filter_fields = {"status": "status", "inquiry": "inquiry_id", "property_file": "property_file_id"}
    serializer_class = serializers.IntroductionSerializer
    queryset = models.Introduction.objects.all().select_related("inquiry__contact", "property_file__deal_type", "property_file__property__property_type_ref", "property_file__property__district__city", "introduced_by", "buyer_consultant", "seller_consultant").prefetch_related("property_file__property__images")

    def apply_list_query(self, queryset):
        queryset = super().apply_list_query(queryset)
        stage_status = self.request.query_params.get("stage_status")
        if stage_status not in ("OPEN", "CLOSED"):
            return queryset
        return queryset.filter(stage_is_open=stage_status == "OPEN")

    @staticmethod
    def annotate_stage_status(queryset):
        active_viewings = models.Viewing.objects.filter(
            introduction_id=OuterRef("pk"),
        ).exclude(result=models.Viewing.Result.CANCELLED)
        deals = models.Deal.objects.filter(introduction_id=OuterRef("pk"))
        open_stage = (
            Q(status=models.Introduction.Status.OPEN)
            & ~Q(customer_interest=models.Introduction.Interest.NOT_INTERESTED)
            & ~Q(Exists(active_viewings))
            & ~Q(Exists(deals))
        )
        return queryset.annotate(stage_is_open=open_stage)

    def get_queryset(self):
        user = self.request.user
        from .services.introduction_availability import with_introduction_state
        qs = self.annotate_stage_status(with_introduction_state(super().get_queryset()))
        if not has_permission(user, "introduction.view" if self.request.method in {"GET", "HEAD"} else "introduction.manage"):
            return qs.none()
        if user_is_general_manager(user):
            return qs
        from .services.range_routing import eligible_assigned_routes
        from apps.accounts.scope_memberships import active_memberships
        routes = eligible_assigned_routes(models.RangeRoute.objects.filter(
            inquiry_id=OuterRef('inquiry_id'), preference_id=OuterRef('preference_id_snapshot'), deal_type_id=OuterRef('property_file__deal_type_id'),
            district_id=OuterRef('property_file__property__district_id')))
        managed = active_memberships().filter(user=user, membership_role='MANAGER').values('sales_range_id')
        routes = routes.filter(Q(assigned_to=user) | Q(sales_range_id__in=managed))
        return qs.annotate(_responsible_route=Exists(routes)).filter(_responsible_route=True)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.introduction.feedback")
    def feedback(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_permission(request.user, "introduction.manage")
        intro = inquiry_workflow.update_introduction(self.get_object().pk, request.user, request.data)
        return Response(serializers.IntroductionSerializer(intro).data)


class ViewingViewSet(CrmBase):
    default_write_permissions = ("viewing.manage",)
    read_permissions = ("viewing.view",)
    allow_create = True
    search_fields = ("introduction__inquiry__code", "introduction__property_file__title", "notes", "result")
    list_filter_fields = {"result": "result", "assigned_to": "assigned_to_id", "inquiry": "introduction__inquiry_id"}
    serializer_class = serializers.ViewingSerializer
    queryset = models.Viewing.objects.all().select_related("introduction__inquiry__contact", "introduction__property_file__deal_type", "introduction__property_file__property__property_type_ref", "introduction__property_file__property__district__city", "assigned_to").prefetch_related("introduction__property_file__property__images")

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if user_is_general_manager(user):
            return qs
        if not has_permission(user, "viewing.view" if self.request.method in {"GET", "HEAD"} else "viewing.manage"):
            return qs.none()
        ids = services.scope_team_ids(user) or set()
        sales_range_ids = services.managed_sales_range_ids(user) or set()
        scope = (
            Q(assigned_to_id__in=ids)
            | Q(introduction__buyer_consultant_id__in=ids)
            | Q(introduction__seller_consultant_id__in=ids)
            | Q(introduction__introduced_by_id__in=ids)
        )
        if sales_range_ids:
            scope |= Q(introduction__inquiry__sales_range_id__in=sales_range_ids)
        return qs.filter(scope).distinct()

    @convert_errors
    def create(self, request, *args, **kwargs):
        def run():
            viewing, created = inquiry_workflow.schedule_viewing(request.user, request.data)
            return Response(
                serializers.ViewingSerializer(viewing, context=self.get_serializer_context()).data,
                status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
            )

        return execute_idempotently(request, "crm.viewing.create", run)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.viewing.cancel")
    def cancel(self, request, pk=None):
        viewing = inquiry_workflow.cancel_viewing(self.get_object().pk, request.user, request.data)
        return Response(serializers.ViewingSerializer(viewing).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.viewing.reschedule")
    def reschedule(self, request, pk=None):
        viewing = inquiry_workflow.reschedule_viewing(self.get_object().pk, request.user, request.data)
        return Response(serializers.ViewingSerializer(viewing).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.viewing.complete")
    def complete(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_permission(request.user, "viewing.manage")
        viewing, _ = inquiry_workflow.complete_viewing(self.get_object().pk, request.user, request.data)
        return Response(serializers.ViewingSerializer(viewing).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.viewing.start_deal")
    def start_deal(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_permission(request.user, "deal.manage")
        payload = request.data.copy()
        payload["viewing"] = self.get_object().pk
        deal, created = inquiry_workflow.create_deal(request.user, payload)
        return Response(
            serializers.DealSerializer(deal, context=self.get_serializer_context()).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class DealViewSet(CrmBase):
    default_write_permissions = ("deal.manage",)
    read_permissions = ("deal.view",)
    allow_create = True
    search_fields = ("inquiry__code", "inquiry__contact__full_name", "property_file__title", "assigned_to__username", "stage")
    list_filter_fields = {"stage": "stage", "assigned_to": "assigned_to_id", "inquiry": "inquiry_id"}
    serializer_class = serializers.DealSerializer
    queryset = models.Deal.objects.all().select_related("deal_type_version__contract_configuration", "property_file__deal_type_version__contract_configuration", "introduction", "property_file__deal_type", "property_file__property__property_type_ref", "property_file__property__district__city", "inquiry").prefetch_related("participants__contact", "property_file__property__images")

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if self.request.query_params.get("active") == "1":
            qs = qs.filter(stage__in=(models.Deal.Stage.NEGOTIATION, models.Deal.Stage.AGREED))
        if self.request.query_params.get("mine") == "1":
            qs = qs.filter(assigned_to_id=user.pk)
        if user_is_general_manager(user):
            return qs
        if not has_permission(user, "deal.view" if self.request.method in {"GET", "HEAD"} else "deal.manage"):
            return qs.none()
        ids = services.scope_team_ids(user)
        if ids is None:
            return qs
        return qs.filter(Q(assigned_to_id__in=ids) | Q(introduction__buyer_consultant_id__in=ids) | Q(introduction__seller_consultant_id__in=ids)).distinct()

    @convert_errors
    def create(self, request, *args, **kwargs):
        def run():
            deal, created = inquiry_workflow.create_deal(request.user, request.data)
            return Response(
                serializers.DealSerializer(deal, context=self.get_serializer_context()).data,
                status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
            )

        return execute_idempotently(request, "crm.deal.create", run)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.deal.schedule_meeting")
    def schedule_meeting(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        deal = inquiry_workflow.schedule_deal_meeting(self.get_object().pk, request.user, request.data)
        return Response(serializers.DealSerializer(deal).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.deal.succeed")
    def succeed(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_permission(request.user, "deal.manage")
        deal, _ = inquiry_workflow.succeed_deal(self.get_object().pk, request.user, request.data)
        return Response(self.get_serializer(deal).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.deal.close")
    def close(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_permission(request.user, "deal.manage")
        deal, _ = inquiry_workflow.close_deal(self.get_object().pk, request.user, request.data)
        return Response(serializers.DealSerializer(deal).data)

    @action(detail=True, methods=["get", "post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.deal.participants")
    def participants(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        deal = self.get_object()
        if request.method == "POST":
            require_permission(request.user, "deal.manage")
            participant = add_deal_participant(deal, request.data, request.user)
            return Response(serializers.DealParticipantSerializer(participant).data, status=status.HTTP_201_CREATED)
        return Response(serializers.DealParticipantSerializer(deal.participants.all(), many=True).data)


def require_general_manager(user):
    require_permission(user, "contract.manage", "شما مجوز مدیریت قرارداد را ندارید.")


class ContractViewSet(CrmBase):
    default_write_permissions = ("contract.manage",)
    read_permissions = ("contract.view",)
    boundary_permission = "contract.manage"
    allow_create = True
    search_fields = ("display_name", "contract_number", "deal__inquiry__code", "deal__inquiry__contact__full_name", "status")
    list_filter_fields = {"status": "status", "deal": "deal_id", "inquiry": "deal__inquiry_id"}
    serializer_class = serializers.ContractSerializer
    queryset = (
        models.Contract.objects.all()
        .select_related("deal__inquiry__contact", "deal__property_file__property__property_type_ref", "deal__property_file__property__property_usage", "deal__property_file__property__district__city", "deal__property_file__deal_type", "deal_type_version__deal_type")
        .prefetch_related("parties__signature", "parties__contact", "attachments", "amendments", "deal__property_file__property__images")
    )

    def get_serializer_class(self):
        if not has_permission(self.request.user, "contract.manage"):
            return serializers.FinanceContractSerializer
        return super().get_serializer_class()

    def list(self, request, *args, **kwargs):
        require_permission(request.user, "contract.view")
        return super().list(request, *args, **kwargs)

    def retrieve(self, request, *args, **kwargs):
        require_permission(request.user, "contract.view")
        return super().retrieve(request, *args, **kwargs)

    def get_queryset(self):
        qs = super().get_queryset().filter(pk__in=scoped_contract_queryset(self.request.user).values("pk"))
        params = self.request.query_params
        if params.get("from") or params.get("to"):
            try:
                start, end = services.pipeline_board.parse_range(params)
            except DjangoValidationError as exc:
                raise ValidationError(getattr(exc, "message_dict", {"detail": exc.messages}))
            qs = qs.filter(created_at__range=services.pipeline_board._range_bounds(start, end))
        return qs

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.cancel_draft")
    def cancel_draft(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        contract = inquiry_workflow.cancel_contract_draft(self.get_object().pk, request.user, request.data)
        return Response(self.get_serializer(contract).data)

    @action(detail=True, methods=["post"], url_path="ownership-plan")
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.ownership_plan")
    def ownership_plan(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        from .services.ownership_transfer import save_transfer_plan
        contract = save_transfer_plan(self.get_object().pk, request.user, request.data)
        return Response(self.get_serializer(contract).data)

    @action(detail=True, methods=["post"], url_path="ownership-reopen")
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.ownership_reopen")
    def ownership_reopen(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        from .services.ownership_transfer import reopen_transfer_plan
        contract = reopen_transfer_plan(self.get_object().pk, request.user, request.data)
        return Response(self.get_serializer(contract).data)

    @action(detail=True, methods=["post"], url_path="display-name")
    @transaction.atomic
    def display_name(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update().get(pk=self.get_object().pk)
        if contract.status == models.Contract.Status.CANCELLED:
            raise ValidationError({"status":"قرارداد لغوشده فقط قابل مشاهده است."})
        name = request.data.get("name", "")
        if not isinstance(name, str) or len(name.strip()) > 100:
            raise ValidationError({"name":"نام نمایشی باید متن و حداکثر ۱۰۰ نویسه باشد."})
        contract.display_name = name.strip()
        contract.save(update_fields=["display_name", "updated_at"])
        return Response({"display_name":contract.display_name})

    @convert_errors
    def create(self, request, *args, **kwargs):
        require_general_manager(request.user)
        deal_id = request.data.get("deal") or request.data.get("deal_id")

        def run():
            contract, created = inquiry_workflow.create_contract(deal_id, request.user, request.data)
            return Response(
                serializers.ContractSerializer(contract, context=self.get_serializer_context()).data,
                status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
            )

        return execute_idempotently(request, "crm.contract.create", run)

    @action(detail=True, methods=["get", "post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.parties")
    def parties(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        contract = self.get_object()
        if request.method == "GET":
            require_general_manager(request.user)
            return Response(serializers.ContractPartySerializer(contract.parties.select_related("contact"), many=True).data)
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update().get(pk=contract.pk)
        if contract.status not in inquiry_workflow.CONTRACT_EDITABLE_STATUSES or contract.parties.filter(signature__status=models.ContractSignature.Status.SIGNED).exists():
            raise ValidationError({"status": "پس از اولین امضا، طرف جدید افزوده نمی‌شود."})
        party_role = str(request.data.get("party_role") or "").strip()
        from .services.contract_details import schema_for
        policy = schema_for(contract)
        from apps.basics.deal_behaviors import policy_for_version
        behavior = policy_for_version(contract.deal_type_version)
        owner_source = behavior['ownership']['enabled'] and party_role in behavior['ownership']['from_roles'] and any(r['code'] == party_role and r['source'] == 'owners' for r in behavior['roles'])
        if party_role not in policy["editable_roles"] and not owner_source:
            raise ValidationError({"party_role": "این نقش در نسخه معامله قابل افزودن نیست؛ مشخصات طرف ثابت را در همان ردیف تکمیل کنید."})
        if owner_source:
            from .services.supply_workflow import ensure_case_version
            if request.data.get('version') is None:
                raise ValidationError({'version': 'نسخه قرارداد را برای افزودن واگذارکننده ارسال کنید.'})
            ensure_case_version(contract, request.data)
            from apps.properties.models import Property
            Property.objects.select_for_update().get(pk=contract.deal.property_file.property_id)
            if request.data.get('new_contact') is not None or not models.PropertyParty.objects.filter(
                property_id=contract.deal.property_file.property_id, contact_id=request.data.get('contact'), role='OWNER', ended_at__isnull=True).exists():
                raise ValidationError({'contact': 'واگذارکننده را از مالکان فعلی همین ملک انتخاب کنید.'})
        if request.data.get("new_contact") is not None:
            require_permission(request.user, "contact.manage")
            new_contact_data = request.data["new_contact"]
            national_code = new_contact_data.get("national_code", "") if isinstance(new_contact_data, dict) else ""
            if _national_code_variants(national_code) and models.Contact.objects.filter(national_code__in=_national_code_variants(national_code)).exists():
                raise ValidationError({"national_code": "این کد ملی قبلاً ثبت شده است؛ شخص موجود را از فهرست انتخاب کنید."})
            contact_serializer = serializers.ContactSerializer(data=new_contact_data, context=self.get_serializer_context())
            contact_serializer.is_valid(raise_exception=True)
            contact = contact_serializer.save(created_by=request.user)
        else:
            contact = get_object_or_404(models.Contact, pk=request.data.get("contact"))
        from .services.contract_party_contacts import ensure_other_contract_side
        ensure_other_contract_side(contract, contact, party_role)
        replace_existing = request.data.get("replace_existing") is True
        if replace_existing:
            if party_role != policy["default_add_role"]:
                raise ValidationError({"party_role": "فقط طرف اصلی متقاضی قابل تعویض است."})
            existing = list(contract.parties.filter(party_role=party_role).select_related("contact"))
            contract.content_history = [*(contract.content_history or []), {"version":contract.version,"changed_by":request.user.pk,"changed_at":timezone.now().isoformat(),"action":"replace_contract_buyer","party_details":[{"id":item.pk,"contact":item.contact_id,"contact_name":item.contact.full_name,"party_role":item.party_role,"identity":item.identity_snapshot} for item in existing]}]
            contract.save(update_fields=["content_history"])
            for item in existing:
                if hasattr(item, "signature"):
                    item.signature.delete()
                item.delete()
        phones = list(contact.phones.order_by("-is_primary", "id").values_list("phone", flat=True)[:1])
        identity = {"full_name": contact.full_name, "national_code": contact.national_code,"phone":phones[0] if phones else "","person_type":"NATURAL","representation_type":"SELF"}
        if "identity" in request.data:
            from .services.contract_details import schema_for, validate_fields
            identity.update(validate_fields(schema_for(contract)["party_fields"], request.data["identity"], "identity"))
        from .services.ownership_transfer import is_sale
        if is_sale(contract):
            identity.pop("share", None)
        party, _ = models.ContractParty.objects.get_or_create(
            contract=contract,
            contact=contact,
            party_role=party_role,
            defaults={"identity_snapshot": identity},
        )
        from apps.basics.deal_behaviors import validate_party_counts, policy_for_version
        validate_party_counts(policy_for_version(contract.deal_type_version), [{"role": p.party_role, "contact": p.contact_id} for p in contract.parties.all()], "negotiation")
        models.ContractSignature.objects.get_or_create(contract_party=party)
        contract.version += 1
        contract.save(update_fields=["version", "updated_at"])
        return Response(serializers.ContractPartySerializer(party).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get', 'post'], url_path='representations')
    @convert_errors
    @transaction.atomic
    def representations(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update().get(pk=self.get_object().pk)
        if request.method == 'GET':
            return Response(list(models.ContractRepresentation.objects.filter(principal__contract=contract).values('id', 'principal_id', 'representative_id', 'authority', 'signature_policy')))
        if contract.status != 'DRAFT' or contract.parties.filter(signature__status='SIGNED').exists():
            raise ValidationError({'status': 'نمایندگی فقط پیش از اولین امضا قابل تنظیم است.'})
        if request.data.get('operation') == 'remove':
            link = get_object_or_404(models.ContractRepresentation, pk=request.data.get('representation'), principal__contract=contract)
            link.delete()
            contract.version += 1
            contract.save(update_fields=['version', 'updated_at'])
            return Response({'removed': True})
        principal = get_object_or_404(models.ContractParty, contract=contract, pk=request.data.get('principal'))
        representative = get_object_or_404(models.ContractParty, contract=contract, pk=request.data.get('representative'))
        mode = request.data.get('signature_policy', 'principal')
        authority = request.data.get('authority', '')
        if principal.pk == representative.pk or mode not in ('principal', 'representative', 'both') or not isinstance(authority, str) or not 1 <= len(authority.strip()) <= 10000:
            raise ValidationError({'authority': 'اصیل و نماینده متمایز، روش امضا و مشخصات اختیار معتبر لازم است.'})
        # A representative cannot delegate a delegated signature again.
        if models.ContractRepresentation.objects.filter(principal=representative).exists() or models.ContractRepresentation.objects.filter(representative=principal).exists():
            raise ValidationError({'representative': 'نمایندگی زنجیره‌ای یا دوری مجاز نیست.'})
        link, _ = models.ContractRepresentation.objects.update_or_create(principal=principal, representative=representative, defaults={'authority': authority.strip(), 'signature_policy': mode})
        contract.version += 1
        contract.save(update_fields=['version', 'updated_at'])
        return Response({'id': link.pk}, status=201)

    @action(detail=True, methods=["post"], url_path="remove-party")
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.remove-party")
    def remove_party(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update().get(pk=self.get_object().pk)
        if contract.status not in inquiry_workflow.CONTRACT_EDITABLE_STATUSES or contract.parties.filter(signature__status=models.ContractSignature.Status.SIGNED).exists():
            raise ValidationError({"status": "پس از اولین امضا، طرف قرارداد حذف نمی‌شود."})
        party = get_object_or_404(models.ContractParty.objects.select_for_update().select_related("contact"), contract=contract, pk=request.data.get("party"))
        from .services.contract_details import schema_for
        if party.party_role in schema_for(contract)["fixed_roles"]:
            raise ValidationError({"party": "طرف مالک ملک ثابت است و از قرارداد حذف نمی‌شود."})
        contract.content_history = [*(contract.content_history or []), {"version": contract.version, "changed_by": request.user.pk, "changed_at": timezone.now().isoformat(), "action": "remove_contract_buyer", "party_details": [{"id": party.pk, "contact": party.contact_id, "contact_name": party.contact.full_name, "party_role": party.party_role, "identity": party.identity_snapshot}]}]
        party.delete()
        contract.version += 1
        contract.save(update_fields=["content_history", "version", "updated_at"])
        return Response({"removed": True, "version": contract.version})

    @action(detail=True, methods=["get", "post"], url_path="signatures")
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.signatures")
    def signatures(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        contract = self.get_object()
        require_general_manager(request.user)
        if request.method == "GET":
            rows = [
                {
                    "id": signature.pk,
                    "contract_party": signature.contract_party_id,
                    "contact_name": signature.contract_party.contact.full_name,
                    "party_role": signature.contract_party.party_role,
                    "status": signature.status,
                    "signed_at": signature.signed_at,
                    "recorded_by": signature.recorded_by_id,
                }
                for signature in models.ContractSignature.objects.filter(contract_party__contract=contract).select_related("contract_party__contact")
            ]
            return Response(rows)
        contract = inquiry_workflow.sign_contract(contract.pk, request.user, request.data)
        return Response(serializers.ContractSerializer(contract).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.save_terms")
    def save_terms(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_general_manager(request.user)
        contract = inquiry_workflow.save_contract_terms(self.get_object().pk, request.user, request.data)
        return Response(serializers.ContractSerializer(contract).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.save_content")
    def save_content(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_general_manager(request.user)
        contract = inquiry_workflow.save_contract_content(self.get_object().pk, request.user, request.data)
        return Response(serializers.ContractSerializer(contract).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.manual_sign")
    def sign(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_general_manager(request.user)
        contract = inquiry_workflow.sign_contract(self.get_object().pk, request.user, request.data)
        return Response(serializers.ContractSerializer(contract).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.add_attachment")
    def add_attachment(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update().get(pk=self.get_object().pk)
        if contract.status not in inquiry_workflow.CONTRACT_EDITABLE_STATUSES or contract.parties.filter(signature__status=models.ContractSignature.Status.SIGNED).exists():
            raise ValidationError({"status":"پس از اولین امضا، پیوست قرارداد قابل تغییر نیست."})
        upload = validate_contract_attachment(request.FILES.get("file"))
        document_type = str(request.data.get("document_type") or "").strip()
        if len(document_type) > 80:
            raise ValidationError({"document_type": "نوع مدرک حداکثر ۸۰ نویسه است."})
        attachment = models.ContractAttachment.objects.create(
            contract=contract,
            document_type=document_type,
            file=upload,
            filename=upload.name,
            uploaded_by=request.user,
        )
        return Response(serializers.ContractAttachmentSerializer(attachment).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get", "post"], url_path="amendments")
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.amendments")
    def amendments(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        contract = self.get_object()
        require_general_manager(request.user)
        if request.method == "GET":
            return Response(serializers.ContractAmendmentSerializer(contract.amendments.all(), many=True).data)
        amendment = inquiry_workflow.create_amendment(contract.pk, request.user, request.data)
        return Response(serializers.ContractAmendmentSerializer(amendment).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.add_amendment")
    def add_amendment(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_general_manager(request.user)
        amendment = inquiry_workflow.create_amendment(self.get_object().pk, request.user, request.data)
        return Response(serializers.ContractAmendmentSerializer(amendment).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.finalize")
    def finalize(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_general_manager(request.user)
        contract, _ = inquiry_workflow.finalize_contract(self.get_object().pk, request.user, request.data)
        return Response(serializers.ContractSerializer(contract).data)


class CommissionPolicyViewSet(CrmBase):
    read_permissions = ("finance.view", "finance.policy")
    default_write_permissions = ("finance.policy",)
    boundary_permission = "finance.policy"
    allow_create = True
    search_fields = ("name", "deal_type__display_name", "status")
    list_filter_fields = {"status": "status", "deal_type": "deal_type_id"}
    serializer_class = serializers.CommissionPolicySerializer
    queryset = models.CommissionPolicyVersion.objects.all()

    def get_queryset(self):
        if not (
            has_permission(self.request.user, "finance.view")
            or has_permission(self.request.user, "finance.policy")
            or user_is_general_manager(self.request.user)
        ):
            return super().get_queryset().none()
        return super().get_queryset()

    @action(detail=False, methods=["get"])
    def options(self, request):
        if not (has_permission(request.user, "finance.view") or has_permission(request.user, "finance.policy")):
            raise PermissionDenied("شما به تنظیمات کمیسیون دسترسی ندارید.")
        from .services.commission_policy import role_options, beneficiary_options
        return Response({"roles": role_options(), "beneficiaries": beneficiary_options(request.user)})

    def perform_create(self, serializer):
        require_permission(self.request.user, "finance.policy")
        serializer.save(
            created_by=self.request.user,
            status=models.CommissionPolicyVersion.Status.DRAFT,
            effective_from=None,
        )

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.commission_policy.publish")
    def publish(self, request, pk=None):
        require_permission(request.user, "finance.policy")
        policy = models.CommissionPolicyVersion.objects.select_for_update().get(
            pk=self.get_object().pk
        )
        if policy.status == models.CommissionPolicyVersion.Status.PUBLISHED:
            return Response(serializers.CommissionPolicySerializer(policy).data)
        if policy.status != models.CommissionPolicyVersion.Status.DRAFT:
            raise ValidationError({"status": "سیاست بایگانی‌شده قابل انتشار نیست."})
        parameters = policy.parameters
        if not isinstance(parameters, dict):
            raise ValidationError({"parameters": "پارامترهای سیاست باید یک شیء معتبر باشند."})
        if policy.calculation_method == models.CommissionPolicyVersion.CalculationMethod.PERCENT:
            percent = _finite_decimal(parameters.get("percent", "0"), "parameters")
            if percent <= 0 or percent > 100:
                raise ValidationError({"parameters": "درصد سیاست باید بیشتر از صفر و حداکثر ۱۰۰ باشد."})
        elif policy.calculation_method == models.CommissionPolicyVersion.CalculationMethod.FLAT:
            flat_amount = _finite_decimal(parameters.get("flat_amount", "0"), "parameters")
            if flat_amount <= 0:
                raise ValidationError({"parameters": "مبلغ ثابت سیاست باید مثبت باشد."})
        else:
            raise ValidationError({"calculation_method": "روش محاسبه سیاست معتبر نیست."})
        from .services.commission_policy import validate_policy_shares_and_limits
        validate_policy_shares_and_limits(parameters)
        policy.status = models.CommissionPolicyVersion.Status.PUBLISHED
        policy.effective_from = policy.effective_from or timezone.now()
        policy.save(update_fields=["status", "effective_from"])
        return Response(serializers.CommissionPolicySerializer(policy).data)


class CommissionViewSet(CrmBase):
    default_write_permissions = ("finance.manage",)
    read_permissions = ("finance.view",)
    boundary_permission = "finance.view"
    search_fields = ("contract__contract_number", "debtor_contact__full_name", "status")
    list_filter_fields = {"status": "status"}
    serializer_class = serializers.CommissionSerializer
    queryset = models.Commission.objects.all().prefetch_related("shares", "allocations")

    def get_queryset(self):
        if not (
            has_permission(self.request.user, "finance.view")
            or user_is_general_manager(self.request.user)
        ):
            return super().get_queryset().none()
        return super().get_queryset().filter(
            pk__in=scoped_commission_queryset(self.request.user).values("pk")
        )

    @action(detail=False, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.commission.create")
    def create_from_contract(self, request):
        contract = get_object_or_404(
            scoped_contract_queryset(request.user)
            .select_for_update(of=("self",))
            .select_related("deal__property_file"),
            pk=request.data.get("contract"),
            status=models.Contract.Status.FINALIZED,
        )
        debtor = get_object_or_404(
            models.Contact.objects.filter(pk__in=contract.parties.values("contact_id")),
            pk=request.data.get("debtor_contact"),
        )
        created = services.finance_workflow.create_commission(
            contract,
            debtor,
            request.user,
            {
                "policy_version": request.data.get("policy_version"),
                "calculation_mode": request.data.get("calculation_mode"),
                "agreed_amount": request.data.get("agreed_amount"),
                "agreement_reason": request.data.get("agreement_reason"),
                "role_shares": request.data.get("role_shares"),
                "base_amount": request.data.get("base_amount"),
                "final_amount": request.data.get("final_amount"),
                "due_at": _parse_datetime(request.data.get("due_at"), "due_at"),
                "shares": request.data.get("shares") or [],
                "beneficiaries": request.data.get("beneficiaries") or [],
            },
        )
        return Response(serializers.CommissionSerializer(created).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.commission.complete_manual")
    def complete_manual(self, request, pk=None):
        commission = self.get_queryset().select_for_update().get(pk=self.get_object().pk)
        services.finance_workflow.complete_manual_commission(commission, request.user, request.data)
        return Response(serializers.CommissionSerializer(commission).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.commission.beneficiaries")
    def set_beneficiaries(self, request, pk=None):
        commission = self.get_queryset().select_for_update().get(pk=self.get_object().pk)
        services.finance_workflow.set_commission_beneficiaries(commission, request.user, request.data)
        return Response(serializers.CommissionSerializer(commission).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.commission.approve")
    def approve(self, request, pk=None):
        commission = scoped_commission_queryset(request.user).select_for_update().filter(
            pk=self.get_object().pk
        ).first()
        if commission is None:
            raise PermissionDenied("شما به این مطالبه دسترسی ندارید.")
        services.finance_workflow.approve_commission(commission, request.user, request.data)
        return Response(serializers.CommissionSerializer(commission).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.commission.cancel")
    def cancel(self, request, pk=None):
        commission = self.get_queryset().select_for_update().get(pk=self.get_object().pk)
        services.finance_workflow.cancel_commission(commission, request.user, request.data)
        return Response(serializers.CommissionSerializer(commission).data)

    @action(detail=True, methods=["get"])
    @convert_errors
    def receipt(self, request, pk=None):
        from .services.commission_receipt import commission_receipt
        return Response(commission_receipt(self.get_object()))


class PaymentViewSet(CrmBase):
    default_write_permissions = ("finance.manage",)
    read_permissions = ("finance.view",)
    boundary_permission = "finance.view"
    allow_create = True
    search_fields = ("contact__full_name", "user__username", "status", "direction")
    list_filter_fields = {"status": "status", "direction": "direction"}
    serializer_class = serializers.PaymentSerializer
    queryset = models.Payment.objects.all().prefetch_related("allocations")

    def get_queryset(self):
        if not (
            has_permission(self.request.user, "finance.view")
            or user_is_general_manager(self.request.user)
        ):
            return super().get_queryset().none()
        return super().get_queryset().filter(
            pk__in=scoped_payment_queryset(self.request.user).values("pk")
        )

    @convert_errors
    @transaction.atomic
    def perform_create(self, serializer):
        payment = services.finance_workflow.record_payment(self.request.user, serializer.validated_data)
        serializer.instance = payment

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.payment.reverse")
    def reverse(self, request, pk=None):
        original = models.Payment.objects.select_for_update().get(pk=self.get_object().pk)
        reversal = services.finance_workflow.reverse_payment(original, request.user)
        return Response(serializers.PaymentSerializer(reversal).data, status=status.HTTP_201_CREATED)


class PropertyCrmViewSet(CrmBase):
    read_permissions = ("property.view",)
    search_fields = ("title", "internal_code", "address", "neighborhood", "description")
    list_filter_fields = {
        "status": "status",
        "review_status": "review_status",
        "district": "district_id",
        "property_type": "property_type",
        "consultant": "consultant_id",
    }
    queryset = Property.objects.all()

    def get_serializer_class(self):
        from apps.properties.serializers import PropertyListSerializer, PropertySerializer

        return PropertyListSerializer if self.action == "list" else PropertySerializer

    def get_queryset(self):
        from django.db.models import Prefetch

        qs = (
            scoped_property_queryset(self.request.user)
            .select_related(
                "consultant",
                "property_type_ref",
                "property_usage",
                "district",
                "district__city",
                "district__city__province",
                "registration_case",
                "registration_case__appraisal",
            )
            .prefetch_related(
                Prefetch(
                    "contact_links",
                    queryset=models.PropertyParty.objects.select_related("contact").prefetch_related("contact__phones"),
                ),
                "images",
                "property_files__deal_type",
                "consultant__groups",
            )
        )
        responsibility = (self.request.query_params.get("responsibility") or "").strip().lower()
        if responsibility == "mine":
            from apps.crm.services.supply_access import own_property_scope
            qs = qs.filter(own_property_scope(self.request.user))
        return qs

    @action(detail=True, methods=["get", "post"], url_path="listings")
    @convert_errors
    def listings(self, request, pk=None):
        prop = self.get_object()
        from apps.listings.serializers import PropertyFileSerializer

        if request.method == "GET":
            require_permission(request.user, "listing.view")
            items = scoped_property_file_queryset(request.user).filter(property=prop).exclude(status=PropertyFile.Status.ARCHIVED).select_related("deal_type", "deal_type_version")
            return Response(PropertyFileSerializer(items, many=True, context=self.get_serializer_context()).data)
        with transaction.atomic():
            listing = services.save_listing(request.user, request.data, property_obj=prop)
        return Response(
            PropertyFileSerializer(listing, context=self.get_serializer_context()).data,
            status=status.HTTP_200_OK,
        )


class PropertyFileCrmViewSet(CrmBase):
    write_permissions = {name: ("listing.create",) for name in (
        "create", "save_property_file", "save_property_file_underscore",
        "save_listing_hyphen", "save_listing_underscore",
    )}
    write_permissions = {**write_permissions, "referral": ("property_file.assign",), "pause_supply": ("listing.status",)}
    default_write_permissions = ("listing.edit",)
    public_read_actions = ()
    read_permissions = ("listing.view",)
    allow_create = True
    allow_update = True
    search_fields = ("title", "description", "property__title", "property__neighborhood", "property__internal_code")
    list_filter_fields = {"status": "status", "deal_type": "deal_type_id", "property": "property_id"}
    queryset = PropertyFile.objects.all().select_related("property", "deal_type", "deal_type_version")

    def get_serializer_class(self):
        from apps.listings.serializers import PropertyFileSerializer

        return PropertyFileSerializer

    def get_queryset(self):
        user = self.request.user
        # The entry guard checks the action's grant. Scope must not additionally
        # require a read/create grant when editing with an explicit write grant.
        qs = scoped_property_file_queryset(user).select_related("property", "deal_type", "deal_type_version")
        responsibility = (self.request.query_params.get("responsibility") or "").strip().lower()
        if responsibility == "mine":
            qs = qs.filter(assigned_to_id=user.pk)
        return qs

    @action(detail=True, methods=["get", "post"])
    @convert_errors
    @idempotent_action("crm.property_file.referral")
    def referral(self, request, pk=None):
        from .services.range_routing import visible_routes, route_payload, decide_route
        listing = self.get_object()
        routes = visible_routes(request.user).filter(listing=listing, criteria_active=True).order_by('pk')
        if request.method == 'GET':
            return Response([route_payload(row, request.user) for row in routes])
        route = get_object_or_404(routes)
        version = _integer(request.data.get('version'), 'version', minimum=1, maximum=2147483647)
        if version is None:
            raise ValidationError({'version': 'نسخه ارجاع الزامی است؛ اطلاعات را تازه کنید.'})
        route = decide_route(route.pk, request.user,
            version=version,
            sales_range_id=_integer(request.data.get('sales_range'), 'sales_range', minimum=1, maximum=9223372036854775807),
            assigned_to_id=_integer(request.data.get('assigned_to'), 'assigned_to', minimum=1, maximum=9223372036854775807))
        return Response(route_payload(route, request.user))

    @action(detail=True, methods=["post"], url_path="pause-supply")
    @convert_errors
    @idempotent_action("crm.property_file.pause_supply")
    def pause_supply(self, request, pk=None):
        from .services.case_supply_referrals import pause_referred_supply
        from .services.range_routing import visible_routes, route_payload
        listing = self.get_object()
        route = get_object_or_404(visible_routes(request.user).filter(listing=listing, criteria_active=True))
        version = _integer(request.data.get('version'), 'version', minimum=1, maximum=2147483647)
        pause_referred_supply(route, request.user, version=version)
        route.refresh_from_db()
        return Response(route_payload(route, request.user))

    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.listing.create")
    def create(self, request, *args, **kwargs):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        from apps.listings.serializers import PropertyFileSerializer

        listing = services.save_listing(request.user, request.data)
        return Response(
            PropertyFileSerializer(listing, context=self.get_serializer_context()).data,
            status=status.HTTP_201_CREATED,
        )

    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.listing.update")
    def partial_update(self, request, *args, **kwargs):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        from apps.listings.serializers import PropertyFileSerializer

        instance = self.get_object()
        listing = services.save_listing(request.user, request.data, listing_instance=instance)
        return Response(PropertyFileSerializer(listing, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    @action(detail=True, methods=["get"], url_path="price-history")
    def price_history(self, request, pk=None):
        instance = self.get_object()
        items = instance.price_history.select_related("changed_by").order_by("-created_at", "-pk")
        return Response(
            [
                {
                    "id": row.pk,
                    "sale_price": str(row.sale_price) if row.sale_price is not None else None,
                    "deposit": str(row.deposit) if row.deposit is not None else None,
                    "monthly_rent": str(row.monthly_rent) if row.monthly_rent is not None else None,
                    "price_details": row.price_details or {},
                    "changed_by": row.changed_by_id,
                    "changed_by_name": (staff_display_name(row.changed_by))
                    if row.changed_by
                    else "سامانه",
                    "changed_at": row.created_at,
                    "created_at": row.created_at,
                }
                for row in items
            ]
        )

    @action(detail=False, methods=["post"], url_path="save-property-file")
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.property_file.save")
    def save_property_file(self, request):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        from apps.listings.serializers import PropertyFileSerializer

        listing = services.save_listing(request.user, request.data)
        return Response(PropertyFileSerializer(listing, context=self.get_serializer_context()).data)

    @action(detail=False, methods=["post"], url_path="save_property_file")
    def save_property_file_underscore(self, request):
        return self.save_property_file(request)

    @action(detail=False, methods=["post"], url_path="save-listing")
    def save_listing_hyphen(self, request):
        return self.save_property_file(request)

    @action(detail=False, methods=["post"], url_path="save_listing")
    def save_listing_underscore(self, request):
        return self.save_property_file(request)

    @action(detail=False, methods=["get"])
    @convert_errors
    def explore(self, request):
        qs = services.explore_listings_queryset(request.query_params)
        page = self.paginate_queryset(qs)
        items = page if page is not None else qs[:200]
        data = serializers.ExploreListingSerializer(items, many=True, context=self.get_serializer_context()).data
        return self.get_paginated_response(data) if page is not None else Response(data)


class ExploreCrmViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAuthenticated]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        require_permission(request.user, "listing.view")
    serializer_class = serializers.ExploreListingSerializer
    pagination_class = CrmListPagination

    def get_queryset(self):
        return services.explore_listings_queryset(self.request.query_params)

    @convert_errors
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)


class PropertyReviewQueueViewSet(CrmBase):
    read_permissions = ("property.review_decide",)
    default_write_permissions = ("property.review_decide",)
    permission_map = {
        "list": "crm.property.review",
        "retrieve": "crm.property.review",
        "decide": "crm.property.review",
    }
    search_fields = (
        "property__title",
        "property__internal_code",
        "registration_request__code",
        "registration_request__property_title",
        "submitted_by__username",
    )
    list_filter_fields = {"decision": "decision", "property": "property_id"}
    serializer_class = serializers.PropertyReviewSerializer
    queryset = models.PropertyReview.objects.all().select_related(
        "property",
        "property__district",
        "property__district__city",
        "property__property_type_ref",
        "property__consultant",
        "registration_request",
        "registration_request__sales_range",
        "registration_request__assigned_to",
        "registration_request__appraisal",
        "submitted_by",
        "reviewed_by",
    )

    def get_queryset(self):
        user = self.request.user
        managed_ids = services.managed_sales_range_ids(user)
        if not user_is_general_manager(user) and not managed_ids:
            if user.role == UserRole.RANGE_MANAGER:
                return super().get_queryset().none()
            raise PermissionDenied("فقط مدیر رنج یا مدیر ارشد به صف تأیید ملک دسترسی دارد.")
        qs = super().get_queryset()
        if not user_is_general_manager(user):
            qs = qs.filter(registration_request__sales_range_id__in=managed_ids)
        decision = (self.request.query_params.get("decision") or "").strip().upper()
        if decision == "ALL":
            return qs
        if decision:
            return qs.filter(decision=decision)
        return qs.filter(decision=models.PropertyReview.Decision.PENDING)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.review.decide")
    def decide(self, request, pk=None):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        review_item = self.get_object()
        if not review_item.registration_request_id:
            raise ValidationError({"review": "این رکورد بررسی به پرونده ثبت ملک متصل نیست."})
        case = (
            models.PropertyRegistrationRequest.objects.select_for_update(of=("self",))
            .select_related("resulting_property")
            .get(pk=review_item.registration_request_id)
        )
        payload = dict(request.data)
        if "version" not in payload:
            payload["version"] = review_item.version
        decided = services.review_property(case, request.user, payload)
        return Response(serializers.PropertyReviewSerializer(decided).data)


class DashboardViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    @action(detail=False, methods=["get"])
    @convert_errors
    def actions(self, request):
        from .services.dashboard_actions import dashboard_actions
        response = Response(dashboard_actions(request.user, request.query_params))
        response["Cache-Control"] = "no-store"
        return response

    @action(detail=False, methods=["get"])
    @convert_errors
    def summary(self, request):
        require_permission(request.user, "analytics.view")
        return Response(services.pipeline_board.dashboard_summary(request.user, request.query_params))

    @action(detail=False, methods=["get"])
    @convert_errors
    def reports(self, request):
        return Response(services.pipeline_board.reports_bundle(request.user, request.query_params))


class ReportsViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    @convert_errors
    def list(self, request):
        if not any(has_permission(request.user, code) for code in ("report.view", "analytics.view", "finance.view")):
            raise PermissionDenied("شما مجوز مشاهده گزارش‌ها را ندارید.")
        return Response(services.pipeline_board.reports_bundle(request.user, request.query_params))


class PipelinesViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def list(self, request):
        require_permission(request.user, "pipeline.view")
        return Response({"available": services.pipeline_board.pipeline_definitions(request.user)})

    @action(detail=False, methods=["get"], url_path=r"(?P<kind>[a-z]+)")
    @convert_errors
    def board(self, request, kind=None):
        require_permission(request.user, "pipeline.view")
        filters = {
            "assignee": request.query_params.get("assignee", ""),
            "scope": request.query_params.get("scope", ""),
            "deal_type": request.query_params.get("deal_type", ""),
            "priority": request.query_params.get("priority", ""),
            "search": request.query_params.get("search", ""),
            "mine": request.query_params.get("mine", ""),
            "unassigned": request.query_params.get("unassigned", ""),
            "overdue": request.query_params.get("overdue", ""),
        }
        return Response(services.pipeline_board.pipeline_board(request.user, kind, filters))


class FinanceViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def _guard(self, request):
        if not has_permission(request.user, "finance.view"):
            raise PermissionDenied("شما به بخش مالی دسترسی ندارید.")

    @action(detail=False, methods=["get"])
    @convert_errors
    def overview(self, request):
        self._guard(request)
        return Response(services.finance_workflow.finance_overview(request.user))

    @action(detail=False, methods=["get"], url_path=r"contracts/(?P<contract_id>-?[0-9]+)")
    @convert_errors
    def contract(self, request, contract_id=None):
        self._guard(request)
        if int(contract_id) < 0:
            commission = get_object_or_404(scoped_commission_queryset(request.user).select_related("result_deal__inquiry", "result_deal__property_file__deal_type"), result_deal_id=-int(contract_id))
            return Response(services.finance_workflow.finance_result_detail(commission, request.user))
        contract = get_object_or_404(scoped_contract_queryset(request.user), pk=contract_id)
        return Response(services.finance_workflow.finance_contract_detail(contract, request.user))


class WorkflowSettingsViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    @staticmethod
    def _visible_settings(data, user):
        result = dict(data)
        if not has_permission(user, 'automation.manage'):
            for field in ['automation_preferences', 'automation_catalog', 'automatic_followups_enabled', 'automatic_tasks_enabled']:
                result.pop(field, None)
        if not has_permission(user, 'notification.manage'):
            for field in ['notification_preferences', 'notification_catalog', 'listing_sms_title_template']:
                result.pop(field, None)
        if not has_permission(user, "ai.manage"):
            result.pop("staff_ai_refresh_hours", None)
        return result

    @action(detail=False, methods=['get', 'patch'])
    @convert_errors
    def notifications(self, request):
        if not (has_permission(request.user, 'notification.manage') or has_permission(request.user, 'automation.manage')):
            raise PermissionDenied('شما به این بخش دسترسی ندارید.')
        writable = {'automation_preferences', 'listing_sms_title_template', 'notification_preferences', 'automatic_followups_enabled', 'automatic_tasks_enabled'}
        if request.method == 'PATCH' and set(request.data) - writable:
            raise ValidationError({'detail': 'این صفحه فقط تنظیمات اعلانات و خودکارسازی را تغییر می‌دهد.'})
        if request.method == 'PATCH':
            if {'automation_preferences', 'automatic_followups_enabled', 'automatic_tasks_enabled'} & set(request.data):
                require_permission(request.user, 'automation.manage')
            if {'listing_sms_title_template', 'notification_preferences'} & set(request.data):
                require_permission(request.user, 'notification.manage')
        if request.method == 'GET':
            return Response(self._visible_settings(serializers.WorkflowNotificationsSerializer(models.WorkflowSettings.load()).data, request.user))
        from .workflow_policy import locked_settings
        with transaction.atomic():
            instance = locked_settings()
            serializer = serializers.WorkflowNotificationsSerializer(instance, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save(updated_by=request.user)
            return Response(self._visible_settings(serializer.data, request.user))

    @action(detail=False, methods=["get", "patch", "put"])
    @convert_errors
    def current(self, request):
        require_permission(request.user, "workflow.manage")
        if request.method in {'PATCH', 'PUT'}:
            if 'staff_ai_refresh_hours' in request.data:
                require_permission(request.user, 'ai.manage')
            if {'automation_preferences', 'automatic_followups_enabled', 'automatic_tasks_enabled'} & set(request.data):
                require_permission(request.user, 'automation.manage')
            if {'listing_sms_title_template', 'notification_preferences'} & set(request.data):
                require_permission(request.user, 'notification.manage')
        instance = models.WorkflowSettings.load()
        if request.method == "GET":
            return Response(self._visible_settings(serializers.WorkflowSettingsSerializer(instance).data, request.user))
        from .workflow_policy import locked_settings
        with transaction.atomic():
            instance = locked_settings()
            serializer = serializers.WorkflowSettingsSerializer(instance, data=request.data, partial=request.method == "PATCH")
            serializer.is_valid(raise_exception=True)
            serializer.save(updated_by=request.user)
            return Response(self._visible_settings(serializer.data, request.user))

    @action(detail=False, methods=["get"])
    def policy(self, request):
        from .workflow_policy import cached_settings
        policy = cached_settings()
        return Response({field: getattr(policy, field) for field in (
            "auto_accept_property_leads", "auto_accept_inquiries", "default_assignment_due_days"
        )})


def require_template_manager(user):
    require_permission(user, "contract_template.manage")


class ContractTermsTemplateViewSet(CrmBase):
    allow_create = True
    allow_update = True
    serializer_class = serializers.ContractTermsTemplateSerializer
    queryset = models.ContractTermsTemplate.objects.select_related("deal_type").all().order_by("deal_type__sort_order", "pk")

    def get_queryset(self):
        require_template_manager(self.request.user)
        return super().get_queryset()

    def perform_create(self, serializer):
        require_template_manager(self.request.user)
        serializer.save()

    def perform_update(self, serializer):
        require_template_manager(self.request.user)
        serializer.save()

    @action(detail=False, methods=["post"])
    @convert_errors
    @transaction.atomic
    def configuration(self, request):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        require_template_manager(request.user)
        from .services.contract_configuration import validate_general_terms, configuration_data
        from .services.contract_layout import validate_layout
        version_id = _integer(request.data.get("version_id"), "version_id", minimum=1)
        revision = _integer(request.data.get("revision"), "revision", minimum=0)
        version = get_object_or_404(DealTypeVersion.objects.select_for_update(), pk=version_id)
        config = models.ContractVersionConfiguration.objects.filter(deal_type_version=version).first()
        if revision != (config.revision if config else 0):
            return Response({"detail":"این تنظیمات هم‌زمان تغییر کرده است؛ صفحه را تازه کنید."}, status=409)
        result_only = request.data.get("result_only", config.result_only if config else False)
        if type(result_only) is not bool:
            raise ValidationError({"result_only": "فقط ثبت نتیجه باید روشن یا خاموش باشد."})
        layout = validate_layout(request.data.get("layout"))
        general = {} if layout.get("document") else validate_general_terms(request.data.get("general_terms"))
        from .services.company_contract_text import bind_company_name, company_name
        name = company_name()
        layout = bind_company_name(layout, name)
        general = bind_company_name(general, name)
        if config:
            config.result_only=result_only
            config.layout=layout
            config.general_terms=general
            config.revision+=1
            config.save(update_fields=["result_only","layout","general_terms","revision","updated_at"])
        else:
            models.ContractVersionConfiguration.objects.create(deal_type_version=version,result_only=result_only,layout=layout,general_terms=general)
        from django.db.models import QuerySet
        QuerySet(model=DealTypeVersion).filter(pk=version.pk).update(updated_at=timezone.now())
        from apps.basics.definition_cache import bump_revision
        bump_revision()
        version.refresh_from_db()
        return Response(configuration_data(version))

    @action(detail=False, methods=["get"])
    def catalog(self, request):
        require_template_manager(request.user)
        from .services.contract_configuration import configuration_data
        from .services.contract_terms_defaults import default_general_terms
        templates = {row.deal_type_id:row for row in self.get_queryset()}
        from .services.company_contracts import SOURCE_NAMES
        rows = []
        for deal_type in DealType.objects.all().order_by('sort_order','pk'):
            template = templates.get(deal_type.pk)
            defaults = default_general_terms(None) or {}
            from .services.contract_layout import layout_for_version, default_layout
            version = deal_type.versions.filter(status="PUBLISHED").order_by("-version_number").first()
            layout = layout_for_version(version) if version else default_layout(None)
            rows.append({
                'deal_type':deal_type.pk, 'deal_type_name':deal_type.display_name,
                'id':template.pk if template else None,
                'title':template.title if template else '', 'body':template.body if template else '',
                'body_document':template.body_document if template else {},
                'section_templates':template.section_templates if template else {},
                'layout':layout,
                'versions':[configuration_data(item,template) for item in deal_type.versions.all().select_related("contract_configuration").order_by("-version_number")],
                'is_active':template.is_active if template else True,
                'default_title':defaults.get('title',''), 'default_body':defaults.get('body',''),
            })
        return Response(rows)
