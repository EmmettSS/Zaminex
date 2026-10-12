from django.test import SimpleTestCase
from django.urls import resolve

from config.views import dashboard


class AppShellRouteTests(SimpleTestCase):
    def test_app_shell_root_resolves_to_dashboard(self):
        match = resolve("/app/")

        self.assertIs(match.func, dashboard)
        self.assertEqual(match.url_name, "app-shell")

    def test_deep_app_routes_resolve_to_dashboard(self):
        routes = (
            ("/app/my-properties/", "my-properties"),
            ("/app/properties/27/", "properties/27"),
            ("/app/listings/18/edit/", "listings/18/edit"),
            ("/app/listings/explore/", "listings/explore"),
            ("/app/tickets/received/9/", "tickets/received/9"),
        )

        for url, app_path in routes:
            with self.subTest(url=url):
                match = resolve(url)
                self.assertIs(match.func, dashboard)
                self.assertEqual(match.url_name, "app-route")
                self.assertEqual(match.kwargs["app_path"], app_path)
