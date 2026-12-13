"""Logout revokes account access while preserving the existing entrance grant."""
from django.contrib.auth.views import LogoutView

from .crm_entry import SESSION_KEY


class CRMLogoutView(LogoutView):
    def post(self, request, *args, **kwargs):
        # The gate has already validated this grant. Preserve its original
        # revision and expiry; never copy authentication or other session data.
        entry_grant = request.session.get(SESSION_KEY)
        response = super().post(request, *args, **kwargs)
        if entry_grant is not None:
            request.session[SESSION_KEY] = entry_grant
        return response
