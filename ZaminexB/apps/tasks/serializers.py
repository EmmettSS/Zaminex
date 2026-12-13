from apps.accounts.names import staff_display_name
from django.contrib.auth import get_user_model
from django.utils import timezone
from django.utils.functional import cached_property
from rest_framework import serializers

from apps.properties.models import Property

from .models import Task


User = get_user_model()


class UserMiniSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    mobile = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "name", "email", "mobile", "role"]

    def get_name(self, obj):
        return staff_display_name(obj)

    def get_mobile(self, obj):
        profile = getattr(obj, "consultant_profile", None)
        return profile.mobile if profile else None


class PropertyMiniSerializer(serializers.ModelSerializer):
    district = serializers.CharField(source="neighborhood", read_only=True)
    price = serializers.SerializerMethodField()

    def get_price(self, obj):
        from apps.analytics.metrics import effective_sale_price

        price = effective_sale_price(obj)
        return str(price) if price is not None else None


    class Meta:
        model = Property
        fields = ["id", "title", "district", "price", "area", "floor", "internal_code"]


class TaskSerializer(serializers.ModelSerializer):
    supplyFileId = serializers.SerializerMethodField()

    def get_supplyFileId(self, obj):
        if hasattr(obj, "supply_file_id"):
            return obj.supply_file_id
        return obj.coverage_routes.filter(listing__isnull=False).order_by("pk").values_list("listing_id", flat=True).first()

    assigned_to = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(groups__name__in=["AGENT", "RANGE_MANAGER"]).distinct(),
        required=False,
        allow_null=True,
    )
    assigned_to_detail = UserMiniSerializer(source="assigned_to", read_only=True)
    created_by_detail = UserMiniSerializer(source="created_by", read_only=True)
    property_detail = PropertyMiniSerializer(source="property", read_only=True)
    property_case_code = serializers.CharField(source="property_case.code", read_only=True, allow_null=True)
    inquiry_code = serializers.CharField(source="inquiry.code", read_only=True, allow_null=True)
    propertyCaseId = serializers.SerializerMethodField()
    inquiryId = serializers.IntegerField(source="inquiry_id", read_only=True, allow_null=True)

    createdById = serializers.IntegerField(source="created_by_id", read_only=True)
    createdByRole = serializers.CharField(source="created_by.role", read_only=True)
    origin = serializers.SerializerMethodField()
    canReschedule = serializers.SerializerMethodField()
    followupId = serializers.SerializerMethodField()
    followupCanReschedule = serializers.SerializerMethodField()

    def get_origin(self, obj):
        if not obj.created_by_id:
            return "unknown"
        return "self" if obj.created_by_id == obj.assigned_to_id else "assigned"

    @cached_property
    def _reschedule_permissions(self):
        from apps.accounts.permissions import has_permission, user_is_general_manager
        user = getattr(self.context.get("request"), "user", None)
        general_manager = user_is_general_manager(user)
        return (has_permission(user, "task.manage"), general_manager)

    def get_canReschedule(self, obj):
        from .access import can_reschedule_task
        return can_reschedule_task(
            getattr(self.context.get("request"), "user", None), obj,
            permissions=self._reschedule_permissions,
        )

    @cached_property
    def _followup_reschedule_permissions(self):
        from apps.accounts.permissions import has_permission
        general_manager = self._reschedule_permissions[1]
        user = getattr(self.context.get("request"), "user", None)
        return (has_permission(user, "followup.manage"), general_manager)

    def get_followupCanReschedule(self, obj):
        from apps.crm.services.followup_workflow import can_reschedule_follow_up
        followup = getattr(obj, "linked_followup", None)
        return bool(followup and can_reschedule_follow_up(
            getattr(self.context.get("request"), "user", None), followup,
            permissions=self._followup_reschedule_permissions,
        ))

    def get_followupId(self, obj):
        return obj.linked_followup.pk if hasattr(obj, "linked_followup") else None

    taskType = serializers.SerializerMethodField()
    assignee = serializers.SerializerMethodField()
    assigneeId = serializers.IntegerField(source="assigned_to_id", read_only=True)
    creator = serializers.SerializerMethodField()
    propertyId = serializers.IntegerField(source="property_id", read_only=True, allow_null=True)
    dueAt = serializers.SerializerMethodField()

    def get_dueAt(self, obj):
        from .deadlines import exact_deadline
        deadline = exact_deadline(obj)
        return deadline.isoformat() if deadline else None

    due = serializers.DateField(source="due_date", read_only=True)
    isOverdue = serializers.SerializerMethodField()
    completionDate = serializers.SerializerMethodField()
    statusLabel = serializers.SerializerMethodField()
    priorityLabel = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = ["supplyFileId", 
            "id", "createdById", "createdByRole", "origin", "canReschedule", "followupId", "followupCanReschedule", "dueAt", "due_at", "source", "reschedule_history",
            "title",
            "description",
            "note",
            "status",
            "priority",
            "task_type",
            "taskType",
            "assigned_to",
            "assigned_to_detail",
            "assignee",
            "assigneeId",
            "created_by",
            "created_by_detail",
            "creator",
            "property",
            "property_detail",
            "property_case",
            "property_case_code",
            "propertyCaseId",
            "inquiry",
            "inquiry_code",
            "inquiryId",
            "propertyId",
            "due_date",
            "due",
            "isOverdue",
            "completed_at",
            "completionDate",
            "created_at",
            "updated_at",
            "statusLabel",
            "priorityLabel",
        ]
        read_only_fields = ["source", "reschedule_history", "created_by", "created_at", "updated_at", "completed_at"]

    def get_propertyCaseId(self, obj):
        return obj.property_case_id or getattr(obj, "legacy_property_case_id", None)

    def get_taskType(self, obj):
        return obj.get_task_type_display()

    def get_assignee(self, obj):
        if not obj.assigned_to:
            return None
        return staff_display_name(obj.assigned_to)

    def get_creator(self, obj):
        if not obj.created_by:
            return None
        return staff_display_name(obj.created_by)

    def get_isOverdue(self, obj):
        return bool(obj.is_overdue())

    def get_completionDate(self, obj):
        if not obj.completed_at:
            return None
        return obj.completed_at.date().isoformat()

    def get_statusLabel(self, obj):
        return obj.get_status_display()

    def get_priorityLabel(self, obj):
        return obj.get_priority_display()


    def to_internal_value(self, data):
        if hasattr(data, "copy"):
            data = data.copy()

        if "taskType" in data and "task_type" not in data:
            value = str(data["taskType"]).strip()
            data["task_type"] = value.upper() if value.upper() in dict(Task.TaskType.choices) else value

        if "priority" in data:
            value = str(data["priority"]).strip()
            data["priority"] = value.upper() if value.upper() in dict(Task.Priority.choices) else value.lower()

        if "status" in data and isinstance(data["status"], str):
            data["status"] = data["status"].upper()

        if "assignee" in data and "assigned_to" not in data:
            value = data["assignee"]
            if value not in (None, "", "null"):
                data["assigned_to"] = value
            data.pop("assignee", None)

        if "propertyId" in data and "property" not in data:
            pid = data["propertyId"]
            if pid in (None, "", "null"):
                data.pop("propertyId", None)
            else:
                data["property"] = pid

        if "propertyCaseId" in data and "property_case" not in data:
            data["property_case"] = data.pop("propertyCaseId")

        if "inquiryId" in data and "inquiry" not in data:
            data["inquiry"] = data.pop("inquiryId")

        if "dueAt" in data:
            data["due_at"] = data.pop("dueAt")
        if data.get("due_at"):
            from .deadlines import parse_deadline
            parsed = parse_deadline(data["due_at"])
            data["due_at"] = parsed
            from zoneinfo import ZoneInfo
            data["due_date"] = timezone.localtime(parsed, ZoneInfo("Asia/Tehran")).date().isoformat()

        if "due" in data and "due_date" not in data:
            data["due_date"] = data["due"]

        return super().to_internal_value(data)

    def validate(self, attrs):
        from apps.accounts.scoping import user_in_scope, user_is_admin
        from apps.common.access import can_access_property
        from apps.crm.services import can_view_case

        if not self.instance and not attrs.get("due_at"):
            raise serializers.ValidationError({"due_at": "تاریخ و ساعت سررسید الزامی است."})
        if self.instance:
            if {"due_at", "dueAt", "due_date", "due"} & set(self.initial_data):
                raise serializers.ValidationError({"due_date": "از عملیات تعویق با دلیل استفاده کنید."})
            from .access import is_workflow_task
            if is_workflow_task(self.instance):
                if self.instance.workflow_purpose:
                    forbidden = {"status", "assigned_to", "property", "property_case", "inquiry", "task_type"} & set(attrs)
                    if forbidden:
                        raise serializers.ValidationError({field: "این وظیفه فقط از عملیات پرونده مرتبط مدیریت می‌شود." for field in forbidden})
                if self.instance.appraisal_cycle_id:
                    forbidden = {"status", "assigned_to", "property", "property_case", "inquiry", "task_type"} & set(attrs)
                    if forbidden:
                        raise serializers.ValidationError({field: "وظیفه کارشناسی فقط از فرمان پرونده مدیریت می‌شود." for field in forbidden})
                for field in ("task_type", "property_case", "inquiry"):
                    previous = getattr(self.instance, field)
                    if field in attrs and attrs[field] != previous:
                        raise serializers.ValidationError({field: "نوع و ارتباط وظیفهٔ فرایندی از این مسیر قابل تغییر نیست."})
            if hasattr(self.instance, "linked_followup"):
                forbidden = {"status", "assigned_to", "property_case", "inquiry", "task_type"} & set(attrs)
                if forbidden:
                    raise serializers.ValidationError({field: "این وظیفه از پیگیری مرتبط مدیریت می‌شود." for field in forbidden})
        request = self.context.get("request")
        user = getattr(request, "user", None) if request else None
        instance = self.instance

        if user and getattr(user, "is_authenticated", False):
            assigned_to = attrs.get(
                "assigned_to", instance.assigned_to if instance else None
            )
            from apps.accounts.permissions import user_is_general_manager
            if (
                "assigned_to" in attrs
                and assigned_to is not None
                and assigned_to.pk != user.pk
                and assigned_to.role == "RANGE_MANAGER"
                and not user_is_general_manager(user)
            ):
                raise serializers.ValidationError(
                    {"assigned_to": "واگذاری وظیفه به مدیر رنج فقط برای مدیر بالادست مجاز است."}
                )
            if (
                assigned_to is not None
                and assigned_to.pk != user.pk
                and not user_is_admin(user)
                and not user_in_scope(user, assigned_to.pk)
            ):
                raise serializers.ValidationError(
                    {"assigned_to": "این کاربر در رنج شما نیست."}
                )

            prop = attrs.get("property", instance.property if instance else None)
            if prop is not None and not can_access_property(user, prop):
                raise serializers.ValidationError(
                    {"property": "شما به این ملک دسترسی ندارید."}
                )

            property_case = attrs.get(
                "property_case", instance.property_case if instance else None
            )
            inquiry = attrs.get("inquiry", instance.inquiry if instance else None)
            if property_case is not None and inquiry is not None:
                raise serializers.ValidationError(
                    {"property_case": "وظیفه فقط به یک پرونده یا درخواست متصل می‌شود."}
                )
            if property_case is not None and not can_view_case(user, property_case):
                raise serializers.ValidationError(
                    {"property_case": "شما به این پرونده دسترسی ندارید."}
                )
            if inquiry is not None and not can_view_case(user, inquiry):
                raise serializers.ValidationError(
                    {"inquiry": "شما به این درخواست دسترسی ندارید."}
                )

        new_status = attrs.get("status")
        if new_status == Task.Status.COMPLETED:
            if not instance or not instance.completed_at:
                attrs["completed_at"] = timezone.now()
        elif (
            new_status
            and new_status != Task.Status.COMPLETED
            and instance
            and instance.completed_at
        ):
            attrs["completed_at"] = None
        return attrs
