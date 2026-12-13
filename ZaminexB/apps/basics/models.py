from __future__ import annotations

from django.core.exceptions import ValidationError
from django.db import models, transaction
from django.utils import timezone

from apps.common.base_models import ReferenceDataModel, SoftDeleteModel, SoftDeleteQuerySet

from .categorization import ESSENTIAL as ESSENTIAL_CATEGORY
from .categorization import NON_ESSENTIAL as NON_ESSENTIAL_CATEGORY


class MarketingChannel(SoftDeleteModel):
    """Stable codes preserve references when a choice is retired."""
    kind = models.CharField(max_length=10, choices=[("publish", "انتشار"), ("incoming", "ورودی")])
    code = models.CharField(max_length=30)
    label = models.CharField(max_length=100)

    class Meta:
        ordering = ["id"]
        constraints = [models.UniqueConstraint(fields=["kind", "code"], name="uq_marketing_channel_kind_code")]


class DefinitionRevision(models.Model):
    """Shared database epoch; Redis remains a disposable read cache."""
    name = models.CharField(max_length=40, primary_key=True)
    revision = models.PositiveBigIntegerField(default=1)


class DefinitionQuerySet(SoftDeleteQuerySet):
    def update(self, **kwargs):
        if self.model.__name__ == "DealBehavior" and {"conflict_groups", "commission_config"} & set(kwargs):
            raise ValidationError("ناسازگاری را از مسیر ذخیرهٔ معتبر تغییر دهید.")
        if self.model.__name__ == "DealPartyRole" and "code" in kwargs:
            raise ValidationError("شناسه نقش مرکزی قابل تغییر نیست.")
        if self.model.__name__ in {"DealTypeVersion", "DealBehaviorRevision"}:
            raise ValidationError("ویرایش مستقیم نسخه مجاز نیست؛ از مسیر ذخیره معتبر استفاده کنید.")
        if self.model.__name__ == "Attribute" and kwargs.get("entity") == "deal_term":
            raise ValidationError("تبدیل گروهی ویژگی عمومی به فیلد شرایط معامله مجاز نیست.")
        if self.model.__name__ == "Attribute" and {"name", "entity"} & set(kwargs) and self.filter(entity="deal_term").exists():
            raise ValidationError("شناسه و دامنه فیلد مرکزی پس از ساخت ثابت است.")
        if self.model.__name__ == "Attribute" and {"data_type", "unit"} & set(kwargs):
            from .terms import SEMANTIC_KEYS
            if self.filter(entity="deal_term", name__in=SEMANTIC_KEYS).exists():
                raise ValidationError("تغییر گروهی نوع یا واحد فیلد دارای معنای مالی مجاز نیست.")
        with transaction.atomic(using=self.db):
            count = super().update(**kwargs)
            if count:
                from .definition_cache import bump_revision
                bump_revision(using=self.db)
            return count

    def delete(self):
        if self.model.__name__ in {"DealPartyRole", "DealBehavior"}:
            raise ValidationError("تعریف مرکزی حذف نمی‌شود؛ آن را غیرفعال کنید.")
        if self.model.__name__ in {"DealTypeVersion", "DealBehaviorRevision"}:
            raise ValidationError("برای کنارگذاشتن پیش‌نویس از بایگانی استفاده کنید؛ حذف مستقیم نسخه مجاز نیست.")
        if self.model.__name__ == "Attribute" and self.filter(entity="deal_term").exists():
            raise ValidationError("فیلد مرکزی را غیرفعال کنید؛ حذف آن مجاز نیست.")
        if not hasattr(self.model, "deleted_at"):
            return models.QuerySet.delete(self)
        return super().delete()

    def hard_delete(self):
        if self.model.__name__ in {"DealType", "DealTypeVersion", "DealPartyRole", "DealBehavior", "DealBehaviorRevision"} or self.model.__name__ == "Attribute" and self.filter(entity="deal_term").exists():
            raise ValidationError("حذف دائمی تعریف مرکزی مجاز نیست؛ غیرفعال کنید.")
        return super().hard_delete()

    def bulk_update(self, objs, fields, **kwargs):
        if self.model.__name__ in {"DealTypeVersion", "DealBehaviorRevision"}:
            raise ValidationError("ویرایش گروهی نسخه از این مسیر مجاز نیست.")
        return super().bulk_update(objs, fields, **kwargs)

    def bulk_create(self, objs, **kwargs):
        if self.model.__name__ in {"DealTypeVersion", "DealBehaviorRevision"} or self.model.__name__ == "Attribute" and any(obj.entity == "deal_term" for obj in objs):
            raise ValidationError("ساخت گروهی تعریف یا نسخه از این مسیر مجاز نیست؛ از ذخیره معتبر استفاده کنید.")
        with transaction.atomic(using=self.db):
            result = super().bulk_create(objs, **kwargs)
            from .definition_cache import bump_revision
            bump_revision(using=self.db)
            return result


class DefinitionManager(models.Manager.from_queryset(DefinitionQuerySet)):
    def get_queryset(self):
        queryset = super().get_queryset()
        if hasattr(self.model, "deleted_at"):
            queryset = queryset.filter(deleted_at__isnull=True)
        return queryset


class AllDefinitionsManager(models.Manager.from_queryset(DefinitionQuerySet)):
    pass


class CachedReferenceDataModel(ReferenceDataModel):
    """Keep the definition write and its revision signal in one transaction."""
    objects = DefinitionManager()
    all_objects = AllDefinitionsManager()

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        from django.db import router
        using = kwargs.get("using") or router.db_for_write(type(self), instance=self)
        with transaction.atomic(using=using):
            return super().save(*args, **kwargs)


class PropertyUsage(CachedReferenceDataModel):
    class Meta(ReferenceDataModel.Meta):
        abstract = False
        db_table = "basics_property_usage"
        constraints = [ReferenceDataModel.alive_name_unique("property_usage")]
        verbose_name = "کاربری ملک"
        verbose_name_plural = "کاربری‌های ملک"
        ordering = ["sort_order", "display_name"]


class PropertyType(CachedReferenceDataModel):
    property_usage = models.ForeignKey(
        PropertyUsage,
        on_delete=models.PROTECT,
        related_name="property_types",
        verbose_name="کاربری ملک",
    )
    slug = models.SlugField(
        max_length=255,
        unique=True,
        null=True,
        blank=True,
        allow_unicode=True,
        verbose_name="اسلاگ",
    )
    attributes = models.ManyToManyField(
        "basics.Attribute",
        through="basics.PropertyTypeAttribute",
        related_name="property_types",
        verbose_name="ویژگی‌ها",
    )

    class Meta(ReferenceDataModel.Meta):
        abstract = False
        db_table = "basics_property_type"
        constraints = [ReferenceDataModel.alive_name_unique("property_type")]
        verbose_name = "نوع ملک"
        verbose_name_plural = "انواع ملک"
        ordering = ["sort_order", "display_name"]
        indexes = [models.Index(fields=["property_usage", "sort_order"])]


def generated_role_code():
    from uuid import uuid4
    return 'role_' + uuid4().hex


class DealPartyRole(models.Model):
    objects = DefinitionManager()
    code = models.CharField(max_length=64, unique=True, default=generated_role_code, editable=False)
    display_name = models.CharField(max_length=255)
    is_active = models.BooleanField(default=True)
    sort_order = models.IntegerField(default=0)
    revision = models.PositiveIntegerField(default=1)

    @transaction.atomic
    def save(self, *args, **kwargs):
        from .identifiers import english_identifier, role_identifier_used, lock_identifier_graph
        lock_identifier_graph()
        self.code = english_identifier(self.code)
        if self.pk:
            previous = type(self).objects.select_for_update().get(pk=self.pk)
            if previous.code != self.code and role_identifier_used(previous):
                raise ValidationError('نام انگلیسی نقش استفاده‌شده ثابت است؛ نقش تازه بسازید.')
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError('نقش مرکزی حذف نمی‌شود؛ آن را غیرفعال کنید.')

    class Meta:
        ordering = ['sort_order', 'pk']


class DealBehavior(models.Model):
    objects = DefinitionManager()
    display_name = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    sort_order = models.IntegerField(default=0)
    revision = models.PositiveIntegerField(default=1)

    conflict_groups = models.JSONField(default=list, blank=True)
    commission_config = models.JSONField(null=True, blank=True, default=None)

    @transaction.atomic
    def save(self, *args, **kwargs):
        from .identifiers import lock_identifier_graph
        lock_identifier_graph()
        if not isinstance(self.conflict_groups, list) or any(not isinstance(group, str) or not group.strip() for group in self.conflict_groups):
            raise ValidationError({'conflict_groups': 'دسته‌ها باید فهرستی از نام‌های غیرخالی باشند.'})
        if self.commission_config is not None:
            from .deal_behaviors import validate_commission_config
            snapshots = list(DealTypeVersion.objects.filter(behavior_revision__behavior=self).values_list('behavior_snapshot', flat=True))
            policies = snapshots or list(self.revisions.filter(status='PUBLISHED').values_list('policy', flat=True))
            role_sets = [{r['code'] for r in policy.get('roles', [])} for policy in policies]
            allowed = set.intersection(*role_sets) if role_sets else set()
            validate_commission_config(self.commission_config, allowed, check_policy=True)
            if self.commission_config.get('enabled'):
                from apps.crm.models import CommissionPolicyVersion
                type_ids = set(DealTypeVersion.objects.filter(behavior_revision__behavior=self).values_list('deal_type_id', flat=True))
                selected_type = CommissionPolicyVersion.objects.get(pk=self.commission_config['policy_version']).deal_type_id
                if type_ids - {selected_type}:
                    raise ValidationError({'commission_config': 'سیاست کمیسیون باید متعلق به نوع معاملهٔ متصل به این پایه باشد؛ پایهٔ مشترک چند نوع را جدا کنید.'})
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError('نوع پایه حذف نمی‌شود؛ آن را غیرفعال کنید.')

    class Meta:
        ordering = ['sort_order', 'pk']


class DealBehaviorRevision(models.Model):
    objects = DefinitionManager()
    behavior = models.ForeignKey(DealBehavior, on_delete=models.PROTECT, related_name='revisions')
    version_number = models.PositiveIntegerField(default=0)
    policy = models.JSONField(default=dict)
    status = models.CharField(max_length=20, choices=[('DRAFT', 'پیش‌نویس'), ('PUBLISHED', 'منتشرشده')], default='DRAFT')
    revision = models.PositiveIntegerField(default=1)
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    @transaction.atomic
    def save(self, *args, **kwargs):
        from .deal_behaviors import validate_behavior
        from .identifiers import lock_identifier_graph
        lock_identifier_graph()
        DealBehavior.objects.select_for_update().get(pk=self.behavior_id)
        previous = type(self).objects.filter(pk=self.pk).first() if self.pk else None
        policy_changed = previous is not None and previous.policy != self.policy
        if previous and previous.status == 'PUBLISHED':
            if any(getattr(previous, key) != getattr(self, key) for key in ('behavior_id', 'version_number', 'status')):
                raise ValidationError('پایه، شماره و وضعیت نسخه منتشرشده قابل تغییر نیست.')
            if policy_changed and previous.deal_versions.exists():
                raise ValidationError('این قواعد به فرم معامله وصل شده‌اند؛ نسخه تازه بسازید.')
        if not self.version_number:
            from django.db.models import Max
            self.version_number = (type(self).objects.filter(behavior_id=self.behavior_id).aggregate(n=Max('version_number'))['n'] or 0) + 1
        if self.status == 'PUBLISHED' and (not (previous and previous.status == 'PUBLISHED') or policy_changed):
            self.policy = validate_behavior(self.policy, check_roles=True)
            self.published_at = self.published_at or timezone.now()
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError('نسخه رفتار حذف نمی‌شود.')

    class Meta:
        constraints = [models.UniqueConstraint(fields=['behavior', 'version_number'], name='uq_deal_behavior_revision')]


class DealType(CachedReferenceDataModel):
    objects = DefinitionManager()
    all_objects = AllDefinitionsManager()

    def delete(self, *args, **kwargs):
        if kwargs.get("hard"):
            raise ValidationError("حذف دائمی نوع معامله مجاز نیست؛ آن را غیرفعال کنید.")
        return super().delete(*args, **kwargs)

    attributes = models.ManyToManyField(
        "basics.Attribute",
        through="basics.DealTypeAttribute",
        related_name="deal_types",
        verbose_name="ویژگی‌ها",
    )

    class Meta(ReferenceDataModel.Meta):
        abstract = False
        db_table = "basics_deal_type"
        constraints = [ReferenceDataModel.alive_name_unique("deal_type")]
        verbose_name = "نوع معامله"
        verbose_name_plural = "انواع معامله"
        ordering = ["sort_order", "display_name"]


class AttributeCategory(CachedReferenceDataModel):
    class Meta(ReferenceDataModel.Meta):
        abstract = False
        db_table = "basics_attribute_category"
        constraints = [ReferenceDataModel.alive_name_unique("attribute_category")]
        verbose_name = "دسته‌بندی ویژگی"
        verbose_name_plural = "دسته‌بندی‌های ویژگی"
        ordering = ["sort_order", "display_name"]

    @property
    def is_system_category(self) -> bool:
        return self.name in (ESSENTIAL_CATEGORY, NON_ESSENTIAL_CATEGORY)

    def attribute_count(self) -> int:
        return Attribute.objects.filter(category=self.name).count()


class Attribute(CachedReferenceDataModel):
    objects = DefinitionManager()
    all_objects = AllDefinitionsManager()
    help_text = models.TextField(blank=True, verbose_name="راهنمای فیلد")
    usage = models.CharField(max_length=10, choices=[("both", "عرضه و شرایط نهایی"), ("listing", "عرضه"), ("final", "شرایط نهایی")], default="both", verbose_name="کاربرد")

    @transaction.atomic
    def save(self, *args, **kwargs):
        if self.entity == 'deal_term':
            from .identifiers import lock_identifier_graph
            lock_identifier_graph()
        if self.pk:
            previous = type(self).all_objects.select_for_update().get(pk=self.pk)
            if previous.entity == "deal_term":
                from .terms import SEMANTIC_KEYS
                from .identifiers import field_identifier_used
                if previous.entity != self.entity or previous.name != self.name and field_identifier_used(previous):
                    raise ValidationError({"name": "نام انگلیسی فیلد استفاده‌شده و دامنه آن ثابت است؛ فیلد تازه بسازید."})
                if previous.name in SEMANTIC_KEYS and (previous.data_type != self.data_type or previous.unit != self.unit):
                    raise ValidationError("نوع و واحد فیلد دارای معنای مالی ثابت قابل تغییر نیست.")
        if self.entity == "deal_term":
            if not self.name:
                from uuid import uuid4
                self.name = "field_" + uuid4().hex
            if self.pk:
                previous = type(self).all_objects.select_for_update().get(pk=self.pk)
                from .identifiers import field_identifier_used
                if previous.entity != self.entity or previous.name != self.name and field_identifier_used(previous):
                    raise ValidationError({"name": "نام انگلیسی فیلد استفاده‌شده و دامنه آن ثابت است؛ فیلد تازه بسازید."})
            from .identifiers import english_identifier
            self.name = english_identifier(self.name).lower()
            self.filter_type = self.FilterType.NONE
            self.is_core = False
            self.core_field = ""
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        if self.entity == "deal_term":
            raise ValidationError("فیلد مرکزی حذف نمی‌شود؛ آن را غیرفعال کنید.")
        return super().delete(*args, **kwargs)

    class DataType(models.TextChoices):
        TEXT = "text", "متن"
        INTEGER = "integer", "عدد صحیح"
        DECIMAL = "decimal", "عدد اعشاری"
        BOOLEAN = "boolean", "بله / خیر"
        DATE = "date", "تاریخ"
        SELECT = "select", "انتخاب یکی"
        MULTISELECT = "multiselect", "انتخاب چندتایی"

    class InputType(models.TextChoices):
        DEFAULT = "default", "پیش‌فرض"
        PRICE = "price", "مبلغ"

    class FilterType(models.TextChoices):
        NONE = "none", "بدون فیلتر"
        EXACT = "exact", "تطابق دقیق"
        RANGE = "range", "بازه‌ای"
        RANGE_FAST = "range_fast", "بازه‌ای (سریع)"
        EXISTS = "exists", "وجود دارد"

    class Entity(models.TextChoices):
        PROPERTY = "property", "ملک"
        PROPERTY_FILE = "property_file", "فایل"
        DEAL_TERM = "deal_term", "شرایط نسخه معامله"

    class Category(models.TextChoices):
        ESSENTIAL = ESSENTIAL_CATEGORY, "ویژگی ضروری"
        NON_ESSENTIAL = NON_ESSENTIAL_CATEGORY, "ویژگی غیر ضروری"

    data_type = models.CharField(
        max_length=20,
        choices=DataType.choices,
        verbose_name="نوع داده",
    )
    input_type = models.CharField(
        max_length=20,
        choices=InputType.choices,
        default=InputType.DEFAULT,
        verbose_name="نوع ورودی",
        help_text="«مبلغ» باعث نمایش جداکننده هزارگان در فرم می‌شود.",
    )
    filter_type = models.CharField(
        max_length=20,
        choices=FilterType.choices,
        default=FilterType.NONE,
        verbose_name="نوع فیلتر",
    )
    entity = models.CharField(
        max_length=20,
        choices=Entity.choices,
        default=Entity.PROPERTY,
        db_index=True,
        verbose_name="مربوط به",
    )
    unit = models.CharField(
        max_length=50,
        blank=True,
        verbose_name="واحد",
        help_text="مثلاً متر مربع، تومان، عدد.",
    )
    
    category = models.CharField(
        max_length=100,
        default=Category.NON_ESSENTIAL,
        db_index=True,
        verbose_name="دسته‌بندی ویژگی",
        help_text=(
            "دسته‌بندی‌ای که این ویژگی در آن قرار می‌گیرد؛ فهرست دسته‌بندی‌ها از "
            "تب «دسته‌بندی ویژگی‌ها» مدیریت می‌شود. یک ویژگی همیشه دقیقاً در یک "
            "دسته‌بندی قرار دارد."
        ),
    )
    is_facility = models.BooleanField(
        default=False,
        verbose_name="امکانات رفاهی",
        help_text="ویژگی‌های بله/خیر مانند آسانسور و پارکینگ که به صورت گروهی نمایش داده می‌شوند.",
    )

    is_core = models.BooleanField(
        default=False,
        verbose_name="فیلد ثابت",
        help_text=(
            "ویژگی‌های ثابت در ستون اختصاصی و ایندکس‌شده ذخیره می‌شوند (مانند متراژ و قیمت) "
            "و در جستجو سریع‌تر هستند. بقیه ویژگی‌ها به صورت پویا ذخیره می‌شوند."
        ),
    )
    core_field = models.CharField(
        max_length=50,
        blank=True,
        verbose_name="نام ستون ثابت",
        help_text="نام فیلد مدل که این ویژگی به آن نگاشت می‌شود (فقط برای فیلدهای ثابت).",
    )

    class Meta(ReferenceDataModel.Meta):
        abstract = False
        db_table = "basics_attribute"
        constraints = [ReferenceDataModel.alive_name_unique("attribute")]
        verbose_name = "ویژگی"
        verbose_name_plural = "ویژگی‌ها"
        ordering = ["sort_order", "display_name"]
        indexes = [
            models.Index(fields=["entity", "sort_order"]),
            models.Index(
                fields=["is_facility"],
                condition=models.Q(is_facility=True),
                name="idx_attribute_facility",
            ),
        ]

    def clean(self):
        super().clean()
        if self.is_core and not self.core_field:
            raise ValidationError(
                {"core_field": "برای ویژگی ثابت باید نام ستون مربوطه مشخص شود."}
            )
        if not self.is_core and self.core_field:
            raise ValidationError(
                {"core_field": "نام ستون ثابت فقط برای ویژگی‌های ثابت معنا دارد."}
            )
        if self.data_type in {self.DataType.SELECT, self.DataType.MULTISELECT}:
            if self.pk and not self.options.exists():
                raise ValidationError(
                    {"data_type": "برای ویژگی انتخابی باید حداقل یک گزینه تعریف شود."}
                )

    @property
    def value_field(self) -> str:
        return {
            self.DataType.TEXT: "value_text",
            self.DataType.INTEGER: "value_integer",
            self.DataType.DECIMAL: "value_decimal",
            self.DataType.BOOLEAN: "value_boolean",
            self.DataType.DATE: "value_date",
            self.DataType.SELECT: "value_text",
            self.DataType.MULTISELECT: "value_json",
        }[self.data_type]


class AttributeOption(SoftDeleteModel):
    objects = DefinitionManager()
    all_objects = AllDefinitionsManager()

    @transaction.atomic
    def save(self, *args, **kwargs):
        return super().save(*args, **kwargs)

    attribute = models.ForeignKey(
        Attribute,
        on_delete=models.CASCADE,
        related_name="options",
        verbose_name="ویژگی",
    )
    value = models.CharField(
        max_length=100,
        verbose_name="مقدار",
        help_text="کلید ذخیره‌شده در پایگاه داده (انگلیسی و ثابت).",
    )
    display_name = models.CharField(max_length=255, verbose_name="نام نمایشی")
    sort_order = models.DecimalField(
        max_digits=10, decimal_places=2, default=0, verbose_name="ترتیب نمایش"
    )

    class Meta:
        db_table = "basics_attribute_option"
        verbose_name = "گزینه ویژگی"
        verbose_name_plural = "گزینه‌های ویژگی"
        ordering = ["sort_order", "display_name"]
        constraints = [
            models.UniqueConstraint(
                fields=["attribute", "value"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_attribute_option_value_alive",
            )
        ]

    def __str__(self):
        return f"{self.attribute.display_name} — {self.display_name}"


class AttributeLink(models.Model):
    objects = DefinitionManager()
    all_objects = AllDefinitionsManager()

    @transaction.atomic
    def save(self, *args, **kwargs):
        return super().save(*args, **kwargs)

    attribute = models.ForeignKey(
        Attribute,
        on_delete=models.CASCADE,
        verbose_name="ویژگی",
    )
    sort_order = models.DecimalField(
        max_digits=10, decimal_places=2, default=0, verbose_name="ترتیب نمایش"
    )
    is_active = models.BooleanField(default=True, verbose_name="فعال")

    class Meta:
        abstract = True


class PropertyTypeAttribute(AttributeLink):
    property_type = models.ForeignKey(
        PropertyType,
        on_delete=models.CASCADE,
        related_name="attribute_links",
        verbose_name="نوع ملک",
    )
    is_required = models.BooleanField(default=False, verbose_name="اجباری")

    class Meta:
        db_table = "basics_property_type_attribute"
        verbose_name = "ویژگی نوع ملک"
        verbose_name_plural = "ویژگی‌های نوع ملک"
        ordering = ["sort_order"]
        constraints = [
            models.UniqueConstraint(
                fields=["property_type", "attribute"],
                name="uq_property_type_attribute",
            )
        ]
        indexes = [models.Index(fields=["property_type", "is_active", "sort_order"])]

    def __str__(self):
        return f"{self.property_type.display_name} → {self.attribute.display_name}"

    def clean(self):
        super().clean()
        if self.attribute_id and self.attribute.entity != Attribute.Entity.PROPERTY:
            raise ValidationError(
                {"attribute": "فقط ویژگی‌های مربوط به ملک را می‌توان به نوع ملک متصل کرد."}
            )


class DealTypeAttribute(AttributeLink):
    deal_type = models.ForeignKey(
        DealType,
        on_delete=models.CASCADE,
        related_name="attribute_links",
        verbose_name="نوع معامله",
    )
    is_required = models.BooleanField(default=False, verbose_name="اجباری")

    class Meta:
        db_table = "basics_deal_type_attribute"
        verbose_name = "ویژگی نوع معامله"
        verbose_name_plural = "ویژگی‌های نوع معامله"
        ordering = ["sort_order"]
        constraints = [
            models.UniqueConstraint(
                fields=["deal_type", "attribute"],
                name="uq_deal_type_attribute",
            )
        ]
        indexes = [models.Index(fields=["deal_type", "is_active", "sort_order"])]

    def __str__(self):
        return f"{self.deal_type.display_name} → {self.attribute.display_name}"

    def clean(self):
        super().clean()
        if self.attribute_id and self.attribute.entity != Attribute.Entity.PROPERTY_FILE:
            raise ValidationError(
                {"attribute": "فقط ویژگی‌های مربوط به فایل را می‌توان به نوع معامله متصل کرد."}
            )


class PropertyTypeSearchAttribute(AttributeLink):
    property_type = models.ForeignKey(
        PropertyType,
        on_delete=models.CASCADE,
        related_name="search_attribute_links",
        verbose_name="نوع ملک",
    )

    class Meta:
        db_table = "basics_property_type_search_attribute"
        verbose_name = "فیلتر جستجوی نوع ملک"
        verbose_name_plural = "فیلترهای جستجوی نوع ملک"
        ordering = ["sort_order"]
        constraints = [
            models.UniqueConstraint(
                fields=["property_type", "attribute"],
                name="uq_property_type_search_attribute",
            )
        ]
        indexes = [models.Index(fields=["property_type", "is_active", "sort_order"])]

    def __str__(self):
        return f"{self.property_type.display_name} ⌕ {self.attribute.display_name}"


class DealTypeSearchAttribute(AttributeLink):
    deal_type = models.ForeignKey(
        DealType,
        on_delete=models.CASCADE,
        related_name="search_attribute_links",
        verbose_name="نوع معامله",
    )

    class Meta:
        db_table = "basics_deal_type_search_attribute"
        verbose_name = "فیلتر جستجوی نوع معامله"
        verbose_name_plural = "فیلترهای جستجوی نوع معامله"
        ordering = ["sort_order"]
        constraints = [
            models.UniqueConstraint(
                fields=["deal_type", "attribute"],
                name="uq_deal_type_search_attribute",
            )
        ]
        indexes = [models.Index(fields=["deal_type", "is_active", "sort_order"])]

    def __str__(self):
        return f"{self.deal_type.display_name} ⌕ {self.attribute.display_name}"


class Province(CachedReferenceDataModel):
    slug = models.SlugField(
        max_length=255,
        unique=True,
        null=True,
        blank=True,
        allow_unicode=True,
        verbose_name="اسلاگ",
    )

    class Meta(ReferenceDataModel.Meta):
        abstract = False
        db_table = "basics_province"
        constraints = [ReferenceDataModel.alive_name_unique("province")]
        verbose_name = "استان"
        verbose_name_plural = "استان‌ها"
        ordering = ["sort_order", "display_name"]


class City(CachedReferenceDataModel):
    province = models.ForeignKey(
        Province,
        on_delete=models.PROTECT,
        related_name="cities",
        verbose_name="استان",
    )
    slug = models.SlugField(
        max_length=255,
        unique=True,
        null=True,
        blank=True,
        allow_unicode=True,
        verbose_name="اسلاگ",
    )

    class Meta(ReferenceDataModel.Meta):
        abstract = False
        db_table = "basics_city"
        constraints = [
            models.UniqueConstraint(
                fields=["province", "name"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_city_name_per_province_alive",
            )
        ]
        verbose_name = "شهر"
        verbose_name_plural = "شهرها"
        ordering = ["sort_order", "display_name"]
        indexes = [models.Index(fields=["province", "sort_order"])]


class District(CachedReferenceDataModel):
    city = models.ForeignKey(
        City,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="districts",
        verbose_name="شهر",
    )
    slug = models.SlugField(
        max_length=255,
        unique=True,
        null=True,
        blank=True,
        allow_unicode=True,
        verbose_name="اسلاگ",
    )

    class Meta(ReferenceDataModel.Meta):
        abstract = False
        db_table = "basics_district"
        constraints = [
            models.UniqueConstraint(
                fields=["city", "name"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_district_name_per_city_alive",
            )
        ]
        verbose_name = "محله"
        verbose_name_plural = "محله‌ها"
        ordering = ["sort_order", "display_name"]
        indexes = [models.Index(fields=["city", "sort_order"])]

    def save(self, *args, **kwargs):
        if not self.display_name:
            self.display_name = self.name
        return super().save(*args, **kwargs)

    @property
    def needs_location_review(self):
        return self.city_id is None

    @property
    def full_path(self) -> str:
        if self.city_id is None:
            return f"{self.display_name} (شهر تعیین نشده)"
        return f"{self.city.province.display_name} / {self.city.display_name} / {self.display_name}"


class DealTypeVersion(models.Model):
    objects = DefinitionManager()
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "پیش‌نویس"
        PUBLISHED = "PUBLISHED", "منتشرشده"
        ARCHIVED = "ARCHIVED", "بایگانی‌شده"

    deal_type = models.ForeignKey(DealType, on_delete=models.CASCADE, related_name="versions", verbose_name="نوع معامله")
    version_number = models.PositiveIntegerField(default=0, verbose_name="شماره نسخه")
    behavior_revision = models.ForeignKey(DealBehaviorRevision, on_delete=models.PROTECT, null=True, blank=True, related_name='deal_versions')
    has_been_used = models.BooleanField(default=False, editable=False)
    behavior_snapshot = models.JSONField(default=dict, blank=True)
    terms_schema = models.JSONField(default=dict, blank=True, verbose_name="تعریف شرایط معامله")
    financial_fields = models.JSONField(default=list, blank=True, verbose_name="فیلدهای مالی")
    required_roles = models.JSONField(default=list, blank=True, verbose_name="نقش‌های طرفین")
    rules = models.JSONField(default=dict, blank=True, verbose_name="قواعد")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, verbose_name="وضعیت")
    published_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان انتشار")
    created_by = models.ForeignKey("accounts.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="created_deal_type_versions", verbose_name="ایجادکننده")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="تاریخ بروزرسانی")

    class Meta:
        verbose_name = "نسخه نوع معامله"
        verbose_name_plural = "نسخه‌های نوع معامله"
        ordering = ["deal_type", "version_number"]
        constraints = [models.UniqueConstraint(fields=["deal_type", "version_number"], name="uq_deal_type_version")]

    def clean(self):
        from .terms import SEMANTIC_KEYS, validate_terms_schema

        from .deal_behaviors import policy_for_version, validate_behavior
        if self.behavior_revision_id:
            if self._state.adding and not self.behavior_revision.behavior.is_active:
                raise ValidationError({'behavior_revision': 'نوع پایه غیرفعال است؛ برای نسخه تازه قابل انتخاب نیست.'})
            if self.behavior_revision.status != 'PUBLISHED':
                raise ValidationError({'behavior_revision': 'نسخه رفتار باید منتشرشده باشد.'})
            if not self.behavior_snapshot:
                self.behavior_snapshot = validate_behavior(self.behavior_revision.policy)
        policy = policy_for_version(self)
        publishing = self.status == self.Status.PUBLISHED and (
            self._state.adding or not self.has_been_used
        )
        if publishing:
            if self.behavior_revision_id and not DealBehavior.objects.filter(pk=self.behavior_revision.behavior_id, is_active=True).exists():
                raise ValidationError({'behavior_revision': 'نوع پایه غیرفعال برای انتشار نسخه تازه قابل انتخاب نیست.'})
            codes = {role['code'] for role in policy['roles']}
            active = set(DealPartyRole.objects.filter(code__in=codes, is_active=True).values_list('code', flat=True))
            if codes != active:
                raise ValidationError({'behavior_revision': 'یکی از نقش‌های رفتار غیرفعال است؛ پیش از انتشار نقش‌های معتبر انتخاب کنید.'})
        if publishing and self.behavior_revision_id:
            live = self.behavior_revision.behavior.commission_config
            if live is not None:
                from .deal_behaviors import validate_commission_config
                validate_commission_config(live, {r['code'] for r in policy['roles']}, check_policy=True)
                if live.get('enabled'):
                    from apps.crm.models import CommissionPolicyVersion
                    if not CommissionPolicyVersion.objects.filter(pk=live['policy_version'],deal_type_id=self.deal_type_id).exists():
                        raise ValidationError({'behavior_revision':'سیاست کمیسیون مستقل پایه متعلق به این نوع معامله نیست.'})
        if publishing and policy['commission']['enabled']:
            from apps.crm.models import CommissionPolicyVersion
            if not CommissionPolicyVersion.objects.filter(
                pk=policy['commission']['policy_version'], deal_type_id=self.deal_type_id, status='PUBLISHED'
            ).exists():
                raise ValidationError({'behavior_revision': 'سیاست کمیسیون رفتار باید منتشرشده و متعلق به همین نوع معامله باشد.'})
        self.required_roles = [role['code'] for role in policy['roles'] if role['minimum'] > 0]
        if not isinstance(self.rules, dict):
            raise ValidationError({"rules":"قواعد باید ساختار معتبر داشته باشند."})
        if "contract_layout" in self.rules:
            from apps.crm.services.contract_layout import validate_layout
            validate_layout(self.rules["contract_layout"])
        if not self.terms_schema:
            self.terms_schema = {"fields": []}
        validate_terms_schema(self.terms_schema, allow_empty=True)
        if self.terms_schema.get('central_fields') and (self._state.adding or self.status != self.Status.PUBLISHED or publishing):
            definitions = {field.pk: field.name for field in Attribute.objects.filter(entity='deal_term', pk__in=[field.get('definition_id') for field in self.terms_schema['fields']])}
            if any(definitions.get(field.get('definition_id')) != field['key'] for field in self.terms_schema['fields']):
                raise ValidationError({'terms_schema': 'نام انگلیسی یکی از تعریف‌ها تغییر کرده است؛ فهرست را تازه‌سازی و فیلد را دوباره انتخاب کنید.'})
        if publishing:
            validate_behavior(policy, terms_schema=self.terms_schema)
        self.terms_schema["financial_mapping"] = dict(policy["financial_mapping"])
        self.terms_schema["duration"] = dict(policy.get("duration", {}))
        self.financial_fields = list(policy["financial_mapping"].values())
    @transaction.atomic
    def save(self, *args, **kwargs):
        # Serialise identifier/reference changes before taking individual rows.
        from .identifiers import lock_identifier_graph
        lock_identifier_graph()
        deal_type = DealType.objects.select_for_update().get(pk=self.deal_type_id)
        self.deal_type = deal_type
        if self._state.adding and not self.version_number:
            from django.db.models import Max
            self.version_number = (type(self).objects.filter(deal_type_id=self.deal_type_id).aggregate(value=Max("version_number"))["value"] or 0) + 1
        previous = type(self).objects.filter(pk=self.pk).first() if self.pk else None
        from .version_usage import usage_for_version
        previous_used = bool(previous and usage_for_version(previous)["has_been_used"])
        # Read the source under the same graph lock as edits: a serializer may
        # have resolved this FK (and its snapshot) before an unused-policy edit.
        if self.behavior_revision_id and (previous is None or previous.behavior_revision_id != self.behavior_revision_id):
            from copy import deepcopy
            self.behavior_revision = DealBehaviorRevision.objects.get(pk=self.behavior_revision_id)
            self.behavior_snapshot = deepcopy(self.behavior_revision.policy)
        if previous_used:
            self.has_been_used = True
        self.clean()
        if self.status == self.Status.PUBLISHED and self.published_at is None:
            self.published_at = timezone.now()
        if kwargs.get("update_fields") is not None:
            kwargs["update_fields"] = set(kwargs["update_fields"]) | {"terms_schema", "financial_fields", "published_at", "required_roles", "behavior_snapshot", "has_been_used"}
        if previous_used:
            names = [field.attname for field in self._meta.concrete_fields if field.name not in {"updated_at", "has_been_used"}]
            if any(getattr(previous, name) != getattr(self, name) for name in names):
                raise ValidationError({"status": "نسخه استفاده‌شده قابل بازنویسی نیست؛ نسخه تازه ایجاد کنید."})
        super().save(*args, **kwargs)
    def delete(self, *args, **kwargs):
        if self.status == self.Status.PUBLISHED:
            raise ValidationError("حذف نسخه منتشرشده مجاز نیست.")
        return super().delete(*args, **kwargs)

    def __str__(self):
        return f"{self.deal_type} - {self.version_number}"


Attribute.Entity.LISTING = Attribute.Entity.PROPERTY_FILE
