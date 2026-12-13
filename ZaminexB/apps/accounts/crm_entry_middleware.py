from django.db import DatabaseError
from django.http import HttpResponse, HttpResponseNotFound, HttpResponseRedirect
from django.utils.cache import patch_vary_headers
from .crm_entry import grant_entry, has_entry
from .models import CRMEntrySettings
from .private_logging import register_entry_path

ROBOTS = 'noindex, nofollow, noarchive, nosnippet, noimageindex'


def private_response(response, *, referrer_policy='no-referrer'):
    response['X-Robots-Tag'] = ROBOTS
    response['Cache-Control'] = 'private, no-store, no-cache, max-age=0, must-revalidate'
    response['Pragma'] = 'no-cache'
    response['Referrer-Policy'] = referrer_policy
    response['X-Content-Type-Options'] = 'nosniff'
    patch_vary_headers(response, ('Cookie',))
    return response


class CRMEntryMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        path = request.path_info
        if path.startswith('/static/'):
            response = self.get_response(request)
            if response.status_code == 404:
                response = HttpResponseNotFound('Not Found')
            response['X-Robots-Tag'] = ROBOTS
            return response
        # Crawlers must be able to read noindex/404; robots.txt is not access control.
        # Never advertise a secret entry or offer token in this public file.
        if path == '/robots.txt':
            return private_response(HttpResponse('User-agent: *\nDisallow:\n', content_type='text/plain'))
        if path.startswith('/offers/'):
            response = self.get_response(request)
            if response.status_code == 404:
                response = HttpResponseNotFound('لینک نامعتبر یا منقضی شده است.')
            return private_response(response)
        try:
            config = CRMEntrySettings.get_solo()
        except DatabaseError:
            return private_response(HttpResponse('Service unavailable', status=503))
        register_entry_path(config.path)
        if path in ('/' + config.path, '/' + config.path + '/'):
            if request.method != 'GET':
                return private_response(HttpResponseNotFound('Not Found'))
            grant_entry(request, config)
            return private_response(HttpResponseRedirect('/accounts/login/'))
        if not has_entry(request, config):
            return private_response(HttpResponseNotFound('Not Found'))
        # Keep the origin on internal form POSTs for Django's CSRF check,
        # without disclosing private paths to other origins.
        return private_response(self.get_response(request), referrer_policy='same-origin')
