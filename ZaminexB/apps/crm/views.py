from decimal import Decimal

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import ManagementScope, ScopeMembership, ScopeTransferHistory, User
from apps.accounts.permissions import has_permission, require_permission, user_is_general_manager
from apps.accounts.scoping import team_user_ids
from apps.basics.models import DealType, DealTypeVersion
from apps.listings.models import Listing, ListingPriceHistory
from apps.properties.models import Property
from apps.tasks.models import Task

from . import models, serializers, services


def convert_errors(func):
    def wrapped(*args, **kwargs):
        try:
            return func(*args, **kwargs)
        except DjangoValidationError as exc:
            raise ValidationError(getattr(exc, "message_dict", {"detail": exc.messages}))
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc))

    wrapped.__name__ = func.__name__
    return wrapped


class CrmBase(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["request"] = self.request
        return ctx


class ContactViewSet(CrmBase):
    serializer_class = serializers.ContactSerializer
    queryset = models.Contact.objects.all().prefetch_related("phones")

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user_is_general_manager(user) or has_permission(user, "contact.view"):
            ids = services.scope_team_ids(user)
            if ids is None:
                return qs
            return qs.filter(
                Q(created_by_id__in=ids)
                | Q(property_cases__assigned_to_id__in=ids)
                | Q(inquiries__assigned_to_id__in=ids)
                | Q(property_links__property__consultant_id__in=ids)
            ).distinct()
        return qs.none()

    def perform_create(self, serializer):
        require_permission(self.request.user, "contact.manage")
        serializer.save(created_by=self.request.user)

    def perform_update(self, serializer):
        require_permission(self.request.user, "contact.manage")
        serializer.save()


class ManagementScopeViewSet(CrmBase):
    serializer_class = serializers.ManagementScopeSerializer
    queryset = ManagementScope.objects.all()

    def get_queryset(self):
        ids = services.user_scope_ids(self.request.user)
        if ids is None:
            return super().get_queryset()
        return super().get_queryset().filter(pk__in=ids)

    @action(detail=True, methods=["get"])
    def members(self, request, pk=None):
        scope = self.get_object()
        qs = ScopeMembership.objects.filter(scope=scope).select_related("user", "scope")
        return Response(serializers.ScopeMembershipSerializer(qs, many=True).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    def change_membership(self, request, pk=None):
        require_permission(request.user, "scope.manage")
        scope = self.get_object()
        user_id = request.data.get("user")
        role = request.data.get("membership_role", ScopeMembership.MembershipRole.MEMBER)
        target = get_object_or_404(User, pk=user_id)
        if not target.is_active:
            raise ValidationError({"user": "کاربر غیرفعال عضو رنج نمی‌شود."})
        now = timezone.now()
        if request.data.get("end"):
            ScopeMembership.objects.filter(scope=scope, user=target, ended_at__isnull=True).update(ended_at=now)
            membership = ScopeMembership.objects.filter(scope=scope, user=target).order_by("-started_at").first()
            return Response(serializers.ScopeMembershipSerializer(membership).data if membership else {})
        ScopeMembership.objects.filter(user=target, membership_role=role, ended_at__isnull=True).exclude(scope=scope).update(ended_at=now)
        membership, _ = ScopeMembership.objects.get_or_create(scope=scope, user=target, membership_role=role, ended_at=None, defaults={"started_at": now})
        return Response(serializers.ScopeMembershipSerializer(membership).data, status=status.HTTP_201_CREATED)


class ScopeMembershipViewSet(CrmBase):
    serializer_class = serializers.ScopeMembershipSerializer
    queryset = ScopeMembership.objects.all().select_related("user", "scope")

    def get_queryset(self):
        ids = services.user_scope_ids(self.request.user)
        qs = super().get_queryset()
        if ids is None:
            return qs
        return qs.filter(scope_id__in=ids)


class DealTypeVersionViewSet(CrmBase):
    serializer_class = serializers.DealTypeVersionSerializer
    queryset = DealTypeVersion.objects.all().select_related("deal_type")

    @action(detail=False, methods=["post"])
    @convert_errors
    def create_deal_type(self, request):
        require_permission(request.user, "dealtype.manage")
        name = str(request.data.get("name") or "").strip()
        display = str(request.data.get("display_name") or "").strip()
        if not name or not display:
            raise ValidationError({"name": "نام سیستمی و نام نمایشی الزامی است."})
        deal_type = DealType.objects.create(name=name, display_name=display, family=request.data.get("family", "SALE"))
        version = DealTypeVersion.objects.create(deal_type=deal_type, version_number=1, family=deal_type.family, financial_fields=request.data.get("financial_fields", []), required_roles=request.data.get("required_roles", []), rules=request.data.get("rules", {}), created_by=request.user)
        return Response(serializers.DealTypeVersionSerializer(version).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    def publish(self, request, pk=None):
        require_permission(request.user, "dealtype.manage")
        version = self.get_object()
        if version.status == DealTypeVersion.Status.PUBLISHED:
            return Response(serializers.DealTypeVersionSerializer(version).data)
        version.status = DealTypeVersion.Status.PUBLISHED
        version.published_at = timezone.now()
        version.save(update_fields=["status", "published_at", "updated_at"])
        return Response(serializers.DealTypeVersionSerializer(version).data)

    def perform_create(self, serializer):
        require_permission(self.request.user, "dealtype.manage")
        serializer.save(created_by=self.request.user)

    def perform_update(self, serializer):
        require_permission(self.request.user, "dealtype.manage")
        if serializer.instance.status == DealTypeVersion.Status.PUBLISHED:
            raise ValidationError({"status": "نسخه منتشرشده قابل ویرایش نیست."})
        serializer.save()


class CaseMixin:
    def scoped_queryset(self, qs):
        user = self.request.user
        if user_is_general_manager(user):
            return qs
        ids = services.scope_team_ids(user)
        scope_ids = services.user_scope_ids(user)
        q = Q(created_by=user) | Q(assigned_to=user)
        if scope_ids:
            q |= Q(scope_id__in=scope_ids)
        if ids:
            q |= Q(created_by_id__in=ids) | Q(assigned_to_id__in=ids)
        return qs.filter(q).distinct()

    def check_view(self, obj):
        if not services.can_view_case(self.request.user, obj):
            raise PermissionDenied("شما به این پرونده دسترسی ندارید.")

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def accept_lead(self, request, pk=None):
        obj = models.PropertyRegistrationRequest.objects.select_for_update().get(pk=self.get_object().pk) if self.basename == "property-cases" else models.Inquiry.objects.select_for_update().get(pk=self.get_object().pk)
        self.check_view(obj)
        services.accept_lead(obj, request.user)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def assign(self, request, pk=None):
        model = models.PropertyRegistrationRequest if self.basename == "property-cases" else models.Inquiry
        obj = model.objects.select_for_update().get(pk=self.get_object().pk)
        self.check_view(obj)
        services.check_version(obj, request.data)
        assignee = get_object_or_404(User, pk=request.data.get("assigned_to"))
        due_at = request.data.get("due_at")
        from django.utils.dateparse import parse_datetime

        services.assign_case(obj, request.user, assignee, parse_datetime(due_at) if isinstance(due_at, str) else due_at, request.data.get("reason", ""))
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def accept_assignment(self, request, pk=None):
        model = models.PropertyRegistrationRequest if self.basename == "property-cases" else models.Inquiry
        obj = model.objects.select_for_update().get(pk=self.get_object().pk)
        services.accept_assignment(obj, request.user)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def request_withdrawal(self, request, pk=None):
        obj = self.get_object()
        req = services.request_withdrawal(obj, request.user, request.data.get("reason", ""))
        return Response(serializers.WithdrawalSerializer(req).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def request_extension(self, request, pk=None):
        obj = self.get_object()
        from django.utils.dateparse import parse_datetime

        due = request.data.get("requested_due_at")
        req = services.request_extension(obj, request.user, parse_datetime(due) if isinstance(due, str) else due, request.data.get("reason", ""))
        return Response(serializers.RescheduleSerializer(req).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def transfer_scope(self, request, pk=None):
        model = models.PropertyRegistrationRequest if self.basename == "property-cases" else models.Inquiry
        obj = model.objects.select_for_update().get(pk=self.get_object().pk)
        scope = get_object_or_404(ManagementScope, pk=request.data.get("scope"))
        services.transfer_scope(obj, request.user, scope, request.data.get("reason", ""))
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def change_status(self, request, pk=None):
        model = models.PropertyRegistrationRequest if self.basename == "property-cases" else models.Inquiry
        obj = model.objects.select_for_update().get(pk=self.get_object().pk)
        duplicate = None
        if request.data.get("duplicate_of"):
            duplicate = get_object_or_404(model, pk=request.data.get("duplicate_of"))
        services.change_case_status(obj, request.user, request.data.get("status"), request.data.get("closure_reason", "") or request.data.get("reason", ""), duplicate)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        obj = self.get_object()
        self.check_view(obj)
        return Response(serializers.AssignmentHistorySerializer(obj.assignment_history.all(), many=True).data)

    @action(detail=False, methods=["get"])
    def inbox(self, request):
        user = request.user
        qs = self.get_queryset()
        items = []
        for obj in qs:
            kind = None
            if obj.lead_status == models.LeadStatus.PENDING and (user_is_general_manager(user) or services.can_manage_scope(user, obj.scope_id)):
                kind = "LEAD_ACCEPTANCE"
            elif obj.acceptance_status == models.AcceptanceStatus.PENDING and obj.assigned_to_id == user.pk:
                kind = "ASSIGNMENT_ACCEPTANCE"
            elif obj.acceptance_status == models.AcceptanceStatus.WITHDRAWAL_PENDING and (user_is_general_manager(user) or services.can_manage_scope(user, obj.scope_id)):
                kind = "WITHDRAWAL_REVIEW"
            elif obj.reschedule_requests.filter(status=models.AssignmentRescheduleRequest.Status.PENDING).exists() and (user_is_general_manager(user) or services.can_manage_scope(user, obj.scope_id)):
                kind = "EXTENSION_REVIEW"
            if kind:
                data = self.get_serializer(obj).data
                data["inbox_kind"] = kind
                items.append(data)
        return Response(items)

    @action(detail=False, methods=["get"])
    def pipeline(self, request):
        data = []
        for obj in self.get_queryset():
            stage = pipeline_stage(obj)
            item = self.get_serializer(obj).data
            item["pipeline_stage"] = stage
            data.append(item)
        return Response(data)


def pipeline_stage(obj):
    if obj.status == models.CaseStatus.COMPLETED:
        return "COMPLETED"
    if obj.status in (models.CaseStatus.CLOSED, models.CaseStatus.DUPLICATE):
        return obj.status
    if obj.lead_status != models.LeadStatus.ACCEPTED:
        return "LEAD"
    if obj.acceptance_status == models.AcceptanceStatus.UNASSIGNED:
        return "ASSIGNMENT"
    if obj.acceptance_status in (models.AcceptanceStatus.PENDING, models.AcceptanceStatus.WITHDRAWAL_PENDING):
        return "ACCEPTANCE"
    if isinstance(obj, models.Inquiry):
        return "NEEDS"
    prop = obj.resulting_property
    if prop and prop.review_status == Property.ReviewStatus.APPROVED:
        return "LISTING"
    if prop and prop.review_status == Property.ReviewStatus.PENDING:
        return "REVIEW"
    return "APPRAISAL"


class PropertyCaseViewSet(CaseMixin, CrmBase):
    serializer_class = serializers.PropertyCaseSerializer
    queryset = models.PropertyRegistrationRequest.objects.all().select_related("contact", "scope", "assigned_to").prefetch_related("appraisal")

    def get_queryset(self):
        return self.scoped_queryset(super().get_queryset())

    def perform_create(self, serializer):
        require_permission(self.request.user, "case.create")
        user = self.request.user
        scope = services.resolve_scope(user, self.request.data.get("scope"))
        lead_status = models.LeadStatus.ACCEPTED if (user_is_general_manager(user) or services.can_manage_scope(user, scope.pk if scope else None)) else models.LeadStatus.PENDING
        import uuid

        case = serializer.save(created_by=user, scope=scope, code=f"R-{uuid.uuid4().hex[:8].upper()}", lead_status=lead_status, lead_accepted_by=user if lead_status == models.LeadStatus.ACCEPTED else None, lead_accepted_at=timezone.now() if lead_status == models.LeadStatus.ACCEPTED else None)
        for deal_type_id in self.request.data.get("desired_deal_type_ids", []):
            models.RegistrationRequestDealType.objects.get_or_create(registration_request=case, deal_type_id=deal_type_id)
        if lead_status == models.LeadStatus.PENDING:
            for manager in services.scope_managers(scope):
                services.make_task(f"پذیرش سرنخ {case.code}", manager, user, timezone.now() + timezone.timedelta(days=2), task_type=Task.TaskType.ADMINISTRATIVE)
                services.notify(manager, "سرنخ جدید", f"سرنخ {case.code} در انتظار پذیرش است.", "PROPERTY_CASE", case.pk)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def set_title(self, request, pk=None):
        obj = self.get_object()
        if not (user_is_general_manager(request.user) or services.can_manage_scope(request.user, obj.scope_id)):
            raise PermissionDenied("تعیین عنوان ملک فقط برای مدیر مجاز است.")
        title = str(request.data.get("property_title") or "").strip()
        if not title:
            raise ValidationError({"property_title": "عنوان الزامی است."})
        obj.property_title = title
        obj.version += 1
        obj.save(update_fields=["property_title", "version", "updated_at"])
        if obj.resulting_property_id:
            prop = obj.resulting_property
            prop.title = title
            prop.save(update_fields=["title", "updated_at"])
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def save_workspace(self, request, pk=None):
        obj = models.PropertyRegistrationRequest.objects.select_for_update().get(pk=self.get_object().pk)
        if obj.assigned_to_id != request.user.pk and not user_is_general_manager(request.user):
            raise PermissionDenied("فقط مسئول پذیرفته‌شده می‌تواند کارشناسی را تکمیل کند.")
        if obj.acceptance_status != models.AcceptanceStatus.ACCEPTED:
            raise ValidationError({"acceptance_status": "ابتدا ارجاع باید پذیرفته شود."})
        services.check_version(obj, request.data)
        data = request.data
        prop = obj.resulting_property
        if prop is None:
            prop = Property.objects.create(
                title=obj.property_title or data.get("title") or obj.description[:200] or obj.code,
                consultant=obj.assigned_to,
                property_type=data.get("property_type", Property.PropertyType.APARTMENT),
                property_type_ref_id=data.get("property_type_ref"),
                property_usage_id=data.get("property_usage"),
                deal_type=data.get("deal_type", Property.DealType.SALE),
                area=int(data.get("area") or 0),
                rooms=int(data.get("rooms") or 0),
                floor=data.get("floor"),
                built_year=data.get("built_year"),
                address=data.get("address", ""),
                district_id=data.get("district"),
                neighborhood=data.get("neighborhood", ""),
                description=data.get("description", ""),
                status=Property.Status.DRAFT,
                review_status=Property.ReviewStatus.NOT_SUBMITTED,
                owner_first_name=data.get("owner_first_name", ""),
                owner_last_name=data.get("owner_last_name", ""),
                owner_phone=data.get("owner_phone", ""),
            )
            obj.resulting_property = prop
        else:
            for field in ["property_type_ref", "property_usage", "area", "rooms", "floor", "built_year", "address", "district", "neighborhood", "description", "owner_first_name", "owner_last_name", "owner_phone"]:
                key = field if field not in ("property_type_ref", "property_usage", "district") else field
                if key in data:
                    setattr(prop, f"{field}_id" if field in ("property_type_ref", "property_usage", "district") else field, data.get(key))
            if "title" in data and (user_is_general_manager(request.user) or services.can_manage_scope(request.user, obj.scope_id)):
                prop.title = data["title"]
            prop.review_status = Property.ReviewStatus.NOT_SUBMITTED
            prop.rejection_reason = ""
            prop.save()
            Listing.objects.filter(property=prop, status=Listing.Status.ACTIVE).update(status=Listing.Status.PAUSED)
        contact = obj.contact
        models.PropertyContact.objects.get_or_create(property=prop, contact=contact, defaults={"role": models.PropertyContact.Role.OWNER, "is_primary": True})
        appraisal, _ = models.PropertyAppraisal.objects.get_or_create(registration_request=obj)
        appraisal.property = prop
        appraisal.findings = data.get("findings", appraisal.findings)
        appraisal.report_text = data.get("report_text", appraisal.report_text)
        appraisal.visit_notes = data.get("visit_notes", appraisal.visit_notes)
        appraisal.is_complete = bool(data.get("is_complete", appraisal.is_complete))
        appraisal.version += 1
        appraisal.updated_by = request.user
        appraisal.save()
        obj.version += 1
        obj.save(update_fields=["resulting_property", "version", "updated_at"])
        return Response({"case": self.get_serializer(obj).data, "property_id": prop.pk, "appraisal": serializers.PropertyAppraisalSerializer(appraisal).data})

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def submit_review(self, request, pk=None):
        obj = models.PropertyRegistrationRequest.objects.select_for_update(of=("self",)).select_related("resulting_property").get(pk=self.get_object().pk)
        if obj.assigned_to_id != request.user.pk and not user_is_general_manager(request.user):
            raise PermissionDenied("فقط مسئول پرونده می‌تواند ملک را برای بررسی ارسال کند.")
        if obj.acceptance_status != models.AcceptanceStatus.ACCEPTED:
            raise ValidationError({"acceptance_status": "ابتدا ارجاع باید پذیرفته شود."})
        prop = obj.resulting_property
        if prop is None:
            raise ValidationError({"property": "ابتدا مشخصات ملک ذخیره شود."})
        appraisal = getattr(obj, "appraisal", None)
        if appraisal is None or not appraisal.is_complete or not (appraisal.report_text or appraisal.findings):
            raise ValidationError({"appraisal": "گزارش کارشناسی کامل نیست."})
        if not prop.address or not prop.district_id or not prop.area or prop.area <= 0:
            raise ValidationError({"property": "نشانی، منطقه و متراژ مثبت الزامی است."})
        prop.review_version += 1
        prop.submitted_review_version = prop.review_version
        prop.review_status = Property.ReviewStatus.PENDING
        prop.review_requested_at = timezone.now()
        prop.rejection_reason = ""
        prop.save(update_fields=["review_version", "submitted_review_version", "review_status", "review_requested_at", "rejection_reason", "updated_at"])
        snapshot = {"title": prop.title, "address": prop.address, "district_id": prop.district_id, "area": prop.area, "rooms": prop.rooms, "property_type_ref_id": prop.property_type_ref_id}
        review = models.PropertyReview.objects.create(property=prop, registration_request=obj, submitted_by=request.user, version=prop.review_version, snapshot=snapshot, appraisal_snapshot={"findings": appraisal.findings, "report_text": appraisal.report_text, "visit_notes": appraisal.visit_notes, "version": appraisal.version})
        for manager in services.scope_managers(obj.scope):
            services.notify(manager, "بررسی ملک", f"ملک پرونده {obj.code} در انتظار بررسی است.", "PROPERTY", prop.pk)
        return Response(serializers.PropertyReviewSerializer(review).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def review(self, request, pk=None):
        obj = models.PropertyRegistrationRequest.objects.select_for_update(of=("self",)).select_related("resulting_property").get(pk=self.get_object().pk)
        if not (user_is_general_manager(request.user) or services.can_manage_scope(request.user, obj.scope_id)):
            raise PermissionDenied("شما اجازه بررسی این ملک را ندارید.")
        prop = obj.resulting_property
        if prop is None or prop.review_status != Property.ReviewStatus.PENDING:
            raise ValidationError({"property": "ملکی در انتظار بررسی نیست."})
        decision = request.data.get("decision")
        review = prop.reviews.filter(version=prop.submitted_review_version, decision=models.PropertyReview.Decision.PENDING).order_by("-submitted_at").first()
        if review is None:
            raise ValidationError({"version": "نسخه ارسالی معتبر یافت نشد."})
        if int(request.data.get("version", prop.submitted_review_version)) != prop.submitted_review_version:
            raise ValidationError({"version": "نسخه ملک تغییر کرده است؛ تصمیم روی نسخه کهنه ممکن نیست."})
        reason = str(request.data.get("reason") or "").strip()
        if decision == models.PropertyReview.Decision.APPROVED:
            title = str(request.data.get("property_title") or obj.property_title or prop.title or "").strip()
            if not title:
                raise ValidationError({"property_title": "برای تأیید، عنوان ملک الزامی است."})
            obj.property_title = title
            prop.title = title
            prop.review_status = Property.ReviewStatus.APPROVED
            prop.rejection_reason = ""
            obj.status = models.CaseStatus.COMPLETED
        elif decision == models.PropertyReview.Decision.CHANGES_REQUIRED:
            if not reason:
                raise ValidationError({"reason": "دلیل برگشت الزامی است."})
            prop.review_status = Property.ReviewStatus.CHANGES_REQUIRED
            prop.rejection_reason = reason
        else:
            raise ValidationError({"decision": "تصمیم نامعتبر است."})
        prop.review_requested_at = None
        prop.save(update_fields=["title", "review_status", "rejection_reason", "review_requested_at", "updated_at"])
        review.decision = decision
        review.reason = reason
        review.reviewed_by = request.user
        review.reviewed_at = timezone.now()
        review.save(update_fields=["decision", "reason", "reviewed_by", "reviewed_at"])
        obj.version += 1
        obj.save(update_fields=["property_title", "status", "version", "updated_at"])
        return Response(serializers.PropertyReviewSerializer(review).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def reopen_appraisal(self, request, pk=None):
        obj = self.get_object()
        if not (user_is_general_manager(request.user) or services.can_manage_scope(request.user, obj.scope_id)):
            raise PermissionDenied("شما اجازه کارشناسی مجدد را ندارید.")
        reason = str(request.data.get("reason") or "").strip()
        if not reason:
            raise ValidationError({"reason": "دلیل کارشناسی مجدد الزامی است."})
        if obj.status != models.CaseStatus.COMPLETED or not obj.resulting_property_id:
            raise ValidationError({"status": "فقط پرونده تکمیل‌شده دارای ملک قابل بازگشایی است."})
        from .models import Contract

        if Contract.objects.filter(deal__introduction__listing__property_id=obj.resulting_property_id, status=Contract.Status.FINALIZED).exists():
            raise ValidationError({"status": "پرونده دارای قرارداد قطعی به عرضه برنمی‌گردد."})
        prop = obj.resulting_property
        prop.review_status = Property.ReviewStatus.NOT_SUBMITTED
        prop.save(update_fields=["review_status", "updated_at"])
        Listing.objects.filter(property=prop, status=Listing.Status.ACTIVE).update(status=Listing.Status.PAUSED)
        obj.status = models.CaseStatus.ACTIVE
        obj.version += 1
        obj.save(update_fields=["status", "version", "updated_at"])
        services.record_transition("PROPERTY_CASE", obj.pk, "COMPLETED", "APPRAISAL", request.user, reason)
        if obj.assigned_to:
            services.make_task(f"کارشناسی مجدد {obj.code}", obj.assigned_to, request.user, obj.due_at or timezone.now() + timezone.timedelta(days=7), prop, Task.TaskType.SITE_VISIT, reason)
        return Response(self.get_serializer(obj).data)


class InquiryViewSet(CaseMixin, CrmBase):
    serializer_class = serializers.InquirySerializer
    queryset = models.Inquiry.objects.all().select_related("contact", "scope", "assigned_to").prefetch_related("preferences")

    def get_queryset(self):
        return self.scoped_queryset(super().get_queryset())

    def perform_create(self, serializer):
        require_permission(self.request.user, "case.create")
        user = self.request.user
        scope = services.resolve_scope(user, self.request.data.get("scope"))
        lead_status = models.LeadStatus.ACCEPTED if (user_is_general_manager(user) or services.can_manage_scope(user, scope.pk if scope else None)) else models.LeadStatus.PENDING
        import uuid

        inquiry = serializer.save(created_by=user, scope=scope, code=f"I-{uuid.uuid4().hex[:8].upper()}", lead_status=lead_status, lead_accepted_by=user if lead_status == models.LeadStatus.ACCEPTED else None, lead_accepted_at=timezone.now() if lead_status == models.LeadStatus.ACCEPTED else None)
        if lead_status == models.LeadStatus.PENDING:
            for manager in services.scope_managers(scope):
                services.make_task(f"پذیرش سرنخ {inquiry.code}", manager, user, timezone.now() + timezone.timedelta(days=2), task_type=Task.TaskType.ADMINISTRATIVE)
                services.notify(manager, "سرنخ جدید", f"سرنخ {inquiry.code} در انتظار پذیرش است.", "INQUIRY", inquiry.pk)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def save_needs(self, request, pk=None):
        inquiry = models.Inquiry.objects.select_for_update().get(pk=self.get_object().pk)
        if inquiry.assigned_to_id != request.user.pk and not user_is_general_manager(request.user):
            raise PermissionDenied("فقط مسئول پذیرفته‌شده می‌تواند نیاز را تکمیل کند.")
        if inquiry.acceptance_status != models.AcceptanceStatus.ACCEPTED:
            raise ValidationError({"acceptance_status": "ابتدا ارجاع باید پذیرفته شود."})
        prefs = request.data.get("preferences", [])
        inquiry.preferences.all().delete()
        for item in prefs:
            districts = item.pop("districts", [])
            property_types = item.pop("property_types", [])
            if "deal_type" in item:
                item["deal_type_id"] = item.pop("deal_type")
            if "deal_type_version" in item:
                item["deal_type_version_id"] = item.pop("deal_type_version")
            pref = models.InquiryPreference.objects.create(inquiry=inquiry, **item)
            pref.districts.set(districts)
            pref.property_types.set(property_types)
        inquiry.version += 1
        inquiry.save(update_fields=["version", "updated_at"])
        return Response(self.get_serializer(inquiry).data)

    @action(detail=True, methods=["get"])
    def matches(self, request, pk=None):
        inquiry = self.get_object()
        self.check_view(inquiry)
        return Response(services.match_inquiry(inquiry))

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def introduce(self, request, pk=None):
        inquiry = models.Inquiry.objects.select_for_update().get(pk=self.get_object().pk)
        if inquiry.acceptance_status != models.AcceptanceStatus.ACCEPTED and not user_is_general_manager(request.user):
            raise ValidationError({"acceptance_status": "معرفی فقط برای مسئول پذیرفته‌شده ممکن است."})
        listing = get_object_or_404(Listing.objects.select_related("property"), pk=request.data.get("listing_id"))
        if listing.status != Listing.Status.ACTIVE or not (listing.property.review_status == Property.ReviewStatus.APPROVED or listing.property.status in (Property.Status.AVAILABLE, Property.Status.RESERVED, Property.Status.SOLD)):
            raise ValidationError({"listing_id": "فایل انتخاب‌شده فعال و قابل عرضه نیست."})
        existing = inquiry.introductions.filter(listing=listing, status=models.Introduction.Status.OPEN).first()
        if existing:
            return Response(serializers.IntroductionSerializer(existing).data)
        intro = models.Introduction.objects.create(inquiry=inquiry, listing=listing, introduced_terms_snapshot=services.listing_snapshot(listing), introduced_by=request.user, buyer_consultant=inquiry.assigned_to, seller_consultant=listing.assigned_to or listing.property.consultant)
        if intro.buyer_consultant_id and intro.seller_consultant_id and intro.buyer_consultant_id != intro.seller_consultant_id:
            services.make_task(f"هماهنگی معرفی {inquiry.code}", intro.seller_consultant, request.user, timezone.now() + timezone.timedelta(days=2), listing.property, Task.TaskType.VIEWING)
            services.notify(intro.seller_consultant, "معرفی مشترک", f"فایل {listing.title} به متقاضی معرفی شد.", "INTRODUCTION", intro.pk)
        return Response(serializers.IntroductionSerializer(intro).data, status=status.HTTP_201_CREATED)


class WithdrawalViewSet(CrmBase):
    serializer_class = serializers.WithdrawalSerializer
    queryset = models.ConsultantWithdrawalRequest.objects.all()

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if user_is_general_manager(user):
            return qs
        return qs.filter(Q(requested_by=user) | Q(property_case__scope_id__in=services.managed_scope_ids(user) or set()) | Q(inquiry__scope_id__in=services.managed_scope_ids(user) or set()))

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def decide(self, request, pk=None):
        req = models.ConsultantWithdrawalRequest.objects.select_for_update().get(pk=self.get_object().pk)
        services.review_withdrawal(req, request.user, bool(request.data.get("approve")), request.data.get("reason", ""))
        return Response(serializers.WithdrawalSerializer(req).data)


class RescheduleViewSet(CrmBase):
    serializer_class = serializers.RescheduleSerializer
    queryset = models.AssignmentRescheduleRequest.objects.all()

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if user_is_general_manager(user):
            return qs
        return qs.filter(Q(requested_by=user) | Q(property_case__scope_id__in=services.managed_scope_ids(user) or set()) | Q(inquiry__scope_id__in=services.managed_scope_ids(user) or set()))

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def decide(self, request, pk=None):
        req = models.AssignmentRescheduleRequest.objects.select_for_update().get(pk=self.get_object().pk)
        services.review_extension(req, request.user, bool(request.data.get("approve")), request.data.get("reason", ""))
        return Response(serializers.RescheduleSerializer(req).data)


class IntroductionViewSet(CrmBase):
    serializer_class = serializers.IntroductionSerializer
    queryset = models.Introduction.objects.all().select_related("inquiry", "listing")

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if user_is_general_manager(user):
            return qs
        return qs.filter(Q(inquiry__assigned_to=user) | Q(buyer_consultant=user) | Q(seller_consultant=user) | Q(introduced_by=user)).distinct()

    @action(detail=True, methods=["post"])
    @convert_errors
    def feedback(self, request, pk=None):
        intro = self.get_object()
        intro.feedback = request.data.get("feedback", "")
        if request.data.get("close"):
            intro.status = models.Introduction.Status.CLOSED
        intro.save(update_fields=["feedback", "status", "updated_at"])
        return Response(serializers.IntroductionSerializer(intro).data)


class ViewingViewSet(CrmBase):
    serializer_class = serializers.ViewingSerializer
    queryset = models.Viewing.objects.all().select_related("introduction")

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if user_is_general_manager(user):
            return qs
        return qs.filter(Q(assigned_to=user) | Q(introduction__buyer_consultant=user) | Q(introduction__seller_consultant=user)).distinct()

    @convert_errors
    @transaction.atomic
    def perform_create(self, serializer):
        intro = serializer.validated_data["introduction"]
        if intro.status != models.Introduction.Status.OPEN:
            raise ValidationError({"introduction": "معرفی بسته است."})
        if intro.listing.status != Listing.Status.ACTIVE or not (intro.listing.property.review_status == Property.ReviewStatus.APPROVED or intro.listing.property.status in (Property.Status.AVAILABLE, Property.Status.RESERVED, Property.Status.SOLD)):
            raise ValidationError({"introduction": "فایل فعال و قابل عرضه نیست."})
        assigned = serializer.validated_data.get("assigned_to") or intro.buyer_consultant or self.request.user
        viewing = serializer.save(assigned_to=assigned)
        task = services.make_task(f"بازدید {intro.inquiry.code}", assigned, self.request.user, viewing.scheduled_at, intro.listing.property, Task.TaskType.VIEWING)
        viewing.task = task
        viewing.save(update_fields=["task"])
        return viewing

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def complete(self, request, pk=None):
        viewing = models.Viewing.objects.select_for_update().get(pk=self.get_object().pk)
        result = request.data.get("result")
        if result not in (models.Viewing.Result.INTERESTED, models.Viewing.Result.NOT_INTERESTED):
            raise ValidationError({"result": "نتیجه بازدید نامعتبر است."})
        viewing.result = result
        viewing.notes = request.data.get("notes", "")
        viewing.completed_at = timezone.now()
        viewing.save(update_fields=["result", "notes", "completed_at", "updated_at"])
        if viewing.task_id:
            viewing.task.status = Task.Status.COMPLETED
            viewing.task.completed_at = timezone.now()
            viewing.task.save(update_fields=["status", "completed_at", "updated_at"])
        return Response(serializers.ViewingSerializer(viewing).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def start_deal(self, request, pk=None):
        viewing = self.get_object()
        if viewing.result != models.Viewing.Result.INTERESTED:
            raise ValidationError({"result": "مذاکره فقط از بازدید با نتیجه مثبت شروع می‌شود."})
        intro = viewing.introduction
        existing = models.Deal.objects.filter(introduction=intro, stage__in=[models.Deal.Stage.NEGOTIATION, models.Deal.Stage.AGREED]).first()
        if existing:
            return Response(serializers.DealSerializer(existing).data)
        deal = models.Deal.objects.create(introduction=intro, viewing=viewing, listing=intro.listing, inquiry=intro.inquiry, assigned_to=intro.buyer_consultant or request.user, deal_type_version=intro.listing.deal_type_version)
        for participant in request.data.get("participants", []):
            models.DealParticipant.objects.get_or_create(deal=deal, contact_id=participant.get("contact"), participant_role=participant.get("participant_role", "BUYER"), defaults={"is_primary": bool(participant.get("is_primary"))})
        return Response(serializers.DealSerializer(deal).data, status=status.HTTP_201_CREATED)


class DealViewSet(CrmBase):
    serializer_class = serializers.DealSerializer
    queryset = models.Deal.objects.all().select_related("introduction", "listing", "inquiry")

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if user_is_general_manager(user):
            return qs
        ids = services.scope_team_ids(user)
        if ids is None:
            return qs
        return qs.filter(Q(assigned_to_id__in=ids) | Q(introduction__buyer_consultant_id__in=ids) | Q(introduction__seller_consultant_id__in=ids)).distinct()

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def succeed(self, request, pk=None):
        deal = models.Deal.objects.select_for_update().get(pk=self.get_object().pk)
        if deal.stage != models.Deal.Stage.NEGOTIATION:
            raise ValidationError({"stage": "این مذاکره در مرحله مذاکره نیست."})
        deal.stage = models.Deal.Stage.AGREED
        deal.result_notes = request.data.get("result_notes", "")
        deal.version += 1
        deal.save(update_fields=["stage", "result_notes", "version"])
        managers = User.objects.filter(groups__name="GENERAL_MANAGER", is_active=True)
        for manager in managers:
            services.make_task(f"تنظیم قرارداد مذاکره {deal.pk}", manager, request.user, timezone.now() + timezone.timedelta(days=3), deal.listing.property, Task.TaskType.CONTRACT)
            services.notify(manager, "مذاکره موفق", "کار تنظیم قرارداد ایجاد شد.", "DEAL", deal.pk)
        services.record_transition("DEAL", deal.pk, "NEGOTIATION", "AGREED", request.user)
        return Response(serializers.DealSerializer(deal).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def close(self, request, pk=None):
        deal = models.Deal.objects.select_for_update().get(pk=self.get_object().pk)
        reason = str(request.data.get("closure_reason") or request.data.get("reason") or "").strip()
        if not reason:
            raise ValidationError({"closure_reason": "دلیل عدم توافق الزامی است."})
        if deal.stage != models.Deal.Stage.NEGOTIATION:
            raise ValidationError({"stage": "این مذاکره قابل بستن نیست."})
        deal.stage = models.Deal.Stage.LOST
        deal.closure_reason = reason
        deal.closed_at = timezone.now()
        deal.version += 1
        deal.save(update_fields=["stage", "closure_reason", "closed_at", "version"])
        services.record_transition("DEAL", deal.pk, "NEGOTIATION", "LOST", request.user, reason)
        return Response(serializers.DealSerializer(deal).data)

    @action(detail=True, methods=["get", "post"])
    @convert_errors
    def participants(self, request, pk=None):
        deal = self.get_object()
        if request.method == "POST":
            require_permission(request.user, "deal.manage")
            participant = models.DealParticipant.objects.create(deal=deal, contact_id=request.data.get("contact"), participant_role=request.data.get("participant_role"), is_primary=bool(request.data.get("is_primary")))
            return Response(serializers.DealParticipantSerializer(participant).data, status=status.HTTP_201_CREATED)
        return Response(serializers.DealParticipantSerializer(deal.participants.all(), many=True).data)


def require_general_manager(user):
    if not user_is_general_manager(user):
        raise PermissionDenied("دسترسی قرارداد فقط برای مدیر کل است.")


class ContractViewSet(CrmBase):
    serializer_class = serializers.ContractSerializer
    queryset = models.Contract.objects.all().select_related("deal").prefetch_related("parties__signature")

    def create(self, request, *args, **kwargs):
        require_general_manager(request.user)
        return super().create(request, *args, **kwargs)

    def list(self, request, *args, **kwargs):
        require_general_manager(request.user)
        return super().list(request, *args, **kwargs)

    def retrieve(self, request, *args, **kwargs):
        require_general_manager(request.user)
        return super().retrieve(request, *args, **kwargs)

    def get_queryset(self):
        require_general_manager(self.request.user)
        return super().get_queryset()

    @convert_errors
    @transaction.atomic
    def perform_create(self, serializer):
        require_general_manager(self.request.user)
        deal = serializer.validated_data["deal"]
        if deal.stage != models.Deal.Stage.AGREED:
            raise ValidationError({"deal": "قرارداد فقط از مذاکره موفق ساخته می‌شود."})
        import uuid

        contract = serializer.save(created_by=self.request.user, contract_number=f"C-{uuid.uuid4().hex[:10].upper()}", deal_type_version=deal.deal_type_version)
        for participant in deal.participants.all():
            party = models.ContractParty.objects.create(contract=contract, contact=participant.contact, party_role=participant.participant_role, identity_snapshot={"full_name": participant.contact.full_name, "national_code": participant.contact.national_code})
            models.ContractSignature.objects.create(contract_party=party)
        return contract

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def save_terms(self, request, pk=None):
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update().get(pk=self.get_object().pk)
        if contract.parties.filter(signature__status=models.ContractSignature.Status.SIGNED).exists():
            raise ValidationError({"terms_snapshot": "پس از شروع امضا، شرایط قابل بازنویسی نیست."})
        if contract.status == models.Contract.Status.FINALIZED:
            raise ValidationError({"status": "قرارداد قطعی قابل ویرایش نیست."})
        for field in ["terms_snapshot", "sale_price", "deposit", "monthly_rent", "effective_at", "deal_type_version"]:
            if field in request.data:
                setattr(contract, field, request.data.get(field))
        contract.version += 1
        contract.save()
        return Response(serializers.ContractSerializer(contract).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def add_party(self, request, pk=None):
        require_general_manager(request.user)
        contract = self.get_object()
        contact = get_object_or_404(models.Contact, pk=request.data.get("contact"))
        party, _ = models.ContractParty.objects.get_or_create(contract=contract, contact=contact, party_role=request.data.get("party_role", "BUYER"), defaults={"identity_snapshot": {"full_name": contact.full_name, "national_code": contact.national_code}})
        models.ContractSignature.objects.get_or_create(contract_party=party)
        return Response(serializers.ContractPartySerializer(party).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def sign(self, request, pk=None):
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update().get(pk=self.get_object().pk)
        party = get_object_or_404(models.ContractParty, pk=request.data.get("contract_party"), contract=contract)
        signature, _ = models.ContractSignature.objects.get_or_create(contract_party=party)
        if signature.status == models.ContractSignature.Status.SIGNED:
            return Response(serializers.ContractSerializer(contract).data)
        signature.status = models.ContractSignature.Status.SIGNED
        signature.signed_at = timezone.now()
        signature.recorded_by = request.user
        signature.save(update_fields=["status", "signed_at", "recorded_by"])
        if contract.status == models.Contract.Status.DRAFT:
            contract.status = models.Contract.Status.SIGNING
            contract.save(update_fields=["status", "updated_at"])
        if not contract.parties.filter(signature__status=models.ContractSignature.Status.PENDING).exists() and contract.parties.exists():
            contract.signed_at = timezone.now()
            contract.save(update_fields=["signed_at", "updated_at"])
        return Response(serializers.ContractSerializer(contract).data)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def add_attachment(self, request, pk=None):
        require_general_manager(request.user)
        contract = self.get_object()
        attachment = models.ContractAttachment.objects.create(contract=contract, document_type=request.data.get("document_type", ""), file=request.FILES.get("file"), filename=(request.FILES.get("file").name if request.FILES.get("file") else request.data.get("filename", "")), uploaded_by=request.user)
        return Response(serializers.ContractAttachmentSerializer(attachment).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def add_amendment(self, request, pk=None):
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update().get(pk=self.get_object().pk)
        if contract.status != models.Contract.Status.FINALIZED:
            raise ValidationError({"status": "اصلاحیه فقط برای قرارداد قطعی است."})
        number = (contract.amendments.order_by("-amendment_number").values_list("amendment_number", flat=True).first() or 0) + 1
        amendment = models.ContractAmendment.objects.create(contract=contract, amendment_number=number, reason=request.data.get("reason", ""), previous_terms_snapshot=contract.terms_snapshot, new_terms_snapshot=request.data.get("new_terms_snapshot", {}), effective_at=request.data.get("effective_at"), status=models.ContractAmendment.Status.APPROVED, approved_by=request.user)
        contract.terms_snapshot = amendment.new_terms_snapshot
        contract.version += 1
        contract.save(update_fields=["terms_snapshot", "version", "updated_at"])
        return Response(serializers.ContractAmendmentSerializer(amendment).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def finalize(self, request, pk=None):
        require_general_manager(request.user)
        contract = models.Contract.objects.select_for_update(of=("self",)).select_related("deal__listing__property").get(pk=self.get_object().pk)
        if contract.status == models.Contract.Status.FINALIZED:
            return Response(serializers.ContractSerializer(contract).data)
        if not contract.parties.exists() or contract.parties.filter(signature__status=models.ContractSignature.Status.PENDING).exists():
            raise ValidationError({"parties": "امضای همه طرف‌ها کامل نیست."})
        prop = contract.deal.listing.property
        family = contract.deal.listing.deal_type.family if contract.deal.listing.deal_type_id else None
        conflict = models.Contract.objects.filter(deal__listing__property=prop, status=models.Contract.Status.FINALIZED).exclude(pk=contract.pk)
        if family:
            conflict = conflict.filter(deal__listing__deal_type__family=family)
        if conflict.exists():
            raise ValidationError({"detail": "برای این ملک قرارداد قطعی ناسازگار وجود دارد."})
        contract.status = models.Contract.Status.FINALIZED
        contract.finalized_at = timezone.now()
        contract.finalized_by = request.user
        contract.save(update_fields=["status", "finalized_at", "finalized_by", "updated_at"])
        deal = contract.deal
        deal.stage = models.Deal.Stage.FINALIZED
        deal.closed_at = timezone.now()
        deal.save(update_fields=["stage", "closed_at"])
        listing = deal.listing
        listing.status = Listing.Status.SOLD
        listing.save(update_fields=["status", "updated_at"])
        if family:
            Listing.objects.filter(property=prop, deal_type__family=family, status=Listing.Status.ACTIVE).exclude(pk=listing.pk).update(status=Listing.Status.ARCHIVED)
            models.Deal.objects.filter(listing__property=prop, listing__deal_type__family=family, stage=models.Deal.Stage.NEGOTIATION).exclude(pk=deal.pk).update(stage=models.Deal.Stage.LOST, closed_at=timezone.now(), closure_reason="قرارداد قطعی هم‌خانواده")
        inquiry = deal.inquiry
        inquiry.status = models.CaseStatus.COMPLETED
        inquiry.save(update_fields=["status", "updated_at"])
        services.record_transition("CONTRACT", contract.pk, "SIGNING", "FINALIZED", request.user)
        return Response(serializers.ContractSerializer(contract).data)


class CommissionPolicyViewSet(CrmBase):
    serializer_class = serializers.CommissionPolicySerializer
    queryset = models.CommissionPolicyVersion.objects.all()

    def perform_create(self, serializer):
        require_permission(self.request.user, "finance.policy")
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        require_permission(request.user, "finance.policy")
        policy = self.get_object()
        policy.status = models.CommissionPolicyVersion.Status.PUBLISHED
        policy.effective_from = policy.effective_from or timezone.now()
        policy.save(update_fields=["status", "effective_from"])
        return Response(serializers.CommissionPolicySerializer(policy).data)


class CommissionViewSet(CrmBase):
    serializer_class = serializers.CommissionSerializer
    queryset = models.Commission.objects.all().prefetch_related("shares", "allocations")

    def get_queryset(self):
        if not (has_permission(self.request.user, "finance.view") or user_is_general_manager(self.request.user)):
            return super().get_queryset().none()
        return super().get_queryset()

    @action(detail=False, methods=["post"])
    @convert_errors
    @transaction.atomic
    def create_from_contract(self, request):
        if not (has_permission(request.user, "finance.manage") or user_is_general_manager(request.user)):
            raise PermissionDenied("شما اجازه ساخت مطالبه کمیسیون را ندارید.")
        contract = get_object_or_404(models.Contract, pk=request.data.get("contract"))
        if contract.status != models.Contract.Status.FINALIZED:
            raise ValidationError({"contract": "مطالبه فقط از قرارداد قطعی ساخته می‌شود."})
        debtor = get_object_or_404(models.Contact, pk=request.data.get("debtor_contact"))
        existing = models.Commission.objects.filter(contract=contract, debtor_contact=debtor).first()
        if existing:
            return Response(serializers.CommissionSerializer(existing).data)
        policy = None
        if request.data.get("policy_version"):
            policy = get_object_or_404(models.CommissionPolicyVersion, pk=request.data.get("policy_version"), status=models.CommissionPolicyVersion.Status.PUBLISHED)
        base = request.data.get("base_amount") or contract.sale_price or contract.deposit or contract.monthly_rent or 0
        if policy:
            amount = services.commission_amount(policy, base)
            snapshot = {"policy_version_id": policy.pk, "parameters": policy.parameters, "base_amount": str(base)}
        else:
            amount = Decimal(str(request.data.get("final_amount") or 0))
            snapshot = {"base_amount": str(base), "manual": True}
        if amount <= 0:
            raise ValidationError({"final_amount": "مبلغ مطالبه باید مثبت باشد؛ سیاست منتشرشده یا مبلغ دستی معتبر لازم است."})
        commission = models.Commission.objects.create(contract=contract, debtor_contact=debtor, policy_version=policy, calculation_snapshot=snapshot, calculated_amount=amount, final_amount=amount, due_at=request.data.get("due_at"))
        for share in request.data.get("shares", []):
            share_amount = Decimal(str(share.get("amount") or 0))
            if share.get("share_percent") and not share_amount:
                share_amount = (amount * Decimal(str(share["share_percent"])) / Decimal("100")).quantize(Decimal("1"))
            models.CommissionShare.objects.create(commission=commission, beneficiary_type=share.get("beneficiary_type", "USER"), beneficiary_user_id=share.get("beneficiary_user"), share_percent=share.get("share_percent"), amount=share_amount)
        total_shares = sum(s.amount for s in commission.shares.all())
        if total_shares > amount:
            raise ValidationError({"shares": "جمع سهم‌ها از مبلغ مطالبه بیشتر است."})
        return Response(serializers.CommissionSerializer(commission).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @convert_errors
    def approve(self, request, pk=None):
        if not (has_permission(request.user, "finance.manage") or user_is_general_manager(request.user)):
            raise PermissionDenied("شما اجازه تأیید مطالبه را ندارید.")
        commission = self.get_object()
        adjustment = Decimal(str(request.data.get("adjustment_amount") or 0))
        commission.adjustment_amount = adjustment
        commission.adjustment_reason = request.data.get("adjustment_reason", "")
        commission.final_amount = commission.calculated_amount + adjustment
        if commission.final_amount < 0:
            raise ValidationError({"adjustment_amount": "مبلغ نهایی نمی‌تواند منفی باشد."})
        commission.status = models.Commission.Status.APPROVED
        commission.save()
        commission.shares.filter(status=models.CommissionShare.Status.PENDING).update(status=models.CommissionShare.Status.APPROVED)
        return Response(serializers.CommissionSerializer(commission).data)


class PaymentViewSet(CrmBase):
    serializer_class = serializers.PaymentSerializer
    queryset = models.Payment.objects.all().prefetch_related("allocations")

    def get_queryset(self):
        if not (has_permission(self.request.user, "finance.view") or user_is_general_manager(self.request.user)):
            return super().get_queryset().none()
        return super().get_queryset()

    @convert_errors
    @transaction.atomic
    def perform_create(self, serializer):
        if not (has_permission(self.request.user, "finance.manage") or user_is_general_manager(self.request.user)):
            raise PermissionDenied("شما اجازه ثبت وجه را ندارید.")
        allocations = self.request.data.get("allocations", [])
        payment_amount = Decimal(str(serializer.validated_data.get("amount") or 0))
        if payment_amount <= 0:
            raise ValidationError({"amount": "مبلغ وجه باید مثبت باشد."})
        if services.allocated_total(allocations) > payment_amount:
            raise ValidationError({"allocations": "جمع تخصیص‌ها از مبلغ وجه بیشتر است."})
        direction = serializer.validated_data.get("direction")
        for item in allocations:
            amount = Decimal(str(item.get("amount") or 0))
            if direction == models.Payment.Direction.IN:
                commission = get_object_or_404(models.Commission.objects.select_for_update(), pk=item.get("commission"))
                received = commission.allocations.filter(payment__status=models.Payment.Status.CONFIRMED, payment__direction=models.Payment.Direction.IN).aggregate(total=models.Sum("amount"))["total"] or Decimal("0") if False else None
                from django.db.models import Sum

                received = commission.allocations.filter(payment__status=models.Payment.Status.CONFIRMED, payment__direction=models.Payment.Direction.IN).aggregate(total=Sum("amount"))["total"] or Decimal("0")
                if received + amount > commission.final_amount:
                    raise ValidationError({"allocations": "تخصیص از مانده مطالبه بیشتر است."})
            else:
                share = get_object_or_404(models.CommissionShare.objects.select_for_update(), pk=item.get("commission_share"))
                from django.db.models import Sum

                paid = share.allocations.filter(payment__status=models.Payment.Status.CONFIRMED).aggregate(total=Sum("amount"))["total"] or Decimal("0")
                if paid + amount > share.amount:
                    raise ValidationError({"allocations": "پرداخت از مبلغ سهم بیشتر است."})
        payment = serializer.save(recorded_by=self.request.user)
        for commission_id in {item.get("commission") for item in allocations if item.get("commission")}:
            services.refresh_commission_status(models.Commission.objects.get(pk=commission_id))
        for share_id in {item.get("commission_share") for item in allocations if item.get("commission_share")}:
            services.refresh_share_status(models.CommissionShare.objects.get(pk=share_id))
        return payment

    @action(detail=True, methods=["post"])
    @convert_errors
    @transaction.atomic
    def reverse(self, request, pk=None):
        if not (has_permission(request.user, "finance.manage") or user_is_general_manager(request.user)):
            raise PermissionDenied("شما اجازه برگشت وجه را ندارید.")
        original = models.Payment.objects.select_for_update().get(pk=self.get_object().pk)
        if original.status == models.Payment.Status.REVERSED or hasattr(original, "reversal"):
            raise ValidationError({"status": "این وجه قبلاً برگشت خورده است."})
        reversal = models.Payment.objects.create(direction=original.direction, contact=original.contact, user=original.user, amount=original.amount, paid_at=timezone.now(), method=original.method, reference_number=f"REV-{original.pk}", recorded_by=request.user, reversal_of=original)
        for allocation in original.allocations.all():
            models.PaymentAllocation.objects.create(payment=reversal, commission=allocation.commission, commission_share=allocation.commission_share, amount=-allocation.amount)
        original.status = models.Payment.Status.REVERSED
        original.save(update_fields=["status"])
        for commission_id in set(original.allocations.values_list("commission_id", flat=True)) - {None}:
            services.refresh_commission_status(models.Commission.objects.get(pk=commission_id))
        for share_id in set(original.allocations.values_list("commission_share_id", flat=True)) - {None}:
            services.refresh_share_status(models.CommissionShare.objects.get(pk=share_id))
        return Response(serializers.PaymentSerializer(reversal).data, status=status.HTTP_201_CREATED)


class ListingCrmViewSet(CrmBase):
    serializer_class = serializers.ContactSerializer
    queryset = Listing.objects.all()

    @action(detail=False, methods=["post"])
    @convert_errors
    @transaction.atomic
    def save_listing(self, request):
        prop = get_object_or_404(Property.objects.select_for_update(), pk=request.data.get("property"))
        if not (prop.review_status == Property.ReviewStatus.APPROVED or prop.status in (Property.Status.AVAILABLE, Property.Status.RESERVED, Property.Status.SOLD)):
            raise ValidationError({"property": "فایل عرضه فقط برای ملک تأییدشده ساخته می‌شود."})
        case = getattr(prop, "registration_case", None)
        owner_id = case.assigned_to_id if case and case.acceptance_status == models.AcceptanceStatus.ACCEPTED else prop.consultant_id
        if request.user.pk != owner_id and not user_is_general_manager(request.user):
            raise PermissionDenied("فقط مسئول فعلی ملک می‌تواند فایل عرضه بسازد.")
        deal_type = get_object_or_404(DealType, pk=request.data.get("deal_type"))
        version = DealTypeVersion.objects.filter(deal_type=deal_type, status=DealTypeVersion.Status.PUBLISHED).order_by("-version_number").first()
        if version is None:
            raise ValidationError({"deal_type": "نسخه منتشرشده‌ای برای این نوع معامله وجود ندارد."})
        listing = (
            Listing.objects.filter(property=prop, deal_type=deal_type)
            .exclude(status=Listing.Status.ARCHIVED)
            .order_by("-created_at", "-id")
            .first()
        )
        payload = {
            "title": request.data.get("title") or prop.title,
            "description": request.data.get("description", ""),
            "publish_channel": request.data.get("publish_channel", Listing.PublishChannel.WEBSITE),
            "sale_price": request.data.get("sale_price"),
            "deposit": request.data.get("deposit"),
            "monthly_rent": request.data.get("monthly_rent"),
            "price_details": request.data.get("price_details", {}),
            "deal_type_version": version,
            "assigned_to_id": owner_id,
        }
        if listing is None:
            listing = Listing.objects.create(property=prop, deal_type=deal_type, created_by=request.user, status=request.data.get("status", Listing.Status.ACTIVE), **payload)
        else:
            for key, value in payload.items():
                setattr(listing, key, value)
            listing.version += 1
            if request.data.get("status") in (Listing.Status.ACTIVE, Listing.Status.PAUSED):
                listing.status = request.data["status"]
            listing.save()
        ListingPriceHistory.objects.create(listing=listing, sale_price=listing.sale_price, deposit=listing.deposit, monthly_rent=listing.monthly_rent, price_details=listing.price_details, changed_by=request.user)
        from apps.listings.serializers import ListingSerializer

        return Response(ListingSerializer(listing, context=self.get_serializer_context()).data)

    @action(detail=False, methods=["get"])
    def explore(self, request):
        qs = Listing.objects.filter(status=Listing.Status.ACTIVE).filter(Q(property__review_status=Property.ReviewStatus.APPROVED) | Q(property__status__in=[Property.Status.AVAILABLE, Property.Status.RESERVED, Property.Status.SOLD])).select_related("property", "deal_type")
        search = request.query_params.get("search")
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(property__title__icontains=search) | Q(property__district__name__icontains=search))
        data = []
        for listing in qs[:200]:
            data.append(
                {
                    "id": listing.pk,
                    "title": listing.title,
                    "deal_type": listing.deal_type_id,
                    "deal_type_name": listing.deal_type.display_name if listing.deal_type else "",
                    "sale_price": listing.sale_price,
                    "deposit": listing.deposit,
                    "monthly_rent": listing.monthly_rent,
                    "property": {"id": listing.property_id, "title": listing.property.title, "area": listing.property.area, "rooms": listing.property.rooms, "district": listing.property.district.display_name if listing.property.district else listing.property.neighborhood},
                }
            )
        return Response(data)


class DashboardViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    @action(detail=False, methods=["get"])
    def summary(self, request):
        user = request.user
        case_view = PropertyCaseViewSet()
        case_view.request = request
        inquiry_view = InquiryViewSet()
        inquiry_view.request = request
        cases = case_view.get_queryset()
        inquiries = inquiry_view.get_queryset()
        data = {
            "property_cases": cases.count(),
            "pending_leads": cases.filter(lead_status=models.LeadStatus.PENDING).count() + inquiries.filter(lead_status=models.LeadStatus.PENDING).count(),
            "pending_assignments": cases.filter(acceptance_status=models.AcceptanceStatus.PENDING, assigned_to=user).count() + inquiries.filter(acceptance_status=models.AcceptanceStatus.PENDING, assigned_to=user).count(),
            "pending_reviews": Property.objects.filter(review_status=Property.ReviewStatus.PENDING).count() if user_is_general_manager(user) or has_permission(user, "property.review_decide") else 0,
            "active_listings": Listing.objects.filter(status=Listing.Status.ACTIVE, property__review_status=Property.ReviewStatus.APPROVED).count(),
            "open_deals": models.Deal.objects.filter(stage=models.Deal.Stage.NEGOTIATION).count(),
            "my_tasks": Task.objects.filter(assigned_to=user, status=Task.Status.PENDING).count(),
        }
        if has_permission(user, "finance.view") or user_is_general_manager(user):
            from django.db.models import Sum

            data["commission_final"] = models.Commission.objects.aggregate(total=Sum("final_amount"))["total"] or 0
            data["received"] = models.PaymentAllocation.objects.filter(payment__status=models.Payment.Status.CONFIRMED, payment__direction=models.Payment.Direction.IN).aggregate(total=Sum("amount"))["total"] or 0
            data["shares_paid"] = models.PaymentAllocation.objects.filter(payment__status=models.Payment.Status.CONFIRMED, payment__direction=models.Payment.Direction.OUT).aggregate(total=Sum("amount"))["total"] or 0
        return Response(data)

    @action(detail=False, methods=["get"])
    def reports(self, request):
        user = request.user
        if not (user_is_general_manager(user) or has_permission(user, "analytics.view") or has_permission(user, "finance.view")):
            raise PermissionDenied("شما به گزارش‌ها دسترسی ندارید.")
        from django.db.models import Count, Sum

        return Response(
            {
                "cases_by_stage": list(models.PropertyRegistrationRequest.objects.values("status").annotate(count=Count("id"))),
                "deals_by_stage": list(models.Deal.objects.values("stage").annotate(count=Count("id"))),
                "commissions": {"final": models.Commission.objects.aggregate(total=Sum("final_amount"))["total"] or 0},
            }
        )


class WorkflowSettingsViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    @action(detail=False, methods=["get", "patch", "put"])
    def current(self, request):
        require_general_manager(request.user)
        instance = models.WorkflowSettings.load()
        if request.method == "GET":
            return Response(serializers.WorkflowSettingsSerializer(instance).data)
        serializer = serializers.WorkflowSettingsSerializer(instance, data=request.data, partial=request.method == "PATCH")
        serializer.is_valid(raise_exception=True)
        serializer.save(updated_by=request.user)
        return Response(serializer.data)
