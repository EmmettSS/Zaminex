from rest_framework import serializers

from .models import CompanySettings, District


class DistrictSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="display_name", max_length=255)
    needs_location_review = serializers.BooleanField(read_only=True)
    class Meta:
        model = District
        fields = ["id", "name", "is_active", "created_at", "updated_at", "needs_location_review"]


class CompanySettingsSerializer(serializers.ModelSerializer):
    printLogo = serializers.ImageField(source="print_logo", required=False, allow_null=True)
    printDescription = serializers.CharField(source="print_description", max_length=300, required=False, allow_blank=True)

    def validate_printLogo(self, value):
        if value is None:
            return value
        if value.size > 2 * 1024 * 1024:
            raise serializers.ValidationError("حجم لوگو باید حداکثر ۲ مگابایت باشد.")
        if getattr(value, "image", None) is None or value.image.format not in {"PNG", "JPEG", "WEBP"}:
            raise serializers.ValidationError("لوگو باید تصویر PNG، JPEG یا WebP باشد.")
        if value.image.width > 4096 or value.image.height > 4096:
            raise serializers.ValidationError("ابعاد لوگو باید حداکثر ۴۰۹۶ پیکسل باشد.")
        from uuid import uuid4
        extension = {"PNG":"png", "JPEG":"jpg", "WEBP":"webp"}[value.image.format]
        value.name = f"{uuid4().hex}.{extension}"
        return value

    companyName = serializers.CharField(source="company_name")
    licenseNumber = serializers.CharField(
        source="license_number", required=False, allow_blank=True
    )
    officeManagerName = serializers.CharField(source="office_manager_name", max_length=255, required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    guildId = serializers.CharField(source="guild_id", max_length=50, required=False, allow_blank=True)
    realEstateId = serializers.CharField(source="real_estate_id", max_length=50, required=False, allow_blank=True)
    brandTheme = serializers.ChoiceField(
        source="brand_theme",
        choices=CompanySettings.BrandTheme.choices,
        required=False,
    )

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Preserve older offices that populated only the duplicate field.
        data["licenseNumber"] = instance.license_number or instance.real_estate_id or ""
        return data

    def update(self, instance, validated_data):
        if "license_number" in validated_data:
            # Clearing the canonical field must also clear the legacy fallback.
            validated_data["real_estate_id"] = validated_data["license_number"]
        # A concurrent company/branding edit must not restore stale AI policy.
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save(update_fields=[*validated_data, 'updated_at'])
        return instance

    class Meta:
        model = CompanySettings
        fields = ["companyName", "officeManagerName", "city", "licenseNumber", "guildId", "realEstateId", "email", "phone", "address", "brandTheme", "printLogo", "printDescription", "updated_at"]
        read_only_fields = ["updated_at"]
