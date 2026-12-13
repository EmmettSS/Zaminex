from apps.crm.staff_names import staff_display_name
from rest_framework import serializers
from apps.accounts.permissions import has_permission
from apps.listings.serializers import PublicPropertyFileSerializer
from django.db import transaction

from .phones import normalize_phone, valid_contact_phone

from apps.accounts.models import SalesRange, ScopeMembership, ScopeTransferHistory
from apps.basics.models import DealTypeVersion

from . import models


class ContactPhoneSerializer(serializers.ModelSerializer):
    def validate_phone(self, value):
        if not valid_contact_phone(value):
            raise serializers.ValidationError("شماره تماس معتبر با پیش‌شماره وارد کنید؛ مانند 09123456789 یا 02112345678.")
        return value

    class Meta:
        model = models.ContactPhone
        fields = ["id", "phone", "normalized_phone", "label", "is_primary"]
        read_only_fields = ["normalized_phone"]


class ContactSerializer(serializers.ModelSerializer):
    phones = ContactPhoneSerializer(many=True, required=False)
    duplicate_phone_ids = serializers.SerializerMethodField()

    def save(self, **kwargs):
        from django.core.exceptions import ValidationError as DjangoValidationError
        try:
            return super().save(**kwargs)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(getattr(exc, "message_dict", {"detail": exc.messages})) from exc

    class Meta:
        model = models.Contact
        fields = ["id", "version", "full_name", "national_code", "email", "notes", "phones", "duplicate_phone_ids", "is_legacy_placeholder", "legacy_review_status", "legacy_review_notes", "legacy_reviewed_by", "legacy_reviewed_at", "created_at", "updated_at"]
        read_only_fields = ["version", "is_legacy_placeholder", "legacy_review_status", "legacy_review_notes", "legacy_reviewed_by", "legacy_reviewed_at", "created_at", "updated_at"]

    def can_access_internal(self, contact):
        request = self.context.get("request")
        if request is None:
            return False
        from .services.access import scoped_contact_queryset
        return scoped_contact_queryset(request.user).filter(pk=contact.pk).exists()

    def to_representation(self, instance):
        result = super().to_representation(instance)
        result["can_access_internal"] = self.can_access_internal(instance)
        if not result["can_access_internal"]:
            for field in ("notes", "legacy_review_notes", "legacy_reviewed_by", "legacy_reviewed_at"):
                result.pop(field, None)
        return result

    def validate(self, attrs):
        if self.instance and "notes" in attrs and not self.can_access_internal(self.instance):
            raise serializers.ValidationError({"notes": "شما به یادداشت داخلی این شخص دسترسی ندارید."})
        return attrs

    def validate_phones(self, value):
        numbers = [normalize_phone(item.get("phone", "")) for item in value]
        if len(numbers) != len(set(numbers)):
            raise serializers.ValidationError("یک شماره تماس بیش از یک بار برای این شخص وارد شده است.")
        if sum(bool(item.get("is_primary")) for item in value) > 1:
            raise serializers.ValidationError("فقط یک شماره تماس می‌تواند اصلی باشد.")
        return value

    def get_duplicate_phone_ids(self, obj):
        numbers = list(obj.phones.values_list("normalized_phone", flat=True))
        if not numbers:
            return []
        return list(
            models.Contact.objects.filter(pk__in=self.context.get("visible_contact_ids", []), phones__normalized_phone__in=numbers)
            .exclude(pk=obj.pk)
            .distinct()
            .values_list("id", flat=True)
        )

    @transaction.atomic
    def create(self, validated_data):
        phones = validated_data.pop("phones", [])
        contact = models.Contact.objects.create(**validated_data)
        for item in phones:
            models.ContactPhone.objects.create(contact=contact, normalized_phone=normalize_phone(item.get("phone", "")), **{k: v for k, v in item.items() if k != "normalized_phone"})
        return contact

    @transaction.atomic
    def update(self, instance, validated_data):
        phones = validated_data.pop("phones", None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        if phones is not None:
            from .workflow_policy import locked_settings
            locked_settings()
            # Retain unchanged numbers, including historical shared mobiles.
            existing = {phone.normalized_phone: phone for phone in instance.phones.all()}
            numbers = [normalize_phone(item.get("phone", "")) for item in phones]
            instance.phones.exclude(normalized_phone__in=numbers).delete()
            for item in phones:
                number = normalize_phone(item.get("phone", ""))
                phone = existing.get(number) or models.ContactPhone(contact=instance)
                for key, value in item.items():
                    if key != "normalized_phone":
                        setattr(phone, key, value)
                phone.save()
        return instance



class SalesRangeSerializer(serializers.ModelSerializer):
    class Meta:
        model = SalesRange
        fields = ["id", "name", "is_active", "created_at", "managers", "members", "version"]
        read_only_fields = ["id", "created_at", "managers", "members", "version"]


ManagementScopeSerializer = SalesRangeSerializer


class ScopeMembershipSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()

    def get_user_name(self, obj):
        return staff_display_name(obj.user)
    full_name = serializers.SerializerMethodField()
    sales_range_name = serializers.CharField(source="sales_range.name", read_only=True, default=None)
    scope = serializers.PrimaryKeyRelatedField(source="sales_range", read_only=True)
    scope_name = serializers.CharField(source="sales_range.name", read_only=True, default=None)

    class Meta:
        model = ScopeMembership
        fields = ["id", "sales_range", "sales_range_name", "scope", "scope_name", "user", "user_name", "full_name", "membership_role", "started_at", "ended_at", "created_at"]
        read_only_fields = ["scope", "scope_name", "created_at"]

    def get_full_name(self, obj):
        if not obj.user_id:
            return ""
        return staff_display_name(obj.user)


class ScopeTransferHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ScopeTransferHistory
        fields = "__all__"


class DealTypeVersionSerializer(serializers.ModelSerializer):
    fields = serializers.ListField(child=serializers.DictField(), write_only=True, required=False, allow_empty=True)
    role_options = serializers.SerializerMethodField()

    def get_role_options(self, obj):
        from apps.basics.deal_roles import version_role_policy
        if not obj.behavior_snapshot:
            return []
        return [{'code': r['code'], 'label': r['label'], 'required': r['minimum'] > 0} for r in version_role_policy(obj)['role_definitions']]

    def validate(self, attrs):
        if self.initial_data.get("status", "DRAFT") != "DRAFT":
            raise serializers.ValidationError({"status": "برای انتشار نسخه از فرمان انتشار استفاده کنید."})
        from django.core.exceptions import ValidationError as DjangoValidationError
        from apps.basics.terms import build_terms_schema
        deal_type = attrs.get("deal_type") or getattr(self.instance, "deal_type", None)
        if deal_type is None:
            raise serializers.ValidationError({"deal_type": "انتخاب نوع معامله الزامی است."})
        from apps.basics.deal_type_availability import require_current_deal_type
        try:
            require_current_deal_type(deal_type)
            if self.instance and deal_type.pk != self.instance.deal_type_id:
                raise DjangoValidationError({"deal_type": "نوع نسخه قابل تغییر نیست؛ پیش‌نویس تازه بسازید."})
            behavior = attrs.get('behavior_revision') or getattr(self.instance, 'behavior_revision', None)
            if behavior is None or behavior.status != 'PUBLISHED':
                raise DjangoValidationError({'behavior_revision': 'نسخه منتشرشده نوع پایه را انتخاب کنید.'})
            if 'behavior_revision' in attrs and (self.instance is None or behavior.pk != self.instance.behavior_revision_id):
                from copy import deepcopy
                attrs['behavior_snapshot'] = deepcopy(behavior.policy)
            if "fields" in attrs:
                attrs["terms_schema"] = build_terms_schema(attrs.pop("fields"))
            elif self.instance is None:
                attrs["terms_schema"] = {"fields": [], "central_fields": True}
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message_dict if hasattr(exc, "message_dict") else exc.messages)
        return attrs

    def validate_terms_schema(self, value):
        from django.core.exceptions import ValidationError
        from apps.basics.terms import validate_terms_schema

        try:
            return validate_terms_schema(value)
        except ValidationError as exc:
            raise serializers.ValidationError(exc.message_dict["terms_schema"])

    deal_type_name = serializers.CharField(source="deal_type.display_name", read_only=True)

    class Meta:
        model = DealTypeVersion
        fields = ["id", "deal_type", "deal_type_name", "version_number", "behavior_revision", "behavior_snapshot", "terms_schema", "fields", "role_options", "financial_fields", "required_roles", "rules", "status", "published_at", "created_by", "created_at", "updated_at"]
        read_only_fields = ["version_number", "behavior_snapshot", "terms_schema", "financial_fields", "published_at", "created_by", "created_at", "updated_at"]
        # Uniqueness belongs to locked server allocation and the DB constraint;
        # DRF's generated validator would demand the read-only number on create.
        validators = []


class AssignableStaffSerializer(serializers.Serializer):
    """Shape the responsible-consultant picker needs, resolved straight from the user record.

    Staff profiles are optional for legacy accounts, so the display name and the branch are read
    from the profile when it exists and fall back to the account itself.
    """

    id = serializers.IntegerField(read_only=True)
    full_name = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()
    branch = serializers.SerializerMethodField()
    range_names = serializers.SerializerMethodField()
    profile_image = serializers.SerializerMethodField()

    def get_range_names(self, obj):
        from apps.accounts.scope_memberships import active_memberships
        return list(active_memberships().filter(user=obj).order_by("sales_range__name")
                    .values_list("sales_range__name", flat=True).distinct())

    def get_full_name(self, obj):
        return staff_display_name(obj)

    def get_role(self, obj):
        return obj.role

    def get_branch(self, obj):
        profile = getattr(obj, "consultant_profile", None)
        return profile.branch if profile else ""

    def get_profile_image(self, obj):
        profile = getattr(obj, "consultant_profile", None)
        if not profile or not profile.profile_image:
            return None
        try:
            return profile.profile_image.url
        except ValueError:
            return None


class AssignmentHistorySerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()
    from_user_name = serializers.SerializerMethodField()
    to_user_name = serializers.SerializerMethodField()
    action_display = serializers.CharField(source="get_action_display", read_only=True)

    def _display_user(self, u):
        if u is None:
            return None
        return staff_display_name(u)

    def get_actor_name(self, obj):
        return self._display_user(obj.actor)

    def get_from_user_name(self, obj):
        return self._display_user(obj.from_user)

    def get_to_user_name(self, obj):
        return self._display_user(obj.to_user)

    class Meta:
        model = models.AssignmentHistory
        fields = "__all__"


class RescheduleSerializer(serializers.ModelSerializer):
    requested_by_name = serializers.SerializerMethodField()
    decided_by_name = serializers.SerializerMethodField()

    def get_requested_by_name(self, obj):
        return (staff_display_name(obj.requested_by)) if obj.requested_by else None

    def get_decided_by_name(self, obj):
        return (staff_display_name(obj.decided_by)) if obj.decided_by else None

    class Meta:
        model = models.AssignmentRescheduleRequest
        fields = "__all__"
        read_only_fields = ["status", "requested_by", "requested_at", "decided_by", "decided_at"]


class WithdrawalSerializer(serializers.ModelSerializer):
    requested_by_name = serializers.SerializerMethodField()
    decided_by_name = serializers.SerializerMethodField()

    def get_requested_by_name(self, obj):
        return (staff_display_name(obj.requested_by)) if obj.requested_by else None

    def get_decided_by_name(self, obj):
        return (staff_display_name(obj.decided_by)) if obj.decided_by else None

    class Meta:
        model = models.ConsultantWithdrawalRequest
        fields = "__all__"
        read_only_fields = ["status", "requested_by", "requested_at", "decided_by", "decided_at"]


class PropertyAppraisalSerializer(serializers.ModelSerializer):
    updated_by_name = serializers.SerializerMethodField()

    def get_updated_by_name(self, obj):
        return (staff_display_name(obj.updated_by)) if obj.updated_by else None

    class Meta:
        model = models.PropertyAppraisal
        fields = "__all__"
        read_only_fields = ["version", "archived_reports", "updated_by", "created_at", "updated_at"]


class PropertyReviewSerializer(serializers.ModelSerializer):
    submitted_by_name = serializers.SerializerMethodField()
    reviewed_by_name = serializers.SerializerMethodField()
    case_id = serializers.IntegerField(source="registration_request_id", read_only=True)
    case_code = serializers.CharField(source="registration_request.code", read_only=True, default=None)
    property_title = serializers.SerializerMethodField()
    scope_id = serializers.IntegerField(source="registration_request.sales_range_id", read_only=True, default=None)
    scope_name = serializers.CharField(source="registration_request.sales_range.name", read_only=True, default=None)
    assigned_to_name = serializers.SerializerMethodField()
    current_review_version = serializers.IntegerField(source="property.submitted_review_version", read_only=True)
    property_review_status = serializers.CharField(source="property.review_status", read_only=True)
    version_drift = serializers.SerializerMethodField()

    def get_submitted_by_name(self, obj):
        return (staff_display_name(obj.submitted_by)) if obj.submitted_by else None

    def get_reviewed_by_name(self, obj):
        return (staff_display_name(obj.reviewed_by)) if obj.reviewed_by else None

    def get_property_title(self, obj):
        if obj.registration_request and obj.registration_request.property_title:
            return obj.registration_request.property_title
        return obj.property.title if obj.property_id else ""

    def get_assigned_to_name(self, obj):
        if obj.registration_request and obj.registration_request.assigned_to:
            u = obj.registration_request.assigned_to
            return staff_display_name(u)
        if obj.property_id and obj.property.consultant:
            u = obj.property.consultant
            return staff_display_name(u)
        return None

    def get_version_drift(self, obj):
        if not obj.property_id:
            return False
        return obj.version != obj.property.submitted_review_version

    class Meta:
        model = models.PropertyReview
        fields = "__all__"
        read_only_fields = ["submitted_by", "submitted_at", "decision", "reviewed_by", "reviewed_at"]


class ExploreListingSerializer(serializers.Serializer):
    deal_type_version = serializers.IntegerField(source="deal_type_version_id", read_only=True)
    terms_schema = serializers.SerializerMethodField()

    def get_terms_schema(self, obj):
        from apps.basics.terms import scope_terms_schema
        from apps.basics.definition_cache import get_version_schema
        if not obj.deal_type_version_id:
            return {"fields": []}
        schemas = self.context.setdefault("_listing_terms_schemas", {})
        key = obj.deal_type_version_id
        if key not in schemas:
            schemas[key] = scope_terms_schema(get_version_schema(obj.deal_type_version), "listing")
        return schemas[key]

    id = serializers.IntegerField(read_only=True)
    title = serializers.CharField(read_only=True)
    description = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    publish_channel = serializers.CharField(read_only=True)
    property_id = serializers.IntegerField(read_only=True)
    property_code = serializers.CharField(source="property.internal_code", read_only=True)
    property_title = serializers.CharField(source="property.title", read_only=True)
    property_type = serializers.CharField(source="property.property_type", read_only=True)
    property_type_ref = serializers.IntegerField(source="property.property_type_ref_id", read_only=True)
    property_type_display = serializers.SerializerMethodField()
    property_usage_display = serializers.SerializerMethodField()
    city = serializers.SerializerMethodField()
    district = serializers.SerializerMethodField()
    district_id = serializers.IntegerField(source="property.district_id", read_only=True)
    neighborhood = serializers.CharField(source="property.neighborhood", read_only=True)
    area = serializers.IntegerField(source="property.area", read_only=True)
    rooms = serializers.IntegerField(source="property.rooms", read_only=True)
    floor = serializers.IntegerField(source="property.floor", read_only=True)
    built_year = serializers.IntegerField(source="property.built_year", read_only=True)
    deal_type = serializers.IntegerField(source="deal_type_id", read_only=True)
    deal_type_name = serializers.CharField(source="deal_type.display_name", read_only=True, default=None)
    sale_price = serializers.DecimalField(max_digits=18, decimal_places=0, read_only=True)
    deposit = serializers.DecimalField(max_digits=18, decimal_places=0, read_only=True)
    monthly_rent = serializers.DecimalField(max_digits=18, decimal_places=0, read_only=True)
    terms = serializers.JSONField(read_only=True)
    consultant_name = serializers.SerializerMethodField()
    image_url = serializers.SerializerMethodField()
    created_at = serializers.DateTimeField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)

    def get_property_type_display(self, obj):
        if obj.property.property_type_ref_id:
            return obj.property.property_type_ref.display_name
        return obj.property.get_property_type_display()

    def get_property_usage_display(self, obj):
        return obj.property.property_usage.display_name if obj.property.property_usage_id else None

    def get_city(self, obj):
        if obj.property.district_id and obj.property.district.city_id:
            return obj.property.district.city.display_name
        return None

    def get_district(self, obj):
        if obj.property.district_id:
            return obj.property.district.display_name
        return obj.property.neighborhood or None

    def get_consultant_name(self, obj):
        advisor = obj.assigned_to
        if advisor is None:
            return None
        return staff_display_name(advisor)

    def get_image_url(self, obj):
        request = self.context.get("request")
        images = list(obj.property.images.all())
        if not images or not images[0].image:
            return None
        url = images[0].image.url
        return request.build_absolute_uri(url) if request else url


class PropertyCaseSerializer(serializers.ModelSerializer):
    next_step = serializers.SerializerMethodField()

    def get_next_step(self, obj):
        from .services.next_steps import supply_next_step
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return None
        return supply_next_step(obj, request.user, self.get_capabilities(obj))

    can_finalize = serializers.SerializerMethodField()
    can_edit_title = serializers.SerializerMethodField()
    can_edit_appraisal = serializers.SerializerMethodField()
    can_reopen = serializers.SerializerMethodField()
    can_change_owner = serializers.SerializerMethodField()
    can_change_appraiser = serializers.SerializerMethodField()
    can_manage_listings = serializers.SerializerMethodField()

    def get_can_edit_title(self, obj): return self.get_capabilities(obj)["can_edit_title"]
    def get_can_finalize(self, obj): return self.get_capabilities(obj)["can_finalize"]
    def get_can_edit_appraisal(self, obj): return self.get_capabilities(obj)["can_edit_appraisal"]
    def get_can_reopen(self, obj): return self.get_capabilities(obj)["can_reopen"]
    can_close = serializers.SerializerMethodField()
    def get_can_close(self, obj):
        from .services.supply_workflow import can_close_property_case
        return can_close_property_case(obj, getattr(self.context.get("request"), "user", None))
    def get_can_change_owner(self, obj): return self.get_capabilities(obj)["can_change_owner"]
    def get_can_change_appraiser(self, obj): return self.get_capabilities(obj)["can_change_appraiser"]
    def get_can_manage_listings(self, obj): return self.get_capabilities(obj)["can_manage_listings"]

    case_owner_name = serializers.SerializerMethodField()

    unranged_appraisal = serializers.SerializerMethodField()

    def get_unranged_appraisal(self, obj):
        from .services.unranged_appraisal import instruction_payload
        return instruction_payload(obj, getattr(self.context.get('request'), 'user', None))

    def get_case_owner_name(self, obj):
        return staff_display_name(obj.case_owner)
    capabilities = serializers.SerializerMethodField()
    cycles = serializers.SerializerMethodField()

    def get_cycles(self, obj):
        return list(obj.cycles.order_by("number").values("id", "number", "appraiser_id", "case_owner_id", "due_at", "started_at", "completed_at", "reason", "snapshot"))

    def get_capabilities(self, obj):
        from django.core.exceptions import ValidationError as DjangoValidationError, PermissionDenied
        from .services.supply_workflow import ensure_appraisal_finalize_access, ensure_workspace_edit_access, can_manage_case, ensure_property_title_access
        request = self.context.get("request")
        user = getattr(request, "user", None)
        writable = False
        editable = False
        title_editable = False
        if user:
            try:
                ensure_appraisal_finalize_access(obj, user)
                writable = True
            except Exception:
                pass
            try:
                ensure_workspace_edit_access(obj, user)
                editable = True
            except (DjangoValidationError, PermissionDenied):
                pass
        if user:
            try:
                ensure_property_title_access(obj, user)
                title_editable = True
            except (DjangoValidationError, PermissionDenied):
                pass
        from apps.properties.serializers import PropertySerializer
        listing_allowed = bool(obj.resulting_property_id and PropertySerializer(obj.resulting_property, context=self.context).get_can_manage_listings(obj.resulting_property))
        return {"can_edit_title": title_editable, "can_edit_appraisal": editable, "can_finalize": writable, "can_reopen": bool(user and obj.status == "COMPLETED" and can_manage_case(obj, user, "case.reopen")), "can_change_owner": bool(user and obj.status == "ACTIVE" and can_manage_case(obj, user, "case.assign_owner")), "can_change_appraiser": bool(user and obj.status == "ACTIVE" and can_manage_case(obj, user, "case.assign_appraiser")), "can_manage_listings": listing_allowed}

    personal_name = serializers.SerializerMethodField()

    def get_personal_name(self, obj):
        if hasattr(obj, "personal_name"):
            return obj.personal_name or ""
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return ""
        return obj.personal_names.filter(user=request.user).values_list("name", flat=True).first() or ""

    property_review_status = serializers.CharField(source="resulting_property.review_status", read_only=True, default=None)
    property_review_reason = serializers.CharField(source="resulting_property.rejection_reason", read_only=True, default="")
    stage = serializers.SerializerMethodField()
    contact_name = serializers.CharField(source="contact.full_name", read_only=True)
    contact_phone = serializers.SerializerMethodField()
    lead_source_display = serializers.CharField(source="get_lead_source_display", read_only=True)

    def validate_lead_source(self, value):
        from apps.basics.channels import validate_channel
        return validate_channel("incoming", value, getattr(self.instance, "lead_source", None))
    created_by_name = serializers.SerializerMethodField()
    assigned_to_name = serializers.SerializerMethodField()

    def get_assigned_to_name(self, obj):
        return staff_display_name(obj.assigned_to)
    assigned_to_display = serializers.SerializerMethodField()
    lead_accepted_by_name = serializers.SerializerMethodField()
    sales_range = serializers.PrimaryKeyRelatedField(queryset=SalesRange.objects.all(), required=False, allow_null=True)
    scope = serializers.PrimaryKeyRelatedField(source="sales_range", queryset=SalesRange.objects.all(), required=False, allow_null=True)
    sales_range_name = serializers.CharField(source="sales_range.name", read_only=True, default=None)
    scope_name = serializers.CharField(source="sales_range.name", read_only=True, default=None)
    legacy_scope_id = serializers.IntegerField(read_only=True)
    submitted_review_version = serializers.SerializerMethodField()
    has_locked_contract = serializers.SerializerMethodField()
    has_finalized_contract = serializers.SerializerMethodField()
    pending_extension = serializers.SerializerMethodField()
    pending_withdrawal = serializers.SerializerMethodField()
    resulting_property_detail = serializers.SerializerMethodField()
    can_view_property = serializers.SerializerMethodField()
    listings = serializers.SerializerMethodField()
    appraisal = PropertyAppraisalSerializer(read_only=True)

    def get_stage(self, obj):
        from .services import property_case_stage

        return property_case_stage(obj)

    def get_contact_phone(self, obj):
        phones = list(obj.contact.phones.all()) if obj.contact_id else []
        if not phones:
            return ""
        phones.sort(key=lambda item: (not item.is_primary, item.pk))
        return phones[0].phone

    def get_created_by_name(self, obj):
        if not obj.created_by:
            return None
        return staff_display_name(obj.created_by)

    def get_assigned_to_display(self, obj):
        if not obj.assigned_to:
            return None
        return staff_display_name(obj.assigned_to)

    def get_lead_accepted_by_name(self, obj):
        if not obj.lead_accepted_by:
            return None
        return staff_display_name(obj.lead_accepted_by)

    def get_has_locked_contract(self, obj):
        from .services.supply_workflow import case_has_locked_contract

        return case_has_locked_contract(obj, finalized_only=False)

    def get_has_finalized_contract(self, obj):
        from .services.supply_workflow import case_has_locked_contract

        return case_has_locked_contract(obj, finalized_only=True)

    def get_pending_extension(self, obj):
        items = [r for r in obj.reschedule_requests.all() if r.status == models.AssignmentRescheduleRequest.Status.PENDING]
        if not items:
            return None
        req = items[0]
        return {
            "id": req.pk,
            "requested_due_at": req.requested_due_at,
            "reason": req.reason,
            "requested_by": req.requested_by_id,
            "requested_at": req.requested_at,
        }

    def get_pending_withdrawal(self, obj):
        items = [w for w in obj.withdrawal_requests.all() if w.status == models.ConsultantWithdrawalRequest.Status.PENDING]
        if not items:
            return None
        req = items[0]
        return {
            "id": req.pk,
            "reason": req.reason,
            "requested_by": req.requested_by_id,
            "requested_at": req.requested_at,
        }

    def get_listings(self, obj):
        prop = obj.resulting_property
        if not prop:
            return []
        from apps.accounts.permissions import has_permission
        from .services.access import scoped_property_file_queryset
        user = getattr(self.context.get('request'), 'user', None)
        if not user or not has_permission(user, 'listing.view'):
            return []
        return [
            {
                "id": pf.pk,
                "title": pf.title,
                "deal_type": pf.deal_type_id,
                "deal_type_name": pf.deal_type.display_name if pf.deal_type_id else "",
                "deal_type_version": pf.deal_type_version_id,
                "status": pf.status,
                "version": pf.version,
                "sale_price": str(pf.sale_price) if pf.sale_price is not None else None,
                "deposit": str(pf.deposit) if pf.deposit is not None else None,
                "monthly_rent": str(pf.monthly_rent) if pf.monthly_rent is not None else None,
                "terms": pf.terms or {},
                "price_details": pf.price_details or {},
                "publish_channel": pf.publish_channel,
                "description": pf.description,
                "updated_at": pf.updated_at,
            }
            for pf in scoped_property_file_queryset(user).filter(property=prop).select_related("deal_type")
            if pf.status != "ARCHIVED"
        ]

    def get_can_view_property(self, obj):
        from apps.accounts.permissions import has_permission
        from .services.access import scoped_property_queryset
        user = getattr(self.context.get('request'), 'user', None)
        return bool(user and obj.resulting_property_id and has_permission(user, 'property.view')
            and scoped_property_queryset(user).filter(pk=obj.resulting_property_id).exists())

    def get_resulting_property_detail(self, obj):
        prop = obj.resulting_property
        if not prop:
            return None
        parties = [
            {
                "id": link.pk,
                "contact": link.contact_id,
                "full_name": link.contact.full_name,
                "phone": next((p.phone for p in sorted(link.contact.phones.all(), key=lambda x: (not x.is_primary, x.pk))), ""),
                "email": link.contact.email,
                "role": link.role,
                "role_display": link.get_role_display(),
                "share_percent": str(link.share_percent) if link.share_percent is not None else None,
                "is_primary": link.is_primary,
            }
            for link in prop.contact_links.all()
            if link.ended_at is None
        ]
        return {
            "id": prop.pk,
            "internal_code": prop.internal_code,
            "title": prop.title,
            "status": prop.status,
            "review_status": prop.review_status,
            "review_version": prop.review_version,
            "submitted_review_version": prop.submitted_review_version,
            "rejection_reason": prop.rejection_reason,
            "address": prop.address,
            "district": prop.district_id,
            "district_name": prop.district.display_name if prop.district_id else None,
            "city_name": prop.district.city.display_name if prop.district_id and prop.district.city_id else None,
            "neighborhood": prop.neighborhood,
            "area": prop.area,
            "rooms": prop.rooms,
            "floor": prop.floor,
            "built_year": prop.built_year,
            "property_type": prop.property_type,
            "deal_type": prop.deal_type,
            "property_type_ref": prop.property_type_ref_id,
            "property_type_name": prop.property_type_ref.display_name if prop.property_type_ref_id else None,
            "property_usage": prop.property_usage_id,
            "property_usage_name": prop.property_usage.display_name if prop.property_usage_id else None,
            "description": prop.description,
            "owner_first_name": prop.owner_first_name,
            "owner_last_name": prop.owner_last_name,
            "owner_phone": prop.owner_phone,
            "parties": parties,
        }

    def get_submitted_review_version(self, obj):
        return (
            obj.resulting_property.submitted_review_version
            if obj.resulting_property_id
            else None
        )

    class Meta:
        model = models.PropertyRegistrationRequest
        fields = ["unranged_appraisal", "can_close", "next_step", "can_edit_title", "can_edit_appraisal", "can_finalize", "can_reopen", "can_change_owner", "can_change_appraiser", "can_manage_listings", "can_view_property", "case_owner", "case_owner_name", "completed_at", "completed_by", "appraisal_cycle", "cycles", "capabilities", "personal_name",
            "id",
            "code",
            "stage",
            "contact",
            "contact_name",
            "contact_phone",
            "description",
            "lead_source",
            "lead_source_display",
            "property_title",
            "sales_range",
            "sales_range_name",
            "scope",
            "scope_name",
            "legacy_scope_id",
            "created_by",
            "created_by_name",
            "lead_status",
            "lead_auto_accepted",
            "lead_accepted_by",
            "lead_accepted_by_name",
            "lead_accepted_at",
            "acceptance_status",
            "assigned_to",
            "assigned_to_name",
            "assigned_to_display",
            "assigned_at",
            "accepted_at",
            "due_at",
            "resulting_property",
            "property_review_status",
            "property_review_reason",
            "status",
            "is_legacy",
            "legacy_review_status",
            "legacy_review_notes",
            "legacy_reviewed_by",
            "legacy_reviewed_at",
            "duplicate_of",
            "closure_reason",
            "version",
            "submitted_review_version",
            "has_locked_contract",
            "has_finalized_contract",
            "pending_extension",
            "pending_withdrawal",
            "resulting_property_detail",
            "listings",
            "appraisal",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["case_owner", "completed_at", "completed_by", "appraisal_cycle",
            "code",
            "stage",
            "created_by",
            "lead_status",
            "lead_auto_accepted",
            "lead_accepted_by",
            "lead_accepted_at",
            "acceptance_status",
            "assigned_at",
            "accepted_at",
            "resulting_property",
            "is_legacy",
            "legacy_review_status",
            "legacy_review_notes",
            "legacy_reviewed_by",
            "legacy_reviewed_at",
            "version",
            "created_at",
            "updated_at",
        ]


class ScopedInquiryPreferencesSerializer(serializers.ListSerializer):
    def to_representation(self, data):
        rows = list(data.all() if hasattr(data, 'all') else data)
        inquiry_ids = {row.inquiry_id for row in rows}
        numbers = {}
        counts = {}
        for pk, inquiry_id in models.InquiryPreference.objects.filter(inquiry_id__in=inquiry_ids).order_by('pk').values_list('pk', 'inquiry_id'):
            counts[inquiry_id] = counts.get(inquiry_id, 0) + 1
            numbers[pk] = counts[inquiry_id]
        result = super().to_representation(rows)
        for row, value in zip(rows, result):
            value['need_number'] = numbers[row.pk]
        return result

    def get_attribute(self, instance):
        from apps.accounts.permissions import has_permission
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if (hasattr(instance, '_visible_preferences') and user and user.is_authenticated
                and user.is_active and has_permission(user, 'inquiry.view')
                and getattr(instance, '_visible_preferences_user_id', None) == user.pk):
            return instance._visible_preferences
        from .services.range_routing import visible_inquiry_preferences
        data = super().get_attribute(instance)
        # Save and intake responses do not pass through the view's read queryset.
        return visible_inquiry_preferences(getattr(request, 'user', None), queryset=data.all())


class InquiryPreferenceSerializer(serializers.ModelSerializer):
    deal_type_name = serializers.CharField(source="deal_type.display_name", read_only=True)
    budget_policy = serializers.SerializerMethodField()

    def get_budget_policy(self, obj):
        version = obj.deal_type_version
        if version is None:
            return None
        return {"financial_mapping": (version.behavior_snapshot or {}).get("financial_mapping", {}),
                "terms_schema": version.terms_schema or {}}

    class Meta:
        list_serializer_class = ScopedInquiryPreferencesSerializer
        model = models.InquiryPreference
        fields = ["id", "budget_policy", "deal_type_name", "deal_type", "deal_type_version", "min_amount", "max_amount", "max_deposit", "max_monthly_rent", "min_area", "max_area", "criteria", "districts", "property_types"]

    def validate(self, attrs):
        minimum_area = attrs.get("min_area")
        maximum_area = attrs.get("max_area")
        if minimum_area is not None and maximum_area is not None and minimum_area > maximum_area:
            raise serializers.ValidationError({"max_area": "حداکثر متراژ نمی‌تواند از حداقل کمتر باشد."})
        minimum_amount = attrs.get("min_amount")
        maximum_amount = attrs.get("max_amount")
        if minimum_amount is not None and maximum_amount is not None and minimum_amount > maximum_amount:
            raise serializers.ValidationError({"max_amount": "حداکثر بودجه نمی‌تواند از حداقل کمتر باشد."})
        criteria = attrs.get("criteria", {})
        if not isinstance(criteria, dict):
            raise serializers.ValidationError({"criteria": "معیارهای نیاز باید یک شیء باشند."})
        deal_type = attrs.get("deal_type")
        deal_type_version = attrs.get("deal_type_version")
        if deal_type_version and (
            deal_type is None
            or deal_type_version.deal_type_id != deal_type.pk
            or deal_type_version.status != DealTypeVersion.Status.PUBLISHED
        ):
            raise serializers.ValidationError({"deal_type_version": "نسخهٔ منتشرشده باید متعلق به همان نوع معامله باشد."})
        return attrs


class InquirySerializer(serializers.ModelSerializer):
    def to_representation(self, instance):
        from apps.accounts.permissions import permission_snapshot
        from .services.read_snapshot import inquiry_read_snapshot
        user = getattr(self.context.get('request'), 'user', None)
        with inquiry_read_snapshot(), permission_snapshot(user):
            return super().to_representation(instance)

    has_range_routes = serializers.SerializerMethodField()
    routing_ready = serializers.SerializerMethodField()

    def get_has_range_routes(self, obj):
        return obj.range_routes.exists()

    def get_routing_ready(self, obj):
        from .services.range_routing import inquiry_routing_ready
        request = self.context.get("request")
        return inquiry_routing_ready(obj, user=getattr(request, "user", None))

    next_step = serializers.SerializerMethodField()

    def get_next_step(self, obj):
        from .services.next_steps import inquiry_next_step
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return None
        return inquiry_next_step(obj, request.user)

    personal_name = serializers.SerializerMethodField()

    def get_personal_name(self, obj):
        if hasattr(obj, "personal_name"):
            return obj.personal_name or ""
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return ""
        return obj.personal_names.filter(user=request.user).values_list("name", flat=True).first() or ""

    can_edit_needs = serializers.SerializerMethodField()
    can_assign = serializers.SerializerMethodField()
    can_create_introduction = serializers.SerializerMethodField()
    can_schedule_viewing = serializers.SerializerMethodField()
    can_create_deal = serializers.SerializerMethodField()
    action_blocked_reasons = serializers.SerializerMethodField()
    contact_name = serializers.CharField(source="contact.full_name", read_only=True)
    contact_phone = serializers.SerializerMethodField()
    stage = serializers.SerializerMethodField()
    stage_label = serializers.SerializerMethodField()
    stage_responsible = serializers.SerializerMethodField()
    sales_range = serializers.PrimaryKeyRelatedField(queryset=SalesRange.objects.all(), required=False, allow_null=True)
    scope = serializers.PrimaryKeyRelatedField(source="sales_range", queryset=SalesRange.objects.all(), required=False, allow_null=True)
    sales_range_name = serializers.CharField(source="sales_range.name", read_only=True, default=None)
    scope_name = serializers.CharField(source="sales_range.name", read_only=True, default=None)
    legacy_scope_id = serializers.IntegerField(read_only=True)
    preferences = InquiryPreferenceSerializer(many=True, required=False)

    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = models.Inquiry
        fields = ["has_range_routes", "routing_ready", "next_step", "personal_name", "status_display", "can_edit_needs", "can_assign", "can_create_introduction", "can_schedule_viewing", "can_create_deal", "action_blocked_reasons", "id", "code", "contact", "contact_name", "contact_phone", "description", "sales_range", "sales_range_name", "scope", "scope_name", "legacy_scope_id", "created_by", "lead_status", "lead_auto_accepted", "lead_accepted_by", "lead_accepted_at", "acceptance_status", "assigned_at", "accepted_at", "due_at", "needs_confirmed_at", "status", "duplicate_of", "closure_reason", "stage", "stage_label", "stage_responsible", "version", "preferences", "created_at", "updated_at"]
        read_only_fields = ["code", "created_by", "lead_status", "lead_auto_accepted", "lead_accepted_by", "lead_accepted_at", "acceptance_status", "assigned_at", "accepted_at", "needs_confirmed_at", "version", "created_at", "updated_at"]

    def get_action_blocked_reasons(self, obj):
        from .services.inquiry_workflow import inquiry_action_blocked_reasons
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return {name: "شما مجوز این اقدام را ندارید." for name in (
                "can_create_introduction", "can_schedule_viewing", "can_create_deal"
            )}
        from .services.read_snapshot import inquiry_read_value
        return inquiry_read_value(('action_blocked_reasons', id(obj), id(request.user)),
            lambda: inquiry_action_blocked_reasons(request.user, obj))

    def get_can_create_introduction(self, obj):
        return self.get_action_blocked_reasons(obj)["can_create_introduction"] is None

    def get_can_schedule_viewing(self, obj):
        return self.get_action_blocked_reasons(obj)["can_schedule_viewing"] is None

    def get_can_create_deal(self, obj):
        return self.get_action_blocked_reasons(obj)["can_create_deal"] is None

    def get_can_edit_needs(self, obj):
        from .services.inquiry_workflow import can_manage_inquiry
        request = self.context.get("request")
        from apps.accounts.permissions import has_permission
        if not request or not has_permission(request.user, "inquiry.manage") or obj.status != models.CaseStatus.ACTIVE:
            return False
        return can_manage_inquiry(request.user, obj)

    def get_can_assign(self, obj):
        # Assignment belongs to individual district routes.
        return False

    def get_contact_phone(self, obj):
        phone = obj.contact.phones.filter(is_primary=True).first() or obj.contact.phones.first()
        return phone.phone if phone else ""

    def get_stage(self, obj):
        from .services.inquiry_workflow import inquiry_stage
        request = self.context.get("request")
        return inquiry_stage(obj, user=getattr(request, "user", None))

    def get_stage_label(self, obj):
        from .services.inquiry_workflow import INQUIRY_STAGE_LABELS

        return INQUIRY_STAGE_LABELS.get(self.get_stage(obj), "")

    def get_stage_responsible(self, obj):
        from .services.inquiry_workflow import inquiry_stage_responsible

        request = self.context.get("request")
        return inquiry_stage_responsible(obj, stage=self.get_stage(obj), user=getattr(request, "user", None))

    def create(self, validated_data):
        preferences = validated_data.pop("preferences", [])
        inquiry = models.Inquiry.objects.create(**validated_data)
        for item in preferences:
            districts = item.pop("districts", [])
            property_types = item.pop("property_types", [])
            if "deal_type" in item:
                item["deal_type_id"] = item.pop("deal_type")
            if "deal_type_version" in item:
                item["deal_type_version_id"] = item.pop("deal_type_version")
            pref = models.InquiryPreference.objects.create(inquiry=inquiry, **item)
            pref.districts.set(districts)
            pref.property_types.set(property_types)
        return inquiry

    def update(self, instance, validated_data):
        preferences = validated_data.pop("preferences", None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        if preferences is not None:
            instance.preferences.all().delete()
            for item in preferences:
                districts = item.pop("districts", [])
                property_types = item.pop("property_types", [])
                if "deal_type" in item:
                    item["deal_type_id"] = item.pop("deal_type")
                if "deal_type_version" in item:
                    item["deal_type_version_id"] = item.pop("deal_type_version")
                pref = models.InquiryPreference.objects.create(inquiry=instance, **item)
                pref.districts.set(districts)
                pref.property_types.set(property_types)
        return instance


class IntroductionSerializer(serializers.ModelSerializer):
    preference = serializers.IntegerField(source="preference_id", read_only=True, allow_null=True)
    preference_id_snapshot = serializers.IntegerField(read_only=True, allow_null=True)
    property_file_card = PublicPropertyFileSerializer(source="property_file", read_only=True)
    introduction_state = serializers.SerializerMethodField()
    availability_message = serializers.SerializerMethodField()
    inquiry_code = serializers.CharField(source="inquiry.code", read_only=True)
    contact_name = serializers.CharField(source="inquiry.contact.full_name", read_only=True)
    property_file_title = serializers.CharField(source="property_file.title", read_only=True)
    listing = serializers.IntegerField(source="property_file_id", read_only=True)
    listing_title = serializers.CharField(source="property_file.title", read_only=True)
    introduced_by_name = serializers.SerializerMethodField()
    buyer_consultant_name = serializers.SerializerMethodField()
    seller_consultant_name = serializers.SerializerMethodField()

    stage_is_open = serializers.BooleanField(read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = models.Introduction
        fields = ["preference", "preference_id_snapshot", "stage_is_open", "availability_message", "introduction_state", "property_file_card", "status_display", "id", "inquiry", "inquiry_code", "contact_name", "property_file", "property_file_title", "listing", "listing_title", "introduced_terms_snapshot", "introduced_by", "introduced_by_name", "buyer_consultant", "buyer_consultant_name", "seller_consultant", "seller_consultant_name", "status", "customer_interest", "feedback", "rejection_reason", "version", "created_at", "updated_at"]
        read_only_fields = ["introduced_terms_snapshot", "introduced_by", "buyer_consultant", "seller_consultant", "version", "created_at", "updated_at"]

    def get_availability_message(self, obj):
        from .services.introduction_availability import introduction_state
        from apps.listings.supply import supply_hold_reason
        if introduction_state(obj) != 'UNAVAILABLE':
            return ''
        reason = supply_hold_reason(obj.property_file)
        return {'NEGOTIATION': 'فعلاً در حال مذاکره است', 'CONTRACT': 'عرضه به علت قرارداد متوقف است'}.get(reason, 'خارج از محدوده معرفی')

    def get_introduction_state(self, obj):
        from .services.introduction_availability import introduction_state
        return introduction_state(obj)

    def _name(self, user):
        if not user:
            return ""
        return staff_display_name(user)

    def get_introduced_by_name(self, obj):
        return self._name(obj.introduced_by)

    def get_buyer_consultant_name(self, obj):
        return self._name(obj.buyer_consultant)

    def get_seller_consultant_name(self, obj):
        return self._name(obj.seller_consultant)

    def to_internal_value(self, data):
        normalized = data.copy()
        if "listing" in normalized:
            if "property_file" in normalized and str(normalized["listing"]) != str(normalized["property_file"]):
                raise serializers.ValidationError({"property_file": "شناسه فایل با فیلد سازگاری مغایرت دارد."})
            normalized["property_file"] = normalized.pop("listing")
        return super().to_internal_value(normalized)


class ViewingSerializer(serializers.ModelSerializer):
    property_address = serializers.CharField(source="introduction.property_file.property.address", read_only=True)
    coordination_phone = serializers.CharField(source="assigned_to.mobile", read_only=True, allow_null=True)
    property_file_card = PublicPropertyFileSerializer(source="introduction.property_file", read_only=True)
    assigned_to_name = serializers.SerializerMethodField()
    companion_name = serializers.SerializerMethodField()
    inquiry_id = serializers.IntegerField(source="introduction.inquiry_id", read_only=True)
    inquiry_code = serializers.CharField(source="introduction.inquiry.code", read_only=True)
    introduction_code = serializers.CharField(source="introduction.inquiry.code", read_only=True)
    property_file_title = serializers.CharField(source="introduction.property_file.title", read_only=True)
    contact_name = serializers.CharField(source="introduction.inquiry.contact.full_name", read_only=True)

    result_display = serializers.CharField(source="get_result_display", read_only=True)

    class Meta:
        model = models.Viewing
        fields = ["property_address", "coordination_phone", "property_file_card", "cancelled_at", "cancellation_reason", "reschedule_history", "result_display", "id", "introduction", "introduction_code", "inquiry_id", "inquiry_code", "contact_name", "property_file_title", "scheduled_at", "assigned_to", "assigned_to_name", "companion_id", "companion_name", "result", "notes", "task", "completed_at", "version", "created_at", "updated_at"]
        read_only_fields = ["cancelled_at", "cancellation_reason", "reschedule_history", "task", "companion_id", "completed_at", "version", "created_at", "updated_at"]

    def _name(self, user):
        if not user:
            return ""
        return staff_display_name(user)

    def get_assigned_to_name(self, obj):
        return self._name(obj.assigned_to)

    def get_companion_name(self, obj):
        if not obj.companion_id:
            return ""
        from apps.accounts.models import User

        user = User.objects.filter(pk=obj.companion_id).first()
        return self._name(user)


class DealSerializer(serializers.ModelSerializer):
    contract_id = serializers.SerializerMethodField()
    contract_number = serializers.SerializerMethodField()
    can_create_contract = serializers.SerializerMethodField()

    def _visible_contract(self, obj):
        cache = self.__dict__.setdefault('_visible_contract_cache', {})
        if obj.pk not in cache:
            request = self.context.get('request')
            value = None
            if request and any(has_permission(request.user, code) for code in ('contract.view', 'contract.manage')):
                from .services.access import scoped_contract_queryset
                value = scoped_contract_queryset(request.user).filter(deal=obj).exclude(
                    status=models.Contract.Status.CANCELLED).order_by('-pk').values('id', 'contract_number').first()
            cache[obj.pk] = value
        return cache[obj.pk]

    def get_contract_id(self, obj):
        contract = self._visible_contract(obj)
        return contract['id'] if contract else None

    def get_contract_number(self, obj):
        contract = self._visible_contract(obj)
        return contract['contract_number'] if contract else None

    def get_can_create_contract(self, obj):
        from django.core.exceptions import PermissionDenied
        from apps.accounts.permissions import user_is_general_manager
        from .services.access import require_contract_management
        request = self.context.get('request')
        if not request or obj.stage != 'AGREED' or obj.inquiry.status != 'ACTIVE' or self.get_result_only(obj) or self._visible_contract(obj):
            return False
        if not user_is_general_manager(request.user) or not all(has_permission(request.user, code) for code in ('contract.view', 'contract.manage')):
            return False
        try:
            require_contract_management(request.user, obj)
        except PermissionDenied:
            return False
        return True

    next_step = serializers.SerializerMethodField()

    def get_next_step(self, obj):
        from .services.next_steps import deal_next_step
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return None
        return deal_next_step(obj, request.user)

    result_only = serializers.SerializerMethodField()

    def get_result_only(self, obj):
        from .services.contract_configuration import deal_result_only
        return deal_result_only(obj)

    role_policy = serializers.SerializerMethodField()

    def get_role_policy(self, obj):
        from apps.basics.deal_roles import version_role_policy
        if obj.deal_type_version_id is None:
            return {
                "required_roles": [], "party_roles": {}, "fixed_roles": [],
                "editable_roles": [], "default_add_role": None, "default_owner_role": None,
                "configuration_error": "نسخه نوع معامله برای این پرونده تعیین نشده است؛ ابتدا نسخه معتبر تعیین شود.",
            }
        return version_role_policy(obj.deal_type_version)

    property_file_card = PublicPropertyFileSerializer(source="property_file", read_only=True)
    property_file = serializers.PrimaryKeyRelatedField(read_only=True)
    listing = serializers.IntegerField(source="property_file_id", read_only=True)
    stage_label = serializers.CharField(source="get_stage_display", read_only=True)
    inquiry_code = serializers.CharField(source="inquiry.code", read_only=True)
    contact_name = serializers.CharField(source="inquiry.contact.full_name", read_only=True)
    property_file_title = serializers.CharField(source="property_file.title", read_only=True)
    assigned_to_name = serializers.SerializerMethodField()
    participants = serializers.SerializerMethodField()

    class Meta:
        model = models.Deal
        fields = ["contract_id", "contract_number", "can_create_contract", "next_step", "result_only", "role_policy", "property_file_card", "meeting_at", "meeting_ends_at", "id", "introduction", "viewing", "property_file", "listing", "property_file_title", "inquiry", "inquiry_code", "contact_name", "assigned_to", "assigned_to_name", "deal_type_version", "stage", "stage_label", "result_notes", "closure_reason", "participants", "started_at", "closed_at", "version"]
        read_only_fields = ["meeting_at", "meeting_ends_at", "property_file", "listing", "inquiry", "stage", "closed_at", "version", "started_at"]

    def get_assigned_to_name(self, obj):
        if not obj.assigned_to_id:
            return ""
        return staff_display_name(obj.assigned_to)

    def get_participants(self, obj):
        return [
            {
                "id": participant.pk,
                "contact": participant.contact_id,
                "contact_name": participant.contact.full_name,
                "participant_role": participant.participant_role,
                "is_primary": participant.is_primary,
            }
            for participant in obj.participants.select_related("contact")
        ]


class DealParticipantSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.DealParticipant
        fields = "__all__"


class ContractPartySerializer(serializers.ModelSerializer):
    contact_name = serializers.CharField(source="contact.full_name", read_only=True)
    signature_status = serializers.SerializerMethodField()
    identity_snapshot = serializers.SerializerMethodField()

    class Meta:
        model = models.ContractParty
        fields = ["id", "contract", "contact", "contact_name", "party_role", "identity_snapshot", "signature_status"]

    def get_signature_status(self, obj):
        sig = getattr(obj, "signature", None)
        return sig.status if sig else models.ContractSignature.Status.PENDING

    def get_identity_snapshot(self, obj):
        identity = dict(obj.identity_snapshot or {})
        if obj.contract.status == "DRAFT" and identity.get("share") in (None, "") and obj.party_role in __import__("apps.basics.deal_roles", fromlist=["version_role_policy"]).version_role_policy(obj.contract.deal_type_version)["fixed_roles"]:
            property_id = obj.contract.deal.property_file.property_id
            share = models.PropertyParty.objects.filter(
                property_id=property_id,
                contact_id=obj.contact_id,
                ended_at__isnull=True,
                role__in=(models.PropertyParty.Role.OWNER,) if obj.contract.deal_type_version_id and obj.contract.deal_type_version.behavior_snapshot.get("ownership", {}).get("enabled") else (models.PropertyParty.Role.OWNER, models.PropertyParty.Role.OWNER_REPRESENTATIVE),
            ).order_by("-is_primary", "id").values_list("share_percent", flat=True).first()
            if share is not None:
                identity["share"] = f"{share.normalize():f}٪"
        return identity


class ContractCancellationMixin:
    def get_can_cancel_draft(self, obj):
        from .services.inquiry_workflow import can_cancel_contract
        request = self.context.get("request")
        return bool(request and can_cancel_contract(request.user, obj))


class ContractSerializer(ContractCancellationMixin, serializers.ModelSerializer):
    signatures_complete = serializers.SerializerMethodField()
    representations = serializers.SerializerMethodField()

    def get_signatures_complete(self, obj):
        if self.context.get('view') and getattr(self.context['view'], 'action', None) == 'list':
            return None
        from .services.deal_policy import signatures_complete
        try:
            return signatures_complete(obj)
        except Exception as exc:
            from django.core.exceptions import ValidationError
            if isinstance(exc, ValidationError):
                return False
            raise

    def get_representations(self, obj):
        return list(models.ContractRepresentation.objects.filter(principal__contract=obj).values('id', 'principal_id', 'representative_id', 'authority', 'signature_policy'))

    ownership = serializers.SerializerMethodField()

    def get_ownership(self, obj):
        if getattr(self.context.get("view"), "action", None) == "list":
            return None
        from .services.ownership_transfer import ownership_summary
        return ownership_summary(obj)
    def to_representation(self, instance):
        from .services.company_contract_text import resolve_company_name
        result = super().to_representation(instance)
        keys = ('details_schema', 'general_terms_snapshot', 'general_terms_template', 'specific_terms', 'subject_text', 'contract_details', 'content_documents', 'content_history')
        result.update(resolve_company_name({key: result[key] for key in keys if key in result}))
        return result

    can_cancel_draft = serializers.SerializerMethodField()
    details_schema = serializers.SerializerMethodField()
    details_defaults = serializers.SerializerMethodField()

    def get_details_schema(self, obj):
        from .services.contract_details import schema_for
        return schema_for(obj) if getattr(self.context.get("view"), "action", None) != "list" else None

    def get_details_defaults(self, obj):
        if getattr(self.context.get("view"), "action", None) == "list" or obj.status != models.Contract.Status.DRAFT or any(getattr(getattr(party,"signature",None),"status",None)==models.ContractSignature.Status.SIGNED for party in obj.parties.all()):
            return {}
        from .services.contract_details import property_defaults
        defaults = property_defaults(obj.deal.property_file.property)
        if obj.effective_at:
            from django.utils import timezone
            defaults["effective_date"] = timezone.localtime(obj.effective_at).date().isoformat()
        return {key:value for key,value in defaults.items() if key not in (obj.contract_details or {})}

    subject_property = serializers.SerializerMethodField()

    def get_subject_property(self, obj):
        if getattr(self.context.get("view"), "action", None) == "list":
            return None
        prop = obj.deal.property_file.property
        appraisal = prop.structured_appraisals.filter(is_complete=True).order_by("-updated_at", "-id").first()
        return {
            "id": prop.pk,
            "property_type": prop.property_type_ref.display_name if prop.property_type_ref_id else prop.get_property_type_display(),
            "usage": prop.property_usage.display_name if prop.property_usage_id else "",
            "area": prop.area, "rooms": prop.rooms, "floor": prop.floor, "built_year": prop.built_year,
            "address": prop.address,
            "coordinates": ", ".join(str(value) for value in (prop.latitude, prop.longitude) if value is not None),
            "city": prop.district.city.display_name if prop.district_id else "",
            "district": prop.district.display_name if prop.district_id else "",
            "neighborhood": prop.neighborhood,
            "attributes": [{"label":value.attribute.display_name,"value":value.display_value} for value in prop.attribute_values.select_related("attribute").all() if value.value is not None and value.value != ""],
            "appraisal_report": appraisal.report_text if appraisal else "",
            "appraisal_notes": appraisal.visit_notes if appraisal else "",
        }
    financial_defaults = serializers.SerializerMethodField()
    terms_schema = serializers.SerializerMethodField()
    behavior = serializers.JSONField(source="deal_type_version.behavior_snapshot", read_only=True)
    general_terms_template = serializers.SerializerMethodField()

    def get_financial_defaults(self, obj):
        if obj.status != models.Contract.Status.DRAFT or any(getattr(getattr(party, "signature", None), "status", None) == models.ContractSignature.Status.SIGNED for party in obj.parties.all()):
            return {}
        from .services.inquiry_workflow import listing_contract_defaults, contract_terms_schema
        defaults = listing_contract_defaults(obj.deal.property_file, contract_terms_schema(obj))
        stored = obj.terms_snapshot or {}
        return {key:value for key,value in defaults.items() if key not in stored and (key not in {"sale_price","deposit","monthly_rent"} or getattr(obj,key) is None)}

    def get_terms_schema(self, obj):
        from .services.inquiry_workflow import contract_terms_schema
        return contract_terms_schema(obj)

    def get_general_terms_template(self, obj):
        if getattr(self.context.get("view"), "action", None) == "list" or not obj.deal_type_version_id:
            return None
        template = models.ContractTermsTemplate.objects.filter(deal_type_id=obj.deal_type_version.deal_type_id, is_active=True).first()
        return {"id":template.pk,"title":template.title,"body":template.body,"body_document":template.body_document} if template else None
    property_file_card = PublicPropertyFileSerializer(source="deal.property_file", read_only=True)
    inquiry = serializers.IntegerField(source="deal.inquiry_id", read_only=True)
    parties = ContractPartySerializer(many=True, read_only=True)
    attachments = serializers.SerializerMethodField()
    amendments = serializers.SerializerMethodField()
    deal_type = serializers.SerializerMethodField()
    deal_type_name = serializers.SerializerMethodField()
    inquiry_code = serializers.CharField(source="deal.inquiry.code", read_only=True)
    contact_name = serializers.CharField(source="deal.inquiry.contact.full_name", read_only=True)
    property_title = serializers.CharField(source="deal.property_file.property.title", read_only=True)

    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = models.Contract
        fields = ["signatures_complete", "representations", "ownership", "can_cancel_draft", "cancellation_reason", "cancelled_at", "cancelled_by", "content_documents", "display_name", "details_schema", "details_defaults", "contract_details", "payment_schedule", "subject_property", "registration_details", "subject_text", "financial_defaults", "terms_schema", "behavior", "general_terms_template", "specific_terms", "payment_terms", "content_history", "property_file_card", "inquiry", "status_display", "id", "deal", "contract_number", "deal_type", "deal_type_name", "inquiry_code", "contact_name", "property_title", "deal_type_version", "general_terms_snapshot", "terms_snapshot", "terms_history", "sale_price", "deposit", "monthly_rent", "status", "signed_at", "effective_at", "finalized_at", "created_by", "finalized_by", "version", "parties", "attachments", "amendments", "created_at", "updated_at"]
        read_only_fields = ["signatures_complete", "representations", "ownership", "can_cancel_draft", "cancellation_reason", "cancelled_at", "cancelled_by", "content_documents", "display_name", "details_schema", "details_defaults", "contract_details", "payment_schedule", "subject_property", "registration_details", "subject_text", "specific_terms", "payment_terms", "content_history", "general_terms_snapshot", "contract_number", "status", "signed_at", "finalized_at", "finalized_by", "version", "created_at", "updated_at"]

    def get_attachments(self, obj):
        attachments = obj.attachments.all()
        return ContractAttachmentSerializer(attachments, many=True, context=self.context).data

    def get_amendments(self, obj):
        return [
            {
                "id": item.pk,
                "amendment_number": item.amendment_number,
                "reason": item.reason,
                "previous_terms_snapshot": item.previous_terms_snapshot,
                "new_terms_snapshot": item.new_terms_snapshot,
                "effective_at": item.effective_at,
                "status": item.status,
                "created_at": item.created_at,
            }
            for item in obj.amendments.all()
        ]

    def get_deal_type(self, obj):
        return obj.deal_type_version.deal_type_id if obj.deal_type_version_id else None

    def get_deal_type_name(self, obj):
        return obj.deal_type_version.deal_type.display_name if obj.deal_type_version_id else ""


class FinanceContractSerializer(ContractCancellationMixin, serializers.ModelSerializer):
    can_cancel_draft = serializers.SerializerMethodField()
    class Meta:
        model = models.Contract
        fields = ["deal", "version", "can_cancel_draft", "cancellation_reason", "cancelled_at", "display_name", "id", "contract_number", "sale_price", "deposit", "monthly_rent", "status"]
        read_only_fields = fields


class ContractAttachmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.ContractAttachment
        fields = ["id", "contract", "document_type", "file", "filename", "uploaded_by", "uploaded_at"]
        read_only_fields = fields


class ContractAmendmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.ContractAmendment
        fields = "__all__"
        read_only_fields = ["amendment_number", "previous_terms_snapshot", "approved_by", "created_at"]


class CommissionPolicySerializer(serializers.ModelSerializer):
    def validate_deal_type(self, value):
        from apps.basics.deal_type_availability import require_current_deal_type
        from django.core.exceptions import ValidationError
        try:
            require_current_deal_type(value)
        except ValidationError:
            raise serializers.ValidationError("این نوع معامله حذف شده و سیاست جدید برای آن ساخته نمی‌شود.")
        return value

    class Meta:
        model = models.CommissionPolicyVersion
        fields = "__all__"
        read_only_fields = ["created_by", "created_at"]


class CommissionShareSerializer(serializers.ModelSerializer):
    paid_amount = serializers.SerializerMethodField()
    remaining_amount = serializers.SerializerMethodField()

    class Meta:
        model = models.CommissionShare
        fields = ["id", "commission", "beneficiary_type", "beneficiary_user", "beneficiary_role", "share_percent", "amount", "status", "paid_amount", "remaining_amount"]

    def get_paid_amount(self, obj):
        from django.db.models import Sum

        return obj.allocations.filter(
            payment__status__in=(models.Payment.Status.CONFIRMED, models.Payment.Status.REVERSED)
        ).aggregate(total=Sum("amount"))["total"] or 0

    def get_remaining_amount(self, obj):
        return obj.amount - self.get_paid_amount(obj)


class CommissionSerializer(serializers.ModelSerializer):
    shares = CommissionShareSerializer(many=True, read_only=True)
    received_amount = serializers.SerializerMethodField()
    remaining_amount = serializers.SerializerMethodField()

    class Meta:
        model = models.Commission
        fields = ["id", "contract", "result_deal", "debtor_contact", "policy_version", "calculation_snapshot", "calculated_amount", "adjustment_amount", "final_amount", "adjustment_reason", "due_at", "status", "shares", "received_amount", "remaining_amount", "created_at", "updated_at"]
        read_only_fields = ["calculation_snapshot", "calculated_amount", "created_at", "updated_at"]

    def get_received_amount(self, obj):
        from django.db.models import Sum

        return obj.allocations.filter(
            payment__status__in=(models.Payment.Status.CONFIRMED, models.Payment.Status.REVERSED),
            payment__direction=models.Payment.Direction.IN,
        ).aggregate(total=Sum("amount"))["total"] or 0

    def get_remaining_amount(self, obj):
        return 0 if obj.status == models.Commission.Status.CANCELLED else obj.final_amount - self.get_received_amount(obj)


class PaymentAllocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.PaymentAllocation
        fields = ["id", "payment", "commission", "commission_share", "amount"]
        read_only_fields = ["payment"]


class PaymentSerializer(serializers.ModelSerializer):
    commission_adjustment_amount = serializers.DecimalField(max_digits=18, decimal_places=0, required=False, write_only=True)
    commission_adjustment_reason = serializers.CharField(max_length=2000, required=False, allow_blank=True, write_only=True)
    allocations = PaymentAllocationSerializer(many=True, required=False)

    class Meta:
        model = models.Payment
        fields = ["id", "direction", "contact", "user", "amount", "paid_at", "method", "reference_number", "status", "recorded_by", "reversal_of", "allocations", "created_at", "commission_adjustment_amount", "commission_adjustment_reason"]
        read_only_fields = ["status", "recorded_by", "reversal_of", "created_at"]

    def create(self, validated_data):
        allocations = validated_data.pop("allocations", [])
        payment = models.Payment.objects.create(**validated_data)
        for item in allocations:
            models.PaymentAllocation.objects.create(payment=payment, **item)
        return payment


class StageTransitionSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.StageTransitionHistory
        fields = "__all__"


class WorkflowSettingsSerializer(serializers.ModelSerializer):
    def to_representation(self, instance):
        from apps.notifications.policy import effective_preferences
        data = super().to_representation(instance)
        data['notification_preferences'] = effective_preferences(instance.notification_preferences)
        return data

    automation_catalog = serializers.SerializerMethodField()

    def get_automation_catalog(self, obj):
        from .automation import catalog
        return catalog()

    def validate_automation_preferences(self, value):
        from .automation import validate_preferences
        from django.core.exceptions import ValidationError
        try:
            validate_preferences(value)
        except ValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return value

    notification_catalog = serializers.SerializerMethodField()

    def get_notification_catalog(self, obj):
        from apps.notifications.policy import catalog
        return catalog()

    def validate_listing_sms_title_template(self, value):
        from .listing_sms_template import validate_listing_sms_template
        from django.core.exceptions import ValidationError as TemplateValidationError
        try:
            validate_listing_sms_template(value)
        except TemplateValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return value

    def validate_notification_preferences(self, value):
        from apps.notifications.policy import catalog
        keys = {item['key'] for item in catalog()}
        if not isinstance(value, dict) or any(key not in keys or type(flag) is not bool for key, flag in value.items()):
            raise serializers.ValidationError("نوع اعلان معتبر و مقدار روشن یا خاموش لازم است.")
        return value

    updated_by_name = serializers.SerializerMethodField()

    class Meta:
        model = models.WorkflowSettings
        fields = ["staff_ai_refresh_hours", "automation_catalog", "automation_preferences", "notification_catalog", "listing_sms_title_template", "notification_preferences", "automatic_followups_enabled", "automatic_tasks_enabled", "id", "prevent_duplicate_contact_mobile", "auto_accept_property_leads", "auto_accept_inquiries", "hide_supply_during_negotiation", "default_assignment_due_days", "stall_threshold_days", "updated_by", "updated_by_name", "updated_at"]
        read_only_fields = ["id", "updated_by", "updated_at"]

    def get_updated_by_name(self, obj):
        return staff_display_name(obj.updated_by) if obj.updated_by else ""


class WorkflowNotificationsSerializer(WorkflowSettingsSerializer):
    class Meta(WorkflowSettingsSerializer.Meta):
        fields = ['automation_catalog', 'automation_preferences', 'listing_sms_title_template', 'notification_preferences', 'automatic_followups_enabled', 'automatic_tasks_enabled', 'notification_catalog', 'updated_at', 'updated_by_name']
        read_only_fields = ['notification_catalog', 'updated_at', 'updated_by_name']


class ContractTermsTemplateSerializer(serializers.ModelSerializer):
    def to_representation(self, instance):
        from .services.company_contract_text import resolve_company_name
        return resolve_company_name(super().to_representation(instance))

    deal_type_name = serializers.CharField(source="deal_type.display_name", read_only=True)

    class Meta:
        model = models.ContractTermsTemplate
        fields = ["id", "deal_type", "deal_type_name", "title", "body", "body_document", "section_templates", "is_active", "updated_at"]
        read_only_fields = ["updated_at"]

    def validate(self, attrs):
        from .services.contract_rich_text import validate_contract_document, document_text
        from django.core.exceptions import ValidationError as DjangoValidationError
        try:
            if "section_templates" in attrs:
                from .services.contract_layout import validate_section_templates, layout_for_version
                deal_type = attrs.get("deal_type") or self.instance.deal_type
                version = deal_type.versions.filter(status="PUBLISHED").order_by("-version_number").first()
                attrs["section_templates"] = validate_section_templates(None, attrs["section_templates"], layout_for_version(version) if version else None)

            if "body_document" in attrs:
                document = validate_contract_document(attrs["body_document"])
                if document:
                    attrs["body"] = document_text(document)
            elif "body" in attrs:
                attrs["body_document"] = {}
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message_dict)
        from .services.company_contract_text import bind_company_name, company_name
        name = company_name()
        for key in ('body', 'body_document', 'section_templates'):
            if key in attrs:
                attrs[key] = bind_company_name(attrs[key], name)
        return attrs
