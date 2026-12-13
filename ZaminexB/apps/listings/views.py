
from apps.basics.channels import default_channel
from .supply import available_supply, with_supply_hold
from apps.crm.services.supply_access import supply_in_scope, require_supply_operation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404
from django.shortcuts import render, get_object_or_404, redirect
from django.middleware.csrf import get_token
from django.contrib.auth.decorators import login_required
from django.db import transaction
from django.db.models import Q, Exists, OuterRef
from django.utils import timezone
from rest_framework import generics, viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.authentication import SessionAuthentication
from rest_framework.response import Response

from apps.accounts.permissions import has_permission, user_is_general_manager, require_permission
from apps.accounts.scoping import team_user_ids, user_in_scope, user_is_admin
from apps.common.fuzzy_search import apply_fuzzy_search
from apps.common.pagination import StandardResultsSetPagination
from apps.properties.models import Property
from .explorer import active_property_file_queryset as _active_property_file_queryset
from .models import PropertyFile
from .serializers import (
    PropertyFileListSerializer,
    PropertyFileSerializer,
    PublicPropertyFileSerializer,
    PublicPropertyFileDetailSerializer,
    StaffPropertyFileCardSerializer,
    StaffPropertyFileDetailSerializer,
)


def _sync_property_status_from_property_files(property_file):
    property_id = getattr(property_file, "property_id", None)
    if not property_id:
        return

    with transaction.atomic():
        prop = (
            Property.objects.select_for_update().filter(pk=property_id).first()
        )
        if prop is None or prop.status == Property.Status.DRAFT:
            return

        other_sold = PropertyFile.objects.filter(
            property_id=property_id,
            status=PropertyFile.Status.SOLD,
        ).exclude(pk=property_file.pk).exists()

        if property_file.status == PropertyFile.Status.SOLD:
            new_status = Property.Status.SOLD
        elif other_sold:
            new_status = Property.Status.SOLD
        else:
            new_status = Property.Status.AVAILABLE

        if prop.status != new_status:
            prop.status = new_status
            prop.save(update_fields=["status", "updated_at"])



def _apply_property_file_search_filters(queryset, params, *, include_text=True):
    search = (params.get("q") or "").strip() if include_text else ""
    if search:
        queryset = queryset.filter(
            Q(title__icontains=search)
            | Q(description__icontains=search)
            | Q(property__title__icontains=search)
            | Q(property__neighborhood__icontains=search)
            | Q(property__district__display_name__icontains=search)
            | Q(property__district__city__display_name__icontains=search)
            | Q(deal_type__display_name__icontains=search)
        )

    from .search_filters import apply_deal_type_selection
    queryset = apply_deal_type_selection(queryset, params)

    city = (params.get("city") or "").strip()
    if city:
        if city.isdigit():
            queryset = queryset.filter(property__district__city_id=city)
        else:
            queryset = queryset.filter(
                Q(property__district__city__display_name__iexact=city)
                | Q(property__district__city__name__iexact=city)
            )

    from apps.common.search_locations import apply_district_selection
    queryset = apply_district_selection(queryset, params.get("district"), prefix="property__", lookup="iexact")

    property_type = (params.get("propertyTypeRef") or "").strip()
    if property_type:
        if property_type.isdigit():
            queryset = queryset.filter(property__property_type_ref_id=property_type)
        else:
            queryset = queryset.filter(
                Q(property__property_type_ref__name__iexact=property_type)
                | Q(property__property_type_ref__display_name__icontains=property_type)
            )

    channel = (params.get("channel") or "").strip()
    if channel and channel.lower() != "all":
        queryset = queryset.filter(publish_channel__iexact=channel)

    from apps.common.search_attributes import apply_area_bounds
    queryset = apply_area_bounds(queryset, params, path="property__")

    from apps.common.search_attributes import apply_search_attributes
    return apply_search_attributes(_apply_financial_range_filters(queryset, params), params, property_path="property__")






def _apply_financial_range_filters(queryset, params):
    from .search_filters import apply_financial_ranges
    return apply_financial_ranges(queryset, params)


class StaffExplorerPermission(IsAuthenticated):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and has_permission(request.user, "listing.view")


class PublicPropertyFileExploreView(generics.ListAPIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [StaffExplorerPermission]
    serializer_class = PublicPropertyFileSerializer
    pagination_class = StandardResultsSetPagination

    def get_queryset(self):
        queryset = (
            available_supply(PropertyFile.objects.all()).filter(
                status=PropertyFile.Status.ACTIVE,
                publish_channel=default_channel("publish"),
                property__status__in=(Property.Status.AVAILABLE, Property.Status.RESERVED),
                property__review_status=Property.ReviewStatus.APPROVED,
            )
            .select_related(
                "deal_type",
                "property",
                "property__property_type_ref",
                "property__district__city",
            )
            .prefetch_related("property__images")
        )
        return _apply_property_file_search_filters(queryset, self.request.query_params).order_by(
            "-created_at", "-id"
        )


class PublicPropertyFileDetailView(generics.RetrieveAPIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [StaffExplorerPermission]
    serializer_class = PublicPropertyFileDetailSerializer

    def get_queryset(self):
        return (
            available_supply(PropertyFile.objects.all()).filter(
                status=PropertyFile.Status.ACTIVE,
                publish_channel=default_channel("publish"),
                property__status__in=(Property.Status.AVAILABLE, Property.Status.RESERVED),
                property__review_status=Property.ReviewStatus.APPROVED,
            )
            .select_related(
                "deal_type",
                "property",
                "property__property_type_ref",
                "property__district__city",
            )
            .prefetch_related("property__images")
        )


@login_required
def public_property_file_explorer(request):
    require_permission(request.user, "listing.view")
    return render(request, "listings/explore.html")


@login_required
def public_property_file_detail(request, pk):
    require_permission(request.user, "listing.view")
    property_file = get_object_or_404(
        available_supply(PropertyFile.objects.all()).filter(
            status=PropertyFile.Status.ACTIVE,
            publish_channel=default_channel("publish"),
            property__status__in=(Property.Status.AVAILABLE, Property.Status.RESERVED),
            property__review_status=Property.ReviewStatus.APPROVED,
        ).select_related("property"),
        pk=pk,
    )
    user = request.user
    initial_data = {
        "isAuthenticated": bool(user.is_authenticated),
        "csrfToken": get_token(request),
    }
    return render(
        request,
        "listings/detail.html",
        {"property_file": property_file, "initial_data": initial_data},
    )


class PropertyFileViewSet(viewsets.ModelViewSet):
    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method in {"GET", "HEAD"}:
            require_permission(request.user, "listing.view")
        code = {
            "create": "listing.create", "update": "listing.edit",
            "partial_update": "listing.edit", "destroy": "listing.edit",
            "assign": "property_file.assign", "transition": "listing.status",
            "pause": "listing.status", "archive": "listing.status",
            "unarchive": "listing.status", "mark_sold": "listing.status",
        }.get(self.action)
        if code:
            require_permission(request.user, code)

    def handle_exception(self, exc):
        if isinstance(exc, DjangoValidationError):
            exc = ValidationError(exc.message_dict if hasattr(exc, "message_dict") else exc.messages)
        return super().handle_exception(exc)

    def perform_destroy(self, instance):
        from .supply import assert_current_supply
        require_supply_operation(self.request.user, instance, 'listing.edit')
        assert_current_supply(instance)
        return super().perform_destroy(instance)

    serializer_class = PropertyFileSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = StandardResultsSetPagination

    def get_serializer_class(self):
        if self.action == "list":
            return PropertyFileListSerializer
        return PropertyFileSerializer

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if self.action == "list":
            from apps.analytics.metrics import annotate_effective_prices

            property_ids = set(
                self.filter_queryset(self.get_queryset())
                .values_list("property_id", flat=True)
            )
            context["effective_price_map"] = annotate_effective_prices(property_ids)
        return context

    def get_queryset(self):
        user = self.request.user
        if self.action in {"retrieve", "versions", "list"}:
            from apps.crm.services.access import scoped_property_file_queryset
            require_permission(user, "listing.view")
            qs = scoped_property_file_queryset(user).select_related(
                'property', 'created_by', 'assigned_to', 'deal_type', 'deal_type_version'
            )
        elif user_is_general_manager(user):
            qs = PropertyFile.objects.all().select_related(
                'property', 'created_by', 'assigned_to', 'deal_type', 'deal_type_version'
            )
        else:
            from apps.crm.services.access import scoped_property_file_queryset
            qs = scoped_property_file_queryset(user).select_related(
                'property', 'created_by', 'assigned_to', 'deal_type', 'deal_type_version'
            )

        responsibility = (self.request.query_params.get("responsibility") or "").strip().lower()
        if responsibility == "mine":
            qs = qs.filter(assigned_to_id=user.pk)
        elif responsibility == "range" and user_is_general_manager(user):
            range_id = self.request.query_params.get("sales_range") or self.request.query_params.get("scope")
            if range_id and str(range_id).isdigit():
                from apps.accounts.models import SalesRange

                sr = SalesRange.objects.filter(pk=int(range_id)).first()
                if sr is not None:
                    member_ids = set(sr.members.values_list("pk", flat=True)) | set(sr.managers.values_list("pk", flat=True))
                    qs = qs.filter(assigned_to_id__in=member_ids)

        qs = with_supply_hold(qs)
        qs = qs.prefetch_related("created_by__groups", "assigned_to__groups")
        if self.action == "list":
            qs = qs.select_related(
                'assigned_to__consultant_profile',
                'created_by__consultant_profile',
            ).prefetch_related(
                'property__images',
                'property__followups',
                'property__tasks',
            )
        else:
            qs = qs.prefetch_related('property__images')

        if getattr(self, "action", None) != "list":
            return qs.order_by("-created_at")

        q = self.request.query_params.get("q")
        fuzzy_search_active = bool(q and q.strip())
        if q:
            qs = apply_fuzzy_search(
                qs,
                q,
                [
                    "title",
                    "description",
                    "id",
                    "property__title",
                    "property__internal_code",
                    "property__address",
                    "property__neighborhood",
                    "property__district__display_name",
                    "property__district__name",
                    "assigned_to__consultant_profile__full_name",
                    "assigned_to__username",
                    "assigned_to__first_name",
                    "assigned_to__last_name",
                ],
            )

        status_param = self.request.query_params.get("status")
        show_sold = self.request.query_params.get("show_sold") or self.request.query_params.get("showSold")
        include_sold = self.request.query_params.get("include_sold") or self.request.query_params.get("includeSold")

        if status_param:
            qs = qs.filter(status__iexact=status_param)
        elif str(show_sold).lower() in ("true", "1"):
            qs = qs.filter(status=PropertyFile.Status.SOLD)
        elif str(include_sold).lower() in ("true", "1"):
            pass
        else:
            qs = qs.exclude(status=PropertyFile.Status.SOLD)

        consultant = self.request.query_params.get("consultant") or self.request.query_params.get("assigned_to")
        if consultant and user_is_general_manager(user):
            if str(consultant).isdigit():
                qs = qs.filter(assigned_to_id=consultant)
            else:
                qs = apply_fuzzy_search(qs, consultant, ["assigned_to__username"])

        prop = self.request.query_params.get("property")
        if prop:
            if str(prop).isdigit():
                qs = qs.filter(property_id=prop)
            else:
                qs = apply_fuzzy_search(qs, prop, ["property__title"])

        qs = _apply_property_file_search_filters(qs, self.request.query_params, include_text=False)

        if fuzzy_search_active:
            return qs
        return qs.order_by("-created_at")

    @action(detail=False, methods=["get"], url_path="explore")
    def explore(self, request):
        queryset = _active_property_file_queryset()
        inquiry_id = request.query_params.get("inquiry_id")
        if inquiry_id is not None:
            from apps.crm.models import Inquiry, Introduction
            from apps.crm.services import can_view_case
            from apps.crm.services.inquiry_workflow import introduction_listing_candidates
            if not inquiry_id.isdecimal() or len(inquiry_id) > 19 or not 0 < int(inquiry_id) <= 9223372036854775807:
                raise ValidationError({"inquiry_id": "شناسه درخواست معتبر نیست."})
            if not has_permission(request.user, "inquiry.view"):
                raise PermissionDenied("مشاهده درخواست متقاضی برای شما مجاز نیست.")
            inquiry = get_object_or_404(Inquiry, pk=int(inquiry_id))
            if not can_view_case(request.user, inquiry):
                raise PermissionDenied("شما به این درخواست دسترسی ندارید.")
            candidates = introduction_listing_candidates(inquiry, request.user)
            introductions = Introduction.objects.filter(inquiry=inquiry, property_file_id=OuterRef("pk"))
            queryset = queryset.filter(pk__in=candidates.values("pk")).annotate(
                already_introduced=Exists(introductions.filter(status=Introduction.Status.OPEN)),
                previously_introduced=Exists(introductions),
            )
        queryset = _apply_property_file_search_filters(
            queryset, request.query_params
        ).order_by("-created_at", "-id")
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = StaffPropertyFileCardSerializer(
                page, many=True, context=self.get_serializer_context()
            )
            return self.get_paginated_response(serializer.data)
        serializer = StaffPropertyFileCardSerializer(
            queryset, many=True, context=self.get_serializer_context()
        )
        return Response(serializer.data)

    @action(detail=False, methods=["get"], url_path=r"explore/(?P<pk>[^/.]+)")
    def explore_detail(self, request, pk=None):
        if not str(pk).isdigit():
            raise Http404
        queryset = _active_property_file_queryset()
        inquiry_id = request.query_params.get('inquiry_id')
        if inquiry_id is not None:
            from apps.crm.models import Inquiry, Deal
            from apps.crm.services import can_view_case
            if not inquiry_id.isdecimal() or len(inquiry_id) > 19 or not 0 < int(inquiry_id) <= 9223372036854775807:
                raise ValidationError({'inquiry_id': 'شناسه درخواست معتبر نیست.'})
            if not has_permission(request.user, 'inquiry.view'):
                raise PermissionDenied('مشاهده درخواست متقاضی برای شما مجاز نیست.')
            inquiry = get_object_or_404(Inquiry, pk=int(inquiry_id))
            if not can_view_case(request.user, inquiry):
                raise PermissionDenied('شما به این درخواست دسترسی ندارید.')
            own_properties = Deal.objects.filter(inquiry=inquiry, stage__in=('NEGOTIATION', 'AGREED', 'CONTRACT', 'FINALIZED')).values('property_file__property_id')
            queryset = PropertyFile.objects.filter(Q(pk__in=queryset.values('pk')) | Q(property_id__in=own_properties))
        property_file = get_object_or_404(queryset, pk=pk)
        serializer = StaffPropertyFileDetailSerializer(
            property_file, context=self.get_serializer_context()
        )
        return Response(serializer.data)

    @action(detail=False, methods=["get"], url_path="recommendations")
    def recommendations(self, request):
        queryset = _apply_property_file_search_filters(
            _active_property_file_queryset(request.user, request.query_params),
            request.query_params,
        ).order_by("-created_at", "-id")
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = StaffPropertyFileCardSerializer(
                page, many=True, context=self.get_serializer_context()
            )
            return self.get_paginated_response(serializer.data)
        serializer = StaffPropertyFileCardSerializer(
            queryset, many=True, context=self.get_serializer_context()
        )
        return Response(serializer.data)

    @action(detail=True, methods=["get"])
    def versions(self, request, pk=None):
        property_file = self.get_object()
        return Response([
            {"version": item.version_number, "snapshot": item.snapshot, "changed_by": item.changed_by_id, "created_at": item.created_at}
            for item in property_file.versions.all()
        ])

    @action(detail=True, methods=["post"])
    def transition(self, request, pk=None):
        property_file = self.get_object()
        if not has_permission(request.user, "property_file.status"):
            return Response({"detail": "شما اجازه تغییر وضعیت فایل را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        require_supply_operation(request.user, property_file, 'listing.status')
        expected_version = request.data.get("version")
        if expected_version is not None and str(expected_version) != str(property_file.version):
            return Response({"detail": "نسخه فایل تغییر کرده است؛ صفحه را تازه کنید.", "code": "version_conflict"}, status=status.HTTP_409_CONFLICT)
        target = str(request.data.get("status") or "").upper()
        factory = getattr(PropertyFile, "transition_to", None)
        values = dict(PropertyFile.Status.choices)
        if target not in values:
            raise ValidationError({"status": "وضعیت مقصد معتبر نیست."})
        try:
            with transaction.atomic():
                property_file.transition_to(target, str(request.data.get("reason") or ""))
                property_file.save(update_fields=["status", "rejection_reason", "updated_at"])
        except DjangoValidationError as exc:
            raise ValidationError(exc.message_dict if hasattr(exc, "message_dict") else exc.messages) from exc
        return Response(PropertyFileSerializer(property_file, context=self.get_serializer_context()).data)

    @transaction.atomic
    def _save_supply(self, serializer, instance=None):
        from apps.crm.services.supply_workflow import save_listing
        payload = dict(serializer.validated_data)
        for field in ("property", "deal_type", "deal_type_version"):
            if payload.get(field) is not None:
                payload[field] = payload[field].pk
        payload["version"] = self.request.data.get("version")
        if instance and payload.get("property", instance.property_id) != instance.property_id:
            raise ValidationError({"property": "ملک فایل عرضه قابل تغییر نیست."})
        try:
            listing = save_listing(self.request.user, payload, listing_instance=instance)
        except DjangoValidationError as exc:
            raise ValidationError(exc.message_dict if hasattr(exc, "message_dict") else exc.messages) from exc
        attributes = serializer._pop_attribute_payload()
        if attributes is not None:
            serializer._save_attribute_values(listing, attributes)
        serializer._validate_required_attributes(listing, listing.deal_type, "attribute_links")
        serializer.instance = listing

    def perform_create(self, serializer):
        self._save_supply(serializer)

    def perform_update(self, serializer):
        require_permission(self.request.user, "listing.edit", "شما اجازه ویرایش فایل را ندارید.")
        self._save_supply(serializer, serializer.instance)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        return Response({"detail": "تأیید مستقل فایل حذف شده است؛ بررسی روی خود ملک انجام می‌شود."}, status=status.HTTP_410_GONE)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        return Response({"detail": "تأیید مستقل فایل حذف شده است؛ بررسی روی خود ملک انجام می‌شود."}, status=status.HTTP_410_GONE)

    @action(detail=True, methods=['post'])
    def pause(self, request, pk=None):
        property_file = self.get_object()
        if not has_permission(request.user, "property_file.status"):
            return Response({"detail": "شما اجازه تغییر وضعیت فایل را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        require_supply_operation(request.user, property_file, 'listing.status')

        if property_file.status == PropertyFile.Status.ACTIVE:
            property_file.status = PropertyFile.Status.PAUSED
        elif property_file.status == PropertyFile.Status.PAUSED:
            property_file.status = PropertyFile.Status.ACTIVE
        else:
            return Response({"detail": "فایل باید فعال یا متوقف‌شده باشد."}, status=status.HTTP_400_BAD_REQUEST)

        property_file.save(update_fields=['status', 'updated_at'])
        return Response(PropertyFileSerializer(property_file).data)

    @action(detail=True, methods=['post'])
    def archive(self, request, pk=None):
        property_file = self.get_object()
        if not has_permission(request.user, "property_file.status"):
            return Response({"detail": "شما اجازه تغییر وضعیت فایل را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        require_supply_operation(request.user, property_file, 'listing.status')
        if property_file.status == PropertyFile.Status.DRAFT:
            raise ValidationError({"detail": "پیش‌نویس را نمی‌توان بایگانی کرد."})
        property_file.status = PropertyFile.Status.ARCHIVED
        property_file.save(update_fields=['status', 'updated_at'])
        return Response(PropertyFileSerializer(property_file).data)

    @action(detail=True, methods=['post'])
    def unarchive(self, request, pk=None):
        property_file = self.get_object()
        if not has_permission(request.user, "property_file.status"):
            return Response({"detail": "شما اجازه تغییر وضعیت فایل را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        require_supply_operation(request.user, property_file, 'listing.status')
        if property_file.status != PropertyFile.Status.ARCHIVED:
            return Response({"detail": "فایل باید بایگانی‌شده باشد."}, status=status.HTTP_400_BAD_REQUEST)
        if property_file.property.status not in (Property.Status.AVAILABLE, Property.Status.RESERVED):
            raise ValidationError({"property": "ابتدا باید ملک مربوطه توسط مدیر تأیید شود."})
        if (
            property_file.deal_type_id is not None
            and PropertyFile.objects.filter(
                property_id=property_file.property_id, deal_type_id=property_file.deal_type_id
            )
            .exclude(status=PropertyFile.Status.ARCHIVED)
            .exclude(pk=property_file.pk)
            .exists()
        ):
            raise ValidationError({"detail": "برای این ملک با این نوع معامله فایل فعال دیگری وجود دارد."})
        property_file.status = PropertyFile.Status.ACTIVE
        property_file.save(update_fields=['status', 'updated_at'])
        return Response(PropertyFileSerializer(property_file).data)

    def destroy(self, request, *args, **kwargs):
        property_file = self.get_object()
        if not has_permission(request.user, "property_file.edit"):
            return Response({"detail": "شما اجازه حذف فایل را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        require_supply_operation(request.user, property_file, 'listing.edit')
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=['post'])
    def sold(self, request, pk=None):
        property_file = self.get_object()
        if not has_permission(request.user, "property_file.status"):
            return Response({"detail": "شما اجازه تغییر وضعیت فایل را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        require_supply_operation(request.user, property_file, 'listing.status')
        if property_file.status == PropertyFile.Status.DRAFT:
            raise ValidationError({"detail": "پیش‌نویس تا زمان تأیید مدیر قابل واگذاری نیست."})
        property_file.status = PropertyFile.Status.SOLD
        property_file.save(update_fields=['status', 'updated_at'])
        _sync_property_status_from_property_files(property_file)
        return Response(PropertyFileSerializer(property_file).data)

    @action(detail=True, methods=['post'])
    def set_status(self, request, pk=None):
        property_file = self.get_object()
        user = request.user
        if not has_permission(user, "property_file.status"):
            return Response({"detail": "شما اجازه تغییر وضعیت فایل را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        require_supply_operation(user, property_file, 'listing.status')

        new_status = request.data.get("status") or request.query_params.get("status")
        valid_statuses = [choice.value for choice in PropertyFile.Status]
        if not new_status or str(new_status) not in valid_statuses:
            return Response({"detail": "وضعیت نامعتبر است."}, status=status.HTTP_400_BAD_REQUEST)

        if str(new_status) == PropertyFile.Status.ACTIVE and property_file.status == PropertyFile.Status.DRAFT and property_file.property.review_status != Property.ReviewStatus.APPROVED:
            raise ValidationError({"property": "فایل عرضه فقط برای ملک تأییدشده فعال می‌شود."})

        property_file.status = str(new_status)
        property_file.save(update_fields=['status', 'updated_at'])
        _sync_property_status_from_property_files(property_file)

        return Response(PropertyFileSerializer(property_file).data)


@login_required
def property_file_list(request):
    return render(request, "listings/property_file_list.html", {"listing_props": {}})
