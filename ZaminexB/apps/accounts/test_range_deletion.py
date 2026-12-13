from django.test import TestCase
from django.contrib.auth.models import Group, Permission

from apps.common.testing import CRMAPIClient
from apps.crm.models import Contact, Inquiry, PropertyRegistrationRequest
from .models import SalesRange, User


class RangeDeletionTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="range-delete آزمایشی", role="ADMIN")
        self.client = CRMAPIClient()
        self.client.force_authenticate(self.user)
        self.range = SalesRange.objects.create(name="رنج حذف آزمایشی")
        self.contact = Contact.objects.create(full_name="شخص آزمایشی")
        self.url = f"/accounts/ranges/{self.range.pk}/"

    def test_property_dependency_returns_safe_error_and_preserves_data(self):
        case = PropertyRegistrationRequest.objects.create(
            code="TEST-PROTECTED-PROPERTY", contact=self.contact, sales_range=self.range,
        )
        response = self.client.delete(self.url)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(set(response.data), {"detail"})
        self.assertIn("قابل حذف نیست", response.data["detail"])
        self.assertNotIn(case.code, str(response.data))
        self.assertTrue(SalesRange.objects.filter(pk=self.range.pk).exists())
        case.refresh_from_db()
        self.assertEqual(case.sales_range_id, self.range.pk)

    def test_inquiry_dependency_also_returns_safe_error(self):
        case = Inquiry.objects.create(
            code="TEST-PROTECTED-INQUIRY", contact=self.contact, sales_range=self.range,
        )
        response = self.client.delete(self.url)
        self.assertEqual(response.status_code, 400)
        case.refresh_from_db()
        self.assertEqual(case.sales_range_id, self.range.pk)

    def test_unused_range_can_still_be_deleted(self):
        self.assertEqual(self.client.delete(self.url).status_code, 204)
        self.assertFalse(SalesRange.objects.filter(pk=self.range.pk).exists())

    def test_manager_without_delete_permission_cannot_delete(self):
        manager = User.objects.create_user(username="range-manager-delete آزمایشی", role="RANGE_MANAGER")
        self.range.managers.add(manager)
        self.client.force_authenticate(manager)
        self.assertEqual(self.client.delete(self.url).status_code, 403)
        self.assertTrue(SalesRange.objects.filter(pk=self.range.pk).exists())

    def test_manager_with_permission_cannot_delete_outside_scope(self):
        manager = User.objects.create_user(username="range-outside-delete آزمایشی", role="RANGE_MANAGER")
        group = Group.objects.get(name="RANGE_MANAGER")
        permission = Permission.objects.get(codename="scope.delete")
        group.permissions.add(permission)
        self.client.force_authenticate(manager)
        self.assertEqual(self.client.delete(self.url).status_code, 404)
        self.range.managers.add(manager)
        group.permissions.remove(permission)
        self.assertEqual(self.client.delete(self.url).status_code, 403)
        self.assertTrue(SalesRange.objects.filter(pk=self.range.pk).exists())

    def test_manager_with_delete_permission_can_delete_own_unused_range(self):
        manager = User.objects.create_user(username="range-granted-delete آزمایشی", role="RANGE_MANAGER")
        self.range.managers.add(manager)
        Group.objects.get(name="RANGE_MANAGER").permissions.add(
            Permission.objects.get(codename="scope.delete")
        )
        self.client.force_authenticate(manager)
        self.assertEqual(self.client.delete(self.url).status_code, 204)
        self.assertFalse(SalesRange.objects.filter(pk=self.range.pk).exists())
