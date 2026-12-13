from django.contrib.auth import get_user_model, login, update_session_auth_hash
from django.contrib.auth.views import LoginView
import re

from django.db import IntegrityError, transaction
from django.db.models.deletion import ProtectedError
from django.http import HttpResponseRedirect
from django.middleware.csrf import get_token
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.csrf import ensure_csrf_cookie

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .forms import INACTIVE_ACCOUNT_MESSAGE, ZaminexAuthenticationForm
from .models import (
    AdminProfile,
    ConsultantProfile,
    LoginMethod,
    Role,
    RolePermission,
    ROLE_GROUP_MAP,
    SalesRange,
    group_name_for_role,
    ScopeMembership,
    UserRole,
)
from .permission_catalog import PERMISSION_CODES, PERMISSION_DEFINITIONS
from .permissions import staff_operation_permission, require_permission, has_permission, permission_codes_for_user, user_is_general_manager, user_is_system_manager, user_group_names
from .range_users import range_manager_candidates
from .scoping import can_manage_team_member, team_user_ids, user_is_admin, staff_profiles_at_or_below
from .serializers import (
    AdminProfileSerializer,
    ConsultantProfileSerializer,
    RangeUserSerializer,
    SalesRangeSerializer,
)
from .sms import (
    OtpVerificationError,
    SmsSendError,
    active_login_method,
    find_user_by_mobile,
    is_sms_configured,
    issue_code,
    normalize_mobile,
    otp_length,
    resend_cooldown_remaining,
    send_verification_code,
    set_login_method,
    verify_code,
)
from .throttles import SmsRequestRateThrottle, SmsVerifyRateThrottle


def _safe_next_url(request) -> str:
    next_url = (request.data.get("next") or "").strip()
    if next_url and url_has_allowed_host_and_scheme(
        url=next_url,
        allowed_hosts={request.get_host()},
        require_https=request.is_secure(),
    ):
        return next_url
    return "/"


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CustomLoginView(LoginView):
    template_name = "accounts/login.html"
    form_class = ZaminexAuthenticationForm

    def get(self, request, *args, **kwargs):
        if request.user.is_authenticated:
            redirect_to = self.get_success_url()
            if redirect_to == request.path:
                raise ValueError(
                    "Redirection loop for authenticated user detected. Check that "
                    "your LOGIN_REDIRECT_URL doesn't point to a login page."
                )
            return HttpResponseRedirect(redirect_to)
        return super().get(request, *args, **kwargs)

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)

        context["initial_data"] = {
            "isAuthenticated": False,
            "role": None,
            "userName": "",
            "currentConsultantId": None,
            "initialPage": "login",
            "loginUrl": "/accounts/login/",
            "logoutUrl": "/accounts/logout/",
            "csrfToken": get_token(self.request),
            "next": self.request.GET.get("next", "/"),
            "loginMethod": active_login_method(),
        }

        form = context.get("form")
        login_errors = {}

        if form and form.errors:
            for field, error_list in form.errors.items():
                login_errors[field] = [str(e) for e in error_list]

        if self.request.GET.get("deactivated"):
            login_errors.setdefault("__all__", []).append(INACTIVE_ACCOUNT_MESSAGE)

        context["login_errors"] = login_errors
        return context


class IsAdminRole(BasePermission):
    message = "فقط مدیران به این بخش دسترسی دارند."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and getattr(request.user, "role", "") == UserRole.ADMIN
        )


class LoginOptionsView(APIView):
    permission_classes = [IsAuthenticated]

    def _forbidden(self):
        return Response(
            {"detail": "شما اجازه تغییر روش ورود را ندارید."},
            status=status.HTTP_403_FORBIDDEN,
        )

    def get(self, request):
        if not (has_permission(request.user, "login.settings") or has_permission(request.user, "system.status")):
            return self._forbidden()
        return Response(
            {"method": active_login_method(), "smsConfigured": is_sms_configured()}
        )

    def patch(self, request):
        if not has_permission(request.user, "login.settings"):
            return self._forbidden()
        method = (request.data.get("method") or "").strip()
        if method not in LoginMethod.values:
            return Response(
                {"detail": "روش ورود انتخاب‌شده معتبر نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        set_login_method(method)
        return Response({"method": method, "smsConfigured": is_sms_configured()})


class SmsLoginRequestView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [SmsRequestRateThrottle]

    def post(self, request):
        if active_login_method() != LoginMethod.SMS:
            return Response(
                {"detail": "ورود با کد پیامکی در حال حاضر غیرفعال است."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_mobile = (request.data.get("mobile") or "").strip()
        try:
            mobile = normalize_mobile(raw_mobile)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        user, _reason = find_user_by_mobile(mobile)
        if user is None:
            return Response(
                {"detail": "در صورت ثبت بودن شماره، کد تأیید برای شما پیامک می‌شود."},
                status=status.HTTP_200_OK,
            )

        cooldown = resend_cooldown_remaining(mobile)
        if cooldown > 0:
            return Response(
                {
                    "detail": f"ارسال کد به‌تازگی انجام شده است. {cooldown} ثانیه دیگر صبر کنید."
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        try:
            code = issue_code(mobile)
            send_verification_code(mobile, code)
        except SmsSendError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        return Response(
            {"detail": "کد تأیید برای شماره شما پیامک شد."},
            status=status.HTTP_200_OK,
        )


class SmsLoginVerifyView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [SmsVerifyRateThrottle]

    def post(self, request):
        if active_login_method() != LoginMethod.SMS:
            return Response(
                {"detail": "ورود با کد پیامکی در حال حاضر غیرفعال است."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_mobile = (request.data.get("mobile") or "").strip()
        code = (request.data.get("code") or "").strip()
        try:
            mobile = normalize_mobile(raw_mobile)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        if not code.isdigit() or len(code) != otp_length():
            return Response(
                {"detail": "کد تأیید واردشده صحیح نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            user = verify_code(mobile, code)
        except OtpVerificationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        login(request, user)
        return Response(
            {"detail": "ورود با موفقیت انجام شد.", "next": _safe_next_url(request)},
            status=status.HTTP_200_OK,
        )


def change_password_for_user(request) -> Response:
    user = request.user
    current_password = request.data.get("current_password") or request.data.get("currentPassword")
    new_password = request.data.get("new_password") or request.data.get("newPassword")

    if not current_password or not new_password:
        return Response(
            {"detail": "وارد کردن رمز عبور فعلی و رمز عبور جدید الزامی است."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if not user.check_password(current_password):
        return Response(
            {"detail": "رمز عبور فعلی نامعتبر است."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if len(new_password) < 8:
        return Response(
            {"detail": "رمز عبور جدید باید حداقل ۸ کاراکتر باشد."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    user.set_password(new_password)
    user.save()
    update_session_auth_hash(request, user)
    from apps.common.session_security import flush_user_sessions

    flush_user_sessions(user, keep_session_key=request.session.session_key)

    return Response({"detail": "رمز عبور با موفقیت تغییر کرد."}, status=status.HTTP_200_OK)


def personal_profile_write_denial(request):
    """Personal editing never grants staff administration or role changes."""
    if getattr(request.user, "role", "") in {UserRole.AGENT, UserRole.RANGE_MANAGER}:
        return Response({"detail": "پروفایل شما فقط قابل مشاهده است؛ برای اصلاح اطلاعات با مدیر تماس بگیرید."}, status=403)
    allowed = {"notes"}
    if has_permission(request.user, "profile.edit"):
        allowed |= {"first_name", "last_name", "full_name", "email", "mobile", "branch"}
    if set(request.data) - allowed:
        return Response(
            {"detail": "ویرایش اطلاعات اصلی پروفایل به مجوز مربوط نیاز دارد؛ فقط بیوگرافی را می‌توانید تغییر دهید."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return None


class ConsultantProfileViewSet(viewsets.ModelViewSet):
    serializer_class = ConsultantProfileSerializer
    permission_classes = [IsAuthenticated]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if self.action in {"list", "retrieve"}:
            require_permission(request.user, "staff.manage")
        elif self.action in {"create", "destroy", "update", "partial_update"}:
            # Personal profile edits keep their independent profile policy.
            own_profile = (
                self.action in {"update", "partial_update"}
                and kwargs.get("pk") is not None
                and ConsultantProfile.objects.filter(pk=kwargs["pk"], user=request.user).exists()
            )
            if not own_profile:
                require_permission(request.user, staff_operation_permission(self.action, request.data))

    def get_queryset(self):
        user = self.request.user
        queryset = ConsultantProfile.objects.select_related("user").filter(
            user__groups__name__in=["AGENT", "RANGE_MANAGER", "GENERAL_MANAGER", "INTERNAL_MANAGER", "FINANCE"]
        )
        queryset = staff_profiles_at_or_below(user, queryset)
        if user_is_general_manager(user):
            return queryset
        if getattr(user, "role", "") == UserRole.RANGE_MANAGER:
            return queryset.filter(user_id__in=team_user_ids(user) or set())
        return queryset.filter(user=user)

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["is_admin_request"] = user_is_admin(self.request.user)
        context["can_change_staff_status"] = has_permission(self.request.user, "staff.status")
        return context

    def create(self, request, *args, **kwargs):
        if not has_permission(request.user, "staff.create"):
            return Response(
                {"detail": "شما اجازه افزودن کارشناس را ندارید."},
                status=status.HTTP_403_FORBIDDEN,
            )
        role = (request.data.get("role") or UserRole.AGENT).strip()
        if not user_is_admin(request.user) and role != UserRole.AGENT:
            return Response(
                {"detail": "فقط مدیر می‌تواند مدیر رنج ایجاد کند."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        # Staff creation has its own permission. Range enrollment is an explicit,
        # separately authorized operation on SalesRangeViewSet.
        serializer.save()

    def update(self, request, *args, **kwargs):
        if "username" in request.data and (not user_is_admin(request.user) or not has_permission(request.user, "staff.username")):
            return Response({"detail": "شما اجازه تغییر نام کاربری کارمند را ندارید."}, status=403)
        if not user_is_admin(request.user) and ("role" in request.data or "extra_roles" in request.data):
            return Response({"detail": "فقط مدیر سیستم می‌تواند نقش تعیین کند."}, status=403)
        instance = self.get_object()
        is_self = instance.user_id == request.user.pk
        if "is_active" in request.data and request.data["is_active"] != instance.is_active:
            require_permission(request.user, "staff.status")
            if is_self:
                return Response({"detail": "تغییر وضعیت حساب جاری از این مسیر مجاز نیست."}, status=400)
        if is_self:
            denial = personal_profile_write_denial(request)
            if denial is not None:
                return denial
        elif not has_permission(request.user, staff_operation_permission(self.action, request.data)):
            return Response(
                {"detail": "شما اجازه ویرایش این پروفایل را ندارید."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not is_self and not can_manage_team_member(request.user, instance.user):
            return Response(
                {"detail": "این کاربر در رنج شما نیست."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.user_id == request.user.pk:
            return Response(
                {"detail": "حذف حساب کاربری خودتان مجاز نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not has_permission(request.user, "staff.delete"):
            return Response(
                {"detail": "شما اجازه حذف کارشناس را ندارید."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not can_manage_team_member(request.user, instance.user):
            return Response(
                {"detail": "این کاربر در رنج شما نیست."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().destroy(request, *args, **kwargs)

    def perform_destroy(self, instance):
        with transaction.atomic():
            instance = ConsultantProfile.objects.select_for_update().get(pk=instance.pk)
            instance.is_active = False
            instance.save(update_fields=["is_active"])
            user = instance.user
            user.is_active = False
            user.save(update_fields=["is_active"])

            from apps.common.session_security import flush_user_sessions
            flush_user_sessions(user)

    @action(detail=True, methods=["get"], url_path="activity")
    def activity(self, request, pk=None):
        require_permission(request.user, "staff.manage")
        require_permission(request.user, "activity.view")
        profile = self.get_object()
        from .staff_activity import employee_activity
        return employee_activity(request, profile)

    @action(detail=True, methods=["post"], url_path="set-username")
    def set_username(self, request, pk=None):
        if not user_is_admin(request.user) or not has_permission(request.user, "staff.username"):
            return Response({"detail": "شما اجازه تغییر نام کاربری کارمند را ندارید."}, status=403)
        profile = self.get_object()
        if not can_manage_team_member(request.user, profile.user):
            return Response({"detail": "شما اجازه مدیریت این کارمند را ندارید."}, status=403)
        from .serializers import StaffUsernameSerializer
        from .profile_history import snapshot, record_changes
        serializer = StaffUsernameSerializer(data=request.data, context={"user_id": profile.user_id})
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                profile.user = get_user_model().objects.select_for_update().get(pk=profile.user_id)
                before = snapshot(profile)
                profile.user.username = serializer.validated_data["username"]
                profile.user.save(update_fields=["username"])
                record_changes(profile, before, request)
        except IntegrityError:
            return Response({"username": ["این نام کاربری قبلاً ثبت شده است."]}, status=400)
        return Response({"id": profile.pk, "username": profile.user.username})

    @action(detail=True, methods=["post"], url_path="set-password")
    def set_password(self, request, pk=None):
        if not has_permission(request.user, "consultant.password_reset"):
            return Response({"detail": "شما اجازه تغییر رمز کارمندان را ندارید."}, status=403)
        profile = self.get_object()
        if not can_manage_team_member(request.user, profile.user):
            return Response({"detail": "شما اجازه مدیریت این کارمند را ندارید."}, status=403)
        from django.contrib.auth.password_validation import validate_password
        from django.core.exceptions import ValidationError
        from apps.common.session_security import flush_user_sessions
        password = request.data.get("new_password")
        if not isinstance(password, str) or len(password) < 8 or password != request.data.get("confirm_password"):
            return Response({"detail": "رمز باید حداقل ۸ کاراکتر و با تکرار آن یکسان باشد."}, status=400)
        try:
            validate_password(password, profile.user)
        except ValidationError as exc:
            return Response({"detail": exc.messages}, status=400)
        profile.user.set_password(password)
        profile.user.save(update_fields=["password"])
        flush_user_sessions(profile.user)
        return Response({"detail": "رمز کارمند تغییر کرد. ورود دوباره با رمز جدید لازم است."})

    @action(detail=False, methods=["get", "patch"], url_path="me")
    def me(self, request):
        if getattr(request.user, "role", "") == UserRole.ADMIN:
            return Response(
                {"detail": "مدیران از طریق endpoint اختصاصی خود پروفایلشان را مدیریت می‌کنند."},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            profile = request.user.consultant_profile
        except AttributeError:
            profile, _ = ConsultantProfile.objects.get_or_create(
                user=request.user,
                defaults={
                    "full_name": request.user.get_full_name() or request.user.username,
                    "mobile": None,
                    "branch": "شعبه مرکزی",
                }
            )

        if request.method == "GET":
            serializer = self.get_serializer(profile)
            return Response(serializer.data)

        elif request.method == "PATCH":
            denial = personal_profile_write_denial(request)
            if denial is not None:
                return denial
            serializer = self.get_serializer(profile, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()
            return Response(serializer.data)

    @action(detail=False, methods=["post"], url_path="change-password")
    def change_password(self, request):
        return change_password_for_user(request)

    @action(detail=False, methods=["post"], url_path="me/change-password")
    def change_password_me(self, request):
        return change_password_for_user(request)


class AdminProfileViewSet(viewsets.GenericViewSet):
    serializer_class = AdminProfileSerializer
    permission_classes = [IsAuthenticated, IsAdminRole]

    def get_queryset(self):
        return AdminProfile.objects.select_related("user").filter(
            user__groups__name="SYSTEM_MANAGER"
        )

    def _get_or_create_profile(self, user):
        profile = AdminProfile.objects.filter(user=user).first()
        if profile is None:
            profile = AdminProfile.objects.create(
                user=user,
                full_name=user.get_full_name() or user.username,
                branch="شعبه مرکزی",
            )
        return profile

    @action(detail=False, methods=["get", "patch"], url_path="me")
    def me(self, request):
        profile = self._get_or_create_profile(request.user)

        if request.method == "GET":
            serializer = self.get_serializer(profile)
            return Response(serializer.data)

        denial = personal_profile_write_denial(request)
        if denial is not None:
            return denial
        serializer = self.get_serializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(detail=False, methods=["post"], url_path="change-password")
    def change_password(self, request):
        return change_password_for_user(request)

    @action(detail=False, methods=["post"], url_path="me/change-password")
    def change_password_me(self, request):
        return change_password_for_user(request)


class MePermissionsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(
            {
                "role": getattr(request.user, "role", ""),
                "permissions": sorted(permission_codes_for_user(request.user)),
            }
        )


class RolePermissionMatrixView(APIView):
    permission_classes = [IsAuthenticated]

    def _payload(self, user):
        from django.contrib.auth.models import Group

        roles = Role.objects.prefetch_related("permissions").order_by("sort_order", "code")
        role_rows = []
        for role in roles:
            if role.is_locked or role.code == UserRole.ADMIN:
                codes = list(PERMISSION_CODES)
            else:
                codes = sorted(set(Group.objects.filter(name=group_name_for_role(role.code)).values_list("permissions__codename", flat=True)) & set(PERMISSION_CODES))
            role_rows.append(
                {
                    "code": role.code,
                    "name": role.name,
                    "isLocked": bool(role.is_locked or role.code == UserRole.ADMIN),
                    "isCustom": role.code not in ROLE_GROUP_MAP,
                    "permissions": codes,
                }
            )
        from .permission_catalog import PERMISSION_POLICY_NOTES
        descriptions = dict(RolePermission.objects.filter(code__in=PERMISSION_CODES).values_list("code", "description"))
        permissions = [
            {
                "code": code,
                "label": label,
                "description": "\n".join(filter(None, (descriptions.get(code, ""), PERMISSION_POLICY_NOTES.get(code, "")))),
                "group": group,
                "groupOrder": group_order,
                "order": sort_order,
            }
            for code, label, group, group_order, sort_order in PERMISSION_DEFINITIONS
        ]
        return {
            "permissions": permissions,
            "roles": role_rows,
            "canEdit": has_permission(user, "role.manage"),
        }

    def get(self, request):
        if not has_permission(request.user, "role.manage"):
            return Response({"detail": "شما به مدیریت نقش‌ها دسترسی ندارید."}, status=403)
        return Response(self._payload(request.user))

    def post(self, request):
        if not has_permission(request.user, "role.manage"):
            return Response(
                {"detail": "فقط مدیر می‌تواند نقش تازه بسازد."},
                status=status.HTTP_403_FORBIDDEN,
            )
        from django.contrib.auth.models import Group

        name = (request.data.get("name") or "").strip()
        if not name or len(name) > 80:
            return Response(
                {"detail": "نام نقش باید بین ۱ تا ۸۰ نویسه باشد."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if Role.objects.filter(name=name).exists():
            return Response(
                {"detail": "نقشی با این نام قبلاً ثبت شده است."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        raw_code = request.data.get("code")
        code = raw_code.strip().upper() if isinstance(raw_code, str) else ""
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{0,39}", raw_code.strip() if isinstance(raw_code, str) else ""):
            return Response(
                {"detail": "کد انگلیسی باید با حرف انگلیسی شروع شود و فقط شامل حروف انگلیسی، عدد و زیرخط، حداکثر ۴۰ نویسه باشد."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if code in set(ROLE_GROUP_MAP) | set(ROLE_GROUP_MAP.values()):
            return Response({"detail": "این کد برای نقش‌های سیستمی رزرو شده است."}, status=status.HTTP_400_BAD_REQUEST)
        if Role.objects.filter(code=code).exists():
            return Response({"detail": "نقشی با این کد قبلاً ثبت شده است."}, status=status.HTTP_400_BAD_REQUEST)
        if Group.objects.filter(name=code).exists():
            return Response({"detail": "گروهی با این نام قبلاً ثبت شده است؛ کد دیگری انتخاب کنید."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            with transaction.atomic():
                # Both unique constraints arbitrate concurrent requests. Never adopt a group.
                Group.objects.create(name=code)
                Role.objects.create(
                    code=code,
                    name=name,
                    sort_order=(Role.objects.order_by("-sort_order").values_list("sort_order", flat=True).first() or 0) + 10,
                    permissions_provisioned=True,
                )
        except IntegrityError:
            # Catch outside atomic so no partial role/group survives the conflict.
            return Response(
                {"detail": "کد نقش یا نام گروه قبلاً ثبت شده است؛ کد دیگری انتخاب کنید."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(self._payload(request.user), status=status.HTTP_201_CREATED)

    def patch(self, request):
        if not has_permission(request.user, "role.manage"):
            return Response(
                {"detail": "فقط مدیر می‌تواند دسترسی نقش‌ها را تغییر دهد."},
                status=status.HTTP_403_FORBIDDEN,
            )
        role_code = (request.data.get("role") or "").strip()
        role = Role.objects.filter(code=role_code).first()
        if role is None:
            return Response(
                {"detail": "نقش انتخاب‌شده معتبر نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if role.is_locked or role.code == UserRole.ADMIN:
            return Response(
                {"detail": "دسترسی نقش مدیر قابل تغییر نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        codes = request.data.get("permissions")
        if not isinstance(codes, list):
            return Response(
                {"detail": "فهرست دسترسی‌ها معتبر نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        normalized = {str(code).strip() for code in codes if str(code).strip()}
        unknown = normalized - set(PERMISSION_CODES)
        if unknown:
            return Response(
                {"detail": "برخی از دسترسی‌های انتخاب‌شده معتبر نیستند."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        selected_permissions = list(RolePermission.objects.filter(code__in=normalized))
        if len(selected_permissions) != len(normalized):
            return Response({"detail": "مجوز انتخاب‌شده هنوز در دیتابیس ثبت نشده است؛ مهاجرت‌های پروژه را اجرا کنید."}, status=400)
        role.permissions.set(selected_permissions)
        return Response(self._payload(request.user))


class SalesRangeAccess(BasePermission):
    def has_permission(self, request, view):
        code = {
            "list": "scope.view", "retrieve": "scope.view",
            "create": "scope.create", "update": "scope.edit",
            "partial_update": "scope.edit", "destroy": "scope.delete",
        }.get(view.action)
        return bool(code and has_permission(request.user, code))


class SalesRangeViewSet(viewsets.ModelViewSet):
    serializer_class = SalesRangeSerializer
    permission_classes = [IsAuthenticated, SalesRangeAccess]
    pagination_class = None

    def get_queryset(self):
        queryset = SalesRange.objects.prefetch_related("managers", "members").all()
        user = self.request.user
        if user_is_general_manager(user):
            return queryset
        if getattr(user, "role", "") == UserRole.RANGE_MANAGER:
            return queryset.filter(managers=user)
        return queryset.filter(members=user)

    def _forbidden(self):
        return Response(
            {"detail": "فقط مدیر می‌تواند رنج‌ها را تغییر دهد."},
            status=status.HTTP_403_FORBIDDEN,
        )

    def _sync_membership_history(self, sales_range, old_managers, old_members):
        now = timezone.now()
        new_managers = set(sales_range.managers.values_list("pk", flat=True))
        new_members = set(sales_range.members.values_list("pk", flat=True))
        changes = (
            (ScopeMembership.MembershipRole.MANAGER, old_managers, new_managers),
            (ScopeMembership.MembershipRole.MEMBER, old_members, new_members),
        )
        for role, old_ids, new_ids in changes:
            removed = old_ids - new_ids
            added = new_ids - old_ids
            if removed:
                ScopeMembership.objects.filter(
                    sales_range=sales_range,
                    membership_role=role,
                    user_id__in=removed,
                    ended_at__isnull=True,
                ).update(ended_at=now)
            for user_id in added:
                ScopeMembership.objects.get_or_create(
                    sales_range=sales_range,
                    user_id=user_id,
                    membership_role=role,
                    ended_at=None,
                    defaults={"started_at": now},
                )

    def create(self, request, *args, **kwargs):
        if not has_permission(request.user, "scope.create"):
            return self._forbidden()
        return super().create(request, *args, **kwargs)

    @transaction.atomic
    def perform_create(self, serializer):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        sales_range = serializer.save()
        if self.request.user.role == UserRole.RANGE_MANAGER and range_manager_candidates().filter(pk=self.request.user.pk).exists():
            sales_range.managers.add(self.request.user)
        self._sync_membership_history(sales_range, set(), set())
        from apps.crm.services.range_routing import revalidate_existing_routes
        revalidate_existing_routes(self.request.user)

    def update(self, request, *args, **kwargs):
        if not has_permission(request.user, "scope.edit"):
            return self._forbidden()
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        if not has_permission(request.user, "scope.edit"):
            return self._forbidden()
        return super().partial_update(request, *args, **kwargs)

    @transaction.atomic
    def perform_update(self, serializer):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        instance = serializer.instance
        old_managers = set(instance.managers.values_list("pk", flat=True))
        old_members = set(instance.members.values_list("pk", flat=True))
        sales_range = serializer.save()
        self._sync_membership_history(sales_range, old_managers, old_members)
        from apps.crm.services.range_routing import revalidate_existing_routes
        revalidate_existing_routes(self.request.user)

    def destroy(self, request, *args, **kwargs):
        if not has_permission(request.user, "scope.delete"):
            return self._forbidden()
        try:
            with transaction.atomic():
                return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response(
                {"detail": "این رنج به اطلاعات ثبت‌شده در سامانه مرتبط است و قابل حذف نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )


class RangeUserOptionsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not any(has_permission(request.user, code) for code in ("scope.create", "scope.edit")):
            return Response(
                {"detail": "شما به فهرست کاربران دسترسی ندارید."},
                status=status.HTTP_403_FORBIDDEN,
            )
        from django.contrib.auth import get_user_model

        from apps.basics.models import City, DealType, District

        User = get_user_model()
        managers = range_manager_candidates().order_by("first_name", "last_name", "username")
        members = User.objects.filter(
            groups__name="AGENT", is_active=True
        ).order_by("first_name", "last_name", "username")
        return Response(
            {
                "managers": RangeUserSerializer(managers, many=True).data,
                "members": RangeUserSerializer(members, many=True).data,
                "deal_types": [{"id": item.pk, "name": str(item)} for item in DealType.objects.filter(is_active=True)],
                "cities": [{"id": item.pk, "name": str(item)} for item in City.objects.filter(is_active=True)],
                "districts": [
                    {"id": item.pk, "name": str(item), "city_id": item.city_id}
                    for item in District.objects.filter(is_active=True)
                ],
            }
        )
