from datetime import timedelta
from decimal import Decimal, InvalidOperation

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import MethodNotAllowed, PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import SalesRange, ScopeMembership, ScopeTransferHistory, User, UserRole
from apps.accounts.permissions import has_permission, require_permission, user_is_general_manager
from apps.accounts.scoping import team_user_ids
from apps.basics.models import DealType, DealTypeFamily, DealTypeVersion, District, PropertyType, PropertyUsage
from apps.listings.models import PropertyFile, PropertyFilePriceHistory
from apps.properties.models import Property
from apps.tasks.models import Task

from . import models, serializers, services
from .files import validate_contract_attachment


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


def scoped_deal_queryset(user):
    qs = models.Deal.objects.all()
    if user_is_general_manager(user):
        return qs
    ids = services.scope_team_ids(user)
    if ids is None:
        return qs
    return qs.filter(
        Q(assigned_to_id__in=ids)
        | Q(introduction__buyer_consultant_id__in=ids)
        | Q(introduction__seller_consultant_id__in=ids)
    ).distinct()


def active_scope_listings_queryset(user):
    qs = PropertyFile.objects.filter(
        status=PropertyFile.Status.ACTIVE,
        property__review_status=Property.ReviewStatus.APPROVED,
    )
    if user_is_general_manager(user):
        return qs
    ids = services.scope_team_ids(user)
    if ids is None:
        return qs
    sales_range_ids = services.user_sales_range_ids(user) or set()
    scope = Q(assigned_to_id__in=ids) | Q(property__consultant_id__in=ids)
    if sales_range_ids:
        scope |= Q(property__registration_case__sales_range_id__in=sales_range_ids)
    return qs.filter(scope).distinct()


def scoped_property_file_queryset(user):
    qs = PropertyFile.objects.all()
    if user_is_general_manager(user):
        return qs
    ids = services.scope_team_ids(user)
    if ids is None:
        return qs
    managed_ids = services.managed_sales_range_ids(user) or set()
    scope = Q(assigned_to_id__in=ids) | Q(property__consultant_id__in=ids)
    if managed_ids:
        scope |= Q(property__registration_case__sales_range_id__in=managed_ids)
    return qs.filter(scope).distinct()


scoped_listing_queryset = scoped_property_file_queryset


def scoped_property_queryset(user):
    qs = Property.objects.all()
    if user_is_general_manager(user):
        return qs
    ids = services.scope_team_ids(user)
    if ids is None:
        return qs
    managed_ids = services.managed_sales_range_ids(user) or set()
    scope = (
        Q(consultant_id__in=ids)
        | Q(registration_case__created_by_id__in=ids)
        | Q(registration_case__assigned_to_id__in=ids)
    )
    if managed_ids:
        scope |= Q(registration_case__sales_range_id__in=managed_ids)
    return qs.filter(scope).distinct()


def user_has_company_finance(user):
    return user_is_general_manager(user) or getattr(user, "role", "") == UserRole.FINANCE


def scoped_commission_queryset(user):
    qs = models.Commission.objects.all()
    if user_has_company_finance(user):
        return qs
    return qs.filter(contract__deal__in=scoped_deal_queryset(user)).distinct()


def scoped_payment_queryset(user):
    qs = models.Payment.objects.all()
    if user_has_company_finance(user):
        return qs
    commissions = scoped_commission_queryset(user)
    return qs.filter(
        Q(allocations__commission__in=commissions)
        | Q(allocations__commission_share__commission__in=commissions)
    ).distinct()


def scoped_contract_queryset(user):
    qs = models.Contract.objects.all()
    if user_is_general_manager(user):
        return qs
    qs = qs.filter(status=models.Contract.Status.FINALIZED)
    if getattr(user, "role", "") == UserRole.FINANCE:
        return qs
    return qs.filter(deal__in=scoped_deal_queryset(user)).distinct()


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
    if role not in models.DealParticipant.Role.values:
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
    return participant


class ContactViewSet(CrmBase):
    def get_serializer_context(self):
        return {**super().get_serializer_context(), "visible_contact_ids": self.get_queryset().values_list("pk", flat=True)}

    allow_create = True
    allow_update = True
    search_fields = ("full_name", "national_code", "email", "phones__phone", "property_cases__code", "inquiries__code")
    serializer_class = serializers.ContactSerializer
    queryset = models.Contact.objects.all().prefetch_related("phones")

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user_is_general_manager(user) or has_permission(user, "contact.view"):
            ids = services.scope_team_ids(user)
            if ids is None:
                return qs
            return qs.filter(
                Q(created_by_id__in=ids)
                | Q(property_cases__assigned_to_id__in=ids)
                | Q(inquiries__assigned_to_id__in=ids)
                | Q(property_links__property__consultant_id__in=ids)
            ).distinct()
        return qs.none()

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
        contact = self.get_object()
        property_cases = models.PropertyRegistrationRequest.objects.filter(contact=contact).select_related("contact", "sales_range", "assigned_to")
        inquiries = models.Inquiry.objects.filter(contact=contact).select_related("contact", "sales_range", "assigned_to")
        visible_properties = scoped_property_queryset(request.user).values_list("pk", flat=True)
        parties = models.PropertyParty.objects.filter(contact=contact, property_id__in=visible_properties).select_related("property")
        return Response({
            "properties": [{"id": party.property_id, "title": party.property.title, "internal_code": party.property.internal_code, "role": party.role, "share_percent": party.share_percent, "is_primary": party.is_primary, "ended_at": party.ended_at} for party in parties],
            "property_cases": [
                {"id": item.pk, "type": "PROPERTY_CASE", "code": item.code, "status": item.status, "stage": pipeline_stage(item), "assigned_to": item.assigned_to.get_full_name() or item.assigned_to.username if item.assigned_to else "", "created_at": item.created_at}
                for item in property_cases if services.can_view_case(request.user, item)
            ],
            "inquiries": [
                {"id": item.pk, "type": "INQUIRY", "code": item.code, "status": item.status, "stage": pipeline_stage(item), "assigned_to": item.assigned_to.get_full_name() or item.assigned_to.username if item.assigned_to else "", "created_at": item.created_at}
                for item in inquiries if services.can_view_case(request.user, item)
            ],
        })

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contact.review_legacy")
    def review_legacy(self, request, pk=None):
        require_permission(request.user, "contact.manage")
        contact = self.get_object()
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


class ScopeMembershipViewSet(CrmBase):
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


class DealTypeVersionViewSet(CrmBase):
    allow_create = True
    search_fields = ("deal_type__name", "deal_type__display_name", "status", "family")
    list_filter_fields = {"status": "status", "deal_type": "deal_type_id"}
    serializer_class = serializers.DealTypeVersionSerializer
    queryset = DealTypeVersion.objects.all().select_related("deal_type")

    @action(detail=False, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.deal_types.create")
    def create_deal_type(self, request):
        require_permission(request.user, "dealtype.manage")
        name = str(request.data.get("name") or "").strip()
        display = str(request.data.get("display_name") or "").strip()
        family = request.data.get("family", DealTypeFamily.SALE)
        if not name or not display:
            raise ValidationError({"name": "نام سیستمی و نام نمایشی الزامی است."})
        if family not in DealTypeFamily.values:
            raise ValidationError({"family": "خانواده نوع معامله معتبر نیست."})
        if DealType.objects.filter(name=name).exists():
            raise ValidationError({"name": "این نام سیستمی قبلاً ثبت شده است."})
        financial_fields = request.data.get("financial_fields", [])
        required_roles = request.data.get("required_roles", [])
        rules = request.data.get("rules", {})
        if not isinstance(financial_fields, list) or not isinstance(required_roles, list) or not isinstance(rules, dict):
            raise ValidationError({"rules": "ساختار قواعد و فهرست فیلدها معتبر نیست."})
        deal_type = DealType.objects.create(name=name, display_name=display, family=family)
        version = DealTypeVersion.objects.create(
            deal_type=deal_type,
            version_number=1,
            family=family,
            financial_fields=financial_fields,
            required_roles=required_roles,
            rules=rules,
            created_by=request.user,
        )
        return Response(serializers.DealTypeVersionSerializer(version).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.deal_type_version.publish")
    def publish(self, request, pk=None):
        require_permission(request.user, "dealtype.manage")
        version = DealTypeVersion.objects.select_for_update().get(pk=self.get_object().pk)
        if version.status == DealTypeVersion.Status.PUBLISHED:
            return Response(serializers.DealTypeVersionSerializer(version).data)
        if version.status != DealTypeVersion.Status.DRAFT:
            raise ValidationError({"status": "نسخه بایگانی‌شده قابل انتشار نیست."})
        version.status = DealTypeVersion.Status.PUBLISHED
        version.published_at = timezone.now()
        version.save(update_fields=["status", "published_at", "updated_at"])
        return Response(serializers.DealTypeVersionSerializer(version).data)

    def perform_create(self, serializer):
        require_permission(self.request.user, "dealtype.manage")
        serializer.save(
            created_by=self.request.user,
            status=DealTypeVersion.Status.DRAFT,
            published_at=None,
        )

    def perform_update(self, serializer):
        require_permission(self.request.user, "dealtype.manage")
        if serializer.instance.status == DealTypeVersion.Status.PUBLISHED:
            raise ValidationError({"status": "نسخه منتشرشده قابل ویرایش نیست."})
        serializer.save()


class CaseMixin:
    def scoped_queryset(self, qs, permission_code="case.view"):
        user = self.request.user
        if user_is_general_manager(user):
            return qs
        if not has_permission(user, permission_code):
            return qs.none()
        ids = services.scope_team_ids(user)
        managed_ids = services.managed_sales_range_ids(user)
        q = Q(created_by=user) | Q(assigned_to=user)
        if managed_ids:
            q |= Q(sales_range_id__in=managed_ids)
        if ids:
            q |= Q(created_by_id__in=ids) | Q(assigned_to_id__in=ids)
        return qs.filter(q).distinct()

    def check_view(self, obj):
        if not services.can_view_case(self.request.user, obj):
            raise PermissionDenied("شما به این پرونده دسترسی ندارید.")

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
        services.accept_lead(obj, request.user, request.data)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.case.assign")
    def assign(self, request, pk=None):
        obj = self._locked_subject()
        self.check_view(obj)
        assignee = get_object_or_404(User, pk=request.data.get("assigned_to"))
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
                        "actor_name": (item.changed_by.get_full_name() or item.changed_by.username)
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
        events = []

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
            add(
                f"stage-{transition.pk}",
                "stage.changed",
                "مرحله تغییر کرد",
                transition.changed_at,
                f"{transition.from_stage or '—'} ← {transition.to_stage or '—'} · {transition.reason}",
                actor=(transition.changed_by.get_full_name().strip() or transition.changed_by.username)
                if transition.changed_by else "",
            )

        assignment_filter = {"property_case": obj} if is_property_case else {"inquiry": obj}
        for history in models.AssignmentHistory.objects.filter(**assignment_filter).select_related(
            "actor", "from_user", "to_user"
        ):
            people = []
            if history.from_user:
                people.append(f"از: {history.from_user.get_full_name().strip() or history.from_user.username}")
            if history.to_user:
                people.append(f"به: {history.to_user.get_full_name().strip() or history.to_user.username}")
            if history.reason:
                people.append(history.reason)
            add(
                f"assignment-{history.pk}",
                "assignment." + history.action.lower(),
                history.get_action_display(),
                history.created_at,
                " · ".join(people),
                actor=(history.actor.get_full_name().strip() or history.actor.username)
                if history.actor else "",
            )

        if is_property_case:
            reviews = models.PropertyReview.objects.filter(
                registration_request=obj
            ).select_related("submitted_by", "reviewed_by")
            for review in reviews:
                add(
                    f"review-submitted-{review.pk}",
                    "review.submitted",
                    "نسخه برای بررسی ارسال شد",
                    review.submitted_at,
                    f"نسخه {review.version}",
                    actor=(review.submitted_by.get_full_name().strip() or review.submitted_by.username)
                    if review.submitted_by else "",
                )
                if review.reviewed_at:
                    add(
                        f"review-decided-{review.pk}",
                        "review.decided",
                        review.get_decision_display(),
                        review.reviewed_at,
                        review.reason,
                        actor=(review.reviewed_by.get_full_name().strip() or review.reviewed_by.username)
                        if review.reviewed_by else "",
                    )

        task_filter = {"property_case": obj} if is_property_case else {"inquiry": obj}
        for task in Task.objects.filter(**task_filter).select_related("assigned_to"):
            add(
                f"task-{task.pk}",
                "task",
                task.title,
                task.updated_at,
                task.description or task.note,
                status=task.get_status_display(),
                due=task.due_date,
                assigned_to=(task.assigned_to.get_full_name().strip() or task.assigned_to.username)
                if task.assigned_to else "",
            )

        from apps.followups.models import FollowUp
        for followup in FollowUp.objects.filter(**task_filter).select_related("consultant"):
            add(
                f"followup-{followup.pk}",
                "followup",
                followup.title,
                followup.updated_at,
                followup.outcome or followup.notes or "",
                status=followup.get_status_display(),
                due=followup.scheduled_at,
                assigned_to=followup.consultant_name,
            )

        if not is_property_case:
            for introduction in models.Introduction.objects.filter(inquiry=obj).select_related("property_file"):
                add(
                    f"introduction-{introduction.pk}",
                    "introduction",
                    f"فایل معرفی شد: {introduction.property_file.title}",
                    introduction.created_at,
                    introduction.feedback,
                    status=introduction.get_status_display(),
                )
                for viewing in introduction.viewings.all().select_related("assigned_to"):
                    add(
                        f"viewing-{viewing.pk}",
                        "viewing",
                        "بازدید برنامه‌ریزی شد",
                        viewing.completed_at or viewing.scheduled_at,
                        viewing.notes,
                        status=viewing.get_result_display(),
                        due=viewing.scheduled_at,
                        assigned_to=(viewing.assigned_to.get_full_name().strip() or viewing.assigned_to.username)
                        if viewing.assigned_to else "",
                    )
            for deal in models.Deal.objects.filter(inquiry=obj).select_related("contract"):
                add(
                    f"deal-{deal.pk}",
                    "deal",
                    "مذاکره",
                    deal.closed_at or deal.started_at,
                    deal.closure_reason or deal.result_notes,
                    status=deal.get_stage_display(),
                )
                contract = getattr(deal, "contract", None)
                if contract:
                    add(
                        f"contract-{contract.pk}",
                        "contract",
                        f"قرارداد {contract.contract_number}",
                        contract.finalized_at or contract.created_at,
                        "",
                        status=contract.get_status_display(),
                    )

        events.sort(key=lambda item: item["at"], reverse=True)
        page = self.paginate_queryset(events)
        return self.get_paginated_response(page) if page is not None else Response(events)

    @action(detail=False, methods=["get"])
    def inbox(self, request):
        user = request.user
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
            if obj.lead_status == models.LeadStatus.PENDING and (user_is_general_manager(user) or services.can_manage_sales_range(user, obj.sales_range_id)):
                kind = "LEAD_ACCEPTANCE"
            elif obj.acceptance_status == models.AcceptanceStatus.PENDING and obj.assigned_to_id == user.pk:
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


def pipeline_stage(obj):
    if obj.status == models.CaseStatus.COMPLETED:
        return "COMPLETED"
    if obj.status in (models.CaseStatus.CLOSED, models.CaseStatus.DUPLICATE):
        return obj.status
    if obj.lead_status != models.LeadStatus.ACCEPTED:
        return "LEAD"
    if obj.acceptance_status == models.AcceptanceStatus.UNASSIGNED:
        return "ASSIGNMENT"
    if obj.acceptance_status in (models.AcceptanceStatus.PENDING, models.AcceptanceStatus.WITHDRAWAL_PENDING):
        return "ACCEPTANCE"
    if isinstance(obj, models.Inquiry):
        if obj.deals.filter(stage=models.Deal.Stage.FINALIZED).exists():
            return "COMPLETED"
        if obj.deals.filter(
            stage__in=[models.Deal.Stage.NEGOTIATION, models.Deal.Stage.AGREED]
        ).exists():
            return "NEGOTIATION"
        if obj.introductions.filter(viewings__isnull=False).exists():
            return "VIEWING"
        if obj.introductions.filter(status=models.Introduction.Status.OPEN).exists():
            return "INTRODUCTION"
        return "NEEDS"
    prop = obj.resulting_property
    if prop and prop.review_status == Property.ReviewStatus.APPROVED:
        return "LISTING"
    if prop and prop.review_status == Property.ReviewStatus.PENDING:
        return "REVIEW"
    return "APPRAISAL"


class PropertyCaseViewSet(CaseMixin, CrmBase):
    allow_create = True
    search_fields = (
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
            "desired_deal_types",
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
        if stage == "closed":
            qs = qs.filter(closed_q)
        elif stage == "reception":
            qs = qs.exclude(closed_q).filter(lead_status=models.LeadStatus.PENDING)
        elif stage == "assignment":
            qs = qs.exclude(closed_q).filter(lead_status=models.LeadStatus.ACCEPTED).filter(
                Q(acceptance_status__in=(models.AcceptanceStatus.UNASSIGNED, models.AcceptanceStatus.REJECTED))
                | Q(assigned_to__isnull=True)
            )
        elif stage == "acceptance":
            qs = qs.exclude(closed_q).filter(
                lead_status=models.LeadStatus.ACCEPTED,
                acceptance_status=models.AcceptanceStatus.PENDING,
                assigned_to__isnull=False,
            )
        elif stage == "review":
            qs = qs.exclude(closed_q).filter(
                lead_status=models.LeadStatus.ACCEPTED,
                acceptance_status__in=(models.AcceptanceStatus.ACCEPTED, models.AcceptanceStatus.WITHDRAWAL_PENDING),
                resulting_property__review_status=Property.ReviewStatus.PENDING,
            )
        elif stage == "listing":
            qs = qs.exclude(closed_q).filter(
                lead_status=models.LeadStatus.ACCEPTED,
                acceptance_status__in=(models.AcceptanceStatus.ACCEPTED, models.AcceptanceStatus.WITHDRAWAL_PENDING),
                resulting_property__review_status=Property.ReviewStatus.APPROVED,
            )
        elif stage == "appraisal":
            qs = qs.exclude(closed_q).filter(
                lead_status=models.LeadStatus.ACCEPTED,
                acceptance_status__in=(models.AcceptanceStatus.ACCEPTED, models.AcceptanceStatus.WITHDRAWAL_PENDING),
            ).filter(
                Q(resulting_property__isnull=True)
                | ~Q(resulting_property__review_status__in=(Property.ReviewStatus.PENDING, Property.ReviewStatus.APPROVED))
            )
        return qs

    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.property_case.create")
    def create(self, request, *args, **kwargs):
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
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.property_case.save_workspace")
    def save_workspace(self, request, pk=None):
        require_permission(request.user, "case.appraise")
        obj = models.PropertyRegistrationRequest.objects.select_for_update().get(pk=self.get_object().pk)
        self.check_view(obj)
        services.save_workspace(obj, request.user, request.data)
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
        obj = models.PropertyRegistrationRequest.objects.select_for_update(of=("self",)).select_related("resulting_property", "appraisal").get(pk=self.get_object().pk)
        self.check_view(obj)
        review = services.submit_property_for_review(obj, request.user, payload=request.data)
        return Response(serializers.PropertyReviewSerializer(review).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="submit_property_for_review")
    def submit_property_for_review_alias(self, request, pk=None):
        return self.submit_review(request, pk=pk)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.property_case.review")
    def review(self, request, pk=None):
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


class InquiryViewSet(CaseMixin, CrmBase):
    allow_create = True
    search_fields = ("code", "contact__full_name", "contact__national_code", "contact__phones__phone", "description", "assigned_to__username")
    list_filter_fields = {"status": "status", "lead_status": "lead_status", "acceptance_status": "acceptance_status", "sales_range": "sales_range_id", "assigned_to": "assigned_to_id"}
    serializer_class = serializers.InquirySerializer
    queryset = models.Inquiry.objects.all().select_related("contact", "sales_range", "assigned_to").prefetch_related("preferences")

    def get_queryset(self):
        return self.scoped_queryset(super().get_queryset(), "inquiry.view")

    def perform_create(self, serializer):
        require_permission(self.request.user, "case.create")
        user = self.request.user
        sales_range = services.resolve_sales_range(user, self.request.data.get("sales_range", self.request.data.get("scope")))
        lead_status = models.LeadStatus.ACCEPTED if (user_is_general_manager(user) or services.can_manage_sales_range(user, sales_range.pk if sales_range else None)) else models.LeadStatus.PENDING
        import uuid

        inquiry = serializer.save(created_by=user, sales_range=sales_range, code=f"I-{uuid.uuid4().hex[:8].upper()}", lead_status=lead_status, lead_accepted_by=user if lead_status == models.LeadStatus.ACCEPTED else None, lead_accepted_at=timezone.now() if lead_status == models.LeadStatus.ACCEPTED else None)
        if lead_status == models.LeadStatus.PENDING:
            for manager in services.sales_range_managers(sales_range):
                services.make_task(f"پذیرش سرنخ {inquiry.code}", manager, user, timezone.now() + timezone.timedelta(days=2), task_type=Task.TaskType.ADMINISTRATIVE)
                services.notify(manager, "سرنخ جدید", f"سرنخ {inquiry.code} در انتظار پذیرش است.", "INQUIRY", inquiry.pk)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.inquiry.save_needs")
    def save_needs(self, request, pk=None):
        require_permission(request.user, "inquiry.manage")
        inquiry = models.Inquiry.objects.select_for_update().get(pk=self.get_object().pk)
        if inquiry.assigned_to_id != request.user.pk and not user_is_general_manager(request.user):
            raise PermissionDenied("فقط مسئول پذیرفته‌شده می‌تواند نیاز را تکمیل کند.")
        if inquiry.acceptance_status != models.AcceptanceStatus.ACCEPTED:
            raise ValidationError({"acceptance_status": "ابتدا ارجاع باید پذیرفته شود."})
        services.check_version(inquiry, request.data)
        prefs = request.data.get("preferences", [])
        if not isinstance(prefs, list) or len(prefs) > 20:
            raise ValidationError({"preferences": "فهرست نیازها باید آرایه‌ای با حداکثر ۲۰ مورد باشد."})
        validated_preferences = []
        seen_deal_types = set()
        for item in prefs:
            if not isinstance(item, dict):
                raise ValidationError({"preferences": "هر نیاز باید یک شیء معتبر باشد."})
            preference_serializer = serializers.InquiryPreferenceSerializer(data=dict(item))
            preference_serializer.is_valid(raise_exception=True)
            values = preference_serializer.validated_data
            deal_type = values["deal_type"]
            if deal_type.pk in seen_deal_types:
                raise ValidationError({"preferences": "برای هر نوع معامله فقط یک نیاز ثبت کنید."})
            seen_deal_types.add(deal_type.pk)
            deal_type_version = values.get("deal_type_version")
            if deal_type_version and (
                deal_type_version.deal_type_id != deal_type.pk
                or deal_type_version.status != DealTypeVersion.Status.PUBLISHED
            ):
                raise ValidationError({"deal_type_version": "نسخهٔ منتشرشده باید متعلق به همان نوع معامله باشد."})
            validated_preferences.append(values)
        inquiry.preferences.all().delete()
        for item in validated_preferences:
            districts = item.pop("districts", [])
            property_types = item.pop("property_types", [])
            pref = models.InquiryPreference.objects.create(inquiry=inquiry, **item)
            pref.districts.set(districts)
            pref.property_types.set(property_types)
        inquiry.version += 1
        inquiry.save(update_fields=["version", "updated_at"])
        return Response(self.get_serializer(inquiry).data)

    @action(detail=True, methods=["get"])
    def matches(self, request, pk=None):
        inquiry = self.get_object()
        self.check_view(inquiry)
        return Response(services.match_inquiry(inquiry, user=request.user))

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.inquiry.introduce")
    def introduce(self, request, pk=None):
        require_permission(request.user, "introduction.manage")
        inquiry = models.Inquiry.objects.select_for_update().get(pk=self.get_object().pk)
        can_manage_inquiry = user_is_general_manager(request.user) or services.can_manage_sales_range(
            request.user, inquiry.sales_range_id
        )
        if inquiry.acceptance_status != models.AcceptanceStatus.ACCEPTED and not user_is_general_manager(request.user):
            raise ValidationError({"acceptance_status": "معرفی فقط برای مسئول پذیرفته‌شده ممکن است."})
        if not can_manage_inquiry and inquiry.assigned_to_id != request.user.pk:
            raise PermissionDenied("فقط مسئول پذیرفته‌شده یا مدیر رنج می‌تواند معرفی را ثبت کند.")
        property_file = get_object_or_404(
            active_scope_listings_queryset(request.user).select_related("property"),
            pk=request.data.get("property_file_id", request.data.get("property_file", request.data.get("listing_id", request.data.get("listing")))),
        )
        if property_file.status != PropertyFile.Status.ACTIVE or property_file.property.review_status != Property.ReviewStatus.APPROVED:
            raise ValidationError({"listing_id": "فایل انتخاب‌شده فعال و قابل عرضه نیست."})
        existing = inquiry.introductions.filter(property_file=property_file, status=models.Introduction.Status.OPEN).first()
        if existing:
            return Response(serializers.IntroductionSerializer(existing).data)
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=property_file, introduced_terms_snapshot=services.property_file_snapshot(property_file), introduced_by=request.user, buyer_consultant=inquiry.assigned_to, seller_consultant=property_file.assigned_to or property_file.property.consultant)
        if intro.buyer_consultant_id and intro.seller_consultant_id and intro.buyer_consultant_id != intro.seller_consultant_id:
            services.make_task(f"هماهنگی معرفی {inquiry.code}", intro.seller_consultant, request.user, timezone.now() + timezone.timedelta(days=2), property_file.property, Task.TaskType.VIEWING)
            services.notify(intro.seller_consultant, "معرفی مشترک", f"فایل {property_file.title} به متقاضی معرفی شد.", "INTRODUCTION", intro.pk)
        return Response(serializers.IntroductionSerializer(intro).data, status=status.HTTP_201_CREATED)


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
    search_fields = ("property_file__title", "inquiry__code", "inquiry__contact__full_name", "feedback", "status")
    list_filter_fields = {"status": "status"}
    serializer_class = serializers.IntroductionSerializer
    queryset = models.Introduction.objects.all().select_related("inquiry", "property_file")

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if user_is_general_manager(user):
            return qs
        if not has_permission(user, "introduction.manage"):
            return qs.none()
        ids = services.scope_team_ids(user) or set()
        sales_range_ids = services.user_sales_range_ids(user) or set()
        scope = (
            Q(inquiry__assigned_to_id__in=ids)
            | Q(buyer_consultant_id__in=ids)
            | Q(seller_consultant_id__in=ids)
            | Q(introduced_by_id__in=ids)
        )
        if sales_range_ids:
            scope |= Q(inquiry__sales_range_id__in=sales_range_ids)
        return qs.filter(scope).distinct()

    @action(detail=True, methods=["post"])
    @convert_errors
    @idempotent_action("crm.introduction.feedback")
    def feedback(self, request, pk=None):
        require_permission(request.user, "introduction.manage")
        intro = self.get_object()
        can_manage = user_is_general_manager(request.user) or services.can_manage_sales_range(
            request.user, intro.inquiry.sales_range_id
        )
        if not can_manage and request.user.pk not in {
            intro.buyer_consultant_id,
            intro.seller_consultant_id,
            intro.introduced_by_id,
        }:
            raise PermissionDenied("شما اجازه ثبت بازخورد این معرفی را ندارید.")
        feedback = request.data.get("feedback", "")
        close = request.data.get("close", False)
        if not isinstance(feedback, str) or len(feedback) > 10000:
            raise ValidationError({"feedback": "بازخورد باید متن حداکثر ۱۰ هزار نویسه باشد."})
        if not isinstance(close, bool):
            raise ValidationError({"close": "وضعیت بستن باید درست یا نادرست باشد."})
        intro.feedback = feedback
        if close:
            intro.status = models.Introduction.Status.CLOSED
        intro.save(update_fields=["feedback", "status", "updated_at"])
        return Response(serializers.IntroductionSerializer(intro).data)


class ViewingViewSet(CrmBase):
    allow_create = True
    search_fields = ("introduction__inquiry__code", "introduction__property_file__title", "notes", "result")
    list_filter_fields = {"result": "result", "assigned_to": "assigned_to_id"}
    serializer_class = serializers.ViewingSerializer
    queryset = models.Viewing.objects.all().select_related("introduction")

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if user_is_general_manager(user):
            return qs
        if not has_permission(user, "viewing.manage"):
            return qs.none()
        ids = services.scope_team_ids(user) or set()
        sales_range_ids = services.user_sales_range_ids(user) or set()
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
    @transaction.atomic
    def perform_create(self, serializer):
        require_permission(self.request.user, "viewing.manage")
        intro = serializer.validated_data["introduction"]
        if not services.can_view_inquiry(self.request.user, intro.inquiry):
            raise PermissionDenied("شما اجازه ثبت بازدید برای این متقاضی را ندارید.")
        can_manage_intro = user_is_general_manager(self.request.user) or services.can_manage_sales_range(
            self.request.user, intro.inquiry.sales_range_id
        )
        participants = {
            intro.buyer_consultant_id,
            intro.seller_consultant_id,
            intro.introduced_by_id,
        } - {None}
        if not can_manage_intro and self.request.user.pk not in participants:
            raise PermissionDenied("فقط مدیر رنج یا کارشناس معرفی‌شده می‌تواند بازدید ثبت کند.")
        if intro.status != models.Introduction.Status.OPEN:
            raise ValidationError({"introduction": "معرفی بسته است."})
        if intro.property_file.status != PropertyFile.Status.ACTIVE or intro.property_file.property.review_status != Property.ReviewStatus.APPROVED:
            raise ValidationError({"introduction": "فایل فعال و قابل عرضه نیست."})
        requested_assignee = serializer.validated_data.get("assigned_to")
        participant_ids = {
            intro.buyer_consultant_id,
            intro.seller_consultant_id,
        } - {None}
        can_manage_intro = user_is_general_manager(self.request.user) or services.can_manage_sales_range(
            self.request.user, intro.inquiry.sales_range_id
        )
        if requested_assignee and not can_manage_intro and requested_assignee.pk not in participant_ids:
            raise PermissionDenied("مسئول بازدید باید یکی از کارشناسان معرفی‌شده باشد.")
        assigned = requested_assignee or intro.buyer_consultant or self.request.user
        if not can_manage_intro and assigned.pk not in participant_ids:
            raise PermissionDenied("مسئول بازدید باید یکی از کارشناسان معرفی‌شده باشد.")
        viewing = serializer.save(assigned_to=assigned)
        task = services.make_task(f"بازدید {intro.inquiry.code}", assigned, self.request.user, viewing.scheduled_at, intro.property_file.property, Task.TaskType.VIEWING)
        viewing.task = task
        viewing.save(update_fields=["task"])
        return viewing

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.viewing.complete")
    def complete(self, request, pk=None):
        require_permission(request.user, "viewing.manage")
        viewing = models.Viewing.objects.select_for_update().select_related(
            "introduction__inquiry"
        ).get(pk=self.get_object().pk)
        can_manage_intro = user_is_general_manager(request.user) or services.can_manage_sales_range(
            request.user, viewing.introduction.inquiry.sales_range_id
        )
        participants = {
            viewing.assigned_to_id,
            viewing.introduction.buyer_consultant_id,
            viewing.introduction.seller_consultant_id,
            viewing.introduction.introduced_by_id,
        } - {None}
        if not can_manage_intro and request.user.pk not in participants:
            raise PermissionDenied("فقط مدیر رنج یا کارشناس معرفی‌شده می‌تواند نتیجه بازدید را ثبت کند.")
        if viewing.completed_at:
            raise ValidationError({"result": "نتیجه این بازدید قبلاً ثبت شده است."})
        result = request.data.get("result")
        if result not in (models.Viewing.Result.INTERESTED, models.Viewing.Result.NOT_INTERESTED):
            raise ValidationError({"result": "نتیجه بازدید نامعتبر است."})
        viewing.result = result
        viewing.notes = request.data.get("notes", "")
        viewing.completed_at = timezone.now()
        viewing.save(update_fields=["result", "notes", "completed_at", "updated_at"])
        if viewing.task_id:
            viewing.task.status = Task.Status.COMPLETED
            viewing.task.completed_at = timezone.now()
            viewing.task.save(update_fields=["status", "completed_at", "updated_at"])
        return Response(serializers.ViewingSerializer(viewing).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.viewing.start_deal")
    def start_deal(self, request, pk=None):
        require_permission(request.user, "deal.manage")
        visible_viewing = self.get_object()
        viewing = models.Viewing.objects.select_for_update().select_related(
            "introduction__inquiry"
        ).get(pk=visible_viewing.pk)
        intro = models.Introduction.objects.select_for_update().get(
            pk=viewing.introduction_id
        )
        can_manage_intro = user_is_general_manager(request.user) or services.can_manage_sales_range(
            request.user, intro.inquiry.sales_range_id
        )
        participants = {
            viewing.assigned_to_id,
            intro.buyer_consultant_id,
            intro.seller_consultant_id,
            intro.introduced_by_id,
        } - {None}
        if not can_manage_intro and request.user.pk not in participants:
            raise PermissionDenied("فقط مدیر رنج یا کارشناس معرفی‌شده می‌تواند مذاکره را شروع کند.")
        if viewing.result != models.Viewing.Result.INTERESTED:
            raise ValidationError({"result": "مذاکره فقط از بازدید با نتیجه مثبت شروع می‌شود."})
        existing = models.Deal.objects.filter(introduction=intro, stage__in=[models.Deal.Stage.NEGOTIATION, models.Deal.Stage.AGREED]).first()
        if existing:
            return Response(serializers.DealSerializer(existing).data)
        participant_payloads = request.data.get("participants", [])
        if participant_payloads in (None, []):
            primary_owner = models.PropertyContact.objects.filter(
                property_id=intro.property_file.property_id, is_primary=True
            ).order_by("id").first()
            if primary_owner is None:
                raise ValidationError({"participants": "پیش از شروع مذاکره، شخص اصلیِ مالک را به ملک پیوند دهید."})
            family = intro.property_file.deal_type.family if intro.property_file.deal_type_id else DealTypeFamily.SALE
            buyer_role = (
                models.DealParticipant.Role.TENANT
                if family in (DealTypeFamily.RENT, DealTypeFamily.FULL_MORTGAGE)
                else models.DealParticipant.Role.BUYER
            )
            seller_role = (
                models.DealParticipant.Role.LANDLORD
                if family in (DealTypeFamily.RENT, DealTypeFamily.FULL_MORTGAGE)
                else models.DealParticipant.Role.SELLER
            )
            participant_payloads = [
                {"contact": intro.inquiry.contact_id, "participant_role": buyer_role, "is_primary": True},
                {"contact": primary_owner.contact_id, "participant_role": seller_role, "is_primary": True},
            ]
        if not isinstance(participant_payloads, list) or not participant_payloads or len(participant_payloads) > 50:
            raise ValidationError({"participants": "فهرست طرف‌های مذاکره باید آرایه‌ای با ۱ تا ۵۰ مورد باشد."})
        deal = models.Deal.objects.create(
            introduction=intro,
            viewing=viewing,
            property_file=intro.property_file,
            inquiry=intro.inquiry,
            assigned_to=intro.buyer_consultant or request.user,
            deal_type_version=intro.property_file.deal_type_version,
        )
        for participant in participant_payloads:
            add_deal_participant(deal, participant, request.user)
        return Response(serializers.DealSerializer(deal).data, status=status.HTTP_201_CREATED)


class DealViewSet(CrmBase):
    search_fields = ("inquiry__code", "inquiry__contact__full_name", "property_file__title", "assigned_to__username", "stage")
    list_filter_fields = {"stage": "stage", "assigned_to": "assigned_to_id"}
    serializer_class = serializers.DealSerializer
    queryset = models.Deal.objects.all().select_related("introduction", "property_file", "inquiry")

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if user_is_general_manager(user):
            return qs
        if not (has_permission(user, "deal.manage") or has_permission(user, "pipeline.view")):
            return qs.none()
        ids = services.scope_team_ids(user)
        if ids is None:
            return qs
        return qs.filter(Q(assigned_to_id__in=ids) | Q(introduction__buyer_consultant_id__in=ids) | Q(introduction__seller_consultant_id__in=ids)).distinct()

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.deal.succeed")
    def succeed(self, request, pk=None):
        require_permission(request.user, "deal.manage")
        deal = models.Deal.objects.select_for_update().get(pk=self.get_object().pk)
        if deal.stage != models.Deal.Stage.NEGOTIATION:
            raise ValidationError({"stage": "این مذاکره در مرحله مذاکره نیست."})
        deal.stage = models.Deal.Stage.AGREED
        deal.result_notes = request.data.get("result_notes", "")
        deal.version += 1
        deal.save(update_fields=["stage", "result_notes", "version"])
        managers = User.objects.filter(groups__name="GENERAL_MANAGER", is_active=True)
        for manager in managers:
            services.make_task(f"تنظیم قرارداد مذاکره {deal.pk}", manager, request.user, timezone.now() + timezone.timedelta(days=3), deal.property_file.property, Task.TaskType.CONTRACT)
            services.notify(manager, "مذاکره موفق", "کار تنظیم قرارداد ایجاد شد.", "DEAL", deal.pk)
        services.record_transition("DEAL", deal.pk, "NEGOTIATION", "AGREED", request.user)
        return Response(serializers.DealSerializer(deal).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.deal.close")
    def close(self, request, pk=None):
        require_permission(request.user, "deal.manage")
        deal = models.Deal.objects.select_for_update().get(pk=self.get_object().pk)
        reason = str(request.data.get("closure_reason") or request.data.get("reason") or "").strip()
        if not reason:
            raise ValidationError({"closure_reason": "دلیل عدم توافق الزامی است."})
        if deal.stage != models.Deal.Stage.NEGOTIATION:
            raise ValidationError({"stage": "این مذاکره قابل بستن نیست."})
        deal.stage = models.Deal.Stage.LOST
        deal.closure_reason = reason
        deal.closed_at = timezone.now()
        deal.version += 1
        deal.save(update_fields=["stage", "closure_reason", "closed_at", "version"])
        services.record_transition("DEAL", deal.pk, "NEGOTIATION", "LOST", request.user, reason)
        return Response(serializers.DealSerializer(deal).data)

    @action(detail=True, methods=["get", "post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.deal.participants")
    def participants(self, request, pk=None):
        deal = self.get_object()
        if request.method == "POST":
            require_permission(request.user, "deal.manage")
            participant = add_deal_participant(deal, request.data, request.user)
            return Response(serializers.DealParticipantSerializer(participant).data, status=status.HTTP_201_CREATED)
        return Response(serializers.DealParticipantSerializer(deal.participants.all(), many=True).data)


def require_general_manager(user):
    if not user_is_general_manager(user):
        raise PermissionDenied("دسترسی قرارداد فقط برای مدیر کل است.")


class ContractViewSet(CrmBase):
    allow_create = True
    search_fields = ("contract_number", "deal__inquiry__code", "deal__inquiry__contact__full_name", "status")
    list_filter_fields = {"status": "status"}
    serializer_class = serializers.ContractSerializer
    queryset = (
        models.Contract.objects.all()
        .select_related("deal")
        .prefetch_related("parties__signature", "attachments")
    )

    def get_serializer_class(self):
        if not user_is_general_manager(self.request.user):
            return serializers.FinanceContractSerializer
        return super().get_serializer_class()

    def create(self, request, *args, **kwargs):
        require_general_manager(request.user)
        return super().create(request, *args, **kwargs)

    def list(self, request, *args, **kwargs):
        if not (
            user_is_general_manager(request.user)
            or has_permission(request.user, "finance.view")
        ):
            raise PermissionDenied("شما اجازه مشاهده قراردادها را ندارید.")
        return super().list(request, *args, **kwargs)

    def retrieve(self, request, *args, **kwargs):
        if not (
            user_is_general_manager(request.user)
            or has_permission(request.user, "finance.view")
        ):
            raise PermissionDenied("شما اجازه مشاهده قراردادها را ندارید.")
        return super().retrieve(request, *args, **kwargs)

    def get_queryset(self):
        if user_is_general_manager(self.request.user):
            return super().get_queryset()
        if has_permission(self.request.user, "finance.view"):
            return super().get_queryset().filter(
                pk__in=scoped_contract_queryset(self.request.user).values("pk")
            )
        return super().get_queryset().none()

    @convert_errors
    @transaction.atomic
    def perform_create(self, serializer):
        require_general_manager(self.request.user)
        deal = serializer.validated_data["deal"]
        if deal.stage != models.Deal.Stage.AGREED:
            raise ValidationError({"deal": "قرارداد فقط از مذاکره موفق ساخته می‌شود."})
        import uuid

        contract = serializer.save(created_by=self.request.user, contract_number=f"C-{uuid.uuid4().hex[:10].upper()}", deal_type_version=deal.deal_type_version)
        for participant in deal.participants.all():
            party = models.ContractParty.objects.create(contract=contract, contact=participant.contact, party_role=participant.participant_role, identity_snapshot={"full_name": participant.contact.full_name, "national_code": participant.contact.national_code})
            models.ContractSignature.objects.create(contract_party=party)
        return contract

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.save_terms")
    def save_terms(self, request, pk=None):
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update().get(pk=self.get_object().pk)
        if contract.parties.filter(signature__status=models.ContractSignature.Status.SIGNED).exists():
            raise ValidationError({"terms_snapshot": "پس از شروع امضا، شرایط قابل بازنویسی نیست."})
        if contract.status == models.Contract.Status.FINALIZED:
            raise ValidationError({"status": "قرارداد قطعی قابل ویرایش نیست."})
        update_fields = set()
        if "terms_snapshot" in request.data:
            terms_snapshot = request.data.get("terms_snapshot")
            if not isinstance(terms_snapshot, dict):
                raise ValidationError({"terms_snapshot": "شرایط قرارداد باید یک شیء معتبر باشد."})
            contract.terms_snapshot = terms_snapshot
            update_fields.add("terms_snapshot")
        for field in ("sale_price", "deposit", "monthly_rent"):
            if field not in request.data:
                continue
            raw_amount = request.data.get(field)
            if raw_amount in (None, ""):
                setattr(contract, field, None)
            else:
                amount = _finite_decimal(raw_amount, field)
                if amount < 0 or amount != amount.to_integral_value():
                    raise ValidationError({field: "مبلغ باید عدد صحیحِ نامنفی باشد."})
                setattr(contract, field, amount)
            update_fields.add(field)
        if "effective_at" in request.data:
            from django.utils.dateparse import parse_datetime

            raw_effective_at = request.data.get("effective_at")
            if raw_effective_at in (None, ""):
                contract.effective_at = None
            elif hasattr(raw_effective_at, "tzinfo"):
                contract.effective_at = raw_effective_at
            elif isinstance(raw_effective_at, str):
                parsed = parse_datetime(raw_effective_at)
                if parsed is None:
                    raise ValidationError({"effective_at": "تاریخ و ساعت اثر معتبر نیست."})
                contract.effective_at = (
                    timezone.make_aware(parsed, timezone.get_current_timezone())
                    if timezone.is_naive(parsed)
                    else parsed
                )
            else:
                raise ValidationError({"effective_at": "تاریخ و ساعت اثر معتبر نیست."})
            update_fields.add("effective_at")
        contract.version += 1
        update_fields.update({"version", "updated_at"})
        contract.save(update_fields=sorted(update_fields))
        return Response(serializers.ContractSerializer(contract).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.add_party")
    def add_party(self, request, pk=None):
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update().get(pk=self.get_object().pk)
        if contract.status == models.Contract.Status.FINALIZED:
            raise ValidationError({"status": "پس از قطعی‌شدن قرارداد، طرف جدید افزوده نمی‌شود."})
        contact = get_object_or_404(models.Contact, pk=request.data.get("contact"))
        party_role = request.data.get("party_role", "BUYER")
        if party_role not in models.DealParticipant.Role.values:
            raise ValidationError({"party_role": "نقش طرف قرارداد معتبر نیست."})
        party, _ = models.ContractParty.objects.get_or_create(contract=contract, contact=contact, party_role=party_role, defaults={"identity_snapshot": {"full_name": contact.full_name, "national_code": contact.national_code}})
        models.ContractSignature.objects.get_or_create(contract_party=party)
        return Response(serializers.ContractPartySerializer(party).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.manual_sign")
    def sign(self, request, pk=None):
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update().get(pk=self.get_object().pk)
        party = get_object_or_404(models.ContractParty, pk=request.data.get("contract_party"), contract=contract)
        signature, _ = models.ContractSignature.objects.get_or_create(contract_party=party)
        if signature.status == models.ContractSignature.Status.SIGNED:
            return Response(serializers.ContractSerializer(contract).data)
        signature.status = models.ContractSignature.Status.SIGNED
        signature.signed_at = timezone.now()
        signature.recorded_by = request.user
        signature.save(update_fields=["status", "signed_at", "recorded_by"])
        if contract.status == models.Contract.Status.DRAFT:
            contract.status = models.Contract.Status.SIGNING
            contract.save(update_fields=["status", "updated_at"])
        if not contract.parties.filter(signature__status=models.ContractSignature.Status.PENDING).exists() and contract.parties.exists():
            contract.signed_at = timezone.now()
            contract.save(update_fields=["signed_at", "updated_at"])
        return Response(serializers.ContractSerializer(contract).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.add_attachment")
    def add_attachment(self, request, pk=None):
        require_general_manager(request.user)
        contract = self.get_object()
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

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.add_amendment")
    def add_amendment(self, request, pk=None):
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update().get(pk=self.get_object().pk)
        if contract.status != models.Contract.Status.FINALIZED:
            raise ValidationError({"status": "اصلاحیه فقط برای قرارداد قطعی است."})
        reason = str(request.data.get("reason") or "").strip()
        new_terms = request.data.get("new_terms_snapshot", {})
        if not reason:
            raise ValidationError({"reason": "دلیل اصلاحیه الزامی است."})
        if not isinstance(new_terms, dict):
            raise ValidationError({"new_terms_snapshot": "شرایط جدید باید یک شیء معتبر باشد."})
        effective_at = request.data.get("effective_at")
        if isinstance(effective_at, str):
            from django.utils.dateparse import parse_datetime

            effective_at = parse_datetime(effective_at)
            if effective_at is None:
                raise ValidationError({"effective_at": "تاریخ و ساعت اثر معتبر نیست."})
            if timezone.is_naive(effective_at):
                effective_at = timezone.make_aware(effective_at, timezone.get_current_timezone())
        elif effective_at is not None and not hasattr(effective_at, "tzinfo"):
            raise ValidationError({"effective_at": "تاریخ و ساعت اثر معتبر نیست."})
        number = (contract.amendments.order_by("-amendment_number").values_list("amendment_number", flat=True).first() or 0) + 1
        amendment = models.ContractAmendment.objects.create(contract=contract, amendment_number=number, reason=reason, previous_terms_snapshot=contract.terms_snapshot, new_terms_snapshot=new_terms, effective_at=effective_at, status=models.ContractAmendment.Status.APPROVED, approved_by=request.user)
        contract.terms_snapshot = amendment.new_terms_snapshot
        contract.version += 1
        contract.save(update_fields=["terms_snapshot", "version", "updated_at"])
        return Response(serializers.ContractAmendmentSerializer(amendment).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.contract.finalize")
    def finalize(self, request, pk=None):
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update(of=("self",)).select_related("deal__property_file__property").get(pk=self.get_object().pk)
        if contract.status == models.Contract.Status.FINALIZED:
            return Response(serializers.ContractSerializer(contract).data)
        if contract.status != models.Contract.Status.SIGNING:
            raise ValidationError({"status": "قرارداد فقط پس از ورود به مرحلهٔ ثبت امضا قطعی می‌شود."})
        if not contract.parties.exists() or contract.parties.filter(signature__status=models.ContractSignature.Status.PENDING).exists():
            raise ValidationError({"parties": "امضای همه طرف‌ها کامل نیست."})
        prop = Property.objects.select_for_update().get(
            pk=contract.deal.property_file.property_id
        )
        family = contract.deal.property_file.deal_type.family if contract.deal.property_file.deal_type_id else None
        conflict = models.Contract.objects.filter(deal__property_file__property=prop, status=models.Contract.Status.FINALIZED).exclude(pk=contract.pk)
        if family:
            conflict = conflict.filter(deal__property_file__deal_type__family=family)
        if conflict.exists():
            raise ValidationError({"detail": "برای این ملک قرارداد قطعی ناسازگار وجود دارد."})
        contract.status = models.Contract.Status.FINALIZED
        contract.finalized_at = timezone.now()
        contract.finalized_by = request.user
        contract.save(update_fields=["status", "finalized_at", "finalized_by", "updated_at"])
        deal = contract.deal
        deal.stage = models.Deal.Stage.FINALIZED
        deal.closed_at = timezone.now()
        deal.save(update_fields=["stage", "closed_at"])
        property_file = deal.property_file
        property_file.status = PropertyFile.Status.SOLD
        property_file.save(update_fields=["status", "updated_at"])
        if family:
            PropertyFile.objects.filter(property=prop, deal_type__family=family, status=PropertyFile.Status.ACTIVE).exclude(pk=property_file.pk).update(status=PropertyFile.Status.ARCHIVED)
            models.Deal.objects.filter(property_file__property=prop, property_file__deal_type__family=family, stage=models.Deal.Stage.NEGOTIATION).exclude(pk=deal.pk).update(stage=models.Deal.Stage.LOST, closed_at=timezone.now(), closure_reason="قرارداد قطعی هم‌خانواده")
        inquiry = deal.inquiry
        inquiry.status = models.CaseStatus.COMPLETED
        inquiry.save(update_fields=["status", "updated_at"])
        services.record_transition("CONTRACT", contract.pk, "SIGNING", "FINALIZED", request.user)
        return Response(serializers.ContractSerializer(contract).data)


class CommissionPolicyViewSet(CrmBase):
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
        policy.status = models.CommissionPolicyVersion.Status.PUBLISHED
        policy.effective_from = policy.effective_from or timezone.now()
        policy.save(update_fields=["status", "effective_from"])
        return Response(serializers.CommissionPolicySerializer(policy).data)


class CommissionViewSet(CrmBase):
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
        if not (has_permission(request.user, "finance.manage") or user_is_general_manager(request.user)):
            raise PermissionDenied("شما اجازه ساخت مطالبه کمیسیون را ندارید.")
        contract = get_object_or_404(
            scoped_contract_queryset(request.user)
            .select_for_update(of=("self",))
            .select_related("deal__property_file"),
            pk=request.data.get("contract"),
            status=models.Contract.Status.FINALIZED,
        )
        debtor = get_object_or_404(
            models.Contact.objects.filter(
                contract_parties__contract=contract
            ),
            pk=request.data.get("debtor_contact"),
        )
        existing = models.Commission.objects.filter(contract=contract, debtor_contact=debtor).first()
        if existing:
            return Response(serializers.CommissionSerializer(existing).data)
        policy = None
        if request.data.get("policy_version"):
            policy = get_object_or_404(
                models.CommissionPolicyVersion.objects.select_related("deal_type"),
                pk=request.data.get("policy_version"),
                status=models.CommissionPolicyVersion.Status.PUBLISHED,
                deal_type_id=contract.deal.property_file.deal_type_id,
            )
        raw_base = request.data.get("base_amount")
        base = raw_base or contract.sale_price or contract.deposit or contract.monthly_rent or 0
        base = _finite_decimal(base, "base_amount")
        if base <= 0:
            raise ValidationError({"base_amount": "مبلغ مبنا باید مثبت باشد."})
        if policy:
            try:
                calculated_amount = services.commission_amount(policy, base)
            except (InvalidOperation, TypeError, ValueError):
                raise ValidationError({"policy_version": "پارامتر سیاست منتشرشده معتبر نیست."})
            amount = _finite_decimal(calculated_amount, "final_amount")
        else:
            amount = _finite_decimal(
                request.data.get("final_amount") or 0, "final_amount"
            )
        if policy:
            snapshot = {"policy_version_id": policy.pk, "parameters": policy.parameters, "base_amount": str(base)}
        else:
            snapshot = {"base_amount": str(base), "manual": True}
        if amount <= 0:
            raise ValidationError({"final_amount": "مبلغ مطالبه باید مثبت باشد؛ سیاست منتشرشده یا مبلغ دستی معتبر لازم است."})
        due_at = _parse_datetime(request.data.get("due_at"), "due_at")
        commission = models.Commission.objects.create(
            contract=contract,
            debtor_contact=debtor,
            policy_version=policy,
            calculation_snapshot=snapshot,
            calculated_amount=amount,
            final_amount=amount,
            due_at=due_at,
        )
        team_ids = services.scope_team_ids(request.user)
        share_payloads = request.data.get("shares", [])
        if not isinstance(share_payloads, list) or len(share_payloads) > 100:
            raise ValidationError({"shares": "فهرست سهم‌ها باید آرایه‌ای با حداکثر ۱۰۰ مورد باشد."})
        for share in share_payloads:
            if not isinstance(share, dict):
                raise ValidationError({"shares": "ساختار سهم نامعتبر است."})
            beneficiary_type = share.get("beneficiary_type", models.CommissionShare.BeneficiaryType.USER)
            if beneficiary_type not in models.CommissionShare.BeneficiaryType.values:
                raise ValidationError({"shares": "نوع ذی‌نفع سهم معتبر نیست."})
            raw_percent = share.get("share_percent")
            share_percent = (
                _finite_decimal(raw_percent, "shares")
                if raw_percent not in (None, "")
                else None
            )
            raw_amount = share.get("amount")
            share_amount = (
                _finite_decimal(raw_amount, "shares")
                if raw_amount not in (None, "")
                else Decimal("0")
            )
            if share_percent is not None:
                if share_percent <= 0 or share_percent > 100:
                    raise ValidationError({"shares": "درصد سهم باید بیشتر از صفر و حداکثر ۱۰۰ باشد."})
                calculated_share = (amount * share_percent / Decimal("100")).quantize(Decimal("1"))
                if share_amount and share_amount != calculated_share:
                    raise ValidationError({"shares": "مبلغ سهم با درصد ثبت‌شده هم‌خوانی ندارد."})
                share_amount = calculated_share
            if share_amount <= 0:
                raise ValidationError({"shares": "مبلغ هر سهم باید مثبت باشد."})
            beneficiary = None
            if beneficiary_type == models.CommissionShare.BeneficiaryType.USER:
                beneficiary = get_object_or_404(
                    User.objects.filter(is_active=True),
                    pk=share.get("beneficiary_user"),
                )
                if (
                    team_ids is not None
                    and request.user.role != UserRole.FINANCE
                    and beneficiary.pk not in team_ids
                ):
                    raise PermissionDenied("ذی‌نفع سهم باید در حوزه مجاز شما باشد.")
            models.CommissionShare.objects.create(
                commission=commission,
                beneficiary_type=beneficiary_type,
                beneficiary_user=beneficiary,
                share_percent=share_percent,
                amount=share_amount,
            )
        total_shares = sum(s.amount for s in commission.shares.all())
        if total_shares > amount:
            raise ValidationError({"shares": "جمع سهم‌ها از مبلغ مطالبه بیشتر است."})
        return Response(serializers.CommissionSerializer(commission).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.commission.approve")
    def approve(self, request, pk=None):
        if not (has_permission(request.user, "finance.manage") or user_is_general_manager(request.user)):
            raise PermissionDenied("شما اجازه تأیید مطالبه را ندارید.")
        commission = scoped_commission_queryset(request.user).select_for_update().filter(
            pk=self.get_object().pk
        ).first()
        if commission is None:
            raise PermissionDenied("این مطالبه خارج از حوزه مالی مجاز شما است.")
        if commission.status != models.Commission.Status.PENDING:
            raise ValidationError({"status": "مطالبه‌ای که از حالت انتظار خارج شده قابل تأیید مجدد نیست."})
        adjustment = _finite_decimal(
            request.data.get("adjustment_amount") or 0, "adjustment_amount"
        )
        reason = str(request.data.get("adjustment_reason") or "").strip()
        if adjustment and not reason:
            raise ValidationError({"adjustment_reason": "برای تعدیل مبلغ، ثبت دلیل الزامی است."})
        final_amount = commission.calculated_amount + adjustment
        if final_amount <= 0:
            raise ValidationError({"adjustment_amount": "مبلغ نهایی باید مثبت باشد."})
        from django.db.models import Sum

        shares_total = commission.shares.aggregate(total=Sum("amount"))["total"] or Decimal("0")
        if shares_total > final_amount:
            raise ValidationError({"adjustment_amount": "مبلغ نهایی نمی‌تواند از مجموع سهم‌های ثبت‌شده کمتر باشد."})
        received = commission.allocations.filter(
            payment__status__in=(models.Payment.Status.CONFIRMED, models.Payment.Status.REVERSED),
            payment__direction=models.Payment.Direction.IN,
        ).aggregate(total=Sum("amount"))["total"] or Decimal("0")
        if final_amount < received:
            raise ValidationError({"adjustment_amount": "مبلغ نهایی از وجه وصول‌شده کمتر نمی‌تواند باشد."})
        commission.adjustment_amount = adjustment
        commission.adjustment_reason = reason
        commission.final_amount = final_amount
        commission.status = models.Commission.Status.APPROVED
        commission.save()
        commission.shares.filter(status=models.CommissionShare.Status.PENDING).update(status=models.CommissionShare.Status.APPROVED)
        return Response(serializers.CommissionSerializer(commission).data)


class PaymentViewSet(CrmBase):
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
        user = self.request.user
        if not (has_permission(user, "finance.manage") or user_is_general_manager(user)):
            raise PermissionDenied("شما اجازه ثبت وجه را ندارید.")

        payment_amount = Decimal(str(serializer.validated_data.get("amount") or 0))
        if payment_amount <= 0:
            raise ValidationError({"amount": "مبلغ وجه باید مثبت باشد."})
        allocations = serializer.validated_data.get("allocations", [])
        if services.allocated_total(allocations) > payment_amount:
            raise ValidationError({"allocations": "جمع تخصیص‌ها از مبلغ وجه بیشتر است."})
        direction = serializer.validated_data.get("direction")
        contact = serializer.validated_data.get("contact")
        payment_user = serializer.validated_data.get("user")
        commission_ids = set()
        share_ids = set()
        seen_targets = set()

        for item in allocations:
            amount = Decimal(str(item.get("amount") or 0))
            commission_ref = item.get("commission")
            share_ref = item.get("commission_share")
            target_id = (
                ("commission", commission_ref.pk)
                if commission_ref is not None
                else ("share", share_ref.pk)
                if share_ref is not None
                else None
            )
            if target_id is None:
                raise ValidationError({"allocations": "هر تخصیص باید یک مطالبه یا سهم داشته باشد."})
            if target_id in seen_targets:
                raise ValidationError({"allocations": "هر مطالبه یا سهم را فقط یک‌بار در هر وجه تخصیص دهید."})
            seen_targets.add(target_id)
            if amount <= 0:
                raise ValidationError({"allocations": "هر تخصیص وجه باید مبلغ مثبت داشته باشد."})

            if direction == models.Payment.Direction.IN:
                if commission_ref is None or share_ref is not None:
                    raise ValidationError({"allocations": "وجه دریافتی باید فقط به یک مطالبه کمیسیون تخصیص یابد."})
                commission = get_object_or_404(
                    scoped_commission_queryset(user).select_for_update(),
                    pk=commission_ref.pk,
                )
                if commission.status not in (
                    models.Commission.Status.APPROVED,
                    models.Commission.Status.PARTIALLY_PAID,
                ):
                    raise ValidationError({"allocations": "وصول فقط برای مطالبه تأییدشده ثبت می‌شود."})
                if contact is None or contact.pk != commission.debtor_contact_id:
                    raise ValidationError({"contact": "شخص پرداخت‌کننده باید با بدهکار مطالبه یکسان باشد."})
                received = commission.allocations.filter(
                    payment__status__in=(models.Payment.Status.CONFIRMED, models.Payment.Status.REVERSED),
                    payment__direction=models.Payment.Direction.IN,
                ).aggregate(total=Sum("amount"))["total"] or Decimal("0")
                if received + amount > commission.final_amount:
                    raise ValidationError({"allocations": "تخصیص از مانده مطالبه بیشتر است."})
                commission_ids.add(commission.pk)
            elif direction == models.Payment.Direction.OUT:
                if contact is not None:
                    raise ValidationError({"contact": "وجه پرداختی به ذی‌نفع سهم تخصیص می‌یابد، نه شخص بدهکار."})
                if share_ref is None or commission_ref is not None:
                    raise ValidationError({"allocations": "وجه پرداختی باید فقط به یک سهم کمیسیون تخصیص یابد."})
                share = get_object_or_404(
                    models.CommissionShare.objects.select_for_update().filter(
                        commission__in=scoped_commission_queryset(user)
                    ),
                    pk=share_ref.pk,
                )
                if share.status not in (
                    models.CommissionShare.Status.APPROVED,
                    models.CommissionShare.Status.PARTIALLY_PAID,
                ):
                    raise ValidationError({"allocations": "پرداخت فقط برای سهم تأییدشده ثبت می‌شود."})
                if share.beneficiary_type == models.CommissionShare.BeneficiaryType.USER:
                    if payment_user is None or payment_user.pk != share.beneficiary_user_id:
                        raise ValidationError({"user": "دریافت‌کننده وجه باید با ذی‌نفع سهم یکسان باشد."})
                elif payment_user is not None:
                    raise ValidationError({"user": "برای سهم مجموعه، کاربر دریافت‌کننده انتخاب نمی‌شود."})
                paid = share.allocations.filter(
                    payment__status__in=(models.Payment.Status.CONFIRMED, models.Payment.Status.REVERSED),
                    payment__direction=models.Payment.Direction.OUT,
                ).aggregate(total=Sum("amount"))["total"] or Decimal("0")
                if paid + amount > share.amount:
                    raise ValidationError({"allocations": "پرداخت از مبلغ سهم بیشتر است."})
                share_ids.add(share.pk)

        payment = serializer.save(recorded_by=user)
        for commission_id in commission_ids:
            services.refresh_commission_status(models.Commission.objects.get(pk=commission_id))
        for share_id in share_ids:
            services.refresh_share_status(models.CommissionShare.objects.get(pk=share_id))
        return payment

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.payment.reverse")
    def reverse(self, request, pk=None):
        if not (has_permission(request.user, "finance.manage") or user_is_general_manager(request.user)):
            raise PermissionDenied("شما اجازه برگشت وجه را ندارید.")
        original = models.Payment.objects.select_for_update().get(pk=self.get_object().pk)
        if original.reversal_of_id is not None:
            raise ValidationError({"reversal_of": "سند برگشت را نمی‌توان دوباره برگشت زد."})
        if original.status == models.Payment.Status.REVERSED or hasattr(original, "reversal"):
            raise ValidationError({"status": "این وجه قبلاً برگشت خورده است."})
        reversal = models.Payment.objects.create(direction=original.direction, contact=original.contact, user=original.user, amount=original.amount, paid_at=timezone.now(), method=original.method, reference_number=f"REV-{original.pk}", recorded_by=request.user, reversal_of=original)
        for allocation in original.allocations.all():
            models.PaymentAllocation.objects.create(payment=reversal, commission=allocation.commission, commission_share=allocation.commission_share, amount=-allocation.amount)
        original.status = models.Payment.Status.REVERSED
        original.save(update_fields=["status"])
        for commission_id in set(original.allocations.values_list("commission_id", flat=True)) - {None}:
            services.refresh_commission_status(models.Commission.objects.get(pk=commission_id))
        for share_id in set(original.allocations.values_list("commission_share_id", flat=True)) - {None}:
            services.refresh_share_status(models.CommissionShare.objects.get(pk=share_id))
        return Response(serializers.PaymentSerializer(reversal).data, status=status.HTTP_201_CREATED)


class PropertyCrmViewSet(CrmBase):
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
            qs = qs.filter(consultant_id=self.request.user.pk)
        return qs

    @action(detail=True, methods=["get", "post"], url_path="listings")
    @convert_errors
    def listings(self, request, pk=None):
        prop = self.get_object()
        from apps.listings.serializers import PropertyFileSerializer

        if request.method == "GET":
            items = prop.property_files.exclude(status=PropertyFile.Status.ARCHIVED).select_related("deal_type", "deal_type_version")
            return Response(PropertyFileSerializer(items, many=True, context=self.get_serializer_context()).data)
        with transaction.atomic():
            listing = services.save_listing(request.user, request.data, property_obj=prop)
        return Response(
            PropertyFileSerializer(listing, context=self.get_serializer_context()).data,
            status=status.HTTP_200_OK,
        )


class PropertyFileCrmViewSet(CrmBase):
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
        if not (
            user_is_general_manager(user)
            or has_permission(user, "pipeline.view")
            or has_permission(user, "property_file.view")
            or has_permission(user, "property_file.create")
        ):
            return super().get_queryset().none()
        qs = scoped_property_file_queryset(user).select_related("property", "deal_type", "deal_type_version")
        responsibility = (self.request.query_params.get("responsibility") or "").strip().lower()
        if responsibility == "mine":
            qs = qs.filter(assigned_to_id=user.pk)
        return qs

    @convert_errors
    @transaction.atomic
    @idempotent_action("crm.listing.create")
    def create(self, request, *args, **kwargs):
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
                    "changed_by_name": (row.changed_by.get_full_name() or row.changed_by.username)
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

    @action(detail=False, methods=["get"], permission_classes=[])
    @convert_errors
    def explore(self, request):
        qs = services.explore_listings_queryset(request.query_params)
        page = self.paginate_queryset(qs)
        items = page if page is not None else qs[:200]
        data = serializers.ExploreListingSerializer(items, many=True, context=self.get_serializer_context()).data
        return self.get_paginated_response(data) if page is not None else Response(data)


class ExploreCrmViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = []
    authentication_classes = []
    serializer_class = serializers.ExploreListingSerializer
    pagination_class = CrmListPagination

    def get_queryset(self):
        return services.explore_listings_queryset(self.request.query_params)

    @convert_errors
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)


class PropertyReviewQueueViewSet(CrmBase):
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
    def summary(self, request):
        user = request.user
        case_view = PropertyCaseViewSet()
        case_view.request = request
        inquiry_view = InquiryViewSet()
        inquiry_view.request = request
        cases = case_view.get_queryset()
        inquiries = inquiry_view.get_queryset()
        operational_cases = cases.filter(is_legacy=False)
        legacy_cases = cases.filter(is_legacy=True)
        contact_view = ContactViewSet()
        contact_view.request = request
        legacy_contacts = contact_view.get_queryset().filter(
            is_legacy_placeholder=True,
            legacy_review_status=models.LegacyReviewStatus.NEEDS_REVIEW,
        )
        pending_reviews = scoped_property_queryset(user).filter(
            review_status=Property.ReviewStatus.PENDING
        ).exclude(registration_case__is_legacy=True)
        data = {
            "property_cases": operational_cases.count(),
            "pending_leads": operational_cases.filter(lead_status=models.LeadStatus.PENDING).count() + inquiries.filter(lead_status=models.LeadStatus.PENDING).count(),
            "pending_assignments": operational_cases.filter(acceptance_status=models.AcceptanceStatus.PENDING, assigned_to=user).count() + inquiries.filter(acceptance_status=models.AcceptanceStatus.PENDING, assigned_to=user).count(),
            "pending_reviews": pending_reviews.count() if user_is_general_manager(user) or has_permission(user, "property.review_decide") else 0,
            "legacy_property_cases": legacy_cases.count(),
            "legacy_placeholder_contacts": legacy_contacts.count(),
            "active_listings": scoped_property_file_queryset(user).filter(
                status=PropertyFile.Status.ACTIVE,
                property__review_status=Property.ReviewStatus.APPROVED,
            ).count(),
            "open_deals": scoped_deal_queryset(user).filter(
                stage=models.Deal.Stage.NEGOTIATION
            ).count(),
            "my_tasks": Task.objects.filter(assigned_to=user, status=Task.Status.PENDING).count(),
        }
        if has_permission(user, "finance.view") or user_is_general_manager(user):
            from django.db.models import Sum

            commissions = scoped_commission_queryset(user)
            payments = scoped_payment_queryset(user)
            data["commission_final"] = commissions.aggregate(total=Sum("final_amount"))["total"] or 0
            data["received"] = models.PaymentAllocation.objects.filter(
                payment__in=payments,
                payment__status__in=(models.Payment.Status.CONFIRMED, models.Payment.Status.REVERSED),
                payment__direction=models.Payment.Direction.IN,
            ).aggregate(total=Sum("amount"))["total"] or 0
            data["shares_paid"] = models.PaymentAllocation.objects.filter(
                payment__in=payments,
                payment__status__in=(models.Payment.Status.CONFIRMED, models.Payment.Status.REVERSED),
                payment__direction=models.Payment.Direction.OUT,
            ).aggregate(total=Sum("amount"))["total"] or 0
        return Response(data)

    @action(detail=False, methods=["get"])
    def reports(self, request):
        user = request.user
        if not (user_is_general_manager(user) or has_permission(user, "analytics.view") or has_permission(user, "finance.view")):
            raise PermissionDenied("شما به گزارش‌ها دسترسی ندارید.")
        from django.db.models import Count, Sum

        case_view = PropertyCaseViewSet()
        case_view.request = request
        inquiry_view = InquiryViewSet()
        inquiry_view.request = request
        cases = case_view.get_queryset()
        inquiries = inquiry_view.get_queryset()
        contact_view = ContactViewSet()
        contact_view.request = request
        legacy_placeholder_contacts = contact_view.get_queryset().filter(
            is_legacy_placeholder=True,
            legacy_review_status=models.LegacyReviewStatus.NEEDS_REVIEW,
        )
        deals = scoped_deal_queryset(user)
        commissions = scoped_commission_queryset(user)
        return Response(
            {
                "cases_by_stage": list(cases.filter(is_legacy=False).values("status").annotate(count=Count("id"))),
                "legacy_property_cases": cases.filter(is_legacy=True).count(),
                "legacy_placeholder_contacts": legacy_placeholder_contacts.count(),
                "inquiries_by_stage": list(inquiries.values("status").annotate(count=Count("id"))),
                "deals_by_stage": list(deals.values("stage").annotate(count=Count("id"))),
                "commissions": {"final": commissions.aggregate(total=Sum("final_amount"))["total"] or 0},
            }
        )


class WorkflowSettingsViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    @action(detail=False, methods=["get", "patch", "put"])
    def current(self, request):
        require_general_manager(request.user)
        instance = models.WorkflowSettings.load()
        if request.method == "GET":
            return Response(serializers.WorkflowSettingsSerializer(instance).data)
        serializer = serializers.WorkflowSettingsSerializer(instance, data=request.data, partial=request.method == "PATCH")
        serializer.is_valid(raise_exception=True)
        serializer.save(updated_by=request.user)
        return Response(serializer.data)
