from zoneinfo import ZoneInfo

from django.db import models
from django.conf import settings
from django.utils import timezone


class Task(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "در انتظار انجام"
        IN_PROGRESS = "IN_PROGRESS", "در حال انجام"
        COMPLETED = "COMPLETED", "تکمیل‌شده"
        CANCELLED = "CANCELLED", "لغوشده"

    class Priority(models.TextChoices):
        LOW = "LOW", "اولویت کم"
        MEDIUM = "MEDIUM", "اولویت عادی"
        HIGH = "HIGH", "اولویت بالا"
        URGENT = "URGENT", "اولویت فوری"

    class TaskType(models.TextChoices):
        VIEWING = "VIEWING", "بازدید ملک"
        DOCUMENT = "DOCUMENT", "بررسی مدارک"
        NEGOTIATION = "NEGOTIATION", "مذاکره و نشست"
        FOLLOW_UP = "FOLLOW_UP", "پیگیری مستمر"
        ADMINISTRATIVE = "ADMINISTRATIVE", "امور اداری و دفتری"
        SITE_VISIT = "SITE_VISIT", "کارشناسی میدانی"
        CONTRACT = "CONTRACT", "عقد قرارداد"
        INSPECTION = "INSPECTION", "بازرسی فنی"

    title = models.CharField(
        max_length=255,
        help_text="Brief title of the task",
        verbose_name="عنوان وظیفه",
    )
    description = models.TextField(
        blank=True,
        help_text="Detailed description of the task",
        verbose_name="توضیحات",
    )
    note = models.TextField(
        blank=True,
        default="",
        help_text="Free-form internal note added from the task detail modal",
        verbose_name="یادداشت",
    )

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
        verbose_name="وضعیت",
    )
    priority = models.CharField(
        max_length=20,
        choices=Priority.choices,
        default=Priority.MEDIUM,
        verbose_name="اولویت",
    )
    task_type = models.CharField(
        max_length=20,
        choices=TaskType.choices,
        default=TaskType.VIEWING,
        verbose_name="نوع وظیفه",
    )

    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_tasks",
        limit_choices_to={"groups__name__in": ["AGENT", "RANGE_MANAGER"]},
        help_text="Consultant assigned to this task",
        verbose_name="مسئول انجام",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="created_tasks",
        help_text="Admin or consultant who created the task",
        verbose_name="ایجاد کننده",
    )
    property = models.ForeignKey(
        "properties.Property",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="tasks",
        help_text="Property related to this task (optional)",
        verbose_name="ملک مرتبط",
    )

    appraisal_cycle = models.ForeignKey("crm.AppraisalCycle", on_delete=models.SET_NULL, null=True, blank=True, related_name="tasks")
    property_case = models.ForeignKey(
        "crm.PropertyRegistrationRequest",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="tasks",
        verbose_name="پروندهٔ ملک مرتبط",
    )
    inquiry = models.ForeignKey(
        "crm.Inquiry",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="tasks",
        verbose_name="درخواست متقاضی مرتبط",
    )

    class Source(models.TextChoices):
        MANUAL = "manual", "ثبت دستی"
        WORKFLOW = "workflow", "فرایند مرتبط"

    class WorkflowPurpose(models.TextChoices):
        MAIN_INQUIRY = "MAIN_INQUIRY", "کار اصلی متقاضی"
        INQUIRY_ROUTE = "INQUIRY_ROUTE", "پیگیری محله متقاضی"
        SUPPLY_ROUTE = "SUPPLY_ROUTE", "پیگیری ارجاع عرضه"
        INTRO_RESPONSE = "INTRO_RESPONSE", "دریافت نظر درباره معرفی"
        INTRO_COORDINATION = "INTRO_COORDINATION", "هماهنگی معرفی"
        VIEWING_SCHEDULE = "VIEWING_SCHEDULE", "ثبت بازدید معرفی"
        VIEWING_RESULT = "VIEWING_RESULT", "ثبت نتیجه بازدید"
        NEGOTIATION_START = "NEGOTIATION_START", "شروع مذاکره معرفی"
        NEGOTIATION = "NEGOTIATION", "مذاکره مشخص"
        CONTRACT_PREP = "CONTRACT_PREP", "تنظیم قرارداد مشخص"
        CLOSE_REVIEW = "CLOSE_REVIEW", "بررسی بستن درخواست"
        CONTINUE_SEARCH = "CONTINUE_SEARCH", "ادامه جست‌وجو"

    workflow_purpose = models.CharField(max_length=24, choices=WorkflowPurpose.choices, blank=True, default="", db_index=True)
    workflow_introduction = models.ForeignKey("crm.Introduction", on_delete=models.SET_NULL, null=True, blank=True, related_name="workflow_tasks")
    workflow_deal = models.ForeignKey("crm.Deal", on_delete=models.SET_NULL, null=True, blank=True, related_name="workflow_tasks")
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="resolved_workflow_tasks")
    resolution_reason = models.TextField(blank=True, default="")

    source = models.CharField(max_length=20, choices=Source.choices, null=True, blank=True)
    reschedule_history = models.JSONField(default=list, blank=True)

    due_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان دقیق سررسید")

    due_date = models.DateField(
        help_text="When the task should be completed",
        verbose_name="تاریخ سررسید",
    )
    completed_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="When the task was marked completed",
        verbose_name="تاریخ تکمیل",
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="تاریخ بروزرسانی")

    class Meta:
        verbose_name = "وظیفه"
        verbose_name_plural = "وظایف"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["assigned_to", "status"]),
            models.Index(fields=["due_date", "status"]),
            models.Index(fields=["property_case", "due_date"]),
            models.Index(fields=["inquiry", "due_date"]),
        ]
        constraints = [
            models.UniqueConstraint(fields=["inquiry"], condition=models.Q(inquiry__isnull=False, source="workflow", workflow_purpose="MAIN_INQUIRY", status__in=["PENDING", "IN_PROGRESS"]), name="uq_active_main_inquiry_task"),
            models.UniqueConstraint(fields=["appraisal_cycle"], condition=models.Q(appraisal_cycle__isnull=False, status__in=["PENDING", "IN_PROGRESS"]), name="uq_active_appraisal_cycle_task"),
            models.CheckConstraint(
                condition=~(models.Q(property_case__isnull=False) & models.Q(inquiry__isnull=False)),
                name="ck_task_single_crm_subject",
            ),
        ]

    def __str__(self):
        return self.title

    def mark_completed(self):
        self.status = self.Status.COMPLETED
        self.completed_at = timezone.now()
        self.save(update_fields=["status", "completed_at", "updated_at"])

    def is_overdue(self):
        if self.status in {self.Status.COMPLETED, self.Status.CANCELLED}:
            return False
        from .deadlines import exact_deadline
        deadline = exact_deadline(self)
        if deadline:
            return deadline < timezone.now()
        if not self.due_date:
            return False
        return self.due_date < timezone.localdate(timezone=ZoneInfo("Asia/Tehran"))
