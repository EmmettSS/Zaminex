import os

from django.core.asgi import get_asgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')

from django.conf import settings

# ASGI requests/streams must not retain a thread-bound persistent ORM connection.
settings.DATABASES['default']['CONN_MAX_AGE'] = 0
application = get_asgi_application()

# Development only; production Nginx remains the static/media owner.
if settings.DEBUG:
    from django.contrib.staticfiles.handlers import ASGIStaticFilesHandler
    application = ASGIStaticFilesHandler(application)
