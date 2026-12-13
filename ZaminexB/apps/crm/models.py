from decimal import Decimal
import uuid

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

from apps.accounts.models import ScopeAlias
from apps.common.numbering import NumberedModelMixin


class LegacyReviewStatus(models.TextChoices):
    NOT_REQUIRED = "NOT_REQUIRED", "نیازی به بازبینی ندارد"
    NEEDS_REVIEW = "NEEDS_REVIEW", "در انتظار بازبینی"
    REVIEWED = "REVIEWED", "بازبینی‌شده"


class Contact(models.Model):
    version = models.PositiveIntegerField(default=1, verbose_name="نسخه")
    full_name = models.CharField(max_length=255, verbose_name="نام و نام خانوادگی")
    national_code = models.CharField(max_length=20, blank=True, db_index=True, verbose_name="کد ملی")
    email = models.EmailField(blank=True, verbose_name="ایمیل")
    notes = models.TextField(blank=True, verbose_name="یادداشت‌ها")
    is_legacy_placeholder = models.BooleanField(default=False, db_index=True, verbose_name="شخص جایگزینِ داده قدیمی")
    legacy_review_status = models.CharField(max_length=20, choices=LegacyReviewStatus.choices, default=LegacyReviewStatus.NOT_REQUIRED, db_index=True, verbose_name="وضعیت بازبینی داده قدیمی")
    legacy_review_notes = models.TextField(blank=True, verbose_name="یادداشت بازبینی داده قدیمی")
    legacy_reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="reviewed_legacy_contacts", verbose_name="بازبین داده قدیمی")
    legacy_reviewed_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان بازبینی داده قدیمی")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_contacts", verbose_name="ایجادکننده")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="تاریخ بروزرسانی")

    class Meta:
        verbose_name = "شخص"
        verbose_name_plural = "اشخاص"
        ordering = ["full_name"]

    def __str__(self):
        return self.full_name


class ContactPhone(models.Model):
    def validate_phone_uniqueness(self, policy):
        from django.core.exceptions import ValidationError
        from .phones import is_contact_mobile
        if self.contact_id and type(self).objects.filter(contact_id=self.contact_id, normalized_phone=self.normalized_phone).exclude(pk=self.pk).exists():
            raise ValidationError({"phone": "یک شماره تماس بیش از یک بار برای این شخص وارد شده است."})
        previous = type(self).objects.filter(pk=self.pk).values("contact_id", "normalized_phone").first() if self.pk else None
        unchanged = previous and previous["contact_id"] == self.contact_id and previous["normalized_phone"] == self.normalized_phone
        if policy.prevent_duplicate_contact_mobile and is_contact_mobile(self.normalized_phone) and not unchanged:
            if type(self).objects.filter(normalized_phone=self.normalized_phone).exclude(contact_id=self.contact_id).exists():
                raise ValidationError({"phone": "این شماره موبایل قبلاً برای شخص دیگری ثبت شده است؛ شخص موجود را انتخاب کنید یا شماره دیگری وارد کنید."})

    def clean(self):
        from .phones import normalize_phone
        from .workflow_policy import cached_settings
        super().clean()
        self.normalized_phone = normalize_phone(self.phone)
        self.validate_phone_uniqueness(cached_settings())

    def save(self, *args, **kwargs):
        from django.core.exceptions import ValidationError
        from django.db import transaction
        from .phones import normalize_phone
        from .workflow_policy import locked_settings

        self.normalized_phone = normalize_phone(self.phone)
        if not self.normalized_phone:
            raise ValidationError({"phone": "شماره تماس باید شامل رقم باشد."})
        if kwargs.get("update_fields") is not None:
            kwargs["update_fields"] = set(kwargs["update_fields"]) | {"normalized_phone"}
        with transaction.atomic():
            policy = locked_settings()
            self.validate_phone_uniqueness(policy)
            super().save(*args, **kwargs)

    contact = models.ForeignKey(Contact, on_delete=models.CASCADE, related_name="phones", verbose_name="شخص")
    phone = models.CharField(max_length=32, verbose_name="شماره تماس")
    normalized_phone = models.CharField(max_length=32, db_index=True, verbose_name="شماره نرمال‌شده")
    label = models.CharField(max_length=80, blank=True, verbose_name="عنوان")
    is_primary = models.BooleanField(default=False, verbose_name="شماره اصلی")

    class Meta:
        verbose_name = "شماره تماس"
        verbose_name_plural = "شماره‌های تماس"
        constraints = [models.UniqueConstraint(fields=["contact", "normalized_phone"], name="uq_contact_phone")]

    def __str__(self):
        return self.phone


class PropertyParty(models.Model):
    class Role(models.TextChoices):
        OWNER = "OWNER", "مالک"
        REPRESENTATIVE = "REPRESENTATIVE", "نماینده"
        OWNER_REPRESENTATIVE = "OWNER_REPRESENTATIVE", "نماینده مالک"
        TENANT = "TENANT", "مستأجر"
        OTHER = "OTHER", "سایر"

    property = models.ForeignKey("properties.Property", on_delete=models.CASCADE, related_name="contact_links", verbose_name="ملک")
    contact = models.ForeignKey(Contact, on_delete=models.CASCADE, related_name="property_links", verbose_name="شخص")
    ended_at = models.DateTimeField(null=True, blank=True, verbose_name="پایان ارتباط")
    share_percent = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True, validators=[MinValueValidator(Decimal("0")), MaxValueValidator(Decimal("100"))], verbose_name="سهم درصدی")
    role = models.CharField(max_length=30, choices=Role.choices, default=Role.OWNER, verbose_name="نقش")
    is_primary = models.BooleanField(default=False, verbose_name="شخص اصلی")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")

    class Meta:
        db_table = "crm_propertycontact"
        verbose_name = "شخص مرتبط با ملک"
        verbose_name_plural = "اشخاص مرتبط با ملک"
        constraints = [models.UniqueConstraint(fields=["property", "contact", "role"], name="uq_property_contact_role"), models.CheckConstraint(condition=models.Q(share_percent__isnull=True) | models.Q(share_percent__gte=0, share_percent__lte=100), name="ck_property_party_share_percent")]


class LeadSource(models.TextChoices):
    OWNER_REFERRAL = "OWNER_REFERRAL", "مراجعه یا تماس مالک"
    ADVISOR_NETWORK = "ADVISOR_NETWORK", "شبکه ارتباطی مشاور"
    PORTAL = "PORTAL", "پرتال و آگهی"
    DIVAR = "DIVAR", "دیوار"
    SHEYPOOR = "SHEYPOOR", "شیپور"
    REFERRAL = "REFERRAL", "معرفی"
    WALK_IN = "WALK_IN", "حضوری"
    OTHER = "OTHER", "سایر"


class CaseStatus(models.TextChoices):
    ACTIVE = "ACTIVE", "فعال"
    COMPLETED = "COMPLETED", "تکمیل‌شده"
    CLOSED = "CLOSED", "بسته"
    CANCELLED = "CANCELLED", "لغوشده"
    DUPLICATE = "DUPLICATE", "تکراری"


class LeadStatus(models.TextChoices):
    PENDING = "PENDING", "در انتظار پذیرش"
    ACCEPTED = "ACCEPTED", "پذیرفته‌شده"


class AcceptanceStatus(models.TextChoices):
    UNASSIGNED = "UNASSIGNED", "ارجاع‌نشده"
    PENDING = "PENDING", "در انتظار پذیرش مسئول"
    ACCEPTED = "ACCEPTED", "پذیرفته‌شده توسط مسئول"
    REJECTED = "REJECTED", "رد شده"
    WITHDRAWAL_PENDING = "WITHDRAWAL_PENDING", "در انتظار تصمیم انصراف"


class PropertyRegistrationRequest(NumberedModelMixin, ScopeAlias, models.Model):
    def get_lead_source_display(self):
        from apps.basics.channels import channel_label
        return channel_label("incoming", self.lead_source)

    code = models.CharField(max_length=40, unique=True, db_index=True, verbose_name="کد پرونده")
    contact = models.ForeignKey(Contact, on_delete=models.PROTECT, related_name="property_cases", verbose_name="شخص مرتبط")
    description = models.TextField(blank=True, verbose_name="شرح اولیه")
    lead_source = models.CharField(max_length=30, default=LeadSource.OWNER_REFERRAL, blank=True, verbose_name="منبع سرنخ")
    property_title = models.CharField(max_length=255, blank=True, verbose_name="عنوان ملک")
    legacy_scope_id = models.PositiveIntegerField(null=True, blank=True, editable=False)
    sales_range = models.ForeignKey("accounts.SalesRange", on_delete=models.PROTECT, null=True, blank=True, related_name="property_cases", verbose_name="رنج مسئول")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_property_cases", verbose_name="ثبت‌کننده")
    lead_status = models.CharField(max_length=20, choices=LeadStatus.choices, default=LeadStatus.PENDING, verbose_name="وضعیت پذیرش مدیر")
    lead_accepted_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="accepted_property_cases", verbose_name="پذیرنده اولیه")
    lead_auto_accepted = models.BooleanField(default=False, editable=False, verbose_name="پذیرش خودکار بر اساس تنظیمات")
    lead_accepted_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان پذیرش اولیه")
    acceptance_status = models.CharField(max_length=30, choices=AcceptanceStatus.choices, default=AcceptanceStatus.UNASSIGNED, verbose_name="وضعیت پذیرش مسئول")
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_property_cases", verbose_name="مسئول فعلی")
    case_owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="owned_property_cases")
    completed_at = models.DateTimeField(null=True, blank=True)
    completed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="completed_property_cases")
    appraisal_cycle = models.PositiveIntegerField(default=1)
    assigned_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان ارجاع")
    accepted_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان پذیرش مسئول")
    due_at = models.DateTimeField(null=True, blank=True, verbose_name="موعد انجام")
    resulting_property = models.OneToOneField("properties.Property", on_delete=models.SET_NULL, null=True, blank=True, related_name="registration_case", verbose_name="ملک حاصل")
    status = models.CharField(max_length=20, choices=CaseStatus.choices, default=CaseStatus.ACTIVE, verbose_name="وضعیت پرونده")
    status_snapshot = models.JSONField(default=dict, blank=True, verbose_name="تصویر وضعیت پیش از بستن")
    is_legacy = models.BooleanField(default=False, db_index=True, verbose_name="پرونده انتقال‌یافته از داده‌های قدیمی")
    legacy_review_status = models.CharField(max_length=20, choices=LegacyReviewStatus.choices, default=LegacyReviewStatus.NOT_REQUIRED, db_index=True, verbose_name="وضعیت بازبینی داده قدیمی")
    legacy_review_notes = models.TextField(blank=True, verbose_name="یادداشت بازبینی داده قدیمی")
    legacy_reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="reviewed_legacy_property_cases", verbose_name="بازبین داده قدیمی")
    legacy_reviewed_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان بازبینی داده قدیمی")
    duplicate_of = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="duplicates", verbose_name="پرونده اصلی")
    closure_reason = models.TextField(blank=True, verbose_name="دلیل بستن")
    version = models.PositiveIntegerField(default=1, verbose_name="نسخه")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="تاریخ بروزرسانی")

    class Meta:
        verbose_name = "پرونده ثبت ملک"
        verbose_name_plural = "پرونده‌های ثبت ملک"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["sales_range", "lead_status", "acceptance_status"]), models.Index(fields=["assigned_to", "acceptance_status"])]

    def __str__(self):
        return self.code


class UnrangedAppraisalInstruction(models.Model):
    """Explicit new one-shot commission, independent of historical/ranged cases."""
    case = models.OneToOneField(PropertyRegistrationRequest, on_delete=models.CASCADE, related_name='unranged_instruction')
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='unranged_appraisal_instructions')
    submitted_at = models.DateTimeField(null=True, blank=True)
    submitted_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name='submitted_unranged_appraisals')


class UnrangedAppraisalRequirement(models.Model):
    instruction = models.ForeignKey(UnrangedAppraisalInstruction, on_delete=models.CASCADE, related_name='requirements')
    deal_type_version = models.ForeignKey('basics.DealTypeVersion', on_delete=models.PROTECT, related_name='unranged_appraisal_requirements')

    class Meta:
        constraints = [models.UniqueConstraint(fields=['instruction', 'deal_type_version'], name='uq_unranged_appraisal_version')]


class AppraisalCycle(models.Model):
    case = models.ForeignKey(PropertyRegistrationRequest, on_delete=models.CASCADE, related_name="cycles")
    number = models.PositiveIntegerField()
    appraiser = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    case_owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="owned_appraisal_cycles")
    due_at = models.DateTimeField(null=True)
    started_at = models.DateTimeField(default=timezone.now)
    completed_at = models.DateTimeField(null=True)
    reason = models.TextField(blank=True)
    snapshot = models.JSONField(default=dict, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["case", "number"], name="uq_appraisal_cycle")]




class PropertyAppraisal(models.Model):
    registration_request = models.OneToOneField(PropertyRegistrationRequest, on_delete=models.CASCADE, related_name="appraisal", verbose_name="پرونده ثبت ملک")
    property = models.ForeignKey("properties.Property", on_delete=models.CASCADE, null=True, blank=True, related_name="structured_appraisals", verbose_name="ملک")
    findings = models.JSONField(default=dict, blank=True, verbose_name="یافته‌های کارشناسی")
    report_text = models.TextField(blank=True, verbose_name="گزارش کارشناسی")
    visit_notes = models.TextField(blank=True, verbose_name="توضیحات بازدید")
    is_complete = models.BooleanField(default=False, verbose_name="کارشناسی کامل است")
    archived_reports = models.JSONField(default=list, blank=True, verbose_name="گزارش‌های بایگانی‌شده قبلی")
    version = models.PositiveIntegerField(default=1, verbose_name="نسخه")
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="updated_appraisals", verbose_name="آخرین ویرایش‌کننده")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="تاریخ بروزرسانی")

    class Meta:
        verbose_name = "گزارش کارشناسی ساخت‌یافته"
        verbose_name_plural = "گزارش‌های کارشناسی ساخت‌یافته"


class PropertyReview(models.Model):
    class Decision(models.TextChoices):
        PENDING = "PENDING", "در انتظار تصمیم"
        APPROVED = "APPROVED", "تأیید شده"
        CHANGES_REQUIRED = "CHANGES_REQUIRED", "نیازمند اصلاح"

    property = models.ForeignKey("properties.Property", on_delete=models.CASCADE, related_name="reviews", verbose_name="ملک")
    registration_request = models.ForeignKey(PropertyRegistrationRequest, on_delete=models.SET_NULL, null=True, blank=True, related_name="property_reviews", verbose_name="پرونده ثبت ملک")
    submitted_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="submitted_property_reviews", verbose_name="ارسال‌کننده")
    submitted_at = models.DateTimeField(auto_now_add=True, verbose_name="زمان ارسال")
    version = models.PositiveIntegerField(verbose_name="نسخه ارسالی")
    snapshot = models.JSONField(default=dict, blank=True, verbose_name="تصویر ملک هنگام ارسال")
    appraisal_snapshot = models.JSONField(default=dict, blank=True, verbose_name="تصویر کارشناسی هنگام ارسال")
    decision = models.CharField(max_length=20, choices=Decision.choices, default=Decision.PENDING, verbose_name="تصمیم")
    reason = models.TextField(blank=True, verbose_name="دلیل")
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="decided_property_reviews", verbose_name="بررسی‌کننده")
    reviewed_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان تصمیم")

    class Meta:
        verbose_name = "بررسی ملک"
        verbose_name_plural = "بررسی‌های ملک"
        ordering = ["-submitted_at"]
        constraints = [models.UniqueConstraint(fields=["property", "version"], name="uq_property_review_version")]


class AssignmentHistory(models.Model):
    class SubjectType(models.TextChoices):
        PROPERTY_CASE = "PROPERTY_CASE", "پرونده ملک"
        INQUIRY = "INQUIRY", "درخواست متقاضی"

    class Action(models.TextChoices):
        ASSIGNED = "ASSIGNED", "ارجاع"
        ACCEPTED = "ACCEPTED", "پذیرش"
        REJECTED = "REJECTED", "رد ارجاع"
        REASSIGNED = "REASSIGNED", "تغییر مسئول"
        WITHDRAWAL_REQUESTED = "WITHDRAWAL_REQUESTED", "درخواست انصراف"
        WITHDRAWAL_APPROVED = "WITHDRAWAL_APPROVED", "تأیید انصراف"
        WITHDRAWAL_REJECTED = "WITHDRAWAL_REJECTED", "رد انصراف"
        EXTENSION_REQUESTED = "EXTENSION_REQUESTED", "درخواست تمدید"
        EXTENSION_APPROVED = "EXTENSION_APPROVED", "تأیید تمدید"
        EXTENSION_REJECTED = "EXTENSION_REJECTED", "رد تمدید"
        SCOPE_TRANSFERRED = "SCOPE_TRANSFERRED", "انتقال رنج"

    responsibility = models.CharField(max_length=20, default="APPRAISER", choices=[("APPRAISER", "کارشناس"), ("CASE_OWNER", "مسئول پرونده")])
    subject_type = models.CharField(max_length=20, choices=SubjectType.choices, verbose_name="نوع موضوع")
    property_case = models.ForeignKey(PropertyRegistrationRequest, on_delete=models.CASCADE, null=True, blank=True, related_name="assignment_history", verbose_name="پرونده ملک")
    inquiry = models.ForeignKey("crm.Inquiry", on_delete=models.CASCADE, null=True, blank=True, related_name="assignment_history", verbose_name="درخواست متقاضی")
    action = models.CharField(max_length=30, choices=Action.choices, verbose_name="رویداد")
    from_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="assignment_history_from", verbose_name="مسئول قبلی")
    to_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="assignment_history_to", verbose_name="مسئول جدید")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="assignment_actions", verbose_name="انجام‌دهنده")
    reason = models.TextField(blank=True, verbose_name="دلیل")
    old_due_at = models.DateTimeField(null=True, blank=True, verbose_name="موعد قبلی")
    new_due_at = models.DateTimeField(null=True, blank=True, verbose_name="موعد جدید")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="زمان ثبت")

    class Meta:
        verbose_name = "سابقه ارجاع"
        verbose_name_plural = "سوابق ارجاع"
        ordering = ["-created_at"]


class AssignmentRescheduleRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "در انتظار تصمیم"
        APPROVED = "APPROVED", "تأیید شده"
        REJECTED = "REJECTED", "رد شده"
        CANCELLED = "CANCELLED", "لغو شده"

    property_case = models.ForeignKey(PropertyRegistrationRequest, on_delete=models.CASCADE, null=True, blank=True, related_name="reschedule_requests", verbose_name="پرونده ملک")
    inquiry = models.ForeignKey("crm.Inquiry", on_delete=models.CASCADE, null=True, blank=True, related_name="reschedule_requests", verbose_name="درخواست متقاضی")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, verbose_name="وضعیت")
    requested_due_at = models.DateTimeField(verbose_name="موعد پیشنهادی")
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="requested_reschedules", verbose_name="درخواست‌کننده")
    requested_at = models.DateTimeField(auto_now_add=True, verbose_name="زمان درخواست")
    reason = models.TextField(verbose_name="دلیل")
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="decided_reschedules", verbose_name="تصمیم‌گیرنده")
    decided_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان تصمیم")
    decision_reason = models.TextField(blank=True, verbose_name="دلیل تصمیم")

    class Meta:
        verbose_name = "درخواست تمدید موعد"
        verbose_name_plural = "درخواست‌های تمدید موعد"
        ordering = ["-requested_at"]


class ConsultantWithdrawalRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "در انتظار تصمیم"
        APPROVED = "APPROVED", "تأیید شده"
        REJECTED = "REJECTED", "رد شده"
        CANCELLED = "CANCELLED", "لغو شده"

    property_case = models.ForeignKey(PropertyRegistrationRequest, on_delete=models.CASCADE, null=True, blank=True, related_name="withdrawal_requests", verbose_name="پرونده ملک")
    inquiry = models.ForeignKey("crm.Inquiry", on_delete=models.CASCADE, null=True, blank=True, related_name="withdrawal_requests", verbose_name="درخواست متقاضی")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, verbose_name="وضعیت")
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="requested_withdrawals", verbose_name="درخواست‌کننده")
    requested_at = models.DateTimeField(auto_now_add=True, verbose_name="زمان درخواست")
    reason = models.TextField(verbose_name="دلیل")
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="decided_withdrawals", verbose_name="تصمیم‌گیرنده")
    decided_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان تصمیم")
    decision_reason = models.TextField(blank=True, verbose_name="دلیل تصمیم")

    class Meta:
        verbose_name = "درخواست انصراف مسئول"
        verbose_name_plural = "درخواست‌های انصراف مسئول"
        ordering = ["-requested_at"]


class Inquiry(NumberedModelMixin, ScopeAlias, models.Model):
    code = models.CharField(max_length=40, unique=True, db_index=True, verbose_name="کد درخواست")
    contact = models.ForeignKey(Contact, on_delete=models.PROTECT, related_name="inquiries", verbose_name="متقاضی")
    description = models.TextField(blank=True, verbose_name="شرح اولیه")
    legacy_scope_id = models.PositiveIntegerField(null=True, blank=True, editable=False)
    sales_range = models.ForeignKey("accounts.SalesRange", on_delete=models.PROTECT, null=True, blank=True, related_name="inquiries", verbose_name="رنج مسئول")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_inquiries", verbose_name="ثبت‌کننده")
    lead_status = models.CharField(max_length=20, choices=LeadStatus.choices, default=LeadStatus.PENDING, verbose_name="وضعیت پذیرش مدیر")
    lead_accepted_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="accepted_inquiries", verbose_name="پذیرنده اولیه")
    lead_auto_accepted = models.BooleanField(default=False, editable=False, verbose_name="پذیرش خودکار بر اساس تنظیمات")
    lead_accepted_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان پذیرش اولیه")
    acceptance_status = models.CharField(max_length=30, choices=AcceptanceStatus.choices, default=AcceptanceStatus.UNASSIGNED, verbose_name="وضعیت پذیرش مسئول")
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_inquiries", verbose_name="مسئول فعلی")
    assigned_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان ارجاع")
    accepted_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان پذیرش مسئول")
    due_at = models.DateTimeField(null=True, blank=True, verbose_name="موعد انجام")
    needs_confirmed_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان تأیید نیاز")
    status = models.CharField(max_length=20, choices=CaseStatus.choices, default=CaseStatus.ACTIVE, verbose_name="وضعیت درخواست")
    duplicate_of = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="duplicates", verbose_name="درخواست اصلی")
    closure_reason = models.TextField(blank=True, verbose_name="دلیل بستن")
    version = models.PositiveIntegerField(default=1, verbose_name="نسخه")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="تاریخ بروزرسانی")

    class Meta:
        verbose_name = "درخواست متقاضی"
        verbose_name_plural = "درخواست‌های متقاضی"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["sales_range", "lead_status", "acceptance_status"]), models.Index(fields=["assigned_to", "acceptance_status"])]

    def __str__(self):
        return self.code


class InquiryPreference(models.Model):
    inquiry = models.ForeignKey(Inquiry, on_delete=models.CASCADE, related_name="preferences", verbose_name="درخواست متقاضی")
    deal_type = models.ForeignKey("basics.DealType", on_delete=models.PROTECT, related_name="inquiry_preferences", verbose_name="نوع معامله")
    deal_type_version = models.ForeignKey("basics.DealTypeVersion", on_delete=models.PROTECT, null=True, blank=True, related_name="inquiry_preferences", verbose_name="نسخه نوع معامله")
    min_amount = models.DecimalField(max_digits=18, decimal_places=0, null=True, blank=True, verbose_name="حداقل مبلغ")
    max_amount = models.DecimalField(max_digits=18, decimal_places=0, null=True, blank=True, verbose_name="حداکثر مبلغ")
    max_deposit = models.DecimalField(max_digits=18, decimal_places=0, null=True, blank=True, verbose_name="حداکثر ودیعه")
    max_monthly_rent = models.DecimalField(max_digits=18, decimal_places=0, null=True, blank=True, verbose_name="حداکثر اجاره ماهانه")
    min_area = models.PositiveIntegerField(null=True, blank=True, verbose_name="حداقل متراژ")
    max_area = models.PositiveIntegerField(null=True, blank=True, verbose_name="حداکثر متراژ")
    criteria = models.JSONField(default=dict, blank=True, verbose_name="شروط و معیارها")
    districts = models.ManyToManyField("basics.District", blank=True, related_name="inquiry_preferences", verbose_name="مناطق مطلوب")
    property_types = models.ManyToManyField("basics.PropertyType", blank=True, related_name="inquiry_preferences", verbose_name="انواع ملک مطلوب")

    class Meta:
        verbose_name = "نیاز و بودجه متقاضی"
        verbose_name_plural = "نیازها و بودجه‌های متقاضی"



class Introduction(models.Model):
    class Status(models.TextChoices):
        OPEN = "OPEN", "باز"
        CLOSED = "CLOSED", "بسته"

    class Interest(models.TextChoices):
        UNKNOWN = "UNKNOWN", "بی‌پاسخ"
        INTERESTED = "INTERESTED", "علاقه‌مند"
        NOT_INTERESTED = "NOT_INTERESTED", "بدون علاقه"

    inquiry = models.ForeignKey(Inquiry, on_delete=models.CASCADE, related_name="introductions", verbose_name="درخواست متقاضی")
    property_file = models.ForeignKey("listings.PropertyFile", on_delete=models.PROTECT, db_column="listing_id", related_name="introductions", verbose_name="فایل")
    preference = models.ForeignKey(InquiryPreference, null=True, blank=True, on_delete=models.SET_NULL, related_name="introductions", editable=False)
    preference_id_snapshot = models.PositiveBigIntegerField(null=True, blank=True, editable=False)
    introduced_terms_snapshot = models.JSONField(default=dict, blank=True, verbose_name="تصویر شرایط هنگام معرفی")
    introduced_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_introductions", verbose_name="معرفی‌کننده")
    buyer_consultant = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="buyer_introductions", verbose_name="مشاور متقاضی")
    seller_consultant = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="seller_introductions", verbose_name="مشاور ملک")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN, verbose_name="وضعیت")
    customer_interest = models.CharField(max_length=20, choices=Interest.choices, default=Interest.UNKNOWN, verbose_name="علاقه متقاضی")
    feedback = models.TextField(blank=True, verbose_name="بازخورد")
    rejection_reason = models.TextField(blank=True, verbose_name="دلیل رد")
    version = models.PositiveIntegerField(default=1, verbose_name="نسخه")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="تاریخ بروزرسانی")

    def __init__(self, *args, **kwargs):
        if "listing" in kwargs:
            kwargs["property_file"] = kwargs.pop("listing")
        super().__init__(*args, **kwargs)

    def save(self, *args, **kwargs):
        if self._state.adding and self.preference_id_snapshot is None:
            if self.preference_id:
                self.preference_id_snapshot = self.preference_id
            elif self.inquiry_id and self.property_file_id:
                # Legacy callers are safe only when the need identity is unique.
                ids = list(InquiryPreference.objects.filter(inquiry_id=self.inquiry_id,
                    deal_type_id=self.property_file.deal_type_id).values_list('pk', flat=True)[:2])
                if len(ids) == 1:
                    self.preference_id = self.preference_id_snapshot = ids[0]
        super().save(*args, **kwargs)

    @property
    def listing(self):
        return self.property_file

    @listing.setter
    def listing(self, value):
        self.property_file = value

    class Meta:
        verbose_name = "معرفی فایل"
        verbose_name_plural = "معرفی‌های فایل"
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["inquiry", "preference_id_snapshot", "property_file"], condition=models.Q(status="OPEN"), nulls_distinct=False, name="uq_open_introduction_need_file")]


class Viewing(models.Model):
    class Result(models.TextChoices):
        PENDING = "PENDING", "در انتظار نتیجه"
        CANCELLED = "CANCELLED", "لغوشده"
        INTERESTED = "INTERESTED", "مورد پسند"
        NOT_INTERESTED = "NOT_INTERESTED", "مورد پسند نیست"

    introduction = models.ForeignKey(Introduction, on_delete=models.CASCADE, related_name="viewings", verbose_name="معرفی")
    scheduled_at = models.DateTimeField(verbose_name="زمان بازدید")
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_viewings", verbose_name="مسئول بازدید")
    companion_id = models.PositiveIntegerField(null=True, blank=True, verbose_name="شناسه همراه")
    result = models.CharField(max_length=20, choices=Result.choices, default=Result.PENDING, verbose_name="نتیجه")
    notes = models.TextField(blank=True, verbose_name="یادداشت نتیجه")
    task = models.ForeignKey("tasks.Task", on_delete=models.SET_NULL, null=True, blank=True, related_name="viewings", verbose_name="وظیفه مرتبط")
    completed_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان ثبت نتیجه")
    cancelled_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان لغو")
    cancellation_reason = models.TextField(blank=True, verbose_name="دلیل لغو")
    reschedule_history = models.JSONField(default=list, blank=True, verbose_name="سابقه تغییر زمان")
    version = models.PositiveIntegerField(default=1, verbose_name="نسخه")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="تاریخ بروزرسانی")

    class Meta:
        verbose_name = "بازدید مشتری"
        verbose_name_plural = "بازدیدهای مشتری"
        ordering = ["scheduled_at"]


class Deal(models.Model):
    class Stage(models.TextChoices):
        NEGOTIATION = "NEGOTIATION", "مذاکره"
        AGREED = "AGREED", "توافق‌شده"
        CONTRACT = "CONTRACT", "تنظیم قرارداد"
        LOST = "LOST", "ناموفق"
        FINALIZED = "FINALIZED", "نهایی‌شده"

    introduction = models.ForeignKey(Introduction, on_delete=models.PROTECT, related_name="deals", verbose_name="معرفی")
    viewing = models.ForeignKey(Viewing, on_delete=models.PROTECT, null=True, blank=True, related_name="deals", verbose_name="بازدید مبنا")
    property_file = models.ForeignKey("listings.PropertyFile", on_delete=models.PROTECT, db_column="listing_id", related_name="deals", verbose_name="فایل")
    inquiry = models.ForeignKey(Inquiry, on_delete=models.PROTECT, related_name="deals", verbose_name="درخواست متقاضی")
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_deals", verbose_name="مسئول مذاکره")
    deal_type_version = models.ForeignKey("basics.DealTypeVersion", on_delete=models.PROTECT, null=True, blank=True, related_name="deals", verbose_name="نسخه نوع معامله")
    stage = models.CharField(max_length=20, choices=Stage.choices, default=Stage.NEGOTIATION, verbose_name="مرحله")
    result_only = models.BooleanField(default=False, editable=False, verbose_name="نتیجه بدون قرارداد")
    result_notes = models.TextField(blank=True, verbose_name="توضیحات نتیجه")
    closure_reason = models.TextField(blank=True, verbose_name="دلیل عدم توافق")
    meeting_at = models.DateTimeField(null=True, blank=True, verbose_name="شروع جلسه مذاکره")
    meeting_ends_at = models.DateTimeField(null=True, blank=True, verbose_name="پایان جلسه مذاکره")
    started_at = models.DateTimeField(auto_now_add=True, verbose_name="زمان شروع")
    closed_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان بستن")
    version = models.PositiveIntegerField(default=1, verbose_name="نسخه")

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
        verbose_name = "پرونده مذاکره"
        verbose_name_plural = "پرونده‌های مذاکره"
        ordering = ["-started_at"]


class DealParticipant(models.Model):
    deal = models.ForeignKey(Deal, on_delete=models.CASCADE, related_name="participants", verbose_name="پرونده مذاکره")
    contact = models.ForeignKey(Contact, on_delete=models.PROTECT, related_name="deal_participations", verbose_name="شخص")
    participant_role = models.CharField(max_length=64, verbose_name="نقش در معامله")
    is_primary = models.BooleanField(default=False, verbose_name="طرف اصلی")

    class Meta:
        verbose_name = "طرف مذاکره"
        verbose_name_plural = "طرفین مذاکره"
        constraints = [models.UniqueConstraint(fields=["deal", "contact", "participant_role"], name="uq_deal_participant")]


class ContractVersionConfiguration(models.Model):
    result_only = models.BooleanField(default=False, verbose_name="فقط ثبت نتیجه")
    deal_type_version = models.OneToOneField("basics.DealTypeVersion", on_delete=models.CASCADE, related_name="contract_configuration", verbose_name="نسخه معامله")
    layout = models.JSONField(default=dict, verbose_name="ساختار فرم قرارداد")
    general_terms = models.JSONField(default=dict, blank=True, verbose_name="بندهای عمومی نسخه")
    revision = models.PositiveIntegerField(default=1, verbose_name="نسخه تنظیمات")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "تنظیمات قرارداد نسخه معامله"
        verbose_name_plural = "تنظیمات قرارداد نسخه‌های معامله"


class ContractTermsTemplate(models.Model):
    deal_type = models.OneToOneField("basics.DealType", on_delete=models.PROTECT, related_name="contract_terms_template", verbose_name="نوع معامله")
    title = models.CharField(max_length=200, verbose_name="عنوان الگو")
    body = models.TextField(max_length=50000, verbose_name="بندهای عمومی قرارداد", help_text="متن مصوب مجموعه؛ هر بند در یک خط. فقط قراردادهای جدید از تغییرات استفاده می‌کنند.")
    body_document = models.JSONField(default=dict, blank=True, verbose_name="متن قالب‌بندی‌شده")
    section_templates = models.JSONField(default=dict, blank=True, verbose_name="متن بخش‌های مخصوص معامله")
    is_active = models.BooleanField(default=True, verbose_name="استفاده در قراردادهای جدید")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="آخرین ویرایش")

    class Meta:
        verbose_name = "الگوی شرایط عمومی قرارداد"
        verbose_name_plural = "الگوهای شرایط عمومی قرارداد"

    def clean(self):
        super().clean()
        if self.deal_type_id:
            from .services.contract_layout import validate_section_templates, layout_for_version
            version = self.deal_type.versions.filter(status="PUBLISHED").order_by("-version_number").first()
            validate_section_templates(None, self.section_templates, layout_for_version(version) if version else None)

    def __str__(self):
        return self.title


class Contract(NumberedModelMixin, models.Model):
    business_number_field = "contract_number"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "پیش‌نویس"
        SIGNING = "SIGNING", "در حال امضا"
        FINALIZED = "FINALIZED", "قطعی"
        CANCELLED = "CANCELLED", "لغوشده"

    deal = models.ForeignKey(Deal, on_delete=models.PROTECT, related_name="contracts", verbose_name="پرونده مذاکره")
    display_name = models.CharField(max_length=100, blank=True, verbose_name="نام نمایشی قرارداد")
    contract_number = models.CharField(max_length=60, unique=True, db_index=True, verbose_name="شماره قرارداد")
    deal_type_version = models.ForeignKey("basics.DealTypeVersion", on_delete=models.PROTECT, null=True, blank=True, related_name="contracts", verbose_name="نسخه نوع معامله")
    terms_schema_snapshot = models.JSONField(default=dict, blank=True, verbose_name="تعریف ثابت شرایط مالی")
    details_schema_snapshot = models.JSONField(default=dict, blank=True, verbose_name="تعریف ثابت فرم قرارداد")
    contract_details = models.JSONField(default=dict, blank=True, verbose_name="جزئیات اختصاصی و ملک قرارداد")
    payment_schedule = models.JSONField(default=list, blank=True, verbose_name="جدول تعهدات پرداخت")
    registration_details = models.JSONField(default=dict, blank=True, verbose_name="مشخصات ثبتی قرارداد")
    subject_text = models.TextField(max_length=50000, blank=True, verbose_name="متن موضوع قرارداد")
    content_documents = models.JSONField(default=dict, blank=True, verbose_name="قالب‌بندی شرایط قرارداد")
    specific_terms = models.TextField(max_length=50000, blank=True, verbose_name="شرایط اختصاصی قرارداد")
    payment_terms = models.TextField(max_length=10000, blank=True, verbose_name="نحوه و شرایط پرداخت")
    content_history = models.JSONField(default=list, blank=True, verbose_name="تاریخچه متن شرایط")
    general_terms_snapshot = models.JSONField(default=dict, blank=True, verbose_name="نسخه ثابت بندهای عمومی")
    terms_snapshot = models.JSONField(default=dict, blank=True, verbose_name="تصویر شرایط قرارداد")
    terms_history = models.JSONField(default=list, blank=True, verbose_name="تاریخچه شرایط قرارداد")
    sale_price = models.DecimalField(max_digits=18, decimal_places=0, null=True, blank=True, verbose_name="مبلغ فروش")
    deposit = models.DecimalField(max_digits=18, decimal_places=0, null=True, blank=True, verbose_name="مبلغ ودیعه")
    monthly_rent = models.DecimalField(max_digits=18, decimal_places=0, null=True, blank=True, verbose_name="اجاره ماهانه")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, verbose_name="وضعیت")
    cancellation_reason = models.TextField(max_length=2000, blank=True, verbose_name="دلیل لغو پیش‌نویس")
    cancelled_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان لغو")
    cancelled_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="cancelled_contracts", verbose_name="لغوکننده")
    signed_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان تکمیل امضاها")
    effective_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان اثر")
    finalized_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان قطعی‌سازی")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_contracts", verbose_name="ایجادکننده")
    finalized_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="finalized_contracts", verbose_name="قطعی‌کننده")
    version = models.PositiveIntegerField(default=1, verbose_name="نسخه")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="تاریخ بروزرسانی")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["deal"], condition=~models.Q(status="CANCELLED"), name="uq_active_contract_per_deal")]
        verbose_name = "قرارداد"
        verbose_name_plural = "قراردادها"
        ordering = ["-created_at"]


class ContractParty(models.Model):
    contract = models.ForeignKey(Contract, on_delete=models.CASCADE, related_name="parties", verbose_name="قرارداد")
    contact = models.ForeignKey(Contact, on_delete=models.PROTECT, related_name="contract_parties", verbose_name="شخص")
    party_role = models.CharField(max_length=64, verbose_name="نقش در قرارداد")
    identity_snapshot = models.JSONField(default=dict, blank=True, verbose_name="تصویر هویت هنگام تنظیم")

    class Meta:
        verbose_name = "طرف قرارداد"
        verbose_name_plural = "طرفین قرارداد"
        constraints = [models.UniqueConstraint(fields=["contract", "contact", "party_role"], name="uq_contract_party")]


class ContractRepresentation(models.Model):
    principal = models.ForeignKey(ContractParty, on_delete=models.CASCADE, related_name='representation_links')
    representative = models.ForeignKey(ContractParty, on_delete=models.CASCADE, related_name='authority_links')
    authority = models.TextField()
    signature_policy = models.CharField(max_length=20, choices=[('principal', 'امضای اصیل'), ('representative', 'امضای نماینده'), ('both', 'امضای هر دو')], default='principal')

    class Meta:
        constraints = [models.UniqueConstraint(fields=['principal', 'representative'], name='uq_contract_representation')]


class ContractSignature(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "در انتظار امضا"
        SIGNED = "SIGNED", "امضا شده"

    contract_party = models.OneToOneField(ContractParty, on_delete=models.CASCADE, related_name="signature", verbose_name="طرف قرارداد")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, verbose_name="وضعیت")
    signed_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان امضا")
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="recorded_signatures", verbose_name="ثبت‌کننده")

    class Meta:
        verbose_name = "امضای قرارداد"
        verbose_name_plural = "امضاهای قرارداد"


class ContractAttachment(models.Model):
    contract = models.ForeignKey(Contract, on_delete=models.CASCADE, related_name="attachments", verbose_name="قرارداد")
    document_type = models.CharField(max_length=80, blank=True, verbose_name="نوع مدرک")
    file = models.FileField(upload_to="contracts/attachments/", null=True, blank=True, verbose_name="فایل")
    filename = models.CharField(max_length=255, blank=True, verbose_name="نام فایل")
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="uploaded_contract_attachments", verbose_name="بارگذاری‌کننده")
    uploaded_at = models.DateTimeField(auto_now_add=True, verbose_name="زمان بارگذاری")

    class Meta:
        verbose_name = "پیوست قرارداد"
        verbose_name_plural = "پیوست‌های قرارداد"
        ordering = ["-uploaded_at"]


class ContractAmendment(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "پیش‌نویس"
        APPROVED = "APPROVED", "تأیید شده"

    contract = models.ForeignKey(Contract, on_delete=models.CASCADE, related_name="amendments", verbose_name="قرارداد")
    amendment_number = models.PositiveIntegerField(verbose_name="شماره اصلاحیه")
    reason = models.TextField(verbose_name="دلیل")
    previous_terms_snapshot = models.JSONField(default=dict, blank=True, verbose_name="شرایط قبلی")
    new_terms_snapshot = models.JSONField(default=dict, blank=True, verbose_name="شرایط جدید")
    effective_at = models.DateTimeField(null=True, blank=True, verbose_name="زمان اثر")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, verbose_name="وضعیت")
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_amendments", verbose_name="تأییدکننده")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")

    class Meta:
        verbose_name = "اصلاحیه قرارداد"
        verbose_name_plural = "اصلاحیه‌های قرارداد"
        ordering = ["amendment_number"]
        constraints = [models.UniqueConstraint(fields=["contract", "amendment_number"], name="uq_contract_amendment_number")]


class CommissionPolicyVersion(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "پیش‌نویس"
        PUBLISHED = "PUBLISHED", "منتشرشده"
        ARCHIVED = "ARCHIVED", "بایگانی‌شده"

    class CalculationMethod(models.TextChoices):
        PERCENT = "PERCENT", "درصدی"
        FLAT = "FLAT", "مبلغ ثابت"

    name = models.CharField(max_length=160, verbose_name="نام سیاست")
    deal_type = models.ForeignKey("basics.DealType", on_delete=models.PROTECT, related_name="commission_policies", verbose_name="نوع معامله")
    version_number = models.PositiveIntegerField(verbose_name="شماره نسخه")
    calculation_method = models.CharField(max_length=20, choices=CalculationMethod.choices, verbose_name="روش محاسبه")
    parameters = models.JSONField(default=dict, blank=True, verbose_name="پارامترهای محاسبه")
    rounding_rule = models.CharField(max_length=80, blank=True, verbose_name="قاعده گرد کردن")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, verbose_name="وضعیت")
    effective_from = models.DateTimeField(null=True, blank=True, verbose_name="اثر از")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_commission_policies", verbose_name="ایجادکننده")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")

    class Meta:
        verbose_name = "نسخه سیاست کمیسیون"
        verbose_name_plural = "نسخه‌های سیاست کمیسیون"
        ordering = ["name", "version_number"]
        constraints = [models.UniqueConstraint(fields=["deal_type", "version_number"], name="uq_policy_deal_type_version")]


class Commission(models.Model):
    class Status(models.TextChoices):
        CANCELLED = "CANCELLED", "لغوشده"
        PENDING = "PENDING", "در انتظار تأیید"
        APPROVED = "APPROVED", "تأیید شده"
        PARTIALLY_PAID = "PARTIALLY_PAID", "وصول جزئی"
        PAID = "PAID", "تسویه‌شده"

    contract = models.ForeignKey(Contract, on_delete=models.PROTECT, null=True, blank=True, related_name="commissions", verbose_name="قرارداد")
    result_deal = models.OneToOneField(Deal, on_delete=models.PROTECT, null=True, blank=True, related_name="result_commission", verbose_name="نتیجه موفق")
    debtor_contact = models.ForeignKey(Contact, on_delete=models.PROTECT, null=True, blank=True, related_name="commissions", verbose_name="بدهکار")
    policy_version = models.ForeignKey(CommissionPolicyVersion, on_delete=models.PROTECT, null=True, blank=True, related_name="commissions", verbose_name="نسخه سیاست")
    calculation_snapshot = models.JSONField(default=dict, blank=True, verbose_name="تصویر محاسبه")
    calculated_amount = models.DecimalField(max_digits=18, decimal_places=0, default=0, verbose_name="مبلغ محاسبه‌شده")
    adjustment_amount = models.DecimalField(max_digits=18, decimal_places=0, default=0, verbose_name="مبلغ تعدیل")
    final_amount = models.DecimalField(max_digits=18, decimal_places=0, default=0, verbose_name="مبلغ نهایی")
    adjustment_reason = models.TextField(blank=True, verbose_name="دلیل تعدیل")
    due_at = models.DateTimeField(null=True, blank=True, verbose_name="سررسید")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, verbose_name="وضعیت")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="تاریخ بروزرسانی")

    class Meta:
        verbose_name = "مطالبه کمیسیون"
        verbose_name_plural = "مطالبات کمیسیون"
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["contract", "debtor_contact"], condition=~models.Q(status="CANCELLED"), name="uq_commission_contract_debtor"),
                       models.CheckConstraint(condition=(models.Q(contract__isnull=False, result_deal__isnull=True, debtor_contact__isnull=False) | models.Q(contract__isnull=True, result_deal__isnull=False)), name="commission_exactly_one_source")]


class CommissionShare(models.Model):
    class BeneficiaryType(models.TextChoices):
        USER = "USER", "کاربر"
        COMPANY = "COMPANY", "مجموعه"
        ROLE = "ROLE", "سهم جمعی نقش"

    class Status(models.TextChoices):
        PENDING = "PENDING", "در انتظار تأیید"
        APPROVED = "APPROVED", "تأیید شده"
        PARTIALLY_PAID = "PARTIALLY_PAID", "پرداخت جزئی"
        PAID = "PAID", "پرداخت‌شده"

    commission = models.ForeignKey(Commission, on_delete=models.CASCADE, related_name="shares", verbose_name="مطالبه کمیسیون")
    beneficiary_type = models.CharField(max_length=20, choices=BeneficiaryType.choices, default=BeneficiaryType.USER, verbose_name="نوع ذی‌نفع")
    beneficiary_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="commission_shares", verbose_name="ذی‌نفع")
    beneficiary_role = models.CharField(max_length=40, blank=True, verbose_name="نقش ذی‌نفع جمعی")
    share_percent = models.DecimalField(max_digits=7, decimal_places=2, null=True, blank=True, verbose_name="درصد سهم")
    amount = models.DecimalField(max_digits=18, decimal_places=0, default=0, verbose_name="مبلغ سهم")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, verbose_name="وضعیت")

    class Meta:
        verbose_name = "سهم کمیسیون"
        verbose_name_plural = "سهم‌های کمیسیون"
        ordering = ["id"]


class Payment(models.Model):
    class Direction(models.TextChoices):
        IN = "IN", "دریافت"
        OUT = "OUT", "پرداخت"

    class Status(models.TextChoices):
        CONFIRMED = "CONFIRMED", "تأیید شده"
        REVERSED = "REVERSED", "برگشت‌خورده"

    direction = models.CharField(max_length=10, choices=Direction.choices, verbose_name="جهت")
    contact = models.ForeignKey(Contact, on_delete=models.PROTECT, null=True, blank=True, related_name="payments", verbose_name="شخص")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="payments", verbose_name="کاربر")
    amount = models.DecimalField(max_digits=18, decimal_places=0, verbose_name="مبلغ")
    paid_at = models.DateTimeField(verbose_name="زمان پرداخت")
    method = models.CharField(max_length=80, blank=True, verbose_name="روش پرداخت")
    reference_number = models.CharField(max_length=120, blank=True, db_index=True, verbose_name="شماره مرجع")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.CONFIRMED, verbose_name="وضعیت")
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="recorded_payments", verbose_name="ثبت‌کننده")
    reversal_of = models.OneToOneField("self", on_delete=models.PROTECT, null=True, blank=True, related_name="reversal", verbose_name="سند برگشتی از")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")

    class Meta:
        verbose_name = "وجه"
        verbose_name_plural = "وجوه"
        ordering = ["-paid_at"]


class PaymentAllocation(models.Model):
    payment = models.ForeignKey(Payment, on_delete=models.CASCADE, related_name="allocations", verbose_name="وجه")
    commission = models.ForeignKey(Commission, on_delete=models.PROTECT, null=True, blank=True, related_name="allocations", verbose_name="مطالبه کمیسیون")
    commission_share = models.ForeignKey(CommissionShare, on_delete=models.PROTECT, null=True, blank=True, related_name="allocations", verbose_name="سهم کمیسیون")
    amount = models.DecimalField(max_digits=18, decimal_places=0, verbose_name="مبلغ تخصیص")

    class Meta:
        verbose_name = "تخصیص وجه"
        verbose_name_plural = "تخصیص‌های وجه"
        ordering = ["id"]


class StageTransitionHistory(models.Model):
    subject_type = models.CharField(max_length=40, db_index=True, verbose_name="نوع موضوع")
    subject_id = models.PositiveIntegerField(db_index=True, verbose_name="شناسه موضوع")
    from_stage = models.CharField(max_length=60, blank=True, verbose_name="مرحله قبلی")
    to_stage = models.CharField(max_length=60, blank=True, verbose_name="مرحله جدید")
    reason = models.TextField(blank=True, verbose_name="دلیل")
    changed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="stage_transitions", verbose_name="انجام‌دهنده")
    changed_at = models.DateTimeField(auto_now_add=True, verbose_name="زمان تغییر")
    operation_id = models.CharField(max_length=80, blank=True, db_index=True, verbose_name="شناسه عملیات")

    class Meta:
        verbose_name = "سابقه تغییر مرحله"
        verbose_name_plural = "سوابق تغییر مرحله"
        ordering = ["-changed_at"]


class CommandReceipt(models.Model):
    idempotency_key = models.CharField(max_length=120, verbose_name="کلید تکرار امن")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="command_receipts", verbose_name="انجام‌دهنده")
    action = models.CharField(max_length=80, verbose_name="فرمان")
    request_hash = models.CharField(max_length=64, verbose_name="هش درخواست")
    result = models.JSONField(default=dict, blank=True, verbose_name="نتیجه")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="زمان ثبت")

    class Meta:
        verbose_name = "رسید فرمان"
        verbose_name_plural = "رسیدهای فرمان"
        constraints = [models.UniqueConstraint(fields=["actor", "action", "idempotency_key"], name="uq_command_receipt")]


class WorkflowSettings(models.Model):
    staff_ai_refresh_hours = models.PositiveIntegerField(default=1, validators=[MinValueValidator(1), MaxValueValidator(720)], verbose_name="فاصله تحلیل مجدد کارمندان (ساعت)")
    listing_sms_title_template = models.CharField(max_length=500, default="#deal_type#", verbose_name="قالب عنوان پیامک مالکین عرضه")
    notification_preferences = models.JSONField(default=dict, blank=True, verbose_name="فعال‌سازی انواع اعلان")
    automation_preferences = models.JSONField(default=dict, blank=True, verbose_name="متن و وضعیت کارهای خودکار")
    automatic_followups_enabled = models.BooleanField(default=True, verbose_name="ساخت پیگیری خودکار")
    automatic_tasks_enabled = models.BooleanField(default=True, verbose_name="ساخت وظیفه خودکار")
    prevent_duplicate_contact_mobile = models.BooleanField(default=True, verbose_name="جلوگیری از ثبت موبایل تکراری اشخاص")
    auto_accept_property_leads = models.BooleanField(default=False, verbose_name="تأیید خودکار سرنخ ملک")
    auto_accept_inquiries = models.BooleanField(default=False, verbose_name="تأیید خودکار تقاضای ملک")
    hide_supply_during_negotiation = models.BooleanField(default=True, verbose_name="پنهان‌کردن ملک از عرضه هنگام مذاکره")
    assignment_waiting_hours = models.PositiveIntegerField(default=48, verbose_name="مهلت پاسخ ارجاع (ساعت)")
    default_assignment_due_days = models.PositiveIntegerField(default=5, verbose_name="مهلت پیش‌فرض انجام ارجاع (روز)")
    withdrawal_decision_note_required = models.BooleanField(default=False, verbose_name="الزام دلیل تصمیم انصراف")
    extension_decision_note_required = models.BooleanField(default=False, verbose_name="الزام دلیل تصمیم تمدید")
    stall_threshold_days = models.PositiveIntegerField(default=7, verbose_name="آستانه هشدار توقف (روز)")
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="updated_workflow_settings", verbose_name="آخرین ویرایش‌کننده")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="زمان آخرین ویرایش")

    class Meta:
        verbose_name = "تنظیمات جریان کار"
        verbose_name_plural = "تنظیمات جریان کار"

    def __str__(self):
        return "تنظیمات جریان کار"

    def save(self, *args, **kwargs):
        from django.db import transaction
        from .workflow_policy import validate_policy_change, invalidate_policy
        from apps.notifications.policy import validate_preferences
        validate_preferences(self.notification_preferences)
        from .automation import validate_preferences as validate_automation
        validate_automation(self.automation_preferences)
        from .listing_sms_template import validate_listing_sms_template
        validate_listing_sms_template(self.listing_sms_title_template)
        self.pk = 1
        with transaction.atomic():
            previous = type(self).objects.select_for_update().filter(pk=1).first()
            validate_policy_change(self, previous)
            if kwargs.get("update_fields") is not None:
                kwargs["update_fields"] = set(kwargs["update_fields"]) | {"updated_at"}
            super().save(*args, **kwargs)
            transaction.on_commit(invalidate_policy, robust=True)

    def clean(self):
        from apps.notifications.policy import validate_preferences
        validate_preferences(self.notification_preferences)
        from .automation import validate_preferences as validate_automation
        validate_automation(self.automation_preferences)
        from .listing_sms_template import validate_listing_sms_template
        validate_listing_sms_template(self.listing_sms_title_template)
        from .workflow_policy import validate_policy_change
        validate_policy_change(self, type(self).objects.filter(pk=1).first())

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


PropertyContact = PropertyParty


class PersonalCaseName(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    property_case = models.ForeignKey(PropertyRegistrationRequest, null=True, blank=True, on_delete=models.CASCADE, related_name="personal_names")
    inquiry = models.ForeignKey(Inquiry, null=True, blank=True, on_delete=models.CASCADE, related_name="personal_names")
    name = models.CharField(max_length=100)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=(models.Q(property_case__isnull=False, inquiry__isnull=True) | models.Q(property_case__isnull=True, inquiry__isnull=False)), name="personal_name_one_case"),
            models.UniqueConstraint(fields=["user", "property_case"], name="personal_name_user_property"),
            models.UniqueConstraint(fields=["user", "inquiry"], name="personal_name_user_inquiry"),
        ]


class InquiryShareLink(models.Model):
    inquiry = models.ForeignKey(Inquiry, on_delete=models.CASCADE, related_name='share_links')
    public_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    introductions = models.ManyToManyField(Introduction, related_name='share_links')
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='inquiry_share_links')
    request_key = models.CharField(max_length=64)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['inquiry','created_by','request_key'], name='uq_inquiry_share_request')]


class SmsNotification(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "در صف"
        PROCESSING = "processing", "در حال ارسال"
        SENT = "sent", "پذیرفته‌شده توسط سرویس"
        FAILED = "failed", "ناموفق"
        UNKNOWN = "unknown", "نتیجه نامشخص"
        SKIPPED = "skipped", "ارسال نشد"

    event_key = models.CharField(max_length=180, unique=True)
    kind = models.CharField(max_length=40, choices=[("assignment", "تعیین کارشناس برای مشتری"), ("expert", "ارجاع به کارشناس"), ("reception", "سرنخ جدید برای کارتابل پذیرش"), ("share", "ارسال لینک معرفی‌ها"), ("listing", "ثبت فایل عرضه برای مالک"), ("negotiation", "زمان مذاکره مدیر کل")])
    subject_type = models.CharField(max_length=20)
    subject_id = models.PositiveBigIntegerField()
    subject_version = models.PositiveIntegerField(default=1)
    sales_range_id_snapshot = models.PositiveBigIntegerField(null=True, blank=True, db_index=True, editable=False)
    assignee_id_snapshot = models.PositiveBigIntegerField(null=True, blank=True)
    recipient = models.CharField(max_length=32, blank=True, verbose_name="گیرنده")
    payload_encrypted = models.TextField(blank=True, editable=False)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING, db_index=True)
    provider = models.CharField(max_length=16, blank=True)
    error_code = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        verbose_name = "پیامک اطلاع‌رسانی"
        verbose_name_plural = "آرشیو پیامک‌های اطلاع‌رسانی"


class InquiryResponsibility(models.Model):
    """Canonical assignment for a persisted need and range; routes are coverage."""
    inquiry = models.ForeignKey(Inquiry, on_delete=models.CASCADE, related_name='responsibilities')
    preference = models.ForeignKey(InquiryPreference, null=True, on_delete=models.SET_NULL, related_name='responsibilities')
    preference_id_snapshot = models.PositiveBigIntegerField(editable=False)
    sales_range = models.ForeignKey('accounts.SalesRange', on_delete=models.PROTECT, related_name='inquiry_responsibilities')
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='inquiry_responsibilities')
    state = models.CharField(max_length=24, default='AWAITING_AGENT', db_index=True)
    active = models.BooleanField(default=True)
    accepted = models.BooleanField(default=False, editable=False)
    version = models.PositiveIntegerField(default=1)
    task = models.OneToOneField('tasks.Task', null=True, blank=True, on_delete=models.SET_NULL, related_name='inquiry_responsibility')
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['preference', 'sales_range'], name='uq_inquiry_responsibility_need_range')]


class InquiryResponsibilityEvent(models.Model):
    responsibility = models.ForeignKey(InquiryResponsibility, on_delete=models.CASCADE, related_name='events')
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name='+')
    before = models.JSONField(default=dict)
    after = models.JSONField(default=dict)
    reason = models.CharField(max_length=200)
    created_at = models.DateTimeField(auto_now_add=True)


class RangeRoute(models.Model):
    """Coverage projection for inquiries; independent assignment for supply."""
    class State(models.TextChoices):
        NO_MATCH = 'NO_MATCH', 'بدون رنج منطبق'
        AWAITING_RANGE = 'AWAITING_RANGE', 'نیازمند انتخاب رنج'
        AWAITING_AGENT = 'AWAITING_AGENT', 'نیازمند انتخاب کارشناس'
        ASSIGNED = 'ASSIGNED', 'ارجاع‌شده'
        REVIEW = 'REVIEW', 'نیازمند بازبینی'

    inquiry = models.ForeignKey(Inquiry, null=True, blank=True, on_delete=models.CASCADE, related_name='range_routes')
    listing = models.ForeignKey('listings.PropertyFile', null=True, blank=True, on_delete=models.CASCADE, related_name='range_routes')
    preference = models.ForeignKey(InquiryPreference, null=True, blank=True, on_delete=models.SET_NULL, related_name='coverage_routes', editable=False)
    responsibility = models.ForeignKey(InquiryResponsibility, null=True, blank=True, on_delete=models.SET_NULL, related_name='routes', editable=False)
    deal_type = models.ForeignKey('basics.DealType', on_delete=models.PROTECT, related_name='+')
    district = models.ForeignKey('basics.District', null=True, blank=True, on_delete=models.PROTECT, related_name='+')
    sales_range = models.ForeignKey('accounts.SalesRange', null=True, blank=True, on_delete=models.PROTECT, related_name='routes')
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='range_routes')
    state = models.CharField(max_length=24, choices=State.choices, default=State.NO_MATCH, db_index=True)
    task = models.ForeignKey('tasks.Task', null=True, blank=True, on_delete=models.SET_NULL, related_name='coverage_routes', editable=False)
    criteria_active = models.BooleanField(default=True)
    version = models.PositiveIntegerField(default=1)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['task'], condition=models.Q(listing__isnull=False), name='uq_supply_route_task'),
            models.CheckConstraint(condition=(models.Q(inquiry__isnull=False, listing__isnull=True) | models.Q(inquiry__isnull=True, listing__isnull=False)), name='range_route_one_subject'),
            models.UniqueConstraint(fields=['preference', 'district'], condition=models.Q(inquiry__isnull=False, preference__isnull=False), nulls_distinct=False, name='uq_range_route_preference_district'),
            models.UniqueConstraint(fields=['listing', 'deal_type', 'district'], condition=models.Q(listing__isnull=False), nulls_distinct=False, name='uq_range_route_listing'),
        ]


class RangeRouteEvent(models.Model):
    route = models.ForeignKey(RangeRoute, on_delete=models.CASCADE, related_name='events')
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name='+')
    before = models.JSONField(default=dict)
    after = models.JSONField(default=dict)
    reason = models.CharField(max_length=200)
    created_at = models.DateTimeField(auto_now_add=True)
