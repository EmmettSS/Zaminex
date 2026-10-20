from django.http import Http404
from django.shortcuts import render, get_object_or_404, redirect
from django.middleware.csrf import get_token
from django.contrib.auth.decorators import login_required
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import generics, viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.accounts.permissions import has_permission, require_permission
from apps.accounts.scoping import team_user_ids, user_in_scope, user_is_admin
from apps.common.attribute_values import attribute_payload_changed
from apps.common.fuzzy_search import apply_fuzzy_search
from apps.common.pagination import StandardResultsSetPagination
from apps.notifications.models import Notification
from apps.notifications.services import (
    actor_display_name,
    notify_admins_pending_review,
    notify_users,
)
from apps.properties.models import Property
from apps.tickets.access import active_recipient_queryset
from .models import Listing, ListingAttributeValue
from .serializers import (
    ListingListSerializer,
    ListingSerializer,
    PublicListingSerializer,
    PublicListingDetailSerializer,
    StaffListingCardSerializer,
    StaffListingDetailSerializer,
)


def _sync_property_status_from_listings(listing):
    property_id = getattr(listing, "property_id", None)
    if not property_id:
        return

    with transaction.atomic():
        prop = (
            Property.objects.select_for_update().filter(pk=property_id).first()
        )
        if prop is None or prop.status == Property.Status.DRAFT:
            return

        other_sold = Listing.objects.filter(
            property_id=property_id,
            status=Listing.Status.SOLD,
        ).exclude(pk=listing.pk).exists()

        if listing.status == Listing.Status.SOLD:
            new_status = Property.Status.SOLD
        elif other_sold:
            new_status = Property.Status.SOLD
        else:
            new_status = Property.Status.AVAILABLE

        if prop.status != new_status:
            prop.status = new_status
            prop.save(update_fields=["status", "updated_at"])



def _listing_payload_changed(instance, serializer) -> bool:
    for field, value in serializer.validated_data.items():
        if field == "status":
            continue
        if getattr(instance, field, None) != value:
            return True

    request = serializer.context.get("request")
    payload = request.data.get("attributes") if request is not None else None
    return attribute_payload_changed(
        instance, payload, ListingAttributeValue, "listing"
    )


def _listing_review_metadata(listing) -> dict:
    return {
        "listingId": listing.pk,
        "propertyId": listing.property_id,
        "title": listing.title,
    }


def _notify_listing_pending_review(listing, actor) -> None:
    notify_admins_pending_review(
        notification_type=Notification.NotificationType.LISTING_PENDING_REVIEW,
        title="آگهی جدید در انتظار تأیید",
        message=(
            f"آگهی «{listing.title}» توسط {actor_display_name(actor)} "
            "برای بررسی به مدیران ارسال شد."
        ),
        metadata=_listing_review_metadata(listing),
        actor=actor,
        permission_code="listing.review",
    )


def _notify_listing_decision(actor, listing, approved: bool) -> None:
    recipient = listing.assigned_to or listing.created_by
    if recipient is None or recipient.pk == getattr(actor, "pk", None):
        return

    metadata = _listing_review_metadata(listing)
    if approved:
        notify_users(
            [recipient],
            notification_type=Notification.NotificationType.LISTING_APPROVED,
            title="تأیید آگهی",
            message=f"آگهی «{listing.title}» تأیید و منتشر شد.",
            metadata=metadata,
        )
    else:
        notify_users(
            [recipient],
            notification_type=Notification.NotificationType.LISTING_REJECTED,
            title="بازگرداندن آگهی برای اصلاح",
            message=(
                f"آگهی «{listing.title}» برای اصلاح بازگردانده شد: "
                f"{listing.rejection_reason}"
            ),
            metadata=metadata,
        )


PRICE_CEILINGS = (("saleMax", "sale_price"), ("depositMax", "deposit"), ("rentMax", "monthly_rent"))


def _apply_listing_search_filters(queryset, params):
    search = (params.get("q") or "").strip()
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

    deal_type = (params.get("dealType") or params.get("deal_type") or "").strip()
    if deal_type:
        if deal_type.isdigit():
            queryset = queryset.filter(deal_type_id=deal_type)
        else:
            queryset = queryset.filter(
                Q(deal_type__name__iexact=deal_type)
                | Q(deal_type__display_name__iexact=deal_type)
            )

    city = (params.get("city") or "").strip()
    if city:
        if city.isdigit():
            queryset = queryset.filter(property__district__city_id=city)
        else:
            queryset = queryset.filter(
                Q(property__district__city__display_name__icontains=city)
                | Q(property__district__city__name__icontains=city)
            )

    district = (params.get("district") or "").strip()
    if district:
        if district.isdigit():
            queryset = queryset.filter(property__district_id=district)
        else:
            queryset = queryset.filter(
                Q(property__neighborhood__icontains=district)
                | Q(property__district__display_name__icontains=district)
                | Q(property__district__name__icontains=district)
            )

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

    for parameter, operator in (("areaMin", "gte"), ("areaMax", "lte")):
        raw_value = (params.get(parameter) or "").strip()
        if not raw_value:
            continue
        try:
            area = int(raw_value)
        except (TypeError, ValueError):
            raise ValidationError({parameter: "مساحت باید عدد صحیح باشد."})
        if area < 0:
            raise ValidationError({parameter: "مساحت نمی‌تواند منفی باشد."})
        queryset = queryset.filter(**{f"property__area__{operator}": area})

    for parameter, field in PRICE_CEILINGS:
        raw_value = (params.get(parameter) or "").strip()
        if not raw_value:
            continue
        try:
            ceiling = int(raw_value)
        except (TypeError, ValueError):
            raise ValidationError({parameter: "سقف قیمت باید عدد صحیح باشد."})
        if ceiling < 0:
            raise ValidationError({parameter: "سقف قیمت نمی‌تواند منفی باشد."})
        queryset = queryset.filter(
            Q(**{f"{field}__isnull": True}) | Q(**{f"{field}__lte": ceiling})
        )

    return queryset


def _active_listing_queryset(user=None, params=None):
    queryset = Listing.objects.filter(
        status=Listing.Status.ACTIVE,
        property__status__in=(Property.Status.AVAILABLE, Property.Status.RESERVED),
    )
    active_owners = active_recipient_queryset().order_by().values("pk")
    queryset = queryset.filter(
        Q(assigned_to_id__in=active_owners)
        | Q(assigned_to__isnull=True, property__consultant_id__in=active_owners)
    )
    scope = ((params or {}).get("scope") or "").strip().lower()
    if user is not None and scope == "mine":
        queryset = queryset.filter(assigned_to_id__in=team_user_ids(user) or {user.pk})
    return queryset.select_related(
        "deal_type",
        "property",
        "property__property_type_ref",
        "property__district__city",
        "property__consultant",
        "property__consultant__consultant_profile",
        "property__consultant__admin_profile",
        "assigned_to",
        "assigned_to__consultant_profile",
        "assigned_to__admin_profile",
    ).prefetch_related("property__images")


class PublicListingExploreView(generics.ListAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = PublicListingSerializer
    pagination_class = StandardResultsSetPagination

    def get_queryset(self):
        queryset = (
            Listing.objects.filter(
                status=Listing.Status.ACTIVE,
                publish_channel=Listing.PublishChannel.WEBSITE,
                property__status__in=(Property.Status.AVAILABLE, Property.Status.RESERVED),
            )
            .select_related(
                "deal_type",
                "property",
                "property__property_type_ref",
                "property__district__city",
            )
            .prefetch_related("property__images")
        )
        return _apply_listing_search_filters(queryset, self.request.query_params).order_by(
            "-created_at", "-id"
        )


class PublicListingDetailView(generics.RetrieveAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = PublicListingDetailSerializer

    def get_queryset(self):
        return (
            Listing.objects.filter(
                status=Listing.Status.ACTIVE,
                publish_channel=Listing.PublishChannel.WEBSITE,
                property__status__in=(Property.Status.AVAILABLE, Property.Status.RESERVED),
            )
            .select_related(
                "deal_type",
                "property",
                "property__property_type_ref",
                "property__district__city",
            )
            .prefetch_related("property__images")
        )


def public_listing_explorer(request):
    return render(request, "listings/explore.html")


def public_listing_detail(request, pk):
    listing = get_object_or_404(
        Listing.objects.filter(
            status=Listing.Status.ACTIVE,
            publish_channel=Listing.PublishChannel.WEBSITE,
            property__status__in=(Property.Status.AVAILABLE, Property.Status.RESERVED),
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
        {"listing": listing, "initial_data": initial_data},
    )


class ListingViewSet(viewsets.ModelViewSet):
    serializer_class = ListingSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = StandardResultsSetPagination

    def get_serializer_class(self):
        if self.action == "list":
            return ListingListSerializer
        return ListingSerializer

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
        if user_is_admin(user):
            qs = Listing.objects.all().select_related(
                'property', 'created_by', 'assigned_to', 'deal_type'
            )
        else:
            qs = Listing.objects.filter(
                assigned_to_id__in=team_user_ids(user) or set()
            ).select_related(
                'property', 'created_by', 'assigned_to', 'deal_type'
            )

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
            qs = qs.filter(status=Listing.Status.SOLD)
        elif str(include_sold).lower() in ("true", "1"):
            pass
        else:
            qs = qs.exclude(status=Listing.Status.SOLD)

        consultant = self.request.query_params.get("consultant") or self.request.query_params.get("assigned_to")
        if consultant and user_is_admin(user):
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

        deal_type = self.request.query_params.get("dealType") or self.request.query_params.get("deal_type")
        if deal_type:
            if str(deal_type).isdigit():
                qs = qs.filter(deal_type_id=deal_type)
            else:
                qs = apply_fuzzy_search(
                    qs, deal_type, ["deal_type__display_name", "deal_type__name"]
                )

        rent_min = self.request.query_params.get("rentMin")
        rent_max = self.request.query_params.get("rentMax")
        if rent_min:
            qs = qs.filter(monthly_rent__gte=rent_min)
        if rent_max:
            qs = qs.filter(monthly_rent__lte=rent_max)

        deposit_min = self.request.query_params.get("depositMin")
        deposit_max = self.request.query_params.get("depositMax")
        if deposit_min:
            qs = qs.filter(deposit__gte=deposit_min)
        if deposit_max:
            qs = qs.filter(deposit__lte=deposit_max)

        sale_min = self.request.query_params.get("saleMin")
        sale_max = self.request.query_params.get("saleMax")
        if sale_min or sale_max:
            if sale_min and sale_max:
                qs = qs.filter(
                    Q(sale_price__gte=sale_min, sale_price__lte=sale_max) |
                    Q(deposit__gte=sale_min, deposit__lte=sale_max)
                )
            elif sale_min:
                qs = qs.filter(
                    Q(sale_price__gte=sale_min) |
                    Q(deposit__gte=sale_min)
                )
            elif sale_max:
                qs = qs.filter(
                    Q(sale_price__lte=sale_max) |
                    Q(deposit__lte=sale_max)
                )

        if fuzzy_search_active:
            return qs
        return qs.order_by("-created_at")

    @action(detail=False, methods=["get"], url_path="explore")
    def explore(self, request):
        queryset = _apply_listing_search_filters(
            _active_listing_queryset(), request.query_params
        ).order_by("-created_at", "-id")
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = StaffListingCardSerializer(
                page, many=True, context=self.get_serializer_context()
            )
            return self.get_paginated_response(serializer.data)
        serializer = StaffListingCardSerializer(
            queryset, many=True, context=self.get_serializer_context()
        )
        return Response(serializer.data)

    @action(detail=False, methods=["get"], url_path=r"explore/(?P<pk>[^/.]+)")
    def explore_detail(self, request, pk=None):
        if not str(pk).isdigit():
            raise Http404
        listing = get_object_or_404(_active_listing_queryset(), pk=pk)
        serializer = StaffListingDetailSerializer(
            listing, context=self.get_serializer_context()
        )
        return Response(serializer.data)

    @action(detail=False, methods=["get"], url_path="recommendations")
    def recommendations(self, request):
        queryset = _apply_listing_search_filters(
            _active_listing_queryset(request.user, request.query_params),
            request.query_params,
        ).order_by("-created_at", "-id")
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = StaffListingCardSerializer(
                page, many=True, context=self.get_serializer_context()
            )
            return self.get_paginated_response(serializer.data)
        serializer = StaffListingCardSerializer(
            queryset, many=True, context=self.get_serializer_context()
        )
        return Response(serializer.data)

    def perform_create(self, serializer):
        user = self.request.user
        require_permission(user, "listing.create", "شما اجازه ساخت آگهی را ندارید.")
        if user_is_admin(user):
            serializer.save(
                created_by=user,
                status=Listing.Status.ACTIVE,
                rejection_reason="",
            )
            return

        assigned_to = serializer.validated_data.get("assigned_to") or user
        if not has_permission(user, "listing.assign") or not user_in_scope(
            user, assigned_to.pk
        ):
            assigned_to = user

        listing = serializer.save(
            created_by=user,
            assigned_to=assigned_to,
            status=Listing.Status.DRAFT,
            rejection_reason="",
            review_requested_at=timezone.now(),
        )
        _notify_listing_pending_review(listing, user)

    def perform_update(self, serializer):
        user = self.request.user
        instance = serializer.instance
        require_permission(user, "listing.edit", "شما اجازه ویرایش آگهی را ندارید.")
        if not user_is_admin(user) and not user_in_scope(
            user, instance.assigned_to_id
        ):
            raise PermissionDenied("شما اجازه ویرایش این آگهی را ندارید.")
        if user_is_admin(user):
            serializer.save()
            return

        payload_changed = _listing_payload_changed(instance, serializer)
        assigned_to = serializer.validated_data.get("assigned_to") or instance.assigned_to
        if not has_permission(user, "listing.assign") or not user_in_scope(
            user, assigned_to.pk if assigned_to else None
        ):
            assigned_to = instance.assigned_to
        save_options = {"assigned_to": assigned_to}
        resubmitted = False

        if instance.status == Listing.Status.DRAFT:
            save_options["status"] = Listing.Status.DRAFT
            if payload_changed:
                if instance.rejection_reason:
                    save_options["rejection_reason"] = ""
                if instance.review_requested_at is None:
                    save_options["review_requested_at"] = timezone.now()
                    resubmitted = True
        elif payload_changed:
            save_options["status"] = Listing.Status.DRAFT
            save_options["rejection_reason"] = ""
            save_options["review_requested_at"] = timezone.now()
            resubmitted = True

        listing = serializer.save(**save_options)
        if resubmitted:
            _notify_listing_pending_review(listing, user)

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def approve(self, request, pk=None):
        if not has_permission(request.user, "listing.review"):
            return Response({"detail": "شما اجازه تأیید آگهی را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        listing = self.get_object()
        listing = Listing.objects.select_for_update().select_related("property").get(pk=listing.pk)
        if listing.status != Listing.Status.DRAFT:
            raise ValidationError({"detail": "فقط آگهی پیش‌نویس قابل تأیید است."})
        if listing.property.status not in (Property.Status.AVAILABLE, Property.Status.RESERVED):
            raise ValidationError({"property": "ابتدا باید ملک مربوطه توسط مدیر تأیید شود."})
        listing.status = Listing.Status.ACTIVE
        listing.rejection_reason = ""
        listing.review_requested_at = None
        listing.save(
            update_fields=[
                'status',
                'rejection_reason',
                'review_requested_at',
                'updated_at',
            ]
        )
        _notify_listing_decision(request.user, listing, approved=True)
        return Response(ListingSerializer(listing, context=self.get_serializer_context()).data)

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def reject(self, request, pk=None):
        if not has_permission(request.user, "listing.review"):
            return Response({"detail": "شما اجازه بازگرداندن آگهی را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        listing = self.get_object()
        listing = Listing.objects.select_for_update().get(pk=listing.pk)
        reason = str(request.data.get("reason") or "").strip()
        if not reason:
            raise ValidationError({"reason": "ذکر دلیل بازگرداندن آگهی الزامی است."})
        if len(reason) > 1000:
            raise ValidationError({"reason": "دلیل بازگرداندن نمی‌تواند بیش از ۱۰۰۰ نویسه باشد."})
        listing.status = Listing.Status.DRAFT
        listing.rejection_reason = reason
        listing.review_requested_at = None
        listing.save(
            update_fields=[
                'status',
                'rejection_reason',
                'review_requested_at',
                'updated_at',
            ]
        )
        _notify_listing_decision(request.user, listing, approved=False)
        return Response(ListingSerializer(listing, context=self.get_serializer_context()).data)

    @action(detail=True, methods=['post'])
    def pause(self, request, pk=None):
        listing = self.get_object()
        if not has_permission(request.user, "listing.status"):
            return Response({"detail": "شما اجازه تغییر وضعیت آگهی را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        if not user_is_admin(request.user) and not user_in_scope(request.user, listing.assigned_to_id):
            return Response({"detail": "شما اجازه انجام این عملیات را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        if listing.status == Listing.Status.DRAFT:
            raise ValidationError({"detail": "پیش‌نویس تا زمان تأیید مدیر قابل توقف نیست."})
            
        if listing.status == Listing.Status.ACTIVE:
            listing.status = Listing.Status.PAUSED
        elif listing.status == Listing.Status.PAUSED:
            listing.status = Listing.Status.ACTIVE
        else:
            return Response({"detail": "آگهی باید فعال یا متوقف‌شده باشد."}, status=status.HTTP_400_BAD_REQUEST)
            
        listing.save(update_fields=['status', 'updated_at'])
        return Response(ListingSerializer(listing).data)

    @action(detail=True, methods=['post'])
    def archive(self, request, pk=None):
        listing = self.get_object()
        if not has_permission(request.user, "listing.status"):
            return Response({"detail": "شما اجازه تغییر وضعیت آگهی را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        if not user_is_admin(request.user) and not user_in_scope(request.user, listing.assigned_to_id):
            return Response({"detail": "شما اجازه انجام این عملیات را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        if listing.status == Listing.Status.DRAFT:
            raise ValidationError({"detail": "پیش‌نویس را نمی‌توان بایگانی کرد."})
        listing.status = Listing.Status.ARCHIVED
        listing.save(update_fields=['status', 'updated_at'])
        return Response(ListingSerializer(listing).data)

    @action(detail=True, methods=['post'])
    def unarchive(self, request, pk=None):
        listing = self.get_object()
        if not has_permission(request.user, "listing.status"):
            return Response({"detail": "شما اجازه تغییر وضعیت آگهی را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        if not user_is_admin(request.user) and not user_in_scope(request.user, listing.assigned_to_id):
            return Response({"detail": "شما اجازه انجام این عملیات را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        if listing.status != Listing.Status.ARCHIVED:
            return Response({"detail": "آگهی باید بایگانی‌شده باشد."}, status=status.HTTP_400_BAD_REQUEST)
        if listing.property.status not in (Property.Status.AVAILABLE, Property.Status.RESERVED):
            raise ValidationError({"property": "ابتدا باید ملک مربوطه توسط مدیر تأیید شود."})
        listing.status = Listing.Status.ACTIVE
        listing.save(update_fields=['status', 'updated_at'])
        return Response(ListingSerializer(listing).data)

    def destroy(self, request, *args, **kwargs):
        listing = self.get_object()
        if not has_permission(request.user, "listing.edit"):
            return Response({"detail": "شما اجازه حذف آگهی را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        if not user_is_admin(request.user) and not user_in_scope(request.user, listing.assigned_to_id):
            return Response({"detail": "شما اجازه حذف این آگهی را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=['post'])
    def sold(self, request, pk=None):
        listing = self.get_object()
        if not has_permission(request.user, "listing.status"):
            return Response({"detail": "شما اجازه تغییر وضعیت آگهی را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        if not user_is_admin(request.user) and not user_in_scope(request.user, listing.assigned_to_id):
            return Response({"detail": "شما اجازه انجام این عملیات را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        if listing.status == Listing.Status.DRAFT:
            raise ValidationError({"detail": "پیش‌نویس تا زمان تأیید مدیر قابل واگذاری نیست."})
        listing.status = Listing.Status.SOLD
        listing.save(update_fields=['status', 'updated_at'])
        _sync_property_status_from_listings(listing)
        return Response(ListingSerializer(listing).data)

    @action(detail=True, methods=['post'])
    def set_status(self, request, pk=None):
        listing = self.get_object()
        user = request.user
        if not has_permission(user, "listing.status"):
            return Response({"detail": "شما اجازه تغییر وضعیت آگهی را ندارید."}, status=status.HTTP_403_FORBIDDEN)
        if not user_is_admin(user) and not user_in_scope(user, listing.assigned_to_id):
            return Response({"detail": "شما اجازه انجام این عملیات را ندارید."}, status=status.HTTP_403_FORBIDDEN)

        new_status = request.data.get("status") or request.query_params.get("status")
        valid_statuses = [choice.value for choice in Listing.Status]
        if not new_status or str(new_status) not in valid_statuses:
            return Response({"detail": "وضعیت نامعتبر است."}, status=status.HTTP_400_BAD_REQUEST)

        if str(new_status) == Listing.Status.ACTIVE and listing.status == Listing.Status.DRAFT:
            raise ValidationError({"status": "انتشار آگهی پیش‌نویس فقط با تأیید مدیر ممکن است."})
        if str(new_status) == Listing.Status.DRAFT:
            raise ValidationError({"status": "برای بازگرداندن آگهی، از عملیات رد با ذکر دلیل استفاده کنید."})
        if listing.status == Listing.Status.DRAFT:
            raise ValidationError({"status": "پیش‌نویس تا زمان تأیید مدیر قابل تغییر وضعیت نیست."})

        listing.status = str(new_status)
        listing.save(update_fields=['status', 'updated_at'])
        _sync_property_status_from_listings(listing)

        return Response(ListingSerializer(listing).data)


@login_required
def listing_list(request):
    return render(request, "listings/listing_list.html", {"listing_props": {}})
