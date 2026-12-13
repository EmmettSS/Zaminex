"""Explicit, allowlisted profile changes; never include credentials."""
from apps.accounts.names import staff_display_name
from apps.activity.models import ActivityLog
from rest_framework.exceptions import PermissionDenied

FIELDS = {
    'username': 'نام کاربری', 'first_name': 'نام', 'last_name': 'نام خانوادگی', 'email': 'ایمیل',
    'full_name': 'نام کامل', 'mobile': 'شماره موبایل', 'branch': 'شعبه',
    'notes': 'بیوگرافی', 'hired_at': 'تاریخ استخدام', 'profile_image': 'تصویر پروفایل',
    'is_active': 'وضعیت فعال بودن', 'role': 'نقش',
}


def snapshot(profile):
    values = {}
    for key in FIELDS:
        owner = profile.user if key in {'username', 'first_name', 'last_name', 'email', 'role'} else profile
        value = getattr(owner, key, None)
        if key == 'hired_at':
            value = value.isoformat() if value else None
        elif key == 'profile_image':
            value = str(value) if value else None
        values[key] = value
    return values


def record_changes(profile, before, request):
    after = snapshot(profile)
    changes = [{'field': key, 'label': label, 'old': before[key], 'new': after[key]}
               for key, label in FIELDS.items() if before[key] != after[key]]
    if changes:
        ActivityLog.objects.create(
            user=request.user if request else None, action='update',
            target_type='consultant', target_id=profile.pk,
            description=f'پروفایل «{profile.full_name}» تغییر کرد: ' + '، '.join(change['label'] for change in changes),
            metadata={'event': 'profile_updated', 'profile_user_id': profile.user_id,
                      'actor_name': (staff_display_name(request.user)) if request else 'سیستم',
                      'changes': changes},
        )


def own_history(profile, request):
    if not request or request.user.pk != profile.user_id:
        return None
    logs = ActivityLog.objects.filter(target_type='consultant', target_id=profile.pk,
                                     metadata__event='profile_updated').select_related('user__consultant_profile')
    return [{'id': log.pk, 'created_at': log.created_at.isoformat(),
             'actor': staff_display_name(log.user) if log.user else (log.metadata.get('actor_name') or 'سیستم'),
             'changes': log.metadata['changes']} for log in logs]


def ensure_profile_writable(profile, request):
    # Enforce the personal policy on shared staff serializers as well as /me.
    if request and request.user.pk == profile.user_id and request.user.role in {'AGENT', 'RANGE_MANAGER'}:
        raise PermissionDenied('پروفایل شما فقط قابل مشاهده است؛ برای اصلاح اطلاعات با مدیر تماس بگیرید.')
