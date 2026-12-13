from django.contrib.auth import get_user_model
from django.contrib.auth.forms import AuthenticationForm
import re

from django.core.exceptions import ValidationError
from django.db.models import Q

from .login_security import (
    format_lockout_message,
    get_active_lock,
    record_failed_login,
    reset_login_attempts,
)
from .models import UserRole

User = get_user_model()

INACTIVE_ACCOUNT_MESSAGE = (
    "حساب کاربری شما غیرفعال شده است. برای اطلاع از دلیل آن و بازیابی دسترسی، "
    "با مدیریت مجموعه تماس بگیرید."
)
INVALID_LOGIN_MESSAGE = "نام کاربری یا رمز عبور واردشده صحیح نیست."
SMS_LOGIN_REQUIRED_MESSAGE = (
    "ورود با رمز عبور در حال حاضر غیرفعال است. لطفاً با کد پیامکی وارد شوید."
)


class ZaminexAuthenticationForm(AuthenticationForm):
    enforce_login_method = True

    error_messages = {
        **AuthenticationForm.error_messages,
        "invalid_login": INVALID_LOGIN_MESSAGE,
        "inactive": "این حساب کاربری غیرفعال است.",
        "inactive_account": INACTIVE_ACCOUNT_MESSAGE,
        "too_many_attempts": "تعداد تلاش‌های ناموفق بیش از حد مجاز است.",
    }

    def __init__(self, request=None, *args, **kwargs):
        super().__init__(request=request, *args, **kwargs)
        self.fields["username"].label = "نام کاربری، موبایل یا ایمیل"
        self.fields["password"].label = "رمز عبور"
        self.fields["username"].error_messages.update(
            {"required": "وارد کردن نام کاربری، موبایل یا ایمیل الزامی است."}
        )
        self.fields["password"].error_messages.update(
            {"required": "وارد کردن رمز عبور الزامی است."}
        )

    def clean(self):
        username = self.cleaned_data.get("username")
        password = self.cleaned_data.get("password")

        if self.enforce_login_method:
            from .models import LoginMethod
            from .sms import active_login_method

            if active_login_method() == LoginMethod.SMS:
                raise ValidationError(
                    SMS_LOGIN_REQUIRED_MESSAGE,
                    code="sms_only",
                )

        if not username or not password:
            return super().clean()

        # Resolve all aliases before checking the shared account lock.
        identifier = username.strip()
        query = Q(username=identifier) | Q(email__iexact=identifier)
        digits = identifier.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
        if re.fullmatch(r"[+0-9()\s-]+", digits):
            from .sms import normalize_mobile

            try:
                query |= Q(consultant_profile__mobile=normalize_mobile(digits))
            except ValueError:
                pass
        candidates = list(User.objects.filter(query).distinct()[:2])
        if len(candidates) > 1:
            # Never guess an account when an email or another alias is shared.
            record_failed_login(identifier, request=self.request)
            raise self.get_invalid_login_error()
        if candidates:
            username = candidates[0].get_username()
            self.cleaned_data["username"] = username

        locked_until = get_active_lock(username)
        if locked_until:
            raise ValidationError(
                format_lockout_message(locked_until),
                code="too_many_attempts",
            )

        try:
            cleaned_data = super().clean()
        except ValidationError as exc:
            if self._has_error_code(exc, "invalid_login"):
                locked_until = record_failed_login(username, request=self.request)
                if locked_until:
                    raise ValidationError(
                        format_lockout_message(locked_until),
                        code="too_many_attempts",
                    )
            raise

        user = self.get_user()
        if user is not None and getattr(user, "role", "") == UserRole.AGENT:
            profile = getattr(user, "consultant_profile", None)
            if profile is not None and not profile.is_active:
                raise ValidationError(
                    self.error_messages["inactive_account"],
                    code="inactive_account",
                )

        reset_login_attempts(username)
        return cleaned_data

    @staticmethod
    def _has_error_code(exc: ValidationError, code: str) -> bool:
        if getattr(exc, "code", None) == code:
            return True
        for error in getattr(exc, "error_list", []) or []:
            if getattr(error, "code", None) == code:
                return True
        for errors in getattr(exc, "error_dict", {}).values():
            for error in errors:
                if getattr(error, "code", None) == code:
                    return True
        return False


class ZaminexAdminAuthenticationForm(ZaminexAuthenticationForm):
    enforce_login_method = False

    def confirm_login_allowed(self, user):
        super().confirm_login_allowed(user)
        if not user.is_staff or getattr(user, "role", "") != UserRole.ADMIN:
            raise ValidationError(
                "شما اجازه ورود به پنل مدیریت را ندارید.",
                code="invalid_login",
            )
