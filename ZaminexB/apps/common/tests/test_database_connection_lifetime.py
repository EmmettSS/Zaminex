"""Development request threads must not hold PostgreSQL slots after responses."""
import os
from pathlib import Path
import subprocess
import sys

from django.test import SimpleTestCase


class DatabaseConnectionLifetimeTests(SimpleTestCase):
    def connection_age(self, *, debug, database_url):
        environment = os.environ.copy()
        environment.update(DJANGO_DEBUG=str(int(debug)), DJANGO_SECRET_KEY='connection-lifetime-test-only', SECRET_ENCRYPTION_KEY='ab' * 32, ALLOWED_HOSTS='localhost')
        environment.pop('DATABASE_URL', None)
        if database_url:
            environment['DATABASE_URL'] = 'postgresql://fixture:fixture@localhost/fixture'
        settings_path = Path(__file__).resolve().parents[3] / 'config' / 'settings.py'
        code = 'import runpy; print(runpy.run_path(' + repr(str(settings_path)) + ')["DATABASES"]["default"]["CONN_MAX_AGE"])'
        result = subprocess.run([sys.executable, '-c', code], env=environment, capture_output=True, text=True, check=True, timeout=15)
        return int(result.stdout.strip())

    def test_development_default_closes_connections_after_each_request(self):
        self.assertEqual(self.connection_age(debug=True, database_url=False), 0)

    def test_development_database_url_closes_connections_after_each_request(self):
        self.assertEqual(self.connection_age(debug=True, database_url=True), 0)

    def test_production_default_retains_bounded_reuse(self):
        self.assertEqual(self.connection_age(debug=False, database_url=False), 600)

    def test_production_database_url_retains_bounded_reuse(self):
        self.assertEqual(self.connection_age(debug=False, database_url=True), 600)
