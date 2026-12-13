from django.contrib.auth.models import Group, Permission
from django.contrib.contenttypes.models import ContentType
from django.test import TestCase
from apps.common.testing import CRMAPIClient as APIClient
from apps.accounts.models import User, SalesRange
from apps.crm.services import assignable_property_staff_users


class AppraiserCandidateTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user(username='appraiser-admin-test', role='ADMIN')
        cls.admin.groups.add(Group.objects.get_or_create(name='GENERAL_MANAGER')[0])
        cls.manager = User.objects.create_user(username='appraiser-manager-test', role='RANGE_MANAGER')
        cls.manager.groups.add(Group.objects.get_or_create(name='RANGE_MANAGER')[0])
        cls.internal = User.objects.create_user(username='appraiser-internal-test')
        internal_group = Group.objects.get_or_create(name='APPRAISER_INTERNAL_TEST')[0]
        permission, _ = Permission.objects.get_or_create(codename='case.appraise', content_type=ContentType.objects.get_for_model(User), defaults={'name': 'Appraise test'})
        internal_group.permissions.add(permission)
        cls.internal.groups.add(internal_group)
        cls.inactive = User.objects.create_user(username='appraiser-inactive-test', is_active=False)
        cls.inactive.groups.add(internal_group)
        cls.unqualified = User.objects.create_user(username='appraiser-unqualified-test', role='FINANCE')
        cls.scope = SalesRange.objects.create(name='رنج آزمایشی کارشناسی')
        cls.scope.managers.add(cls.manager)
        cls.scope.members.add(cls.internal)

    def test_admin_can_choose_self_and_authorized_roles_without_membership(self):
        ids = set(assignable_property_staff_users(None, actor=self.admin).values_list('id', flat=True))
        self.assertTrue({self.admin.id, self.manager.id, self.internal.id} <= ids)
        self.assertNotIn(self.inactive.id, ids)
        self.assertNotIn(self.unqualified.id, ids)

    def test_range_manager_list_stays_scoped_and_includes_internal_appraiser(self):
        ids = set(assignable_property_staff_users(self.scope.id, actor=self.manager).values_list('id', flat=True))
        self.assertEqual(ids, {self.manager.id, self.internal.id})

    def test_global_endpoint_includes_admin_self_and_custom_appraiser(self):
        client = APIClient()
        client.force_authenticate(self.admin)
        response = client.get('/crm/api/scopes/assignable-staff/')
        self.assertEqual(response.status_code, 200)
        ids = {row['id'] for row in response.data}
        self.assertTrue({self.admin.id, self.manager.id, self.internal.id} <= ids)

    def test_unranged_range_manager_endpoint_only_offers_self(self):
        client = APIClient()
        client.force_authenticate(self.manager)
        response = client.get('/crm/api/scopes/assignable-staff/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual({row['id'] for row in response.data}, {self.manager.pk})
