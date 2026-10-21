from django.contrib import admin
from .models import Listing, ListingPriceHistory


@admin.register(Listing)
class ListingAdmin(admin.ModelAdmin):
    list_display = ("title", "property", "status", "publish_channel", "priority", "is_featured", "rejection_reason")
    list_filter = ("status", "publish_channel", "priority", "is_featured")
    search_fields = ("title", "property__title", "rejection_reason")


class ListingPriceHistoryInline(admin.TabularInline):
    model = ListingPriceHistory
    extra = 0
    fields = ("sale_price", "deposit", "monthly_rent", "price_details", "changed_by", "created_at")
    readonly_fields = fields
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False


ListingAdmin.inlines = [ListingPriceHistoryInline]
ListingAdmin.list_display = ListingAdmin.list_display + ("deal_type", "assigned_to")
ListingAdmin.list_filter = ListingAdmin.list_filter + ("deal_type",)
ListingAdmin.autocomplete_fields = ("property", "deal_type", "deal_type_version", "created_by", "assigned_to")


@admin.register(ListingPriceHistory)
class ListingPriceHistoryAdmin(admin.ModelAdmin):
    list_display = ("listing", "sale_price", "deposit", "monthly_rent", "changed_by", "created_at")
    list_filter = ("created_at",)
    search_fields = ("listing__title",)
    autocomplete_fields = ("listing", "changed_by")
    readonly_fields = ("listing", "sale_price", "deposit", "monthly_rent", "price_details", "changed_by", "created_at")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
