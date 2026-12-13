from django.test import SimpleTestCase
from apps.accounts.permission_catalog import PERMISSION_DEFINITIONS


class BaseDataPermissionCatalogTests(SimpleTestCase):
    def test_geography_permission_is_grouped_with_base_data(self):
        rows = [row for row in PERMISSION_DEFINITIONS if row[0] == 'basics.manage']
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0][2], 'اطلاعات پایه')
        self.assertEqual(rows[0][3:], (80, 20))
        self.assertEqual(rows[0][1], 'مدیریت مکان‌ها (استان، شهر و محله)')
