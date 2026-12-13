from apps.accounts.names import staff_display_name
from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone


class FollowUpType(models.TextChoices):
    CALL = "Call", "تماس تلفنی"
    MEETING = "Meeting", "جلسه حضوری"
    EMAIL = "Email", "ارسال پیام/ایمیل"
    SITE_VISIT = "Site Visit", "بازدید میدانی ملک"


class FollowUpStatus(models.TextChoices):
    SCHEDULED = "scheduled", "برنامه‌ریزی‌شده"
    COMPLETED = "completed", "تکمیل‌شده"
    CANCELLED = "cancelled", "لغوشده"


class FollowUpQuerySet(models.QuerySet):
    def active(self):
        return self.filter(is_archived=False)

    def archived(self):
        return self.filter(is_archived=True)

    def scheduled(self):
        return self.filter(status=FollowUpStatus.SCHEDULED, is_archived=False)

    def completed(self):
        return self.filter(status=FollowUpStatus.COMPLETED, is_archived=False)

    def overdue(self):
        return self.filter(
            status=FollowUpStatus.SCHEDULED,
            is_archived=False,
            scheduled_at__lt=timezone.now(),
        )


class FollowUp(models.Model):
    contact = models.ForeignKey("crm.Contact", on_delete=models.SET_NULL, null=True, blank=True, related_name="followups")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_followups")
    linked_task = models.OneToOneField("tasks.Task", on_delete=models.SET_NULL, null=True, blank=True, related_name="linked_followup")
    archived_task_status = models.CharField(max_length=20, blank=True, default="")

    title = models.CharField(max_length=255, verbose_name="عنوان")
    follow_up_type = models.CharField(
        max_length=20,
        choices=FollowUpType.choices,
        default=FollowUpType.CALL,
        verbose_name="نوع پیگیری",
    )
    contact_name = models.CharField(max_length=255, verbose_name="نام مشتری / مخاطب")
    scheduled_at = models.DateTimeField(default=timezone.now, verbose_name="تاریخ و زمان سررسید")

    consultant = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="followups",
        limit_choices_to={"groups__name__in": ["AGENT", "RANGE_MANAGER"]},
        verbose_name="کارشناس",
    )
    consultant_name = models.CharField(max_length=255, blank=True, verbose_name="نام کارشناس")

    property = models.ForeignKey(
        "properties.Property",
        on_delete=models.SET_NULL,
        related_name="followups",
        blank=True,
        null=True,
        verbose_name="ملک",
    )
    property_title = models.CharField(max_length=255, blank=True, null=True, verbose_name="عنوان ملک")

    property_case = models.ForeignKey(
        "crm.PropertyRegistrationRequest",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="followups",
        verbose_name="پروندهٔ ملک مرتبط",
    )
    inquiry = models.ForeignKey(
        "crm.Inquiry",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="followups",
        verbose_name="درخواست متقاضی مرتبط",
    )
    class Origin(models.TextChoices):
        MANUAL = "manual", "ثبت دستی"
        AUTOMATIC = "automatic", "خودکار"

    range_route = models.ForeignKey("crm.RangeRoute", on_delete=models.SET_NULL, null=True, blank=True, related_name="followups")
    responsibility = models.ForeignKey("crm.InquiryResponsibility", on_delete=models.SET_NULL, null=True, blank=True, related_name="followups", editable=False)

    class Purpose(models.TextChoices):
        MANUAL = "manual", "پیگیری دستی"
        RANGE_ROUTE = "range_route", "پیگیری ارجاع رنج"
        INTRODUCTION_RESPONSE = "introduction_response", "دریافت نظر معرفی"
        CONTINUE_SEARCH = "continue_search", "ادامه جست‌وجوی متقاضی"
        VIEWING_SCHEDULE = "viewing_schedule", "ثبت بازدید معرفی"
        VIEWING_RESULT = "viewing_result", "ثبت نتیجه بازدید"
        NEGOTIATION_START = "negotiation_start", "شروع مذاکره معرفی"

    viewing = models.ForeignKey("crm.Viewing", on_delete=models.SET_NULL, null=True, blank=True, related_name="followups")
    introduction = models.ForeignKey("crm.Introduction", on_delete=models.SET_NULL, null=True, blank=True, related_name="followups")
    origin = models.CharField(max_length=20, choices=Origin.choices, default=Origin.MANUAL)
    purpose = models.CharField(max_length=40, choices=Purpose.choices, default=Purpose.MANUAL)
    result_source = models.CharField(max_length=20, blank=True, default="")
    resolved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="resolved_followups")
    resolved_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancellation_reason = models.TextField(blank=True, default="")
    notes = models.TextField(blank=True, null=True, verbose_name="یادداشت‌ها")
    outcome = models.TextField(blank=True, null=True, verbose_name="نتیجه")
    next_action = models.CharField(max_length=255, blank=True, verbose_name="اقدام بعدی")
    next_action_at = models.DateTimeField(blank=True, null=True, verbose_name="موعد اقدام بعدی")
    completed_at = models.DateTimeField(blank=True, null=True, verbose_name="زمان تکمیل")
    reschedule_history = models.JSONField(default=list, blank=True, verbose_name="تاریخچه تعویق")
    version = models.PositiveIntegerField(default=1, verbose_name="نسخه")
    status = models.CharField(
        max_length=20,
        choices=FollowUpStatus.choices,
        default=FollowUpStatus.SCHEDULED,
        verbose_name="وضعیت",
    )
    probability = models.PositiveSmallIntegerField(
        blank=True,
        null=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="Probability of closing from 0 to 100",
        verbose_name="احتمال موفقیت",
    )

    is_archived = models.BooleanField(default=False, verbose_name="بایگانی شده")
    archived_at = models.DateTimeField(blank=True, null=True, verbose_name="تاریخ بایگانی")

    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="تاریخ بروزرسانی")

    objects = FollowUpQuerySet.as_manager()

    class Meta:
        verbose_name = "پیگیری"
        verbose_name_plural = "پیگیری‌ها"
        ordering = ["-updated_at", "-created_at"]
        indexes = [
            models.Index(fields=["consultant", "status"]),
            models.Index(fields=["property"]),
            models.Index(fields=["scheduled_at"]),
            models.Index(fields=["is_archived"]),
            models.Index(fields=["property_case", "scheduled_at"]),
            models.Index(fields=["inquiry", "scheduled_at"]),
        ]
        constraints = [
            models.UniqueConstraint(fields=["responsibility"], condition=models.Q(responsibility__isnull=False, status="scheduled", is_archived=False), name="unique_open_responsibility_followup"),
            models.UniqueConstraint(fields=["range_route"], condition=models.Q(range_route__isnull=False, status="scheduled", is_archived=False), name="unique_open_range_route_followup"),
            models.CheckConstraint(
                condition=~(models.Q(property_case__isnull=False) & models.Q(inquiry__isnull=False)),
                name="ck_followup_single_crm_subject",
            ),
        ]

    def __str__(self):
        return f"{self.title} [{self.follow_up_type}]"

    def save(self, *args, **kwargs):
        if self.consultant:
            self.consultant_name = (staff_display_name(self.consultant))
        else:
            self.consultant_name = ""
        if self.property:
            self.property_title = self.property.title
        else:
            self.property_title = None
        super().save(*args, **kwargs)

    def is_overdue(self):
        if self.is_archived or self.status != FollowUpStatus.SCHEDULED:
            return False
        if not self.scheduled_at:
            return False
        return self.scheduled_at < timezone.now()

    def archive(self):
        if not self.is_archived:
            self.is_archived = True
            self.archived_at = timezone.now()
            self.save(update_fields=["is_archived", "archived_at", "updated_at"])

    def unarchive(self):
        if self.is_archived:
            self.is_archived = False
            self.archived_at = None
            self.save(update_fields=["is_archived", "archived_at", "updated_at"])
