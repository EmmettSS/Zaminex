from django import forms
from django.contrib import admin

from .models import (
    Attribute,
    AttributeCategory,
    City,
    District,
    Province,
    AttributeOption,
    DealType,
    DealTypeVersion,
    DealTypeAttribute,
    DealTypeSearchAttribute,
    PropertyType,
    PropertyTypeAttribute,
    PropertyTypeSearchAttribute,
    PropertyUsage,
)


class SoftDeleteAdmin(admin.ModelAdmin):
    def get_queryset(self, request):
        return self.model.all_objects.all()

    @admin.action(description="بازگردانی موارد انتخاب‌شده")
    def restore_selected(self, request, queryset):
        restored = 0
        for obj in queryset:
            if obj.deleted_at is not None:
                obj.restore()
                restored += 1
        self.message_user(request, f"{restored} مورد بازگردانی شد.")

    actions = ["restore_selected"]


class AttributeOptionInline(admin.TabularInline):
    model = AttributeOption
    extra = 0
    fields = ("value", "display_name", "sort_order", "is_active")


class PropertyTypeAttributeInline(admin.TabularInline):
    model = PropertyTypeAttribute
    extra = 0
    autocomplete_fields = ("attribute",)
    fields = ("attribute", "is_required", "sort_order", "is_active")


class PropertyTypeSearchAttributeInline(admin.TabularInline):
    model = PropertyTypeSearchAttribute
    extra = 0
    autocomplete_fields = ("attribute",)
    fields = ("attribute", "sort_order", "is_active")


class DealTypeVersionInline(admin.TabularInline):
    model = DealTypeVersion
    extra = 0
    fields = ("version_number", "status", "published_at")
    readonly_fields = fields
    show_change_link = True
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class DealTypeAttributeInline(admin.TabularInline):
    model = DealTypeAttribute
    extra = 0
    autocomplete_fields = ("attribute",)
    fields = ("attribute", "is_required", "sort_order", "is_active")


class DealTypeSearchAttributeInline(admin.TabularInline):
    model = DealTypeSearchAttribute
    extra = 0
    autocomplete_fields = ("attribute",)
    fields = ("attribute", "sort_order", "is_active")


@admin.register(PropertyUsage)
class PropertyUsageAdmin(SoftDeleteAdmin):
    list_display = ("display_name", "name", "sort_order", "is_active", "deleted_at")
    list_filter = ("is_active",)
    search_fields = ("name", "display_name")
    ordering = ("sort_order",)


@admin.register(PropertyType)
class PropertyTypeAdmin(SoftDeleteAdmin):
    list_display = (
        "display_name", "name", "property_usage", "sort_order", "is_active", "deleted_at",
    )
    list_filter = ("property_usage", "is_active")
    search_fields = ("name", "display_name")
    ordering = ("property_usage", "sort_order")
    inlines = [PropertyTypeAttributeInline, PropertyTypeSearchAttributeInline]


@admin.register(DealType)
class DealTypeAdmin(SoftDeleteAdmin):
    list_display = ("display_name", "name", "sort_order", "is_active", "deleted_at")
    list_filter = ("is_active",)
    search_fields = ("name", "display_name")
    ordering = ("sort_order",)
    inlines = [DealTypeVersionInline, DealTypeAttributeInline, DealTypeSearchAttributeInline]

    def get_readonly_fields(self, request, obj=None):
        readonly = list(super().get_readonly_fields(request, obj))
        if obj and obj.versions.filter(status=DealTypeVersion.Status.PUBLISHED).exists():
            readonly.extend(["name"])
        return readonly


@admin.register(AttributeCategory)
class AttributeCategoryAdmin(SoftDeleteAdmin):
    list_display = (
        "display_name", "name", "sort_order", "is_active", "deleted_at",
    )
    list_filter = ("is_active",)
    search_fields = ("name", "display_name")
    ordering = ("sort_order",)


@admin.register(Attribute)
class AttributeAdmin(SoftDeleteAdmin):
    list_display = (
        "display_name", "name", "entity", "data_type", "filter_type",
        "is_core", "is_facility", "is_active",
    )
    list_filter = ("entity", "data_type", "is_core", "is_facility", "is_active")
    search_fields = ("name", "display_name")
    ordering = ("entity", "sort_order")
    inlines = [AttributeOptionInline]
    readonly_fields = ("is_core", "core_field")

    def get_readonly_fields(self, request, obj=None):
        fields = list(self.readonly_fields)
        if obj and obj.entity == "deal_term":
            fields += ["name", "entity", "filter_type"]
        return fields

    def get_form(self, request, obj=None, **kwargs):
        form = super().get_form(request, obj, **kwargs)
        if "name" in form.base_fields:
            form.base_fields["name"].required = False
            form.base_fields["name"].help_text = "برای فیلد شرایط معامله، شناسه به‌صورت خودکار ساخته می‌شود."
        return form


@admin.register(Province)
class ProvinceAdmin(SoftDeleteAdmin):
    list_display = ("display_name", "name", "sort_order", "is_active", "deleted_at")
    list_filter = ("is_active",)
    search_fields = ("name", "display_name")
    ordering = ("sort_order",)


@admin.register(City)
class CityAdmin(SoftDeleteAdmin):
    list_display = ("display_name", "province", "name", "sort_order", "is_active")
    list_filter = ("province", "is_active")
    search_fields = ("name", "display_name")
    ordering = ("province", "sort_order")
    autocomplete_fields = ("province",)


@admin.register(District)
class DistrictAdmin(SoftDeleteAdmin):
    list_display = ("display_name", "city", "name", "sort_order", "is_active")
    list_filter = ("city__province", "city", "is_active")
    search_fields = ("name", "display_name")
    ordering = ("city", "sort_order")
    autocomplete_fields = ("city",)


@admin.register(DealTypeVersion)
class DealTypeVersionAdmin(admin.ModelAdmin):
    list_display = ("deal_type", "version_number", "status", "published_at", "created_by")
    list_filter = ("status", "deal_type")
    search_fields = ("deal_type__name", "deal_type__display_name")
    autocomplete_fields = ("deal_type", "created_by")
    readonly_fields = ("version_number", "terms_schema", "created_at", "updated_at", "published_at", "financial_fields")

    def get_form(self, request, obj=None, **kwargs):
        form = super().get_form(request, obj, **kwargs)
        if "terms_schema" in form.base_fields:
            form.base_fields["terms_schema"].help_text = (
                "فهرست فیلدهای این نسخه؛ نسخه پیش‌نویس می‌تواند خالی باشد. "
                "شرایط سفارشی را اینجا تعریف کنید؛ فهرست فیلدهای مالی از همین تعریف محاسبه می‌شود. "
                "برای تغییر نسخه منتشرشده، نسخه تازه با شماره بالاتر بسازید."
            )
        if "rules" in form.base_fields:
            form.base_fields["rules"].help_text = "ساختار اختیاری فرم قرارداد در contract_layout شامل financial_title و sections است. هر بخش key، title، fields و template دارد؛ جای‌خالی متن مانند {{handover_date}} از فیلدهای همان بخش است. خالی‌بودن این تنظیم، فرم پیش‌فرض خانواده را فعال می‌کند."
        return form

    def get_readonly_fields(self, request, obj=None):
        readonly = list(self.readonly_fields)
        if obj is not None and obj.status == DealTypeVersion.Status.PUBLISHED:
            readonly += [field.name for field in self.model._meta.fields if field.name not in readonly]
        return readonly

    def has_delete_permission(self, request, obj=None):
        if obj is None or obj.status == DealTypeVersion.Status.PUBLISHED:
            return False
        return super().has_delete_permission(request, obj)
