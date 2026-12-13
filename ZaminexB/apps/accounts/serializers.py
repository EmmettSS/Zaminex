from apps.accounts.names import staff_display_name
from .profile_history import snapshot, record_changes, own_history, ensure_profile_writable
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from apps.analytics.metrics import consultant_performance_metrics
from apps.basics.models import City, DealType, District

from .models import AdminProfile, ConsultantProfile, ROLE_GROUP_MAP, Role, SalesRange, UserRole, group_name_for_role

from .range_users import range_manager_candidates

User = get_user_model()


class StaffUsernameSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, allow_blank=False,
                                     validators=User._meta.get_field("username").validators)

    def validate_username(self, value):
        if User.objects.exclude(pk=self.context["user_id"]).filter(username=value).exists():
            raise serializers.ValidationError("این نام کاربری قبلاً ثبت شده است.")
        return value

    def validate(self, attrs):
        if set(self.initial_data) != {"username"}:
            raise serializers.ValidationError("فقط نام کاربری را ارسال کنید.")
        return attrs


class ConsultantProfileSerializer(serializers.ModelSerializer):
    first_name = serializers.CharField(write_only=True, required=False, allow_blank=True)
    last_name = serializers.CharField(write_only=True, required=False, allow_blank=True)
    username = serializers.CharField(write_only=True, required=False, allow_blank=True)
    email = serializers.EmailField(write_only=True, required=False, allow_blank=True)
    password = serializers.CharField(
        write_only=True,
        required=False,
        min_length=8,
        error_messages={
            "min_length": "رمز عبور باید حداقل ۸ کاراکتر باشد.",
            "blank": "رمز عبور نمی‌تواند خالی باشد.",
        },
    )
    role = serializers.ChoiceField(
        choices=[UserRole.AGENT, UserRole.RANGE_MANAGER, UserRole.GENERAL_MANAGER, UserRole.INTERNAL_MANAGER, UserRole.FINANCE],
        write_only=True,
        required=False,
    )
    extra_roles = serializers.ListField(
        child=serializers.CharField(max_length=40),
        write_only=True,
        required=False,
    )

    class Meta:
        model = ConsultantProfile
        fields = [
            "id",
            "first_name",
            "last_name",
            "username",
            "email",
            "password",
            "role",
            "extra_roles",
            "full_name",
            "mobile",
            "branch",
            "profile_image",
            "hired_at",
            "notes",
            "is_active",
        ]
        read_only_fields = ["id"]

    def validate_mobile(self, value):
        if value and not value.startswith("09"):
            raise serializers.ValidationError("شماره موبایل معتبر نیست. شماره باید با ۰۹ شروع شود.")
        if value and len(value) != 11:
            raise serializers.ValidationError("شماره موبایل باید ۱۱ رقم باشد.")
        return value

    def _extra_role_groups(self, codes):
        from django.contrib.auth.models import Group

        if not isinstance(codes, list):
            raise serializers.ValidationError({"extra_roles": "فهرست نقش‌های تکمیلی معتبر نیست."})
        requested = [str(code).strip() for code in codes if str(code).strip()]
        roles = list(Role.objects.filter(code__in=requested))
        if len(roles) != len(set(requested)) or any(role.code in ROLE_GROUP_MAP for role in roles):
            raise serializers.ValidationError({"extra_roles": "نقش تکمیلی انتخاب‌شده معتبر نیست."})
        return [Group.objects.get_or_create(name=group_name_for_role(role.code))[0] for role in roles]

    def validate(self, attrs):
        if not self.context.get("is_admin_request"):
            if "extra_roles" in attrs or ("role" in attrs and (self.instance or attrs["role"] != UserRole.AGENT)):
                raise serializers.ValidationError({"role": "فقط مدیر سیستم می‌تواند نقش تعیین کند."})
        if attrs.get("mobile") == "":
            attrs["mobile"] = None

        mobile = attrs.get("mobile")
        username = attrs.get("username")

        if username and User.objects.filter(username=username).exists():
            if self.instance and self.instance.user.username == username:
                pass
            else:
                raise serializers.ValidationError({"username": "این نام کاربری قبلاً ثبت شده است."})

        if mobile and ConsultantProfile.objects.filter(mobile=mobile).exists():
            if self.instance and self.instance.mobile == mobile:
                pass
            else:
                raise serializers.ValidationError({"mobile": "این شماره موبایل قبلاً برای کاربر دیگری ثبت شده است."})

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        first_name = validated_data.pop("first_name", "")
        last_name = validated_data.pop("last_name", "")
        username = validated_data.pop("username", None) or validated_data.get("email", "")
        email = validated_data.pop("email", "")
        password = validated_data.pop("password", None)
        role = validated_data.pop("role", UserRole.AGENT)
        extra_roles = validated_data.pop("extra_roles", None)
        if extra_roles is not None and not self.context.get("is_admin_request"):
            raise serializers.ValidationError({"extra_roles": "فقط مدیر می‌تواند نقش تکمیلی تعیین کند."})
        extra_groups = self._extra_role_groups(extra_roles) if extra_roles is not None else []

        if not password:
            raise serializers.ValidationError({"password": "وارد کردن رمز عبور برای ایجاد کارشناس الزامی است."})

        full_name = validated_data.get("full_name") or f"{first_name} {last_name}".strip()

        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
            role=role,
        )

        if extra_groups:
            user.groups.add(*extra_groups)

        consultant_profile = ConsultantProfile.objects.create(
            user=user,
            full_name=full_name,
            mobile=validated_data.get("mobile", ""),
            branch=validated_data.get("branch", ""),
            profile_image=validated_data.get("profile_image", None),
            hired_at=validated_data.get("hired_at") or timezone.now().date(),
            notes=validated_data.get("notes", ""),
            is_active=validated_data.get("is_active", True),
        )

        return consultant_profile

    @transaction.atomic
    def update(self, instance, validated_data):
        ensure_profile_writable(instance, self.context.get("request"))
        instance = type(instance).objects.select_for_update().select_related("user").get(pk=instance.pk)
        before = snapshot(instance)
        if not self.context.get("can_change_staff_status", self.context.get("is_admin_request")):
            validated_data.pop("is_active", None)

        first_name = validated_data.pop("first_name", None)
        last_name = validated_data.pop("last_name", None)
        username = validated_data.pop("username", None)
        email = validated_data.pop("email", None)
        role = validated_data.pop("role", None)
        extra_roles = validated_data.pop("extra_roles", None)
        validated_data.pop("password", None)

        user = instance.user
        if self.context.get("is_admin_request") and (role or extra_roles is not None):
            from django.contrib.auth.models import Group

            base_group = Group.objects.get_or_create(name=ROLE_GROUP_MAP[role or user.role or UserRole.AGENT])[0]
            if extra_roles is not None:
                user.groups.set([base_group, *self._extra_role_groups(extra_roles)])
            else:
                user.groups.set([base_group, *user.groups.exclude(name__in=set(ROLE_GROUP_MAP.values()))])
        if first_name is not None:
            user.first_name = first_name
        if last_name is not None:
            user.last_name = last_name
        if username and username != user.username:
            user.username = username
        if email is not None:
            user.email = email
        if "is_active" in validated_data:
            user.is_active = validated_data["is_active"]
        user.save()
        if not user.is_active:
            from apps.common.session_security import flush_user_sessions
            flush_user_sessions(user)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance._skip_generic_profile_log = True
        instance.save()
        record_changes(instance, before, self.context.get("request"))

        return instance

    def to_representation(self, instance):
        data = super().to_representation(instance)
        user = instance.user
        data["full_name"] = staff_display_name(user)

        history = own_history(instance, self.context.get("request"))
        if history is not None:
            data["profile_history"] = history
        data["user"] = {
            "id": user.id,
            "username": user.username,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "email": user.email,
            "role": user.role,
        }
        data["extra_roles"] = sorted(
            group.name for group in user.groups.all() if group.name not in set(ROLE_GROUP_MAP.values())
        )
        from .permissions import has_permission
        from .scoping import can_manage_team_member
        request = self.context.get("request")
        data["can_set_password"] = bool(request and has_permission(request.user, "consultant.password_reset") and can_manage_team_member(request.user, user))
        if request and has_permission(request.user, "consultant.analytics"):
            perf = consultant_performance_metrics(instance)
            data["agentId"] = perf["agentId"]
            data["tenureDays"] = perf["tenureDays"]
            if has_permission(request.user, "task.view"):
                data["tasksOverdueCount"] = perf["tasksOverdueCount"]
            if has_permission(request.user, "followup.view"):
                data["followupsOverdueCount"] = perf["followupsOverdueCount"]
            if has_permission(request.user, "deal.view"):
                data["closedDealsCount"] = perf["closedDealsCount"]
            if all(has_permission(request.user, code) for code in ("task.view", "followup.view", "deal.view")):
                for key in ("completedWorkCount", "overdueWorkCount", "headlineValue", "headlineLabel"):
                    data[key] = perf[key]
        return data

class AdminProfileSerializer(serializers.ModelSerializer):
    first_name = serializers.CharField(write_only=True, required=False, allow_blank=True)
    last_name = serializers.CharField(write_only=True, required=False, allow_blank=True)
    username = serializers.CharField(write_only=True, required=False, allow_blank=True)
    email = serializers.EmailField(write_only=True, required=False, allow_blank=True)
    password = serializers.CharField(
        write_only=True,
        required=False,
        min_length=8,
        error_messages={
            "min_length": "رمز عبور باید حداقل ۸ کاراکتر باشد.",
            "blank": "رمز عبور نمی‌تواند خالی باشد.",
        },
    )

    class Meta:
        model = AdminProfile
        fields = [
            "id",
            "first_name",
            "last_name",
            "username",
            "email",
            "password",
            "full_name",
            "mobile",
            "branch",
            "profile_image",
            "hired_at",
            "notes",
            "is_active",
        ]
        read_only_fields = ["id", "is_active"]

    def validate_mobile(self, value):
        if value and not value.startswith("09"):
            raise serializers.ValidationError("شماره موبایل معتبر نیست. شماره باید با ۰۹ شروع شود.")
        if value and len(value) != 11:
            raise serializers.ValidationError("شماره موبایل باید ۱۱ رقم باشد.")
        return value

    def validate(self, attrs):
        if attrs.get("mobile") == "":
            attrs["mobile"] = None

        username = attrs.get("username")
        if username and User.objects.filter(username=username).exists():
            if self.instance and self.instance.user.username == username:
                pass
            else:
                raise serializers.ValidationError({"username": "این نام کاربری قبلاً ثبت شده است."})

        return attrs

    @transaction.atomic
    def update(self, instance, validated_data):
        ensure_profile_writable(instance, self.context.get("request"))
        instance = type(instance).objects.select_for_update().select_related("user").get(pk=instance.pk)
        before = snapshot(instance)
        first_name = validated_data.pop("first_name", None)
        last_name = validated_data.pop("last_name", None)
        username = validated_data.pop("username", None)
        email = validated_data.pop("email", None)
        validated_data.pop("password", None)

        user = instance.user
        if first_name is not None:
            user.first_name = first_name
        if last_name is not None:
            user.last_name = last_name
        if username and username != user.username:
            user.username = username
        if email is not None:
            user.email = email
        user.save()

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        if not instance.full_name:
            full = f"{user.first_name} {user.last_name}".strip()
            if full:
                instance.full_name = full

        instance._skip_generic_profile_log = True
        instance.save()
        record_changes(instance, before, self.context.get("request"))
        return instance

    def to_representation(self, instance):
        data = super().to_representation(instance)
        user = instance.user
        data["full_name"] = staff_display_name(user)
        history = own_history(instance, self.context.get("request"))
        if history is not None:
            data["profile_history"] = history
        data["user"] = {
            "id": user.id,
            "username": user.username,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "email": user.email,
            "role": user.role,
        }
        return data


class RangeUserSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "name", "role"]

    def get_name(self, obj):
        return staff_display_name(obj)


class SalesRangeSerializer(serializers.ModelSerializer):
    deal_type_ids = serializers.PrimaryKeyRelatedField(
        many=True, source="deal_types", required=False, queryset=DealType.objects.filter(is_active=True),
    )
    city_ids = serializers.PrimaryKeyRelatedField(
        many=True, source="cities", required=False, queryset=City.objects.filter(is_active=True),
    )
    district_ids = serializers.PrimaryKeyRelatedField(
        many=True, source="districts", required=False, queryset=District.objects.filter(is_active=True),
    )
    managers = serializers.SerializerMethodField()
    members = RangeUserSerializer(many=True, read_only=True)
    manager_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        source="managers",
        write_only=True,
        required=False,
        queryset=range_manager_candidates(),
    )
    member_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        source="members",
        write_only=True,
        required=False,
        queryset=User.objects.filter(groups__name="AGENT", is_active=True),
    )

    class Meta:
        model = SalesRange
        fields = [
            "id",
            "name",
            "is_active",
            "managers",
            "members",
            "deal_type_ids",
            "city_ids",
            "district_ids",
            "manager_ids",
            "member_ids",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def get_managers(self, obj):
        # Match the options and write validation so saved ranges can be edited.
        if not hasattr(self, "_range_manager_candidate_ids"):
            self._range_manager_candidate_ids = set(
                range_manager_candidates().values_list("pk", flat=True)
            )
        managers = [
            user for user in obj.managers.all()
            if user.pk in self._range_manager_candidate_ids
        ]
        return RangeUserSerializer(managers, many=True, context=self.context).data

    def validate_name(self, value):
        name = (value or "").strip()
        if not name:
            raise serializers.ValidationError("نام رنج الزامی است.")
        queryset = SalesRange.objects.filter(name=name)
        if self.instance is not None:
            queryset = queryset.exclude(pk=self.instance.pk)
        if queryset.exists():
            raise serializers.ValidationError("رنجی با این نام وجود دارد.")
        return name
