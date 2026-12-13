from django.contrib.auth import logout
from django.shortcuts import redirect
from django.urls import reverse

from .models import UserRole
from .crm_entry import SESSION_KEY


class ArchivedConsultantSessionMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        user = getattr(request, "user", None)
        if (
            user is not None
            and user.is_authenticated
            and getattr(user, "role", "") == UserRole.AGENT
        ):
            profile = getattr(user, "consultant_profile", None)
            if profile is not None and not profile.is_active:
                # Forced account logout must not hide its explanation behind the gate.
                # Keep only the existing grant, without renewing its expiry or revision.
                entry_grant = request.session.get(SESSION_KEY)
                logout(request)
                if entry_grant is not None:
                    request.session[SESSION_KEY] = entry_grant
                return redirect(f"{reverse('accounts:login')}?deactivated=1")
        return self.get_response(request)
