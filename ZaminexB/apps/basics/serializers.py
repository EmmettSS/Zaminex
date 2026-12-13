from __future__ import annotations

from rest_framework import serializers

from .models import (
    Attribute,
    AttributeCategory,
    AttributeOption,
    DealType,
    DealTypeAttribute,
    DealTypeSearchAttribute,
    City,
    District,
    Province,
    PropertyType,
    PropertyTypeAttribute,
    PropertyTypeSearchAttribute,
    PropertyUsage,
)


class SystemKeyFromLabelMixin:
    system_key_scope: str | None = None

    def to_internal_value(self, data):
        if self.instance is None and not (data or {}).get("name"):
            label = (data or {}).get("displayName") or ""
            scope = {}
            scope_field = self.system_key_scope
            if scope_field:
                raw = (data or {}).get(scope_field)
                if raw not in (None, ""):
                    model_field = self.fields.get(scope_field)
                    queryset = getattr(model_field, "queryset", None)
                    if queryset is not None:
                        parent = queryset.filter(pk=raw).first()
                        if parent is not None:
                            scope[scope_field] = parent

            data = dict(data)
            data["name"] = _unique_system_key(self.Meta.model, label, scope)

        return super().to_internal_value(data)


class AttributeOptionSerializer(serializers.ModelSerializer):
    displayName = serializers.CharField(source="display_name")
    sortOrder = serializers.DecimalField(
        source="sort_order", max_digits=10, decimal_places=2, required=False
    )
    isActive = serializers.BooleanField(source="is_active", required=False)
    value = serializers.CharField(required=False)

    class Meta:
        model = AttributeOption
        fields = ["id", "value", "displayName", "sortOrder", "isActive"]

    def validate(self, attrs):
        from django.utils.text import slugify

        attribute = self.context.get("attribute") or getattr(
            self.instance, "attribute", None
        )
        label = (attrs.get("display_name") or "").strip()

        if attribute is not None and label:
            clash = AttributeOption.objects.filter(
                attribute=attribute, display_name=label
            )
            if self.instance is not None:
                clash = clash.exclude(pk=self.instance.pk)
            if clash.exists():
                raise serializers.ValidationError(
                    {"displayName": f"«{label}» قبلاً برای این ویژگی ثبت شده است."}
                )

        if attrs.get("value") or self.instance is not None:
            return attrs

        base = slugify(label, allow_unicode=True) or "option"
        candidate, suffix = base, 1
        if attribute is not None:
            while AttributeOption.all_objects.filter(
                attribute=attribute, value=candidate
            ).exists():
                suffix += 1
                candidate = f"{base}-{suffix}"
        attrs["value"] = candidate
        return attrs


class AttributeCategorySerializer(SystemKeyFromLabelMixin, serializers.ModelSerializer):
    displayName = serializers.CharField(source="display_name")
    sortOrder = serializers.DecimalField(
        source="sort_order", max_digits=10, decimal_places=2, required=False
    )
    isActive = serializers.BooleanField(source="is_active", required=False)
    attributeCount = serializers.SerializerMethodField()
    isSystem = serializers.BooleanField(source="is_system_category", read_only=True)
    name = serializers.CharField(required=False)

    class Meta:
        model = AttributeCategory
        fields = [
            "id", "name", "displayName", "sortOrder", "isActive",
            "attributeCount", "isSystem",
        ]

    def get_attributeCount(self, obj) -> int:
        return obj.attribute_count()

    def validate_name(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("کلید سیستمی نمی‌تواند خالی باشد.")

        if self.instance and self.instance.name != value:
            raise serializers.ValidationError(
                "کلید سیستمی پس از ایجاد قابل تغییر نیست؛ نام نمایشی را ویرایش کنید."
            )

        clash = AttributeCategory.objects.filter(name=value)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("این کلید سیستمی قبلاً ثبت شده است.")
        return value

    def validate(self, attrs):
        if "display_name" in attrs:
            label = (attrs.get("display_name") or "").strip()
            if not label:
                raise serializers.ValidationError(
                    {"displayName": "نام دسته‌بندی نمی‌تواند خالی باشد."}
                )

            clash = AttributeCategory.objects.filter(display_name=label)
            if self.instance is not None:
                clash = clash.exclude(pk=self.instance.pk)
            if clash.exists():
                raise serializers.ValidationError(
                    {"displayName": f"دسته‌بندی «{label}» قبلاً ثبت شده است."}
                )

            attrs["display_name"] = label

        return _fill_name_from_display(self, attrs, AttributeCategory)


class AttributeSerializer(serializers.ModelSerializer):
    displayName = serializers.CharField(source="display_name")
    dataType = serializers.ChoiceField(source="data_type", choices=Attribute.DataType.choices)
    inputType = serializers.ChoiceField(
        source="input_type", choices=Attribute.InputType.choices, required=False
    )
    filterType = serializers.ChoiceField(
        source="filter_type", choices=Attribute.FilterType.choices, required=False
    )
    isFacility = serializers.BooleanField(source="is_facility", required=False)
    isCore = serializers.BooleanField(source="is_core", read_only=True)
    coreField = serializers.CharField(source="core_field", read_only=True)
    sortOrder = serializers.DecimalField(
        source="sort_order", max_digits=10, decimal_places=2, required=False
    )
    isActive = serializers.BooleanField(source="is_active", required=False)
    options = AttributeOptionSerializer(many=True, read_only=True)
    usageCount = serializers.SerializerMethodField()
    name = serializers.CharField(required=False)
    category = serializers.CharField(allow_blank=True, required=False)

    class Meta:
        model = Attribute
        fields = [
            "id", "name", "displayName", "dataType", "inputType", "filterType",
            "entity", "unit", "category", "isFacility", "isCore", "coreField",
            "sortOrder", "isActive", "options", "usageCount",
        ]

    def to_internal_value(self, data):
        normalized = data.copy()
        if normalized.get("entity") == "listing":
            normalized["entity"] = "property_file"
        return super().to_internal_value(normalized)

    def get_usageCount(self, obj) -> int:
        return obj.property_types.count() + obj.deal_types.count()

    def validate_name(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("کلید سیستمی نمی‌تواند خالی باشد.")

        if self.instance and self.instance.name != value:
            raise serializers.ValidationError(
                "کلید سیستمی پس از ایجاد قابل تغییر نیست؛ نام نمایشی را ویرایش کنید."
            )

        clash = Attribute.objects.filter(name=value)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("این کلید سیستمی قبلاً ثبت شده است.")
        return value

    def validate_category(self, value):
        key = (value or "").strip()
        if not key:
            raise serializers.ValidationError("انتخاب دسته‌بندی الزامی است.")

        category = AttributeCategory.objects.filter(name=key).first()
        if category is None:
            raise serializers.ValidationError(
                "دسته‌بندی انتخاب‌شده وجود ندارد یا حذف شده است."
            )
        return category.name

    def validate(self, attrs):
        if self.instance and self.instance.entity == "deal_term" or attrs.get("entity") == "deal_term":
            raise serializers.ValidationError("فیلد شرایط معامله را از مدیریت انواع معامله ویرایش کنید.")
        label = (attrs.get("display_name") or "").strip()
        if label:
            clash = Attribute.objects.filter(display_name=label)
            if self.instance:
                clash = clash.exclude(pk=self.instance.pk)
            if clash.exists():
                raise serializers.ValidationError(
                    {"displayName": f"ویژگی «{label}» قبلاً ثبت شده است."}
                )

        if attrs.get("is_facility"):
            attrs["data_type"] = Attribute.DataType.BOOLEAN

        if self.instance is None and "filter_type" not in attrs:
            data_type = attrs.get("data_type") or Attribute.DataType.TEXT
            attrs["filter_type"] = {
                Attribute.DataType.INTEGER: Attribute.FilterType.RANGE,
                Attribute.DataType.DECIMAL: Attribute.FilterType.RANGE,
                Attribute.DataType.DATE: Attribute.FilterType.RANGE,
                Attribute.DataType.BOOLEAN: Attribute.FilterType.EXISTS,
                Attribute.DataType.SELECT: Attribute.FilterType.EXACT,
                Attribute.DataType.MULTISELECT: Attribute.FilterType.EXACT,
                Attribute.DataType.TEXT: Attribute.FilterType.EXACT,
            }.get(data_type, Attribute.FilterType.EXACT)

        if self.instance is None and not attrs.get("name"):
            from django.utils.text import slugify

            base = slugify(label, allow_unicode=True) or "attribute"
            candidate, suffix = base, 1
            while Attribute.all_objects.filter(name=candidate).exists():
                suffix += 1
                candidate = f"{base}-{suffix}"
            attrs["name"] = candidate

        if self.instance and "data_type" in attrs:
            if attrs["data_type"] != self.instance.data_type:
                if self._has_stored_values(self.instance):
                    raise serializers.ValidationError(
                        {
                            "dataType": "برای این ویژگی مقدار ثبت شده است؛ "
                            "نوع داده قابل تغییر نیست."
                        }
                    )

        if self.instance and self.instance.is_core:
            protected = {"data_type", "entity"}
            changed = protected.intersection(attrs.keys())
            if any(getattr(self.instance, field) != attrs[field] for field in changed):
                raise serializers.ValidationError(
                    "ویژگی‌های ثابت به ستون‌های پایگاه داده متصل هستند و "
                    "نوع داده یا موجودیت آن‌ها قابل تغییر نیست."
                )
        return attrs

    @staticmethod
    def _has_stored_values(attribute) -> bool:
        from apps.listings.models import PropertyFileAttributeValue
        from apps.properties.models import PropertyAttributeValue

        return (
            PropertyAttributeValue.objects.filter(attribute=attribute).exists()
            or PropertyFileAttributeValue.objects.filter(attribute=attribute).exists()
        )


class AttributeMiniSerializer(serializers.ModelSerializer):
    displayName = serializers.CharField(source="display_name")
    dataType = serializers.CharField(source="data_type")
    inputType = serializers.CharField(source="input_type")
    filterType = serializers.CharField(source="filter_type")
    isFacility = serializers.BooleanField(source="is_facility")
    isCore = serializers.BooleanField(source="is_core")
    coreField = serializers.CharField(source="core_field")
    options = serializers.SerializerMethodField()

    class Meta:
        model = Attribute
        fields = [
            "id", "name", "displayName", "dataType", "inputType", "filterType",
            "unit", "isFacility", "isCore", "coreField", "options",
        ]

    def get_options(self, obj):
        if obj.data_type not in {Attribute.DataType.SELECT, Attribute.DataType.MULTISELECT}:
            return []
        return [
            {"value": option.value, "displayName": option.display_name}
            for option in obj.options.filter(is_active=True)
        ]


class PropertyUsageSerializer(serializers.ModelSerializer):
    displayName = serializers.CharField(source="display_name")
    sortOrder = serializers.DecimalField(
        source="sort_order", max_digits=10, decimal_places=2, required=False
    )
    isActive = serializers.BooleanField(source="is_active", required=False)
    propertyTypeCount = serializers.SerializerMethodField()

    class Meta:
        model = PropertyUsage
        fields = ["id", "name", "displayName", "sortOrder", "isActive", "propertyTypeCount"]

    def get_propertyTypeCount(self, obj) -> int:
        return obj.property_types.count()


class PropertyTypeSerializer(serializers.ModelSerializer):
    displayName = serializers.CharField(source="display_name")
    propertyUsage = serializers.PrimaryKeyRelatedField(
        source="property_usage", queryset=PropertyUsage.objects.all()
    )
    propertyUsageName = serializers.CharField(
        source="property_usage.display_name", read_only=True
    )
    sortOrder = serializers.DecimalField(
        source="sort_order", max_digits=10, decimal_places=2, required=False
    )
    isActive = serializers.BooleanField(source="is_active", required=False)
    attributeCount = serializers.SerializerMethodField()
    propertyCount = serializers.SerializerMethodField()

    class Meta:
        model = PropertyType
        fields = [
            "id", "name", "displayName", "propertyUsage", "propertyUsageName",
            "slug", "sortOrder", "isActive", "attributeCount", "propertyCount",
        ]

    def get_attributeCount(self, obj) -> int:
        if hasattr(obj, "_catalog_attribute_count"):
            return obj._catalog_attribute_count
        return obj.attribute_links.filter(is_active=True).count()

    def get_propertyCount(self, obj) -> int:
        if hasattr(obj, "_catalog_property_count"):
            return obj._catalog_property_count
        return obj.properties.count()


class DealTypeSerializer(serializers.ModelSerializer):
    displayName = serializers.CharField(source="display_name")
    sortOrder = serializers.DecimalField(
        source="sort_order", max_digits=10, decimal_places=2, required=False
    )
    isActive = serializers.BooleanField(source="is_active", required=False)
    attributeCount = serializers.SerializerMethodField()
    propertyFileCount = serializers.SerializerMethodField()
    listingCount = serializers.SerializerMethodField()
    financialFields = serializers.SerializerMethodField()

    class Meta:
        model = DealType
        fields = [
            "id", "name", "displayName", "sortOrder", "isActive",
            "attributeCount", "propertyFileCount", "listingCount", "financialFields",
        ]

    def get_attributeCount(self, obj) -> int:
        return obj.attribute_links.filter(is_active=True).count()

    def get_propertyFileCount(self, obj) -> int:
        return obj.property_files.count()

    def get_listingCount(self, obj) -> int:
        return self.get_propertyFileCount(obj)

    def get_financialFields(self, obj):
        # Keep searchable meanings from every released supply version of this type.
        result = {}
        for version in obj.versions.filter(status='PUBLISHED').order_by('-version_number'):
            fields = {field['key']: field for field in version.terms_schema.get('fields', []) if field.get('usage', 'both') in ('listing', 'both')}
            for target, key in version.behavior_snapshot.get('financial_mapping', {}).items():
                field = fields.get(key)
                if target in ('sale_price', 'deposit', 'monthly_rent') and field:
                    result.setdefault((target, key), {'target': target, 'key': key, 'label': field['label'], 'unit': field.get('unit', '')})
        return list(result.values())


class PropertyTypeAttributeSerializer(serializers.ModelSerializer):
    propertyType = serializers.PrimaryKeyRelatedField(
        source="property_type", queryset=PropertyType.objects.all()
    )
    attributeDetail = AttributeMiniSerializer(source="attribute", read_only=True)
    isRequired = serializers.BooleanField(source="is_required", required=False)
    sortOrder = serializers.DecimalField(
        source="sort_order", max_digits=10, decimal_places=2, required=False
    )
    isActive = serializers.BooleanField(source="is_active", required=False)

    class Meta:
        model = PropertyTypeAttribute
        fields = [
            "id", "propertyType", "attribute", "attributeDetail",
            "isRequired", "sortOrder", "isActive",
        ]

    def validate_attribute(self, value):
        if value.entity != Attribute.Entity.PROPERTY:
            raise serializers.ValidationError(
                "فقط ویژگی‌های مربوط به ملک را می‌توان به نوع ملک متصل کرد."
            )
        return value


class DealTypeAttributeSerializer(serializers.ModelSerializer):
    dealType = serializers.PrimaryKeyRelatedField(
        source="deal_type", queryset=DealType.objects.all()
    )
    attributeDetail = AttributeMiniSerializer(source="attribute", read_only=True)
    isRequired = serializers.BooleanField(source="is_required", required=False)
    sortOrder = serializers.DecimalField(
        source="sort_order", max_digits=10, decimal_places=2, required=False
    )
    isActive = serializers.BooleanField(source="is_active", required=False)

    class Meta:
        model = DealTypeAttribute
        fields = [
            "id", "dealType", "attribute", "attributeDetail",
            "isRequired", "sortOrder", "isActive",
        ]

    def validate_attribute(self, value):
        if value.entity != Attribute.Entity.PROPERTY_FILE:
            raise serializers.ValidationError(
                "فقط ویژگی‌های مربوط به فایل را می‌توان به نوع معامله متصل کرد."
            )
        return value


class FormFieldSerializer(serializers.Serializer):
    id = serializers.IntegerField(source="attribute.id")
    name = serializers.CharField(source="attribute.name")
    displayName = serializers.CharField(source="attribute.display_name")
    dataType = serializers.CharField(source="attribute.data_type")
    inputType = serializers.CharField(source="attribute.input_type")
    unit = serializers.CharField(source="attribute.unit")
    isFacility = serializers.BooleanField(source="attribute.is_facility")
    isCore = serializers.BooleanField(source="attribute.is_core")
    coreField = serializers.CharField(source="attribute.core_field")
    isRequired = serializers.BooleanField(source="is_required")
    sortOrder = serializers.DecimalField(
        source="sort_order", max_digits=10, decimal_places=2
    )
    options = serializers.SerializerMethodField()

    def get_options(self, obj):
        attribute = obj.attribute
        if attribute.data_type not in {
            Attribute.DataType.SELECT,
            Attribute.DataType.MULTISELECT,
        }:
            return []
        return [
            {"value": option.value, "displayName": option.display_name}
            for option in attribute.options.filter(is_active=True)
        ]


class SearchFilterSerializer(serializers.Serializer):
    category = serializers.CharField(source="attribute.category")
    isFacility = serializers.BooleanField(source="attribute.is_facility")
    inputType = serializers.CharField(source="attribute.input_type")
    id = serializers.IntegerField(source="attribute.id")
    name = serializers.CharField(source="attribute.name")
    displayName = serializers.CharField(source="attribute.display_name")
    dataType = serializers.CharField(source="attribute.data_type")
    filterType = serializers.CharField(source="attribute.filter_type")
    unit = serializers.CharField(source="attribute.unit")
    isCore = serializers.BooleanField(source="attribute.is_core")
    coreField = serializers.CharField(source="attribute.core_field")
    sortOrder = serializers.DecimalField(
        source="sort_order", max_digits=10, decimal_places=2
    )
    options = serializers.SerializerMethodField()

    def get_options(self, obj):
        attribute = obj.attribute
        if attribute.data_type not in {
            Attribute.DataType.SELECT,
            Attribute.DataType.MULTISELECT,
        }:
            return []
        return [
            {"value": option.value, "displayName": option.display_name}
            for option in attribute.options.filter(is_active=True)
        ]


class ProvinceSerializer(SystemKeyFromLabelMixin, serializers.ModelSerializer):
    displayName = serializers.CharField(source="display_name")
    sortOrder = serializers.DecimalField(
        source="sort_order", max_digits=10, decimal_places=2, required=False
    )
    isActive = serializers.BooleanField(source="is_active", required=False)
    cityCount = serializers.SerializerMethodField()
    name = serializers.CharField(required=False)

    class Meta:
        model = Province
        fields = ["id", "name", "displayName", "sortOrder", "isActive", "cityCount"]

    def get_cityCount(self, obj) -> int:
        return obj.cities.count()

    def validate(self, attrs):
        return _fill_name_from_display(self, attrs, Province)


class CitySerializer(SystemKeyFromLabelMixin, serializers.ModelSerializer):
    system_key_scope = "province"

    displayName = serializers.CharField(source="display_name")
    province = serializers.PrimaryKeyRelatedField(
        queryset=Province.objects.all(),
        error_messages={
            "required": "انتخاب استان الزامی است.",
            "null": "انتخاب استان الزامی است.",
            "does_not_exist": "استان انتخاب‌شده وجود ندارد یا حذف شده است.",
            "incorrect_type": "استان انتخاب‌شده معتبر نیست.",
        },
    )
    provinceName = serializers.CharField(
        source="province.display_name", read_only=True
    )
    sortOrder = serializers.DecimalField(
        source="sort_order", max_digits=10, decimal_places=2, required=False
    )
    isActive = serializers.BooleanField(source="is_active", required=False)
    districtCount = serializers.SerializerMethodField()
    name = serializers.CharField(required=False)

    class Meta:
        model = City
        fields = [
            "id", "name", "displayName", "province", "provinceName",
            "sortOrder", "isActive", "districtCount",
        ]

    def get_districtCount(self, obj) -> int:
        return obj.districts.count()

    def validate(self, attrs):
        attrs = _fill_name_from_display(self, attrs, City, scope_field="province")
        return attrs


class DistrictSerializer(SystemKeyFromLabelMixin, serializers.ModelSerializer):
    rangeIds = serializers.ListField(
        child=serializers.IntegerField(min_value=1, max_value=9223372036854775807),
        required=False, write_only=True, max_length=200,
    )
    system_key_scope = "city"
    needsLocationReview = serializers.BooleanField(source="needs_location_review", read_only=True)

    displayName = serializers.CharField(source="display_name")
    city = serializers.PrimaryKeyRelatedField(
        queryset=City.objects.all(),
        error_messages={
            "required": "انتخاب شهر الزامی است.",
            "null": "انتخاب شهر الزامی است.",
            "does_not_exist": "شهر انتخاب‌شده وجود ندارد یا حذف شده است.",
            "incorrect_type": "شهر انتخاب‌شده معتبر نیست.",
        },
    )
    cityName = serializers.CharField(source="city.display_name", read_only=True)
    provinceId = serializers.IntegerField(
        source="city.province_id", read_only=True
    )
    provinceName = serializers.CharField(
        source="city.province.display_name", read_only=True
    )
    fullPath = serializers.CharField(source="full_path", read_only=True)
    sortOrder = serializers.DecimalField(
        source="sort_order", max_digits=10, decimal_places=2, required=False
    )
    isActive = serializers.BooleanField(source="is_active", required=False)
    propertyCount = serializers.SerializerMethodField()
    name = serializers.CharField(required=False)

    class Meta:
        model = District
        fields = [
            "id", "name", "displayName", "city", "cityName",
            "provinceId", "provinceName", "fullPath",
            "sortOrder", "isActive", "propertyCount", "needsLocationReview", "rangeIds",
        ]

    def get_propertyCount(self, obj) -> int:
        if hasattr(obj, "_catalog_property_count"):
            return obj._catalog_property_count
        return obj.properties.count()

    def validate(self, attrs):
        if self.instance is not None and "rangeIds" in attrs:
            raise serializers.ValidationError({"rangeIds": "انتخاب رنج فقط هنگام افزودن محله جدید مجاز است."})
        return _fill_name_from_display(self, attrs, District, scope_field="city")

    def create(self, validated_data):
        from django.db import transaction
        from .district_ranges import lock_selected_district_ranges
        from .identifiers import lock_identifier_graph

        ids = validated_data.pop("rangeIds", [])
        with transaction.atomic():
            lock_identifier_graph()
            request = self.context.get("request")
            selected = lock_selected_district_ranges(getattr(request, "user", None), ids) if ids else []
            district = super().create(validated_data)
            for sales_range in selected:
                sales_range.districts.add(district)
            return district


def _fill_name_from_display(serializer, attrs, model, scope_field=None):
    from django.utils.text import slugify

    label = (attrs.get("display_name") or "").strip()

    scope = {}
    if scope_field:
        value = attrs.get(scope_field)
        if value is None and serializer.instance is not None:
            value = getattr(serializer.instance, scope_field, None)
        if value is not None:
            scope[scope_field] = value

    if label:
        clash = model.objects.filter(display_name=label, **scope)
        if serializer.instance is not None:
            clash = clash.exclude(pk=serializer.instance.pk)
        if clash.exists():
            raise serializers.ValidationError(
                {"displayName": f"«{label}» در این محدوده قبلاً ثبت شده است."}
            )

    if attrs.get("name"):
        return attrs

    if serializer.instance is not None:
        return attrs

    attrs["name"] = _unique_system_key(model, label, scope)
    return attrs


def _unique_system_key(model, label: str, scope: dict | None = None) -> str:
    from django.utils.text import slugify

    scope = scope or {}
    max_length = model._meta.get_field("name").max_length or 100

    base = slugify((label or "").strip(), allow_unicode=True) or model.__name__.lower()
    base = base[:max_length].rstrip("-") or model.__name__.lower()

    candidate, suffix = base, 1
    while model.all_objects.filter(name=candidate, **scope).exists():
        suffix += 1
        tail = f"-{suffix}"
        candidate = f"{base[:max_length - len(tail)].rstrip('-')}{tail}"
    return candidate



class TermFieldOptionSerializer(serializers.Serializer):
    def to_representation(self, instance):
        if isinstance(instance, AttributeOption):
            return {"value": instance.value, "label": instance.display_name}
        return super().to_representation(instance)

    value = serializers.CharField(required=False, allow_blank=True, max_length=100)
    label = serializers.CharField(max_length=255)


class TermFieldSerializer(serializers.ModelSerializer):
    key = serializers.CharField(source='name', required=False, max_length=64)
    identifier_editable = serializers.SerializerMethodField()
    label = serializers.CharField(source='display_name', max_length=255)
    type = serializers.ChoiceField(source='data_type', choices=Attribute.DataType.choices)
    options = TermFieldOptionSerializer(many=True, required=False, write_only=True)
    semantic = serializers.SerializerMethodField()

    class Meta:
        model = Attribute
        fields = ['id', 'key', 'label', 'type', 'unit', 'help_text', 'usage', 'is_active', 'options', 'semantic', 'identifier_editable']
        read_only_fields = ['id', 'semantic', 'identifier_editable']

    def get_identifier_editable(self, obj):
        if obj._state.adding:
            return True
        from .identifiers import field_identifier_used
        return not field_identifier_used(obj)

    def validate_key(self, value):
        from .identifiers import english_identifier, field_identifier_used
        from django.core.exceptions import ValidationError
        try:
            key = english_identifier(value).lower()
        except ValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        if self.instance and key != self.instance.name and field_identifier_used(self.instance):
            raise serializers.ValidationError('نام انگلیسی فیلد استفاده‌شده ثابت است؛ فیلد تازه بسازید.')
        if Attribute.all_objects.filter(name=key, entity='deal_term').exclude(pk=self.instance.pk if self.instance else None).exists():
            raise serializers.ValidationError('این نام انگلیسی قبلاً ثبت شده است.')
        return key

    def get_semantic(self, obj):
        from .terms import SEMANTIC_KEYS
        return SEMANTIC_KEYS.get(obj.name, '')

    def to_representation(self, instance):
        result = super().to_representation(instance)
        result['options'] = [dict(value=option.value, label=option.display_name) for option in instance.options.all() if option.is_active and not option.deleted_at]
        return result

    def validate(self, attrs):
        from .terms import SEMANTIC_KEYS
        if 'semantic' in self.initial_data:
            raise serializers.ValidationError({'key': 'شناسه و معنای سیستمی به‌صورت خودکار تعیین می‌شود.'})
        label = attrs.get('display_name', getattr(self.instance, 'display_name', '')).strip()
        if not label:
            raise serializers.ValidationError({'label': 'عنوان فارسی را وارد کنید.'})
        attrs['display_name'] = label
        data_type = attrs.get('data_type', getattr(self.instance, 'data_type', None))
        if self.instance and self.instance.name in SEMANTIC_KEYS:
            for key in ('data_type', 'unit'):
                if key in attrs and attrs[key] != getattr(self.instance, key):
                    raise serializers.ValidationError({key: 'نوع داده و واحد این فیلد معنای مالی ثابت دارد؛ فیلد جدید بسازید.'})
        if data_type in ('select', 'multiselect'):
            options = attrs.get('options')
            if options is None and self.instance:
                options = [dict(value=option.value, label=option.display_name) for option in self.instance.options.all() if option.is_active and not option.deleted_at]
            if not options:
                raise serializers.ValidationError({'options': 'حداقل یک گزینه وارد کنید.'})
        if 'options' in attrs:
            from uuid import uuid4
            values = set()
            for option in attrs['options']:
                if not option.get('value'):
                    option['value'] = 'option_' + uuid4().hex
                if option['value'] in values:
                    raise serializers.ValidationError({'options': 'گزینه تکراری مجاز نیست.'})
                values.add(option['value'])
        return attrs

    def _save_options(self, instance, options):
        if options is None:
            return
        values = set()
        for order, option in enumerate(options):
            values.add(option['value'])
            AttributeOption.all_objects.update_or_create(attribute=instance, value=option['value'], defaults=dict(display_name=option['label'], sort_order=order, deleted_at=None, is_active=True))
        instance.options.exclude(value__in=values).update(is_active=False)

    def create(self, validated_data):
        from django.db import transaction, IntegrityError
        from django.core.exceptions import ValidationError as ModelValidationError
        try:
            with transaction.atomic():
                options = validated_data.pop('options', None)
                instance = Attribute.objects.create(entity='deal_term', filter_type='none', **validated_data)
                self._save_options(instance, options)
                return instance
        except ModelValidationError as exc:
            raise serializers.ValidationError({'key': exc.messages})
        except IntegrityError:
            raise serializers.ValidationError({'key': 'این نام انگلیسی هم‌زمان ثبت شده است؛ نام دیگری انتخاب کنید.'})

    def update(self, instance, validated_data):
        from django.db import transaction, IntegrityError
        from django.core.exceptions import ValidationError as ModelValidationError
        try:
            with transaction.atomic():
                options = validated_data.pop('options', None)
                instance = super().update(instance, validated_data)
                self._save_options(instance, options)
                return instance
        except ModelValidationError as exc:
            raise serializers.ValidationError({'key': exc.messages})
        except IntegrityError:
            raise serializers.ValidationError({'key': 'این نام انگلیسی هم‌زمان ثبت شده است؛ نام دیگری انتخاب کنید.'})
