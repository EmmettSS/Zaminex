from apps.common.testing import CRMClient
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase, TransactionTestCase
from django.urls import reverse
from apps.common.testing import CRMAPIClient as APIClient

from apps.accounts.models import Role, RolePermission, StaffProfile, UserRole
from apps.accounts.permissions import permission_codes_for_user


User = get_user_model()


class CrmPermissionCatalogTests(TestCase):
    client_class = CRMClient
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

    def test_share_permission_matrix_can_grant_and_revoke_for_custom_role(self):
        self.client.force_authenticate(self.admin)
        Role.objects.create(code='INTERNAL_SHARE_MATRIX', name='مدیر داخلی آزمایشی', permissions_provisioned=True)
        url = reverse('accounts:role-permissions')
        payload = self.client.get(url).data
        self.assertIn('inquiry.share', {row['code'] for row in payload['permissions']})
        for codes in (['inquiry.view', 'inquiry.share'], ['inquiry.view']):
            response = self.client.patch(url, {'role': 'INTERNAL_SHARE_MATRIX', 'permissions': codes}, format='json')
            self.assertEqual(response.status_code, 200, response.content)
            actual = set(Group.objects.get(name='INTERNAL_SHARE_MATRIX').permissions.values_list('codename', flat=True))
            self.assertEqual(actual, set(codes))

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

    def test_only_an_admin_can_create_a_custom_role(self):
        self.client.force_authenticate(self.agent)
        response = self.client.post(reverse("accounts:role-permissions"), {"name": "کارشناس قرارداد", "code": " support "}, format="json")

        self.assertEqual(response.status_code, 403, response.content)
        self.assertFalse(Role.objects.filter(name="کارشناس قرارداد").exists())

    def test_custom_role_is_created_as_a_matrix_column_and_granted_from_the_same_table(self):
        self.client.force_authenticate(self.admin)
        created = self.client.post(reverse("accounts:role-permissions"), {"name": "کارشناس قرارداد", "code": " support "}, format="json")

        self.assertEqual(created.status_code, 201, created.content)
        custom_roles = [row for row in created.data["roles"] if row["isCustom"]]
        self.assertEqual([row["name"] for row in custom_roles], ["کارشناس قرارداد"])
        code = custom_roles[0]["code"]
        self.assertEqual(code, "SUPPORT")
        self.assertTrue(Group.objects.filter(name=code).exists())

        saved = self.client.patch(
            reverse("accounts:role-permissions"),
            {"role": code, "permissions": ["contract.manage", "finance.view"]},
            format="json",
        )
        self.assertEqual(saved.status_code, 200, saved.content)
        self.assertEqual(
            set(Group.objects.get(name=code).permissions.values_list("codename", flat=True)),
            {"contract.manage", "finance.view"},
        )

        profile = StaffProfile.objects.create(user=self.agent, full_name="کارشناس آزمون", branch="مرکز")
        assigned = self.client.patch(
            f"/accounts/consultants/{profile.pk}/",
            {"extra_roles": [code]},
            format="json",
        )
        self.assertEqual(assigned.status_code, 200, assigned.content)
        self.assertEqual(assigned.data["extra_roles"], [code])
        self.assertTrue({"contract.manage", "finance.view"}.issubset(permission_codes_for_user(self.agent)))
        self.assertEqual(self.agent.role, "AGENT")

    def test_custom_role_cannot_be_created_twice_with_the_same_name(self):
        self.client.force_authenticate(self.admin)
        self.client.post(reverse("accounts:role-permissions"), {"name": "بازبین اسناد", "code": "DOCUMENT_REVIEW"}, format="json")
        repeated = self.client.post(reverse("accounts:role-permissions"), {"name": "بازبین اسناد", "code": "DOCUMENT_REVIEW"}, format="json")

        self.assertEqual(repeated.status_code, 400, repeated.content)
        self.assertEqual(Role.objects.filter(name="بازبین اسناد").count(), 1)

    def test_custom_code_validation_and_reserved_names(self):
        self.client.force_authenticate(self.admin)
        for code in [None, 123, [], "", "1ABC", "A-B", "A B", "نقش", "A" * 41, "admin", "general_manager", "agent", "finance", "range_manager"]:
            with self.subTest(code=code):
                response = self.client.post(reverse("accounts:role-permissions"), {"name": "آزمایشی", "code": code}, format="json")
                self.assertEqual(response.status_code, 400, response.content)
                self.assertRegex(response.data["detail"], "[آ-ی]")
        self.assertFalse(Role.objects.filter(name="آزمایشی").exists())

    def test_existing_group_is_not_adopted(self):
        self.client.force_authenticate(self.admin)
        group = Group.objects.create(name="SUPPORT")
        group.user_set.add(self.agent)
        response = self.client.post(reverse("accounts:role-permissions"), {"name": "آزمایشی", "code": "support"}, format="json")
        self.assertEqual(response.status_code, 400, response.content)
        self.assertFalse(Role.objects.filter(code="SUPPORT").exists())
        self.assertTrue(group.user_set.filter(pk=self.agent.pk).exists())

    def test_duplicate_role_code_is_rejected(self):
        self.client.force_authenticate(self.admin)
        Role.objects.create(code="SUPPORT", name="قبلی")
        response = self.client.post(reverse("accounts:role-permissions"), {"name": "آزمایشی", "code": " support "}, format="json")
        self.assertEqual(response.status_code, 400, response.content)
        self.assertFalse(Group.objects.filter(name="SUPPORT").exists())

    def test_group_rolls_back_if_role_insert_conflicts(self):
        from unittest.mock import patch
        from django.db import IntegrityError

        self.client.force_authenticate(self.admin)
        with patch.object(Role.objects, "create", side_effect=IntegrityError("concurrent insert")):
            response = self.client.post(reverse("accounts:role-permissions"), {"name": "آزمایشی", "code": "SUPPORT"}, format="json")
        self.assertEqual(response.status_code, 400, response.content)
        self.assertFalse(Group.objects.filter(name="SUPPORT").exists())
        self.assertFalse(Role.objects.filter(code="SUPPORT").exists())


class ConcurrentCustomRoleTests(TransactionTestCase):
    def test_concurrent_requests_create_exactly_one_role_and_group(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        from django.db import connection, close_old_connections
        from unittest import SkipTest
        from unittest.mock import patch

        if connection.vendor != "postgresql":
            raise SkipTest("Requires PostgreSQL uniqueness arbitration")
        admin = User.objects.create_user(username="role-race-admin", role=UserRole.ADMIN)
        barrier = Barrier(2)
        insert_group = Group.objects.create

        def racing_insert(**kwargs):
            # Both requests must pass prechecks before either inserts the unique name.
            barrier.wait(timeout=10)
            return insert_group(**kwargs)

        def create_role(index):
            close_old_connections()
            try:
                client = APIClient()
                client.force_authenticate(User.objects.get(pk=admin.pk))
                return client.post(reverse("accounts:role-permissions"), {"name": f"آزمایشی {index}", "code": " race_role "}, format="json").status_code
            finally:
                close_old_connections()

        with patch.object(Group.objects, "create", side_effect=racing_insert):
            with ThreadPoolExecutor(max_workers=2) as executor:
                results = list(executor.map(create_role, range(2)))
        self.assertEqual(sorted(results), [201, 400])
        self.assertEqual(Role.objects.filter(code="RACE_ROLE").count(), 1)
        self.assertEqual(Group.objects.filter(name="RACE_ROLE").count(), 1)
