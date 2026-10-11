from django import forms
from django.contrib import admin
from django.core.exceptions import ValidationError

from .crypto import SecretDecryptionError, decrypt_secret
from .models import CompanySettings, District


@admin.register(District)
class DistrictAdmin(admin.ModelAdmin):
    list_display = ['name', 'is_active', 'created_at', 'updated_at']
    list_filter = ['is_active']
    search_fields = ['name']
    ordering = ['name']
    list_editable = ['is_active']


class CompanySettingsAdminForm(forms.ModelForm):
    clear_ai_api_key = forms.BooleanField(
        required=False,
        label="حذف کلید ذخیره‌شده",
        help_text="برای حذف کلید ثبت‌شده این گزینه را فعال کنید.",
    )

    class Meta:
        model = CompanySettings
        fields = "__all__"
        widgets = {
            "ai_api_key": forms.PasswordInput(
                attrs={"autocomplete": "new-password"}, render_value=False
            ),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["ai_api_key"].required = False
        self.fields["ai_api_key"].help_text = (
            "کلید هرگز نمایش داده نمی‌شود. برای حفظ کلید فعلی خالی بگذارید؛ "
            "برای جایگزینی، کلید جدید را وارد کنید."
        )

    def clean(self):
        cleaned_data = super().clean()
        key = cleaned_data.get("ai_api_key") or ""
        clear_key = cleaned_data.get("clear_ai_api_key", False)

        if clear_key and key:
            self.add_error(
                "ai_api_key",
                "برای حذف کلید، فیلد کلید را خالی بگذارید.",
            )
        elif clear_key:
            cleaned_data["ai_api_key"] = ""
        elif not key and self.instance.pk and self.instance.ai_api_key:
            try:
                decrypt_secret(self.instance.ai_api_key)
            except SecretDecryptionError as exc:
                self.add_error(
                    "ai_api_key",
                    ValidationError(str(exc)),
                )
            else:
                cleaned_data["ai_api_key"] = self.instance.ai_api_key

        return cleaned_data


@admin.register(CompanySettings)
class CompanySettingsAdmin(admin.ModelAdmin):
    form = CompanySettingsAdminForm
    list_display = [
        'company_name',
        'email',
        'phone',
        'ai_enabled',
        'ai_key_configured',
        'updated_at',
    ]
    fieldsets = (
        (
            "اطلاعات شرکت",
            {"fields": ("company_name", "license_number", "email", "phone", "address")},
        ),
        (
            "هوش مصنوعی (API)",
            {
                "fields": (
                    "ai_enabled",
                    "ai_api_base_url",
                    "ai_api_key",
                    "clear_ai_api_key",
                    "ai_model",
                ),
                "description": (
                    "تنظیمات سرویس برای «توصیف هوش مصنوعی» مشاور و ملک. "
                    "نشانی پایه باید HTTPS عمومی و سازگار با OpenAI Chat Completions باشد. "
                    "فیلد کلید خالی، کلید قبلی را حفظ می‌کند."
                ),
            },
        ),
    )

    def get_queryset(self, request):
        CompanySettings.get_solo()
        return super().get_queryset(request).filter(pk=1)

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.display(boolean=True, description="کلید API ثبت شده")
    def ai_key_configured(self, obj):
        return bool(obj.ai_api_key)
