from django.core.cache import cache


class CacheClearingMixin:
    def setUp(self):
        super().setUp()
        cache.clear()

    def tearDown(self):
        cache.clear()
        super().tearDown()


def enter_private_crm(client):
    """Open the real configured entrance for this explicit test login flow."""
    from apps.accounts.models import CRMEntrySettings

    response = client.get('/' + CRMEntrySettings.get_solo().path + '/')
    assert response.status_code == 302, response.status_code
    assert response['Location'] == '/accounts/login/'
    return response


from django.test import Client
from rest_framework.test import APIClient


class _PrivateCRMLoginMixin:
    """Opt-in fixture: explicit authentication also opens the legitimate gate."""
    def force_login(self, user, backend=None):
        super().force_login(user, backend=backend)
        enter_private_crm(self)

    def login(self, **credentials):
        authenticated = super().login(**credentials)
        if authenticated:
            enter_private_crm(self)
        return authenticated


class CRMClient(_PrivateCRMLoginMixin, Client):
    pass


class CRMAPIClient(_PrivateCRMLoginMixin, APIClient):
    def force_authenticate(self, user=None, token=None):
        super().force_authenticate(user=user, token=token)
        if user is not None or token is not None:
            enter_private_crm(self)
