from unittest.mock import patch

from django.contrib.auth.models import Group, Permission
from django.db import IntegrityError
from django.test import TestCase

from apps.accounts.models import SalesRange, User
from apps.common.testing import CRMAPIClient
from apps.basics.models import Province, City, District

URL = '/basics/api/districts/'
OPTIONS = URL + 'range_options/'


class DistrictRangeAddTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='district-range آزمایشی', role='RANGE_MANAGER')
        self.other = User.objects.create_user(username='district-other آزمایشی', role='RANGE_MANAGER')
        self.group = Group.objects.create(name='district-write آزمایشی')
        self.group.permissions.add(*Permission.objects.filter(codename__in=['basics.manage', 'scope.edit']))
        self.user.groups.add(self.group)
        self.client = CRMAPIClient()
        self.client.force_authenticate(self.user)
        self.province = Province.objects.create(name='range-test', display_name='استان آزمایشی')
        self.city = City.objects.create(name='range-city', display_name='شهر آزمایشی', province=self.province)
        self.own = SalesRange.objects.create(name='رنج اول آزمایشی')
        self.second = SalesRange.objects.create(name='رنج دوم آزمایشی')
        self.foreign = SalesRange.objects.create(name='رنج خارج آزمایشی')
        self.inactive = SalesRange.objects.create(name='رنج غیرفعال آزمایشی', is_active=False)
        for item in [self.own, self.second, self.inactive]:
            item.managers.add(self.user)
        self.foreign.managers.add(self.other)
        self.previous = District.objects.create(name='previous-test', display_name='محله قبلی آزمایشی', city=self.city)
        self.own.districts.add(self.previous)

    def create(self, **extra):
        return self.client.post(URL, {'displayName': 'محله تازه آزمایشی', 'city': self.city.pk, **extra}, format='json')

    def test_attaches_only_new_district_to_selected_ranges_and_preserves_old_coverage(self):
        response = self.create(rangeIds=[self.own.pk, self.second.pk, self.own.pk])
        self.assertEqual(response.status_code, 201, response.data)
        self.assertTrue(self.own.districts.filter(pk=response.data['id']).exists())
        self.assertTrue(self.second.districts.filter(pk=response.data['id']).exists())
        self.assertTrue(self.own.districts.filter(pk=self.previous.pk).exists())
        self.assertFalse(self.foreign.districts.exists())
        self.assertFalse(self.own.cities.exists())
        self.assertNotIn('rangeIds', response.data)

    def test_next_create_does_not_inherit_selection(self):
        response = self.create(rangeIds=[self.own.pk])
        self.assertEqual(response.status_code, 201, response.data)
        response = self.create(displayName='محله بعدی آزمایشی')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertFalse(self.own.districts.filter(pk=response.data['id']).exists())

    def test_invalid_mixed_selection_rejects_entire_create(self):
        for bad in [self.foreign.pk, self.inactive.pk, 999999999]:
            with self.subTest(bad=bad):
                response = self.create(rangeIds=[self.own.pk, bad])
                self.assertEqual(response.status_code, 400, response.data)
                self.assertIn('rangeIds', response.data)
                self.assertFalse(District.objects.filter(display_name='محله تازه آزمایشی').exists())
                self.assertEqual(list(self.own.districts.values_list('pk', flat=True)), [self.previous.pk])

    def test_options_are_scoped_active_minimal_without_scope_view(self):
        response = self.client.get(OPTIONS)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual({row['id'] for row in response.data}, {self.own.pk, self.second.pk})
        self.assertTrue(all(set(row) == {'id', 'name'} for row in response.data))

    def test_revoke_edit_after_loading_denies_options_and_attachment_but_allows_plain_create(self):
        self.assertEqual(self.client.get(OPTIONS).status_code, 200)
        self.group.permissions.remove(*Permission.objects.filter(codename='scope.edit'))
        self.assertEqual(self.client.get(OPTIONS).status_code, 403)
        self.assertEqual(self.create(rangeIds=[self.own.pk]).status_code, 403)
        self.assertFalse(District.objects.filter(display_name='محله تازه آزمایشی').exists())
        self.assertEqual(self.create().status_code, 201)

    def test_general_and_internal_titles_do_not_bypass_edit_permission(self):
        for role in ['GENERAL_MANAGER', 'INTERNAL_MANAGER']:
            with self.subTest(role=role):
                user = User.objects.create_user(username=role + ' آزمایشی', role=role)
                role_group = Group.objects.get(name=role)
                role_group.permissions.remove(*Permission.objects.filter(codename='scope.edit'))
                self.client.force_authenticate(user)
                self.assertEqual(self.client.get(OPTIONS).status_code, 403)
                self.assertEqual(self.create(rangeIds=[self.own.pk]).status_code, 403)

    def test_basics_permission_is_required_for_choices_and_create(self):
        self.group.permissions.remove(*Permission.objects.filter(codename='basics.manage'))
        self.assertEqual(self.client.get(OPTIONS).status_code, 403)
        self.assertEqual(self.create(rangeIds=[self.own.pk]).status_code, 403)

    def test_only_create_accepts_range_ids(self):
        response = self.client.patch(f'{URL}{self.previous.pk}/', {'rangeIds': [self.second.pk]}, format='json')
        self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(self.second.districts.exists())

    def test_plain_or_empty_selection_preserves_normal_create_without_edit_grant(self):
        self.group.permissions.remove(*Permission.objects.filter(codename='scope.edit'))
        self.assertEqual(self.create(rangeIds=[]).status_code, 201)

    def test_member_with_edit_grant_sees_only_member_range(self):
        agent = User.objects.create_user(username='member آزمایشی', role='AGENT')
        agent.groups.add(self.group)
        self.own.members.add(agent)
        self.client.force_authenticate(agent)
        self.assertEqual([row['id'] for row in self.client.get(OPTIONS).data], [self.own.pk])
        self.assertEqual(self.create(rangeIds=[self.own.pk]).status_code, 201)

    def test_membership_revoked_between_options_and_save_is_rechecked(self):
        self.assertEqual(self.client.get(OPTIONS).status_code, 200)
        self.own.managers.remove(self.user)
        self.assertEqual(self.create(rangeIds=[self.own.pk]).status_code, 400)
        self.assertFalse(District.objects.filter(display_name='محله تازه آزمایشی').exists())

    def test_database_failure_rolls_back_new_district_and_all_attachments(self):
        manager_class = type(self.own.districts)
        real_add = manager_class.add
        def failing_add(manager, *args, **kwargs):
            if manager.instance.pk == self.second.pk:
                raise IntegrityError('simulated attachment failure')
            return real_add(manager, *args, **kwargs)
        with patch.object(manager_class, 'add', failing_add), self.assertRaises(IntegrityError):
            self.create(rangeIds=[self.own.pk, self.second.pk])
        self.assertFalse(District.objects.filter(display_name='محله تازه آزمایشی').exists())
        self.assertEqual(list(self.own.districts.values_list('pk', flat=True)), [self.previous.pk])

    def test_company_scope_with_explicit_grant_can_choose_all_active_ranges(self):
        for role in ['GENERAL_MANAGER', 'INTERNAL_MANAGER', 'ADMIN']:
            with self.subTest(role=role):
                user = User.objects.create_user(username=role + '-granted آزمایشی', role=role)
                user.groups.add(self.group)
                self.client.force_authenticate(user)
                response = self.client.get(OPTIONS)
                self.assertEqual(response.status_code, 200, response.data)
                self.assertEqual({row['id'] for row in response.data}, {self.own.pk, self.second.pk, self.foreign.pk})

    def test_malformed_range_ids_do_not_create_district(self):
        for bad in [None, 'all', [-1], [True], [9223372036854775808], [self.own.pk] * 201]:
            with self.subTest(bad=repr(bad)[:50]):
                response = self.create(rangeIds=bad)
                self.assertEqual(response.status_code, 400, response.data)
                self.assertFalse(District.objects.filter(display_name='محله تازه آزمایشی').exists())
