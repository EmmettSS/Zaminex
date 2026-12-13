"""Verify the configured Redis read/write path without touching application keys."""
from uuid import uuid4

from django.conf import settings
from apps.common import cache_utils
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = 'بررسی اتصال و خواندن/نوشتن Redis بدون پاک‌کردن کش برنامه'
    requires_system_checks = []

    def handle(self, *args, **options):
        backend = settings.CACHES.get('default', {}).get('BACKEND', '')
        if 'django_redis' not in backend:
            raise CommandError('Redis فعال نیست؛ REDIS_URL را در محیط سرویس تنظیم کنید.')
        cache = cache_utils._cache()
        key = f'zaminex:health:{uuid4().hex}'
        nonce = uuid4().hex
        try:
            delivered = cache.set(key, nonce, 10)
            if not delivered or cache.get(key) != nonce:
                raise CommandError('خواندن/نوشتن Redis تأیید نشد؛ اتصال و تنظیمات سرویس را بررسی کنید.')
        except CommandError:
            raise
        except Exception:
            raise CommandError('اتصال Redis برقرار نشد.') from None
        finally:
            try:
                cache.delete(key)
            except Exception:
                pass
        self.stdout.write(self.style.SUCCESS('خواندن و نوشتن Redis تأیید شد.'))
