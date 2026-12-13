"""Operation-specific range choices for attaching one newly created district."""
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import SalesRange, UserRole
from apps.accounts.permissions import has_permission, user_is_general_manager


def editable_district_ranges(user):
    if not (user and user.is_authenticated and user.is_active
            and has_permission(user, 'basics.manage')
            and has_permission(user, 'scope.edit')):
        raise PermissionDenied('برای افزودن محله به رنج‌ها، مجوز مدیریت مناطق و ویرایش رنج لازم است.')
    queryset = SalesRange.objects.filter(is_active=True)
    # Keep the same responsibility boundary as SalesRangeViewSet. Role only
    # chooses scope after the independent operation permissions above succeed.
    if user_is_general_manager(user):
        return queryset
    if user.role == UserRole.RANGE_MANAGER:
        return queryset.filter(managers=user)
    return queryset.filter(members=user)


def lock_selected_district_ranges(user, ids):
    selected = list(editable_district_ranges(user).filter(pk__in=set(ids)).order_by('pk').select_for_update())
    if {row.pk for row in selected} != set(ids):
        raise ValidationError({'rangeIds': 'بعضی رنج‌های انتخاب‌شده فعال نیستند یا در دسترس شما نیستند؛ دوباره انتخاب کنید.'})
    return selected
