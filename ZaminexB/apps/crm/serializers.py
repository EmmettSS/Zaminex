from rest_framework import serializers
from django.db import transaction

from .phones import normalize_phone

from apps.accounts.models import SalesRange, ScopeMembership, ScopeTransferHistory
from apps.basics.models import DealTypeVersion

from . import models


class ContactPhoneSerializer(serializers.ModelSerializer):
    def validate_phone(self, value):
        if not normalize_phone(value):
            raise serializers.ValidationError("شماره تماس باید شامل رقم باشد.")
        return value

    class Meta:
        model = models.ContactPhone
        fields = ["id", "phone", "normalized_phone", "label", "is_primary"]
        read_only_fields = ["normalized_phone"]


class ContactSerializer(serializers.ModelSerializer):
    phones = ContactPhoneSerializer(many=True, required=False)
    duplicate_phone_ids = serializers.SerializerMethodField()

    class Meta:
        model = models.Contact
        fields = ["id", "version", "full_name", "national_code", "email", "notes", "phones", "duplicate_phone_ids", "is_legacy_placeholder", "legacy_review_status", "legacy_review_notes", "legacy_reviewed_by", "legacy_reviewed_at", "created_at", "updated_at"]
        read_only_fields = ["version", "is_legacy_placeholder", "legacy_review_status", "legacy_review_notes", "legacy_reviewed_by", "legacy_reviewed_at", "created_at", "updated_at"]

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
            instance.phones.all().delete()
            for item in phones:
                models.ContactPhone.objects.create(contact=instance, normalized_phone=normalize_phone(item.get("phone", "")), **{k: v for k, v in item.items() if k != "normalized_phone"})
        return instance



class SalesRangeSerializer(serializers.ModelSerializer):
    class Meta:
        model = SalesRange
        fields = ["id", "name", "is_active", "created_at", "managers", "members", "version"]
        read_only_fields = ["id", "created_at", "managers", "members", "version"]


ManagementScopeSerializer = SalesRangeSerializer


class ScopeMembershipSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.username", read_only=True)
    sales_range_name = serializers.CharField(source="sales_range.name", read_only=True, default=None)
    scope = serializers.PrimaryKeyRelatedField(source="sales_range", read_only=True)
    scope_name = serializers.CharField(source="sales_range.name", read_only=True, default=None)

    class Meta:
        model = ScopeMembership
        fields = ["id", "sales_range", "sales_range_name", "scope", "scope_name", "user", "user_name", "membership_role", "started_at", "ended_at", "created_at"]
        read_only_fields = ["scope", "scope_name", "created_at"]


class ScopeTransferHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ScopeTransferHistory
        fields = "__all__"


class DealTypeVersionSerializer(serializers.ModelSerializer):
    def validate(self, attrs):
        if self.initial_data.get("status", "DRAFT") != "DRAFT":
            raise serializers.ValidationError({"status": "برای انتشار نسخه از فرمان انتشار استفاده کنید."})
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
        fields = ["id", "deal_type", "deal_type_name", "version_number", "family", "terms_schema", "financial_fields", "required_roles", "rules", "status", "published_at", "created_by", "created_at", "updated_at"]
        read_only_fields = ["published_at", "created_by", "created_at", "updated_at"]


class AssignmentHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = models.AssignmentHistory
        fields = "__all__"


class RescheduleSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.AssignmentRescheduleRequest
        fields = "__all__"
        read_only_fields = ["status", "requested_by", "requested_at", "decided_by", "decided_at"]


class WithdrawalSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.ConsultantWithdrawalRequest
        fields = "__all__"
        read_only_fields = ["status", "requested_by", "requested_at", "decided_by", "decided_at"]


class PropertyAppraisalSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.PropertyAppraisal
        fields = "__all__"
        read_only_fields = ["version", "updated_by", "created_at", "updated_at"]


class PropertyReviewSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.PropertyReview
        fields = "__all__"
        read_only_fields = ["submitted_by", "submitted_at", "decision", "reviewed_by", "reviewed_at"]


class PropertyCaseSerializer(serializers.ModelSerializer):
    contact_name = serializers.CharField(source="contact.full_name", read_only=True)
    assigned_to_name = serializers.CharField(source="assigned_to.username", read_only=True, default=None)
    sales_range = serializers.PrimaryKeyRelatedField(queryset=SalesRange.objects.all(), required=False, allow_null=True)
    scope = serializers.PrimaryKeyRelatedField(source="sales_range", queryset=SalesRange.objects.all(), required=False, allow_null=True)
    sales_range_name = serializers.CharField(source="sales_range.name", read_only=True, default=None)
    scope_name = serializers.CharField(source="sales_range.name", read_only=True, default=None)
    legacy_scope_id = serializers.IntegerField(read_only=True)
    submitted_review_version = serializers.SerializerMethodField()
    resulting_property_detail = serializers.SerializerMethodField()
    appraisal = PropertyAppraisalSerializer(read_only=True)

    def get_resulting_property_detail(self, obj):
        prop = obj.resulting_property
        if not prop:
            return None
        return {
            "id": prop.pk,
            "title": prop.title,
            "address": prop.address,
            "district": prop.district_id,
            "neighborhood": prop.neighborhood,
            "area": prop.area,
            "rooms": prop.rooms,
            "floor": prop.floor,
            "built_year": prop.built_year,
            "property_type": prop.property_type,
            "deal_type": prop.deal_type,
            "property_type_ref": prop.property_type_ref_id,
            "property_usage": prop.property_usage_id,
            "description": prop.description,
            "owner_first_name": prop.owner_first_name,
            "owner_last_name": prop.owner_last_name,
            "owner_phone": prop.owner_phone,
        }

    def get_submitted_review_version(self, obj):
        return (
            obj.resulting_property.submitted_review_version
            if obj.resulting_property_id
            else None
        )

    class Meta:
        model = models.PropertyRegistrationRequest
        fields = ["id", "code", "contact", "contact_name", "description", "property_title", "sales_range", "sales_range_name", "scope", "scope_name", "legacy_scope_id", "created_by", "lead_status", "lead_accepted_by", "lead_accepted_at", "acceptance_status", "assigned_to", "assigned_to_name", "assigned_at", "accepted_at", "due_at", "resulting_property", "status", "is_legacy", "legacy_review_status", "legacy_review_notes", "legacy_reviewed_by", "legacy_reviewed_at", "duplicate_of", "closure_reason", "version", "submitted_review_version", "resulting_property_detail", "appraisal", "created_at", "updated_at"]
        read_only_fields = ["code", "created_by", "lead_status", "lead_accepted_by", "lead_accepted_at", "acceptance_status", "assigned_at", "accepted_at", "resulting_property", "is_legacy", "legacy_review_status", "legacy_review_notes", "legacy_reviewed_by", "legacy_reviewed_at", "version", "created_at", "updated_at"]


class InquiryPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.InquiryPreference
        fields = ["id", "deal_type", "deal_type_version", "min_amount", "max_amount", "max_deposit", "max_monthly_rent", "min_area", "max_area", "criteria", "districts", "property_types"]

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
    contact_name = serializers.CharField(source="contact.full_name", read_only=True)
    assigned_to_name = serializers.CharField(source="assigned_to.username", read_only=True, default=None)
    sales_range = serializers.PrimaryKeyRelatedField(queryset=SalesRange.objects.all(), required=False, allow_null=True)
    scope = serializers.PrimaryKeyRelatedField(source="sales_range", queryset=SalesRange.objects.all(), required=False, allow_null=True)
    sales_range_name = serializers.CharField(source="sales_range.name", read_only=True, default=None)
    scope_name = serializers.CharField(source="sales_range.name", read_only=True, default=None)
    legacy_scope_id = serializers.IntegerField(read_only=True)
    preferences = InquiryPreferenceSerializer(many=True, required=False)

    class Meta:
        model = models.Inquiry
        fields = ["id", "code", "contact", "contact_name", "description", "sales_range", "sales_range_name", "scope", "scope_name", "legacy_scope_id", "created_by", "lead_status", "lead_accepted_by", "lead_accepted_at", "acceptance_status", "assigned_to", "assigned_to_name", "assigned_at", "accepted_at", "due_at", "status", "duplicate_of", "closure_reason", "version", "preferences", "created_at", "updated_at"]
        read_only_fields = ["code", "created_by", "lead_status", "lead_accepted_by", "lead_accepted_at", "acceptance_status", "assigned_at", "accepted_at", "version", "created_at", "updated_at"]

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
    inquiry_code = serializers.CharField(source="inquiry.code", read_only=True)
    property_file_title = serializers.CharField(source="property_file.title", read_only=True)
    listing = serializers.IntegerField(source="property_file_id", read_only=True)
    listing_title = serializers.CharField(source="property_file.title", read_only=True)

    class Meta:
        model = models.Introduction
        fields = ["id", "inquiry", "inquiry_code", "property_file", "property_file_title", "listing", "listing_title", "introduced_terms_snapshot", "introduced_by", "buyer_consultant", "seller_consultant", "status", "feedback", "created_at", "updated_at"]
        read_only_fields = ["introduced_terms_snapshot", "introduced_by", "buyer_consultant", "seller_consultant", "created_at", "updated_at"]

    def to_internal_value(self, data):
        normalized = data.copy()
        if "listing" in normalized:
            if "property_file" in normalized and str(normalized["listing"]) != str(normalized["property_file"]):
                raise serializers.ValidationError({"property_file": "شناسه فایل با فیلد سازگاری مغایرت دارد."})
            normalized["property_file"] = normalized.pop("listing")
        return super().to_internal_value(normalized)


class ViewingSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.Viewing
        fields = ["id", "introduction", "scheduled_at", "assigned_to", "result", "notes", "task", "completed_at", "created_at", "updated_at"]
        read_only_fields = ["task", "completed_at", "created_at", "updated_at"]


class DealSerializer(serializers.ModelSerializer):
    property_file = serializers.PrimaryKeyRelatedField(read_only=True)
    listing = serializers.IntegerField(source="property_file_id", read_only=True)

    class Meta:
        model = models.Deal
        fields = ["id", "introduction", "viewing", "property_file", "listing", "inquiry", "assigned_to", "deal_type_version", "stage", "result_notes", "closure_reason", "started_at", "closed_at", "version"]
        read_only_fields = ["property_file", "listing", "inquiry", "stage", "closed_at", "version", "started_at"]


class DealParticipantSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.DealParticipant
        fields = "__all__"


class ContractPartySerializer(serializers.ModelSerializer):
    contact_name = serializers.CharField(source="contact.full_name", read_only=True)
    signature_status = serializers.SerializerMethodField()

    class Meta:
        model = models.ContractParty
        fields = ["id", "contract", "contact", "contact_name", "party_role", "identity_snapshot", "signature_status"]

    def get_signature_status(self, obj):
        sig = getattr(obj, "signature", None)
        return sig.status if sig else models.ContractSignature.Status.PENDING


class ContractSerializer(serializers.ModelSerializer):
    parties = ContractPartySerializer(many=True, read_only=True)
    attachments = serializers.SerializerMethodField()

    class Meta:
        model = models.Contract
        fields = ["id", "deal", "contract_number", "deal_type_version", "terms_snapshot", "sale_price", "deposit", "monthly_rent", "status", "signed_at", "effective_at", "finalized_at", "created_by", "finalized_by", "version", "parties", "attachments", "created_at", "updated_at"]
        read_only_fields = ["contract_number", "status", "signed_at", "finalized_at", "finalized_by", "version", "created_at", "updated_at"]

    def get_attachments(self, obj):
        attachments = obj.attachments.all()
        return ContractAttachmentSerializer(attachments, many=True, context=self.context).data


class FinanceContractSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.Contract
        fields = ["id", "contract_number", "sale_price", "deposit", "monthly_rent", "status"]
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
    class Meta:
        model = models.CommissionPolicyVersion
        fields = "__all__"
        read_only_fields = ["created_by", "created_at"]


class CommissionShareSerializer(serializers.ModelSerializer):
    paid_amount = serializers.SerializerMethodField()
    remaining_amount = serializers.SerializerMethodField()

    class Meta:
        model = models.CommissionShare
        fields = ["id", "commission", "beneficiary_type", "beneficiary_user", "share_percent", "amount", "status", "paid_amount", "remaining_amount"]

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
        fields = ["id", "contract", "debtor_contact", "policy_version", "calculation_snapshot", "calculated_amount", "adjustment_amount", "final_amount", "adjustment_reason", "due_at", "status", "shares", "received_amount", "remaining_amount", "created_at", "updated_at"]
        read_only_fields = ["calculation_snapshot", "calculated_amount", "created_at", "updated_at"]

    def get_received_amount(self, obj):
        from django.db.models import Sum

        return obj.allocations.filter(
            payment__status__in=(models.Payment.Status.CONFIRMED, models.Payment.Status.REVERSED),
            payment__direction=models.Payment.Direction.IN,
        ).aggregate(total=Sum("amount"))["total"] or 0

    def get_remaining_amount(self, obj):
        return obj.final_amount - self.get_received_amount(obj)


class PaymentAllocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = models.PaymentAllocation
        fields = ["id", "payment", "commission", "commission_share", "amount"]
        read_only_fields = ["payment"]


class PaymentSerializer(serializers.ModelSerializer):
    allocations = PaymentAllocationSerializer(many=True, required=False)

    class Meta:
        model = models.Payment
        fields = ["id", "direction", "contact", "user", "amount", "paid_at", "method", "reference_number", "status", "recorded_by", "reversal_of", "allocations", "created_at"]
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
    updated_by_name = serializers.SerializerMethodField()

    class Meta:
        model = models.WorkflowSettings
        fields = ["id", "assignment_waiting_hours", "default_assignment_due_days", "withdrawal_decision_note_required", "extension_decision_note_required", "updated_by", "updated_by_name", "updated_at"]
        read_only_fields = ["id", "updated_by", "updated_at"]

    def get_updated_by_name(self, obj):
        return obj.updated_by.get_full_name() or obj.updated_by.username if obj.updated_by else ""
