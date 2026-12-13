from zoneinfo import ZoneInfo

from django.db import transaction
from django.db.models import prefetch_related_objects, Case, F, IntegerField, OuterRef, Prefetch, Q, Subquery, When
from django.db.models.functions import Substr
from django.utils import timezone

from rest_framework import filters, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import require_permission, has_permission
from .access import scoped_task_queryset
from .deadlines import with_deadline, overdue_condition
from apps.common.date_filters import (
    apply_date_field_range,
    parse_gregorian_date,
    validate_date_range,
)
from apps.common.pagination import LargeListPagination
from apps.common.thread_locals import set_current_user
from apps.listings.models import PropertyFile

from .history import task_history_items
from .models import Task
from .serializers import TaskSerializer


class TaskViewSet(viewsets.ModelViewSet):
    serializer_class = TaskSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = LargeListPagination
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = [
        "title",
        "description",
        "assigned_to__username",
        "assigned_to__first_name",
        "assigned_to__last_name",
        "created_by__username",
        "property__title",
        "property__internal_code",
        "property_case__code",
        "property_case__contact__full_name",
        "inquiry__code",
        "inquiry__contact__full_name",
    ]
    ordering_fields = ["due_date", "created_at", "updated_at", "priority", "status"]
    ordering = ["-created_at"]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method in {"GET", "HEAD"}:
            if self.action == "types" and has_permission(request.user, "task.manage"):
                return
            require_permission(request.user, "task.view")

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return Task.objects.none()

        # The request actor is distinct from the users joined on each task.
        prefetch_related_objects([user], "groups")
        qs = Task.objects.select_related(
            "linked_followup",
            "assigned_to",
            "assigned_to__consultant_profile",
            "created_by",
            "created_by__consultant_profile",
            "property",
            "property_case",
            "property_case__contact",
            "inquiry",
            "inquiry__contact",
        ).prefetch_related(
            "assigned_to__groups", "created_by__groups", "viewings",
            Prefetch(
                "property__property_files",
                queryset=PropertyFile.objects.select_related("deal_type"),
            )
        )

        qs = with_deadline(scoped_task_queryset(user, qs))

        # Older generated lead-review tasks did not store their case relation.
        # Resolve only their exact generated title, within the viewer's case scope,
        # in the same query. Never rewrite historical tasks or infer from loose text.
        from apps.crm.models import PropertyRegistrationRequest, RangeRoute
        from apps.crm.services.access import scoped_case_queryset

        legacy_cases = scoped_case_queryset(user, PropertyRegistrationRequest.objects.all()).filter(
            code=Substr(OuterRef("title"), len("بررسی سرنخ ") + 1),
        )
        supply_routes = RangeRoute.objects.filter(task_id=OuterRef("pk"), listing_id__isnull=False).order_by("pk")
        qs = qs.annotate(
            supply_file_id=Subquery(supply_routes.values("listing_id")[:1]),
            legacy_property_case_id=Case(
                When(
                    property_case__isnull=True,
                    inquiry__isnull=True,
                    title__startswith="بررسی سرنخ ",
                    then=Subquery(legacy_cases.values("pk")[:1]),
                ),
                default=None,
                output_field=IntegerField(),
            ),
        )

        origin = self.request.query_params.get("origin")
        if origin == "self":
            qs = qs.filter(created_by_id=F("assigned_to_id"))
        elif origin == "assigned":
            qs = qs.exclude(created_by_id=F("assigned_to_id"))
        elif origin == "unknown":
            qs = qs.none()  # Task.created_by is non-nullable.

        category = self.request.query_params.get("category")
        category_filters = {
            "supply": Q(coverage_routes__listing__isnull=False),
            "appraisal": Q(task_type__in=[Task.TaskType.SITE_VISIT, Task.TaskType.INSPECTION]),
            "property": Q(property_case__isnull=False),
            "inquiry": Q(inquiry__isnull=False),
            "followup": Q(task_type=Task.TaskType.FOLLOW_UP),
            "viewing": Q(task_type=Task.TaskType.VIEWING),
            "contract": Q(task_type__in=[Task.TaskType.CONTRACT, Task.TaskType.NEGOTIATION]),
        }
        previous = Q(pk__in=[])
        for name, condition in category_filters.items():
            if category == name:
                qs = qs.filter(condition).exclude(previous).distinct()
                break
            previous |= condition
        if category == "other":
            qs = qs.exclude(previous)

        scope = self.request.query_params.get("scope")
        if scope == "mine":
            qs = qs.filter(assigned_to=user)
        elif scope == "created":
            qs = qs.filter(created_by=user)

        assigned_to = self.request.query_params.get("assignedTo")
        if assigned_to:
            qs = qs.filter(assigned_to_id=assigned_to)

        property_id = self.request.query_params.get("propertyId")
        if property_id:
            qs = qs.filter(property_id=property_id)

        property_case_id = self.request.query_params.get("propertyCaseId")
        if property_case_id:
            qs = qs.filter(property_case_id=property_case_id)

        inquiry_id = self.request.query_params.get("inquiryId")
        if inquiry_id:
            qs = qs.filter(inquiry_id=inquiry_id)

        task_status = self.request.query_params.get("status")
        if task_status:
            qs = qs.filter(status=task_status.upper())

        priority = self.request.query_params.get("priority")
        if priority:
            qs = qs.filter(priority=priority.upper())

        task_type = self.request.query_params.get("taskType")
        if task_type:
            qs = qs.filter(task_type=task_type.upper())

        work_status = self.request.query_params.get("workStatus")
        today = timezone.localtime(timezone.now(), ZoneInfo("Asia/Tehran")).date()
        if work_status in {"open", "overdue", "today", "upcoming"}:
            qs = qs.filter(status__in=[Task.Status.PENDING, Task.Status.IN_PROGRESS])
            if work_status == "overdue":
                qs = qs.filter(overdue_condition())
            elif work_status == "today":
                qs = qs.filter(due_date=today)
            elif work_status == "upcoming":
                qs = qs.filter(due_date__gt=today)
        elif work_status == "completed":
            qs = qs.filter(status=Task.Status.COMPLETED)

        due_from = parse_gregorian_date(
            self.request.query_params.get("dueDateFrom"), "dueDateFrom"
        )
        due_to = parse_gregorian_date(
            self.request.query_params.get("dueDateTo"), "dueDateTo"
        )
        validate_date_range(due_from, due_to, "dueDateFrom", "dueDateTo")
        qs = apply_date_field_range(qs, "due_date", due_from, due_to)

        return qs

    def _bind_actor(self):
        user = getattr(self.request, "user", None)
        if user and getattr(user, "is_authenticated", False):
            set_current_user(user)

    @transaction.atomic
    def perform_create(self, serializer):
        self._bind_actor()
        user = self.request.user
        require_permission(
            user, "task.manage", "شما اجازه ساخت وظیفه را ندارید."
        )
        if not serializer.validated_data.get("created_by"):
            task = serializer.save(created_by=user, source=Task.Source.MANUAL)
        else:
            task = serializer.save(source=Task.Source.MANUAL)

        from .services import notify_manual_assignment
        notify_manual_assignment(task, user)

    @transaction.atomic
    def perform_update(self, serializer):
        self._bind_actor()
        require_permission(
            self.request.user, "task.manage", "شما اجازه ویرایش وظیفه را ندارید."
        )
        previous_assignee = serializer.instance.assigned_to_id
        task = serializer.save()
        if task.assigned_to_id != previous_assignee:
            from .services import notify_manual_assignment
            notify_manual_assignment(task, self.request.user)

    def perform_destroy(self, instance):
        self._bind_actor()
        require_permission(
            self.request.user, "task.manage", "شما اجازه حذف وظیفه را ندارید."
        )
        from rest_framework.exceptions import ValidationError
        if instance.appraisal_cycle_id or instance.workflow_purpose:
            raise ValidationError({"detail": "این وظیفه فقط از عملیات پرونده مرتبط مدیریت می‌شود."})
        if hasattr(instance, "linked_followup"):
            raise ValidationError({"detail": "این وظیفه به پیگیری متصل است؛ پیگیری مرتبط را بایگانی کنید."})
        instance.delete()

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        self._bind_actor()
        require_permission(
            request.user, "task.manage", "شما اجازه تکمیل وظیفه را ندارید."
        )
        instance = self.get_object()
        from rest_framework.exceptions import ValidationError
        if instance.appraisal_cycle_id or instance.workflow_purpose:
            raise ValidationError({"detail": "این وظیفه فقط از عملیات پرونده مرتبط مدیریت می‌شود."})
        if hasattr(instance, "linked_followup"):
            raise ValidationError({"detail": "نتیجه را از پیگیری مرتبط ثبت کنید."})
        instance.mark_completed()
        return Response(TaskSerializer(instance, context=self.get_serializer_context()).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"])
    def reschedule(self, request, pk=None):
        from .services import reschedule_task
        self._bind_actor()
        instance = reschedule_task(self.get_object().pk, request.user, request.data)
        return Response(TaskSerializer(instance, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["get"], url_path="history")
    def history(self, request, pk=None):
        instance = self.get_object()
        return Response({"results": task_history_items(instance)}, status=status.HTTP_200_OK)

    @action(detail=False, methods=["get"], url_path="summary")
    def summary(self, request):
        queryset = self.get_queryset()
        return Response(
            {
                "total": queryset.count(),
                "pending": queryset.filter(status="PENDING").count(),
                "in_progress": queryset.filter(status="IN_PROGRESS").count(),
                "completed": queryset.filter(status="COMPLETED").count(),
                "cancelled": queryset.filter(status="CANCELLED").count(),
                "overdue": queryset.filter(overdue_condition()).count(),
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["get"], url_path="types")
    def types(self, request):
        from .models import Task as TaskModel

        persian_labels = {
            "VIEWING": "بازدید ملک",
            "DOCUMENT": "بررسی مدارک",
            "NEGOTIATION": "مذاکره و نشست",
            "FOLLOW_UP": "پیگیری مستمر",
            "ADMINISTRATIVE": "امور اداری و دفتری",
            "SITE_VISIT": "کارشناسی میدانی",
            "CONTRACT": "عقد قرارداد",
            "INSPECTION": "بازرسی فنی",
        }
        
        task_types = []
        for choice in TaskModel.TaskType.choices:
            value = choice[0]
            task_types.append({
                "value": value,
                "label": persian_labels.get(value, choice[1]),
            })
        
        return Response(task_types, status=status.HTTP_200_OK)
