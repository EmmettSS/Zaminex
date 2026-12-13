from django.contrib import admin
from django.test import RequestFactory, TestCase

from apps.accounts.models import RolePermission, User
from apps.accounts.permission_catalog import PERMISSION_CODES
from apps.accounts.signals import ensure_permission_catalog
from apps.accounts.views import RolePermissionMatrixView


class PermissionHelpTests(TestCase):
    def test_every_active_permission_has_initial_help(self):
        rows = RolePermission.objects.filter(code__in=PERMISSION_CODES)
        self.assertEqual(rows.count(), len(PERMISSION_CODES))
        self.assertFalse(rows.filter(description="").exists())

    def test_matrix_reads_edited_help_from_database_and_sync_preserves_it(self):
        permission = RolePermission.objects.get(code="listing.edit")
        permission.description = "توضیح آزمایشی قابل ویرایش در ادمین"
        permission.save(update_fields=["description"])
        from django.apps import apps
        ensure_permission_catalog(apps.get_app_config("accounts"))
        permission.refresh_from_db()
        self.assertEqual(permission.description, "توضیح آزمایشی قابل ویرایش در ادمین")
        payload = RolePermissionMatrixView()._payload(User(is_superuser=True))
        row = next(item for item in payload["permissions"] if item["code"] == permission.code)
        self.assertEqual(row["description"], permission.description)

    def test_admin_allows_only_description_to_change(self):
        request = RequestFactory().get("/admin/")
        request.user = User(is_active=True, is_staff=True, is_superuser=True)
        model_admin = admin.site._registry[RolePermission]
        permission = RolePermission.objects.get(code="listing.edit")
        self.assertTrue(model_admin.has_change_permission(request, permission))
        form = model_admin.get_form(request, permission)
        self.assertEqual(set(form.base_fields), {"description"})
        self.assertFalse(model_admin.has_add_permission(request))
        self.assertFalse(model_admin.has_delete_permission(request, permission))
