from django.db import models
from django.conf import settings

from apps.common.attribute_values import BaseAttributeValue


class PropertyFile(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "پیش‌نویس"
        ACTIVE = "ACTIVE", "منتشرشده (فعال)"
        PAUSED = "PAUSED", "متوقف‌شده"
        SOLD = "SOLD", "فروخته‌شده"
        EXPIRED = "EXPIRED", "منقضی‌شده"
        ARCHIVED = "ARCHIVED", "بایگانی‌شده"

    class PublishChannel(models.TextChoices):
        WEBSITE = "WEBSITE", "وب‌سایت"
        INSTAGRAM = "INSTAGRAM", "اینستاگرام"
        TELEGRAM = "TELEGRAM", "تلگرام"
        OTHER = "OTHER", "سایر"

    class Priority(models.IntegerChoices):
        LOW = 1, "اولویت کم"
        NORMAL = 2, "اولویت عادی"
        HIGH = 3, "اولویت بالا"
        URGENT = 4, "اولویت فوری"

    property = models.ForeignKey(
        "properties.Property",
        on_delete=models.CASCADE,
        related_name="property_files",
        verbose_name="ملک",
    )

    deal_type = models.ForeignKey(
        "basics.DealType",
        on_delete=models.PROTECT,
        related_name="property_files",
        null=True,
        blank=True,
        verbose_name="نوع معامله",
    )

    title = models.CharField(max_length=255, verbose_name="عنوان فایل")
    description = models.TextField(blank=True, verbose_name="توضیحات")

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ACTIVE,
        verbose_name="وضعیت",
    )
    rejection_reason = models.TextField(
        blank=True, default="", verbose_name="دلیل بازگرداندن برای اصلاح"
    )
    review_requested_at = models.DateTimeField(
        null=True,
        blank=True,
        db_index=True,
        verbose_name="زمان ارسال برای بررسی",
    )

    publish_channel = models.CharField(
        max_length=30,
        choices=PublishChannel.choices,
        verbose_name="کانال انتشار",
    )

    start_date = models.DateTimeField(null=True, blank=True, verbose_name="تاریخ شروع")
    end_date = models.DateTimeField(null=True, blank=True, verbose_name="تاریخ پایان")

    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_property_files",
        verbose_name="مسئول فایل",
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="created_property_files",
        verbose_name="ایجاد کننده",
    )

    priority = models.IntegerField(
        choices=Priority.choices,
        default=Priority.NORMAL,
        verbose_name="اولویت",
    )

    is_featured = models.BooleanField(default=False, verbose_name="فایل ویژه")

    sale_price = models.DecimalField(
        max_digits=18,
        decimal_places=0,
        null=True,
        blank=True,
        db_index=True,
        verbose_name="قیمت فروش",
    )
    deposit = models.DecimalField(
        max_digits=18,
        decimal_places=0,
        null=True,
        blank=True,
        db_index=True,
        verbose_name="مبلغ رهن / ودیعه",
    )
    monthly_rent = models.DecimalField(
        max_digits=18,
        decimal_places=0,
        null=True,
        blank=True,
        db_index=True,
        verbose_name="اجاره ماهانه",
    )
    
    price_details = models.JSONField(
        default=dict, blank=True, verbose_name="جزئیات قیمت"
    )

    deal_type_version = models.ForeignKey(
        "basics.DealTypeVersion",
        on_delete=models.PROTECT,
        related_name="property_files",
        null=True,
        blank=True,
        verbose_name="نسخه نوع معامله",
    )
    version = models.PositiveIntegerField(default=1, verbose_name="نسخه شرایط")

    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="تاریخ بروزرسانی")

    class Meta:
        db_table = "listings_listing"
        verbose_name = "فایل"
        verbose_name_plural = "فایل‌ها"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["property", "deal_type"],
                condition=models.Q(deal_type__isnull=False)
                & ~models.Q(status="ARCHIVED"),
                name="uq_listing_property_deal_type",
            )
        ]

    def __str__(self):
        return self.title


class PropertyFileAttributeValue(BaseAttributeValue):
    property_file = models.ForeignKey(
        "listings.PropertyFile",
        on_delete=models.CASCADE,
        db_column="listing_id",
        related_name="attribute_values",
        verbose_name="فایل",
    )

    def __init__(self, *args, **kwargs):
        if "listing" in kwargs:
            kwargs["property_file"] = kwargs.pop("listing")
        super().__init__(*args, **kwargs)

    @property
    def listing(self):
        return self.property_file

    @listing.setter
    def listing(self, value):
        self.property_file = value

    class Meta:
        db_table = "listings_listing_attribute_value"
        verbose_name = "مقدار ویژگی فایل"
        verbose_name_plural = "مقادیر ویژگی فایل"
        constraints = [
            models.UniqueConstraint(
                fields=["property_file", "attribute"],
                name="uq_listing_attribute_value",
            )
        ]
        indexes = [
            models.Index(fields=["attribute", "value_integer"], name="idx_lav_attr_int"),
            models.Index(fields=["attribute", "value_decimal"], name="idx_lav_attr_dec"),
            models.Index(fields=["attribute", "value_boolean"], name="idx_lav_attr_bool"),
            models.Index(fields=["attribute", "value_date"], name="idx_lav_attr_date"),
        ]


class PropertyFilePriceHistory(models.Model):
    property_file = models.ForeignKey(PropertyFile, on_delete=models.CASCADE, db_column="listing_id", related_name="price_history", verbose_name="فایل")
    sale_price = models.DecimalField(max_digits=18, decimal_places=0, null=True, blank=True, verbose_name="قیمت فروش")
    deposit = models.DecimalField(max_digits=18, decimal_places=0, null=True, blank=True, verbose_name="مبلغ ودیعه")
    monthly_rent = models.DecimalField(max_digits=18, decimal_places=0, null=True, blank=True, verbose_name="اجاره ماهانه")
    price_details = models.JSONField(default=dict, blank=True, verbose_name="جزئیات قیمت")
    changed_by = models.ForeignKey("accounts.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="property_file_price_changes", verbose_name="تغییر دهنده")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="زمان ثبت")

    def __init__(self, *args, **kwargs):
        if "listing" in kwargs:
            kwargs["property_file"] = kwargs.pop("listing")
        super().__init__(*args, **kwargs)

    @property
    def listing(self):
        return self.property_file

    @listing.setter
    def listing(self, value):
        self.property_file = value

    class Meta:
        db_table = "listings_listingpricehistory"
        verbose_name = "سابقه قیمت فایل عرضه"
        verbose_name_plural = "سوابق قیمت فایل عرضه"
        ordering = ["-created_at"]


Listing = PropertyFile
ListingAttributeValue = PropertyFileAttributeValue
ListingPriceHistory = PropertyFilePriceHistory
