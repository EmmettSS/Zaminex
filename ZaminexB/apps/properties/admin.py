from django.contrib import admin
from .models import Property, PropertyAppraisalReport, PropertyImage
from apps.crm.models import PropertyParty


class PropertyImageInline(admin.TabularInline):
    model = PropertyImage
    extra = 1


class PropertyPartyInline(admin.TabularInline):
    model = PropertyParty
    extra = 0
    autocomplete_fields = ("contact",)


@admin.register(Property)
class PropertyAdmin(admin.ModelAdmin):
    readonly_fields = ("legacy_data", "internal_code", "review_version", "submitted_review_version", "review_requested_at")
    list_display = (
        "title",
        "internal_code",
        "consultant",
        "owner_first_name",
        "owner_last_name",
        "owner_phone",
        "property_type",
        "deal_type",
        "price",
        "status",
        "rejection_reason",
        "review_status",
        "review_requested_at",
        "created_at",
    )
    list_filter = (
        "property_type",
        "property_files__deal_type",
        "status",
        "review_status",
        "created_at",
    )
    search_fields = (
        "title",
        "internal_code",
        "address",
        "neighborhood",
        "contact_links__contact__full_name",
        "contact_links__contact__phones__phone",
        "rejection_reason",
        "consultant__username",
    )
    ordering = ("-created_at",)

    inlines = [PropertyImageInline, PropertyPartyInline]

    def get_readonly_fields(self, request, obj=None):
        fields = super().get_readonly_fields(request, obj)
        # Reassignment belongs to the CRM workflow so case and property cannot diverge.
        return (*fields, "consultant") if obj is not None else fields

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        if db_field.name == "consultant":
            from django.contrib.auth import get_user_model
            from apps.accounts.permissions import has_permission
            from apps.crm.services import assignable_property_staff_users

            candidates = get_user_model().objects.none()
            if has_permission(request.user, "property.create") and has_permission(request.user, "case.assign"):
                # A new standalone property has no case range to authorize a colleague assignment.
                candidates = assignable_property_staff_users(None, actor=request.user).filter(pk=request.user.pk)
            kwargs["queryset"] = candidates
        return super().formfield_for_foreignkey(db_field, request, **kwargs)


@admin.register(PropertyImage)
class PropertyImageAdmin(admin.ModelAdmin):
    list_display = ["property", "sort_order", "id"]
    list_filter = ["property"]


@admin.register(PropertyAppraisalReport)
class PropertyAppraisalReportAdmin(admin.ModelAdmin):
    list_display = [
        "property",
        "original_filename",
        "file_size",
        "uploaded_by",
        "created_at",
    ]
    search_fields = [
        "property__title",
        "property__internal_code",
        "original_filename",
    ]
    list_filter = ["created_at"]
    ordering = ["-created_at"]
