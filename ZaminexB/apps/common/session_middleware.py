"""Handle requests overtaken by logout without restoring a deleted session."""
from django.contrib.sessions.exceptions import SessionInterrupted
from django.contrib.sessions.middleware import SessionMiddleware
from django.http import HttpResponseRedirect, JsonResponse
from django.urls import reverse


class LogoutSafeSessionMiddleware(SessionMiddleware):
    def process_response(self, request, response):
        try:
            return super().process_response(request, response)
        except SessionInterrupted:
            # A concurrent logout/revocation won. Discard the old response and
            # never save, flush or set/delete a cookie: that could overwrite
            # the newer anonymous or logged-in session in the browser.
            if '/api/' in request.path_info or 'application/json' in request.headers.get('Accept', ''):
                replacement = JsonResponse({'detail': 'نشست پایان یافته است؛ دوباره وارد شوید.'}, status=401)
            else:
                replacement = HttpResponseRedirect(reverse('accounts:login'))
            from apps.accounts.crm_entry_middleware import private_response
            return private_response(replacement)
