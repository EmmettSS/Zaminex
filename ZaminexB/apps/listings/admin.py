from django.contrib import admin
from .models import Listing


@admin.register(Listing)
class ListingAdmin(admin.ModelAdmin):
    list_display = ("title", "property", "status", "publish_channel", "priority", "is_featured", "rejection_reason")
    list_filter = ("status", "publish_channel", "priority", "is_featured")
    search_fields = ("title", "property__title", "rejection_reason")
