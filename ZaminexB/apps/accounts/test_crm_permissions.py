from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import Role, RolePermission, UserRole
from apps.accounts.permissions import permission_codes_for_user


User = get_user_model()


class CrmPermissionCatalogTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(
            username="crm-permission-admin",
            password="test-password",
            role=UserRole.ADMIN,
        )
        self.agent = User.objects.create_user(
            username="crm-permission-agent",
            password="test-password",
            role=UserRole.AGENT,
        )
        self.finance = User.objects.create_user(
            username="crm-permission-finance",
            password="test-password",
            role=UserRole.FINANCE,
        )

    def test_crm_permissions_are_seeded_into_the_role_matrix(self):
        agent_permissions = set(Role.objects.get(code="AGENT").permissions.values_list("code", flat=True))
        finance_permissions = set(Role.objects.get(code="FINANCE").permissions.values_list("code", flat=True))

        self.assertTrue({"contact.view", "case.view", "case.create", "inquiry.view"}.issubset(agent_permissions))
        self.assertTrue({"finance.view", "finance.manage"}.issubset(finance_permissions))
        self.assertTrue(RolePermission.objects.filter(code="case.assign").exists())
        self.assertIn("contact.view", permission_codes_for_user(self.agent))
        self.assertIn("finance.view", permission_codes_for_user(self.finance))

    def test_configured_role_permissions_can_revoke_seeded_defaults(self):
        role = Role.objects.get(code="AGENT")
        role.permissions.remove(RolePermission.objects.get(code="case.view"))
        self.agent.refresh_from_db()

        self.assertNotIn("case.view", permission_codes_for_user(self.agent))

    def test_role_matrix_can_save_a_new_crm_permission(self):
        self.client.force_authenticate(self.admin)
        response = self.client.patch(
            reverse("accounts:role-permissions"),
            {"role": "AGENT", "permissions": ["contact.view", "case.view", "case.assign"]},
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.content)
        role_permissions = set(Role.objects.get(code="AGENT").permissions.values_list("code", flat=True))
        self.assertEqual(role_permissions, {"contact.view", "case.view", "case.assign"})
