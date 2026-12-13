"""Private CRM entrance. The path never appears in public bootstrap data."""
import re
import secrets
import time
import uuid
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils.crypto import constant_time_compare

SESSION_KEY = '_crm_entry_grant'
RESERVED = {'admin','accounts','app','api','crm','common','basics','tasks','tickets','followups','properties','property-files','listings','reports','media','static','explore','offers','robots.txt','favicon.ico','sitemap.xml'}


def new_entry_path():
    return secrets.token_urlsafe(24)


def normalize_entry_path(value):
    path = str(value or '').strip().strip('/')
    if not re.fullmatch(r'[A-Za-z0-9_-]{4,80}', path) or path.lower() in RESERVED:
        raise ValidationError({'path': 'یک مسیر اختصاصی ۴ تا ۸۰ حرفی با حروف انگلیسی، عدد، خط تیره یا زیرخط وارد کنید؛ مسیرهای سامانه مجاز نیستند.'})
    return path


def grant_entry(request, config):
    request.session.cycle_key()
    request.session[SESSION_KEY] = {'revision': str(config.revision), 'until': time.time() + settings.SESSION_COOKIE_AGE}


def has_entry(request, config):
    value = request.session.get(SESSION_KEY)
    return isinstance(value, dict) and isinstance(value.get('until'), (int, float)) and value['until'] > time.time() and constant_time_compare(str(value.get('revision', '')), str(config.revision))


@transaction.atomic
def change_entry_path(value, user=None, request=None):
    from .models import CRMEntrySettings
    path = normalize_entry_path(value)
    CRMEntrySettings.objects.get_or_create(pk=1)
    config = CRMEntrySettings.objects.select_for_update().get(pk=1)
    if config.path != path:
        config.path = path
        config.revision = uuid.uuid4()
        config.updated_by = user
        config.save(update_fields=['path','revision','updated_by','updated_at'])
        from apps.activity.activity import log_activity
        log_activity(user=user, action='update', target_type='system', target_id=1, description='مسیر ورود اختصاصی CRM تغییر کرد.', metadata={'setting': 'crm_entry_path'})
    if request is not None:
        grant_entry(request, config)
    return config
