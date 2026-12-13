from apps.accounts.names import staff_display_name
from apps.accounts.permissions import user_is_general_manager
import re

from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import serializers
from rest_framework.validators import UniqueValidator

from apps.basics.models import (
    Attribute,
    District as BasicsDistrict,
    PropertyType as BasicsPropertyType,
    PropertyUsage,
)
from apps.common.attribute_serializers import AttributeValuesMixin
from apps.analytics.metrics import (
    cached_neighborhood_price_stats_map,
    property_market_metrics,
)

from .models import Property, PropertyAppraisalReport, PropertyAttributeValue, PropertyImage, PropertyVideo

User = get_user_model()

LEGACY_TYPE_BY_NAME = {
    "apartment": "APARTMENT",
    "villa": "VILLA",
    "townhouse": "TOWNHOUSE",
    "studio": "STUDIO",
    "penthouse": "PENTHOUSE",
    "commercial": "COMMERCIAL",
    "office": "OFFICE",
    "office_building": "OFFICE",
    "shop": "SHOP",
    "land": "LAND",
    "warehouse": "COMMERCIAL",
    "other": "OTHER",
}


class PropertyImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = PropertyImage
        fields = ["id", "url", "sort_order"]

    def get_url(self, obj):
        request = self.context.get("request")
        if obj.image and hasattr(obj.image, "url"):
            url = obj.image.url
            return request.build_absolute_uri(url) if request else url
        return ""


class PropertyVideoSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = PropertyVideo
        fields = ['id', 'url', 'sort_order']

    def get_url(self, obj):
        return f'/properties/api/properties/{obj.property_id}/videos/{obj.pk}/content/'


class PropertyAppraisalReportSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    fileName = serializers.CharField(source="original_filename", read_only=True)
    fileSize = serializers.IntegerField(source="file_size", read_only=True)
    uploadedBy = serializers.SerializerMethodField()
    uploadedAt = serializers.DateTimeField(
        source="created_at", format="%Y-%m-%d %H:%M", read_only=True
    )

    class Meta:
        model = PropertyAppraisalReport
        fields = ["id", "url", "fileName", "fileSize", "uploadedBy", "uploadedAt"]

    def get_url(self, obj):
        from django.urls import reverse

        url = reverse(
            "properties:api-properties-appraisal-report-download",
            kwargs={"pk": obj.property_id},
        )
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request else url

    def get_uploadedBy(self, obj):
        if not obj.uploaded_by:
            return None
        return staff_display_name(obj.uploaded_by)

class ConsultantAssignmentField(serializers.PrimaryKeyRelatedField):
    """Keep the historical assignee; new assignments require effective scoped authority."""

    def get_queryset(self):
        from apps.accounts.permissions import has_permission
        from apps.crm.services import assignable_property_staff_users, managed_sales_range_ids
        from apps.crm.services.supply_access import active_actor

        actor = getattr(self.context.get("request"), "user", None)
        candidates = User.objects.none()
        if not active_actor(actor):
            return candidates
        instance = getattr(self.root, "instance", None)
        current_id = instance.consultant_id if isinstance(instance, Property) else None
        if current_id and getattr(instance, "registration_case", None) is not None:
            # Case responsibility and its property are reassigned together by the CRM workflow.
            return User.objects.filter(pk=current_id)
        from django.db.models import Q
        authorized = Q(pk__in=assignable_property_staff_users(None, actor=actor).filter(pk=actor.pk).values("pk"))
        if has_permission(actor, "property.assign"):
            if user_is_general_manager(actor):
                authorized = Q(pk__in=assignable_property_staff_users(None, actor=actor).values("pk"))
            else:
                for range_id in managed_sales_range_ids(actor) or ():
                    authorized |= Q(pk__in=assignable_property_staff_users(range_id, actor=actor).values("pk"))
        if current_id:
            authorized |= Q(pk=current_id)
        return User.objects.filter(authorized).distinct().order_by("first_name", "last_name", "username")


class PropertySerializer(AttributeValuesMixin, serializers.ModelSerializer):
    title = serializers.CharField(required=False, allow_blank=True, max_length=255)
    can_manage_listings = serializers.SerializerMethodField()
    can_edit_appraisal = serializers.SerializerMethodField()

    supply_deal_type_ids = serializers.SerializerMethodField()
    supply_responsibilities = serializers.SerializerMethodField()

    def get_supply_responsibilities(self, obj):
        from apps.accounts.permissions import has_permission
        from apps.crm.services.access import scoped_property_file_queryset
        from apps.crm.models import RangeRouteEvent
        user = getattr(self.context.get('request'), 'user', None)
        if not user or not has_permission(user, 'listing.view'):
            return []
        result = []
        listings = scoped_property_file_queryset(user).filter(property=obj).select_related('deal_type','assigned_to').prefetch_related('range_routes__sales_range','range_routes__assigned_to','range_routes__events__actor')
        for listing in listings:
            routes = list(listing.range_routes.filter(criteria_active=True).order_by('-updated_at','-pk'))
            route = routes[0] if routes else None
            events = list(RangeRouteEvent.objects.filter(route__listing=listing).select_related('actor').order_by('-created_at','-pk'))
            people = {identifier for event in events for identifier in [event.before.get('assigned_to_id'),event.after.get('assigned_to_id')] if identifier}
            names = {person.pk: staff_display_name(person) for person in User.objects.filter(pk__in=people)}
            assigned = route.assigned_to if route and route.state == 'ASSIGNED' else None
            result.append({'listing_id': listing.pk, 'deal_type_name': listing.deal_type.display_name or listing.deal_type.name if listing.deal_type else 'نامشخص',
                'status': listing.status, 'assigned_to_name': (staff_display_name(assigned)) if assigned else None,
                'sales_range_name': route.sales_range.name if route and route.sales_range_id else None,
                'state_label': route.get_state_display() if route else 'نیازمند ارجاع مستقل عرضه',
                'history': [{'at': event.created_at.isoformat(), 'actor_name': (staff_display_name(event.actor)) if event.actor else 'سیستم',
                    'from_name': names.get(event.before.get('assigned_to_id')), 'to_name': names.get(event.after.get('assigned_to_id')), 'reason': event.reason} for event in events]})
        return result


    def get_supply_deal_type_ids(self, obj):
        from apps.crm.services.supply_access import supply_deal_type_ids
        return supply_deal_type_ids(getattr(self.context.get('request'), 'user', None), obj)

    def get_can_manage_listings(self, obj):
        from apps.crm.services.supply_access import can_create_supply
        return can_create_supply(getattr(self.context.get('request'), 'user', None), obj)

    def get_can_edit_appraisal(self, obj):
        from apps.crm.services.supply_workflow import ensure_property_edit_access
        from apps.common.access import can_manage_property
        from apps.accounts.permissions import has_permission
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not user or not has_permission(user, "property.edit"):
            return False
        case = getattr(obj, "registration_case", None)
        if not case:
            return can_manage_property(user, obj)
        try:
            ensure_property_edit_access(obj, user)
            return True
        except Exception:
            return False

    attribute_value_model = PropertyAttributeValue
    attribute_owner_field = "property"
    attribute_entity = Attribute.Entity.PROPERTY

    attributes = serializers.SerializerMethodField()
    attributeDetails = serializers.SerializerMethodField()

    propertyTypeRef = serializers.PrimaryKeyRelatedField(
        source="property_type_ref",
        queryset=BasicsPropertyType.objects.all(),
        required=False,
        allow_null=True,
    )
    propertyTypeName = serializers.CharField(
        source="property_type_ref.name", read_only=True, default=None
    )
    propertyTypeDisplay = serializers.CharField(
        source="property_type_ref.display_name", read_only=True, default=None
    )
    propertyUsage = serializers.PrimaryKeyRelatedField(
        source="property_usage",
        queryset=PropertyUsage.objects.all(),
        required=False,
        allow_null=True,
    )
    propertyUsageName = serializers.CharField(
        source="property_usage.display_name", read_only=True, default=None
    )

    internalCode = serializers.CharField(
        source="internal_code",
        read_only=True,
    )
    constructionYear = serializers.IntegerField(source="built_year", required=False, allow_null=True)
    fullAddress = serializers.CharField(source="address", required=False, allow_blank=True)
    beds = serializers.IntegerField(source="rooms", required=False, allow_null=True)
    district = serializers.CharField(source="neighborhood", required=False, allow_blank=True)
    districtId = serializers.PrimaryKeyRelatedField(
        source="district",
        queryset=BasicsDistrict.objects.all(),
        required=False,
        allow_null=True,
    )
    cityId = serializers.IntegerField(source="district.city_id", read_only=True, default=None)
    cityName = serializers.CharField(
        source="district.city.display_name", read_only=True, default=None
    )
    provinceId = serializers.IntegerField(
        source="district.city.province_id", read_only=True, default=None
    )
    provinceName = serializers.CharField(
        source="district.city.province.display_name", read_only=True, default=None
    )
    locationPath = serializers.SerializerMethodField()

    consultant = ConsultantAssignmentField(
        queryset=User.objects.none(),
        required=False,
        allow_null=True,
    )
    isShared = serializers.SerializerMethodField()

    ownerFirstName = serializers.CharField(
        source="owner_first_name", required=False, allow_blank=True
    )
    ownerLastName = serializers.CharField(
        source="owner_last_name", required=False, allow_blank=True
    )
    ownerPhone = serializers.CharField(
        source="owner_phone", required=False, allow_blank=True
    )

    type = serializers.ChoiceField(
        choices=Property.PropertyType.choices,
        source="property_type",
        required=False,
    )
    transactionType = serializers.ChoiceField(
        choices=Property.DealType.choices,
        source="deal_type",
        required=False,
    )
    price = serializers.SerializerMethodField()
    propertyStatus = serializers.SerializerMethodField()
    rejectionReason = serializers.CharField(source="rejection_reason", read_only=True)
    consultantName = serializers.SerializerMethodField()
    consultantId = serializers.SerializerMethodField()
    consultantRole = serializers.SerializerMethodField()
    date = serializers.DateTimeField(source="created_at", format="%Y-%m-%d", read_only=True)
    updatedAt = serializers.DateTimeField(source="updated_at", read_only=True)
    images = PropertyImageSerializer(many=True, read_only=True)
    videos = PropertyVideoSerializer(many=True, read_only=True)
    appraisalReport = PropertyAppraisalReportSerializer(
        source="appraisal_report", read_only=True
    )
    pricePerSqm = serializers.SerializerMethodField()
    imagesCount = serializers.SerializerMethodField()
    daysOnMarket = serializers.SerializerMethodField()
    spatialDensityRatio = serializers.SerializerMethodField()
    priceDeviationIndex = serializers.SerializerMethodField()
    geoPrecisionFlag = serializers.SerializerMethodField()
    engagementHeatScore = serializers.SerializerMethodField()
    views = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = ["can_manage_listings", "can_edit_appraisal", "supply_deal_type_ids", "supply_responsibilities",
            "id", "internalCode", "title", "type", "transactionType",
            "floor", "constructionYear", "fullAddress", "propertyStatus",
            "price", "area", "beds", "district", "consultant", "consultantName",
            "consultantId", "consultantRole",
            "date", "updatedAt", "description", "images", "videos", "appraisalReport", "status",
            "rejectionReason", "pricePerSqm", "imagesCount", "daysOnMarket", "spatialDensityRatio",
            "priceDeviationIndex", "geoPrecisionFlag", "engagementHeatScore", "views",
            "propertyTypeRef", "propertyTypeName", "propertyTypeDisplay",
            "propertyUsage", "propertyUsageName",
            "districtId", "cityId", "cityName", "provinceId", "provinceName",
            "locationPath", "latitude", "longitude",
            "attributes", "attributeDetails",
            "isShared",
            "ownerFirstName", "ownerLastName", "ownerPhone",
            "reviewStatus", "propertyCaseId", "propertyCaseCode",
            "partiesInput", "parties", "structuredAppraisal", "changeHistory", "ownershipHistory", "ownershipVersion", "ownershipVersionInput",
        ]

    reviewStatus = serializers.CharField(source="review_status", read_only=True)
    propertyCaseId = serializers.SerializerMethodField()
    propertyCaseCode = serializers.SerializerMethodField()
    partiesInput = serializers.JSONField(write_only=True, required=False)

    def validate_partiesInput(self, value):
        if self.instance is None:
            raise serializers.ValidationError("این ورودی فقط برای ویرایش ملک است.")
        from .party_editor import validate_parties
        return validate_parties(value, self.instance, self.context["request"].user)

    parties = serializers.SerializerMethodField()
    ownershipVersion = serializers.SerializerMethodField()
    ownershipVersionInput = serializers.IntegerField(write_only=True, required=False, min_value=0)

    def get_ownershipVersion(self, obj):
        from apps.crm.services.ownership_transfer import ownership_version
        return ownership_version(obj.pk)
    ownershipHistory = serializers.SerializerMethodField()

    def get_ownershipHistory(self, obj):
        from apps.crm.services.ownership_transfer import property_ownership_history
        return property_ownership_history(obj.pk)
    structuredAppraisal = serializers.SerializerMethodField()
    changeHistory = serializers.SerializerMethodField()

    def get_propertyCaseId(self, obj):
        case = getattr(obj, "registration_case", None)
        return case.pk if case else None

    def get_propertyCaseCode(self, obj):
        case = getattr(obj, "registration_case", None)
        return case.code if case else None

    def get_parties(self, obj):
        result = []
        for link in obj.contact_links.all():
            if link.ended_at is not None:
                continue
            phones = sorted(link.contact.phones.all(), key=lambda p: (not p.is_primary, p.pk))
            result.append(
                {
                    "id": link.pk,
                    "contact": link.contact_id,
                    "fullName": link.contact.full_name,
                    "phone": phones[0].phone if phones else "",
                    "email": link.contact.email,
                    "role": link.role,
                    "roleDisplay": link.get_role_display(),
                    "sharePercent": str(link.share_percent) if link.share_percent is not None else None,
                    "isPrimary": link.is_primary,
                }
            )
        return result

    def get_structuredAppraisal(self, obj):
        case = getattr(obj, "registration_case", None)
        appraisal = getattr(case, "appraisal", None) if case else None
        if appraisal is None:
            return None
        return {
            "id": appraisal.pk,
            "version": appraisal.version,
            "reportText": appraisal.report_text,
            "visitNotes": appraisal.visit_notes,
            "findings": appraisal.findings or {},
            "isComplete": appraisal.is_complete,
            "archivedReports": appraisal.archived_reports or [],
            "updatedAt": appraisal.updated_at,
        }

    def get_changeHistory(self, obj):
        from apps.crm import models as crm_models

        events = []
        case = getattr(obj, "registration_case", None)
        if case is not None:
            for item in crm_models.StageTransitionHistory.objects.select_related("changed_by").filter(
                subject_type="PROPERTY_CASE", subject_id=case.pk
            )[:40]:
                actor = (staff_display_name(item.changed_by)) if item.changed_by else "سامانه"
                events.append(
                    {
                        "id": f"stage-{item.pk}",
                        "kind": "transition",
                        "fromValue": item.from_stage,
                        "toValue": item.to_stage,
                        "reason": item.reason,
                        "actor": actor,
                        "createdAt": item.changed_at,
                    }
                )
        for item in crm_models.StageTransitionHistory.objects.select_related("changed_by").filter(
            subject_type="PROPERTY", subject_id=obj.pk
        )[:30]:
            actor = (staff_display_name(item.changed_by)) if item.changed_by else "سامانه"
            events.append(
                {
                    "id": f"prop-{item.pk}",
                    "kind": "property",
                    "fromValue": item.from_stage,
                    "toValue": item.to_stage,
                    "reason": item.reason,
                    "actor": actor,
                    "createdAt": item.changed_at,
                }
            )
        for rev in obj.reviews.select_related("submitted_by", "reviewed_by").all()[:20]:
            actor_user = rev.reviewed_by or rev.submitted_by
            actor = (staff_display_name(actor_user)) if actor_user else "سامانه"
            events.append(
                {
                    "id": f"review-{rev.pk}",
                    "kind": "review",
                    "fromValue": f"v{rev.version}",
                    "toValue": rev.decision,
                    "reason": rev.reason,
                    "actor": actor,
                    "createdAt": rev.reviewed_at or rev.submitted_at,
                }
            )
        events.sort(key=lambda entry: entry["createdAt"], reverse=True)
        return events

    def get_isShared(self, obj):
        return False

    def get_price(self, obj):
        from apps.accounts.permissions import has_permission
        from apps.crm.services.access import scoped_property_file_queryset
        from apps.analytics.metrics import _property_file_sale_price
        user = getattr(self.context.get('request'), 'user', None)
        if not user or not has_permission(user, 'listing.view'):
            return None
        prices = [_property_file_sale_price(item) for item in scoped_property_file_queryset(user).filter(property=obj).select_related('deal_type')]
        prices = [price for price in prices if price is not None]
        return str(max(prices)) if prices else None

    def get_locationPath(self, obj):
        return obj.district.full_path if obj.district_id else None

    def get_propertyStatus(self, obj):
        return (obj.status or "").lower()

    def get_consultantName(self, obj):
        if not obj.consultant: return "نامشخص"
        return staff_display_name(obj.consultant)

    def get_consultantId(self, obj):
        return obj.consultant_id

    def get_consultantRole(self, obj):
        if not obj.consultant:
            return None
        return obj.consultant.role

    def _market_metrics(self, obj):
        cache = getattr(self, "_neighborhood_avg_cache", None)
        if cache is None:
            cache = cached_neighborhood_price_stats_map()
            setattr(self, "_neighborhood_avg_cache", cache)
        if not hasattr(self, "_property_metrics_cache"):
            setattr(self, "_property_metrics_cache", {})
        key = obj.pk
        metrics_cache = self._property_metrics_cache
        if key not in metrics_cache:
            from copy import copy
            from apps.accounts.permissions import has_permission
            from apps.crm.services.access import scoped_property_file_queryset
            from apps.listings.models import PropertyFile
            user = getattr(self.context.get('request'), 'user', None)
            visible = scoped_property_file_queryset(user).filter(property=obj).select_related('deal_type') if user and has_permission(user, 'listing.view') else PropertyFile.objects.none()
            scoped = copy(obj)
            scoped._prefetched_objects_cache = {**getattr(obj, '_prefetched_objects_cache', {}), 'property_files': visible}
            metrics_cache[key] = property_market_metrics(scoped, cache)
        return metrics_cache[key]

    def get_pricePerSqm(self, obj):
        price = self.get_price(obj)
        return round(float(price) / obj.area, 2) if price is not None and obj.area else None

    def get_imagesCount(self, obj):
        return self._market_metrics(obj).get("imagesCount")

    def get_daysOnMarket(self, obj):
        return self._market_metrics(obj).get("daysOnMarket")

    def get_spatialDensityRatio(self, obj):
        return self._market_metrics(obj).get("spatialDensityRatio")

    def get_priceDeviationIndex(self, obj):
        return self._market_metrics(obj).get("priceDeviationIndex")

    def get_geoPrecisionFlag(self, obj):
        return self._market_metrics(obj).get("geoPrecisionFlag")

    def get_engagementHeatScore(self, obj):
        return self._market_metrics(obj).get("engagementHeatScore")

    def get_views(self, obj):
        return self.get_engagementHeatScore(obj)

    def validate(self, attrs):
        if "partiesInput" in attrs and any(key in attrs for key in ("owner_first_name","owner_last_name","owner_phone")):
            raise serializers.ValidationError({"partiesInput":"اطلاعات مالک را فقط از فهرست اشخاص ارسال کنید، نه فیلدهای قدیمی مالک."})
        if "rooms" in attrs and attrs["rooms"] is None:
            attrs["rooms"] = 0

        allow_draft = bool(self.context.get("allow_draft"))
        request = self.context.get("request")
        consultant_create = (
            self.instance is None
            and request is not None
            and not user_is_general_manager(request.user)
        )
        if self.instance is None and not allow_draft:
            missing = {}
            for field, label in (
                ("owner_first_name", "نام مالک"),
                ("owner_last_name", "نام خانوادگی مالک"),
                ("owner_phone", "شماره موبایل مالک"),
            ):
                if not str(attrs.get(field, "") or "").strip():
                    missing[field] = f"{label} الزامی است."
            if missing:
                raise serializers.ValidationError(missing)

        if (
            attrs.get("status") == Property.Status.DRAFT
            and not allow_draft
            and not consultant_create
            and (self.instance is None or self.instance.status != Property.Status.DRAFT)
        ):
            raise serializers.ValidationError(
                {"status": "پیش‌نویس ملک باید از مسیر واگذاری پیش‌نویس ایجاد شود."}
            )

        phone = str(attrs.get("owner_phone") or "").strip()
        if phone and not re.fullmatch(r"09\d{9}", phone):
            raise serializers.ValidationError(
                {
                    "owner_phone": (
                        "شماره موبایل مالک باید دقیقاً ۱۱ رقم و با ۰۹ شروع "
                        "شود (مثال: 09121234567)."
                    )
                }
            )

        if request and user_is_general_manager(request.user):
            consultant = attrs.get(
                "consultant",
                self.instance.consultant if self.instance is not None else None,
            )
            if consultant is None:
                raise serializers.ValidationError(
                    {"consultant": "انتخاب کارشناس مسئول الزامی است."}
                )

        district = attrs.get("district")
        if district is not None:
            attrs["neighborhood"] = district.display_name

        type_ref = attrs.get("property_type_ref")
        if type_ref is not None:
            attrs["property_usage"] = type_ref.property_usage
            legacy = LEGACY_TYPE_BY_NAME.get(type_ref.name)
            if legacy:
                attrs["property_type"] = legacy

        lat = attrs.get("latitude")
        lng = attrs.get("longitude")
        if lat is not None and lng is not None:
            duplicates = Property.objects.filter(latitude=lat, longitude=lng)
            if self.instance is not None:
                duplicates = duplicates.exclude(pk=self.instance.pk)
            duplicate = duplicates.first()
            if duplicate is not None:
                raise serializers.ValidationError(
                    {
                        "latitude": (
                            f"این موقعیت قبلاً برای ملک «{duplicate.title}» "
                            f"(کد {duplicate.internal_code}) ثبت شده است. "
                            "موقعیت ملک نمی‌تواند با ملک دیگری یکی باشد؛ "
                            "نقطهٔ دیگری روی نقشه انتخاب کنید یا مختصات دیگری وارد کنید."
                        )
                    }
                )

        return attrs

    def to_internal_value(self, data):
        if hasattr(data, "copy"):
            data = data.copy()
        if data.get("transactionType") is not None:
            data["transactionType"] = str(data["transactionType"]).upper()
        if data.get("type") is not None:
            data["type"] = str(data["type"]).upper()
        return super().to_internal_value(data)

    def _unify_feature_values(self, instance, payload, legacy_fields):
        """Keep the dynamic features and their legacy mirror columns equal.

        ``rooms``/``floor``/``built_year`` are stored twice: as type-specific
        attributes (the current contract) and in the legacy ``Property`` columns
        that ``beds`` and the matching/search code still read. The attribute
        payload wins; a value that arrives through a legacy field is written back
        to the attribute so neither home can drift from the other.
        """
        from .features import (
            LEGACY_FEATURE_FIELDS,
            linked_feature_names,
            mirror_feature_columns,
            store_feature_value,
        )

        payload = payload or {}
        dynamic_names = {name for name in LEGACY_FEATURE_FIELDS if name in payload}
        legacy_names = {
            name
            for name, field in LEGACY_FEATURE_FIELDS.items()
            if field in legacy_fields and name not in dynamic_names
        }

        if legacy_names:
            linked = linked_feature_names(instance.property_type_ref)
            for name in legacy_names & linked:
                store_feature_value(
                    instance, name, getattr(instance, LEGACY_FEATURE_FIELDS[name])
                )

        if dynamic_names:
            mirror_feature_columns(instance, dynamic_names)

    @transaction.atomic
    def create(self, validated_data):
        from .title_policy import resolve_property_title
        request = self.context.get("request")
        validated_data["title"] = resolve_property_title(getattr(request, "user", None), validated_data)
        validated_data.pop("ownershipVersionInput", None)
        payload = self._pop_attribute_payload()
        legacy_fields = set(validated_data)
        instance = super().create(validated_data)
        self._save_attribute_values(instance, payload or {})
        self._unify_feature_values(instance, payload, legacy_fields)
        if instance.status != Property.Status.DRAFT:
            self._validate_required_attributes(
                instance, instance.property_type_ref, "attribute_links"
            )
        return instance

    @transaction.atomic
    def update(self, instance, validated_data):
        request = self.context.get("request")
        if request:
            from apps.crm.services.supply_workflow import guard_property_appraisal
            guard_property_appraisal(instance, request.user)
        from .title_policy import resolve_property_title
        validated_data["title"] = resolve_property_title(getattr(request, "user", None), validated_data, instance)
        title_changed = validated_data["title"] != instance.title
        owner_version = validated_data.pop("ownershipVersionInput", None)
        parties = validated_data.pop("partiesInput", None)
        payload = self._pop_attribute_payload()
        legacy_fields = set(validated_data)
        instance = super().update(instance, validated_data)
        if title_changed:
            from apps.crm.models import PropertyRegistrationRequest
            case = PropertyRegistrationRequest.objects.select_for_update().filter(resulting_property=instance).first()
            if case is not None:
                case.property_title = instance.title
                case.version += 1
                case.save(update_fields=["property_title", "version", "updated_at"])
        if payload is not None:
            self._save_attribute_values(instance, payload)
        self._unify_feature_values(instance, payload, legacy_fields)
        if instance.status != Property.Status.DRAFT:
            self._validate_required_attributes(
                instance, instance.property_type_ref, "attribute_links"
            )
        if parties is not None:
            from .party_editor import save_parties
            save_parties(instance, parties, owner_version)
        return instance

_PROPERTY_LIST_EXCLUDED = {
    "ownershipVersion", "ownershipVersionInput",
    "ownershipHistory",
    "description",
    "images",
    "appraisalReport",
    "attributes",
    "attributeDetails",
    "parties",
    "structuredAppraisal",
    "changeHistory",
    "pricePerSqm",
    "daysOnMarket",
    "spatialDensityRatio",
    "priceDeviationIndex",
    "geoPrecisionFlag",
    "engagementHeatScore",
    "views",
}


class PropertyListSerializer(PropertySerializer):
    imageUrl = serializers.SerializerMethodField()

    class Meta(PropertySerializer.Meta):
        fields = [
            field
            for field in PropertySerializer.Meta.fields
            if field not in _PROPERTY_LIST_EXCLUDED
        ] + ["imageUrl"]

    def get_imageUrl(self, obj):
        request = self.context.get("request")
        first_image = obj.images.first()
        if first_image is not None and first_image.image:
            url = first_image.image.url
            return request.build_absolute_uri(url) if request else url
        return None

    def get_imagesCount(self, obj):
        return len(obj.images.all())
