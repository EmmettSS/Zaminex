from django.test import TestCase
from django.contrib.auth.models import Group, Permission
from apps.common.testing import CRMAPIClient
from .models import User, SalesRange
from .permission_catalog import DEFAULT_ROLE_PERMISSIONS, PERMISSION_CODES


class RangePermissionTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.system = User.objects.create_user(username='range-system آزمایشی', role='ADMIN')
        cls.general = User.objects.create_user(username='range-general آزمایشی', role='GENERAL_MANAGER')
        cls.internal = User.objects.create_user(username='range-internal آزمایشی', role='INTERNAL_MANAGER')
        cls.manager = User.objects.create_user(username='range-manager آزمایشی', role='RANGE_MANAGER')
        cls.other = User.objects.create_user(username='range-other آزمایشی', role='RANGE_MANAGER')
        cls.agent = User.objects.create_user(username='range-agent آزمایشی', role='AGENT')
        cls.own = SalesRange.objects.create(name='رنج خود آزمایشی')
        cls.own.managers.add(cls.manager)
        cls.own.members.add(cls.agent)
        cls.foreign = SalesRange.objects.create(name='رنج دیگر آزمایشی')
        cls.foreign.managers.add(cls.other)

    def api(self, user):
        client = CRMAPIClient()
        client.force_authenticate(user)
        return client

    def test_catalog_and_defaults(self):
        codes = {'scope.view', 'scope.create', 'scope.edit', 'scope.delete'}
        self.assertTrue(codes <= set(PERMISSION_CODES))
        self.assertNotIn('scope.manage', PERMISSION_CODES)
        for role in ['ADMIN', 'GENERAL_MANAGER', 'INTERNAL_MANAGER']:
            self.assertTrue(codes <= set(DEFAULT_ROLE_PERMISSIONS[role]))
        self.assertEqual(set(DEFAULT_ROLE_PERMISSIONS['RANGE_MANAGER']) & codes, {'scope.view'})

    def test_range_manager_reads_own_only_and_cannot_read_options(self):
        client = self.api(self.manager)
        response = client.get('/accounts/ranges/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual([x['id'] for x in response.data], [self.own.pk])
        self.assertEqual(response.data[0]['members'][0]['id'], self.agent.pk)
        self.assertEqual(client.get(f'/accounts/ranges/{self.foreign.pk}/').status_code, 404)
        self.assertEqual(client.get('/accounts/range-users/').status_code, 403)

    def test_range_manager_cannot_write_without_grants(self):
        client = self.api(self.manager)
        self.assertEqual(client.post('/accounts/ranges/', {'name':'ممنوع آزمایشی'}, format='json').status_code, 403)
        for method in ['patch', 'put']:
            self.assertEqual(getattr(client, method)(f'/accounts/ranges/{self.own.pk}/', {'name':'تغییر آزمایشی', 'member_ids':[]}, format='json').status_code, 403)
        self.assertEqual(client.delete(f'/accounts/ranges/{self.own.pk}/').status_code, 403)
        self.own.refresh_from_db()
        self.assertEqual(self.own.name, 'رنج خود آزمایشی')
        self.assertTrue(self.own.members.filter(pk=self.agent.pk).exists())

    def test_company_managers_have_global_crud_and_options(self):
        for user in [self.system, self.general]:
            client = self.api(user)
            self.assertEqual({x['id'] for x in client.get('/accounts/ranges/').data}, {self.own.pk,self.foreign.pk})
            self.assertEqual(client.get('/accounts/range-users/').status_code, 200)
            response = client.post('/accounts/ranges/', {'name':user.username, 'manager_ids':[self.manager.pk], 'member_ids':[self.agent.pk]}, format='json')
            self.assertEqual(response.status_code, 201, response.data)
            url = f"/accounts/ranges/{response.data['id']}/"
            self.assertEqual(client.patch(url, {'member_ids':[]}, format='json').status_code, 200)
            self.assertEqual(client.delete(url).status_code, 204)

    def test_permissions_are_independent(self):
        group = Group.objects.get(name='GENERAL_MANAGER')
        group.permissions.remove(*Permission.objects.filter(codename__in=['scope.create','scope.delete']))
        client = self.api(self.general)
        self.assertEqual(client.get('/accounts/ranges/').status_code, 200)
        self.assertEqual(client.post('/accounts/ranges/', {'name':'ممنوع آزمایشی'}, format='json').status_code, 403)
        self.assertEqual(client.patch(f'/accounts/ranges/{self.own.pk}/', {'name':'ویرایش آزمایشی'}, format='json').status_code, 200)
        self.assertEqual(client.delete(f'/accounts/ranges/{self.own.pk}/').status_code, 403)

    def test_agent_without_view_cannot_read(self):
        self.assertEqual(self.api(self.agent).get('/accounts/ranges/').status_code, 403)

    def test_removing_view_denies_list_and_detail(self):
        group = Group.objects.get(name='GENERAL_MANAGER')
        group.permissions.remove(*Permission.objects.filter(codename='scope.view'))
        client = self.api(self.general)
        self.assertEqual(client.get('/accounts/ranges/').status_code, 403)
        self.assertEqual(client.get(f'/accounts/ranges/{self.own.pk}/').status_code, 403)

    def test_role_matrix_grants_and_revokes_range_manager_write(self):
        response = self.api(self.system).patch('/accounts/role-permissions/', {'role':'RANGE_MANAGER','permissions':['scope.view','scope.edit']}, format='json')
        self.assertEqual(response.status_code, 200)
        client = self.api(self.manager)
        self.assertEqual(client.patch(f'/accounts/ranges/{self.own.pk}/', {'name':'ویرایش مجاز آزمایشی'}, format='json').status_code, 200)
        response = self.api(self.system).patch('/accounts/role-permissions/', {'role':'RANGE_MANAGER','permissions':['scope.view']}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(client.patch(f'/accounts/ranges/{self.own.pk}/', {'name':'ممنوع آزمایشی'}, format='json').status_code, 403)

    def test_granted_range_manager_can_create_and_manage_own_only(self):
        group = Group.objects.get(name='RANGE_MANAGER')
        group.permissions.add(*Permission.objects.filter(codename__in=['scope.create','scope.edit','scope.delete']))
        client = self.api(self.manager)
        response = client.post('/accounts/ranges/', {'name':'رنج جدید آزمایشی','manager_ids':[]}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        new_id = response.data['id']
        self.assertTrue(SalesRange.objects.get(pk=new_id).managers.filter(pk=self.manager.pk).exists())
        self.assertEqual(client.get(f'/accounts/ranges/{new_id}/').status_code, 200)
        self.assertEqual(client.patch(f'/accounts/ranges/{self.own.pk}/', {'member_ids':[]}, format='json').status_code, 200)
        self.assertEqual(client.patch(f'/accounts/ranges/{self.foreign.pk}/', {'name':'ممنوع آزمایشی'}, format='json').status_code, 404)
        self.assertEqual(client.delete(f'/accounts/ranges/{self.foreign.pk}/').status_code, 404)
        self.assertEqual(client.delete(f'/accounts/ranges/{new_id}/').status_code, 204)

    def test_migration_transfers_legacy_custom_grant_without_write_and_is_idempotent(self):
        from importlib import import_module
        from django.apps import apps
        from django.db import connection
        from django.contrib.contenttypes.models import ContentType
        from .models import Role, RolePermission
        ct = ContentType.objects.get_for_model(User)
        old, _ = RolePermission.objects.get_or_create(code='scope.manage', defaults={'name':'قدیمی آزمایشی','group':'رنج‌ها'})
        old_auth, _ = Permission.objects.get_or_create(content_type=ct, codename='scope.manage', defaults={'name':'قدیمی آزمایشی'})
        role = Role.objects.create(code='RANGE_CUSTOM_TEST',name='سفارشی آزمایشی',permissions_provisioned=True)
        role.permissions.add(old)
        group = Group.objects.get(name=role.code)
        group.permissions.add(old_auth)
        seed = import_module('apps.accounts.migrations.0038_range_permissions').seed
        with connection.schema_editor() as editor:
            seed(apps, editor)
            seed(apps, editor)
        self.assertEqual(set(role.permissions.values_list('code', flat=True)), {'scope.view'})
        self.assertEqual(set(group.permissions.values_list('codename', flat=True)), {'scope.view'})
        self.assertFalse(RolePermission.objects.filter(code='scope.manage').exists())
        self.assertFalse(Permission.objects.filter(content_type=ct,codename='scope.manage').exists())
        self.assertTrue(self.own.members.filter(pk=self.agent.pk).exists())

    def test_consultant_creation_cannot_implicitly_enroll_a_member(self):
        import secrets
        before = set(self.own.members.values_list('pk', flat=True))
        response = self.api(self.manager).post('/accounts/consultants/', {
            'username':'unassigned-range-test', 'full_name':'کارشناس بدون تخصیص آزمایشی',
            'password':secrets.token_urlsafe(24), 'role':'AGENT', 'branch':'شعبه آزمایشی',
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(set(self.own.members.values_list('pk', flat=True)), before)

    def test_range_options_use_display_names_instead_of_internal_codes(self):
        from apps.basics.models import DealType, Province, City, District
        expected = [('sale','فروش'),('mortgage_rent','رهن و اجاره'),('presale','پیش‌فروش'),('partnership','مشارکت در ساخت')]
        deals = [DealType.objects.create(name=code,display_name=label) for code,label in expected]
        province=Province.objects.create(name='province_test',display_name='استان آزمایشی')
        city=City.objects.create(name='city_test',display_name='شهر آزمایشی',province=province)
        district=District.objects.create(name='district_test',display_name='محله آزمایشی',city=city)
        response=self.api(self.system).get('/accounts/range-users/')
        self.assertEqual(response.status_code,200)
        labels={item['id']:item['name'] for item in response.data['deal_types']}
        self.assertEqual([labels[deal.pk] for deal in deals],[label for _,label in expected])
        self.assertEqual(next(item['name'] for item in response.data['cities'] if item['id']==city.pk),'شهر آزمایشی')
        self.assertEqual(next(item['name'] for item in response.data['districts'] if item['id']==district.pk),'محله آزمایشی')
        self.assertEqual(next(item['city_id'] for item in response.data['districts'] if item['id']==district.pk),city.pk)


    def test_internal_creator_is_not_automatically_a_range_manager(self):
        response = self.api(self.internal).post('/accounts/ranges/', {
            'name': 'ساخت مدیر داخلی آزمایشی', 'manager_ids': [self.manager.pk],
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        item = SalesRange.objects.get(pk=response.data['id'])
        self.assertEqual(set(item.managers.values_list('pk', flat=True)), {self.manager.pk})

    def test_historical_internal_manager_is_not_shown_and_range_roundtrips(self):
        from .models import ScopeMembership
        self.own.managers.add(self.internal)
        membership = ScopeMembership.objects.get(sales_range=self.own, user=self.internal, ended_at=None)
        client = self.api(self.system)
        response = client.get(f'/accounts/ranges/{self.own.pk}/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item['id'] for item in response.data['managers']], [self.manager.pk])
        # Reading must not mutate existing data or erase history.
        self.assertTrue(self.own.managers.filter(pk=self.internal.pk).exists())
        membership.refresh_from_db()
        self.assertIsNone(membership.ended_at)
        result = client.patch(f'/accounts/ranges/{self.own.pk}/', {
            'name': 'ویرایش مادر آزمایشی',
            'manager_ids': [item['id'] for item in response.data['managers']],
            'member_ids': [item['id'] for item in response.data['members']],
        }, format='json')
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual([item['id'] for item in result.data['managers']], [self.manager.pk])
        membership.refresh_from_db()
        self.assertIsNotNone(membership.ended_at)
        self.assertTrue(self.own.members.filter(pk=self.agent.pk).exists())

    def test_dual_role_internal_manager_is_not_a_candidate_or_valid_assignment(self):
        self.internal.groups.add(Group.objects.get(name='RANGE_MANAGER'))
        client = self.api(self.system)
        options = client.get('/accounts/range-users/')
        self.assertEqual(options.status_code, 200)
        self.assertNotIn(self.internal.pk, [item['id'] for item in options.data['managers']])
        self.own.managers.add(self.internal)
        response = client.get(f'/accounts/ranges/{self.own.pk}/')
        self.assertNotIn(self.internal.pk, [item['id'] for item in response.data['managers']])
        for method, url in [('post', '/accounts/ranges/'), ('patch', f'/accounts/ranges/{self.own.pk}/')]:
            with self.subTest(method=method):
                response = getattr(client, method)(url, {
                    'name': 'انتساب نامعتبر آزمایشی', 'manager_ids': [self.internal.pk],
                }, format='json')
                self.assertEqual(response.status_code, 400, response.data)
                self.assertIn('manager_ids', response.data)

    def test_inactive_historical_manager_does_not_break_roundtrip(self):
        self.other.is_active = False
        self.other.save(update_fields=['is_active'])
        self.own.managers.add(self.other)
        client = self.api(self.system)
        response = client.get(f'/accounts/ranges/{self.own.pk}/')
        self.assertEqual([item['id'] for item in response.data['managers']], [self.manager.pk])
        result = client.patch(f'/accounts/ranges/{self.own.pk}/', {
            'manager_ids': [item['id'] for item in response.data['managers']],
        }, format='json')
        self.assertEqual(result.status_code, 200, result.data)
