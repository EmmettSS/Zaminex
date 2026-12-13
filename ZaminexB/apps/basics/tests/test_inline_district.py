from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.contrib.contenttypes.models import ContentType
from django.db import close_old_connections
from django.test import TestCase, TransactionTestCase
from apps.common.testing import CRMAPIClient as APIClient

from apps.basics.models import City, District, Province

URL = '/basics/api/districts/resolve/'


def grant(user, code):
    content_type = ContentType.objects.get_for_model(get_user_model())
    permission, _ = Permission.objects.get_or_create(content_type=content_type, codename=code, defaults={'name': code})
    group, _ = Group.objects.get_or_create(name='آزمایشی مجوز ' + code)
    group.permissions.add(permission)
    user.groups.add(group)



class InlineDistrictTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username='آزمایشی-agent', role='AGENT')
        grant(self.user, 'basics.manage')
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.province = Province.objects.create(name='test-province', display_name='آزمایشی استان')
        self.city = City.objects.create(name='test-city', display_name='آزمایشی شهر', province=self.province)

    def resolve(self, **overrides):
        return self.client.post(URL, {'city': self.city.pk, 'province': self.province.pk, 'display_name': 'معلم', **overrides}, format='json')

    def test_similar_label_is_distinct_and_repeated_request_is_idempotent(self):
        District.objects.create(city=self.city, name='old', display_name='معلم نو')
        response = self.resolve()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(set(response.data), {'id', 'name', 'displayName', 'city', 'province', 'created'})
        self.assertTrue(response.data['created'])
        again = self.resolve()
        self.assertEqual(again.status_code, 200)
        self.assertEqual(again.data['id'], response.data['id'])
        self.assertFalse(again.data['created'])
        self.assertEqual(District.objects.filter(city=self.city).count(), 2)

    def test_arabic_letters_and_whitespace_resolve_existing_label_without_update(self):
        district = District.objects.create(city=self.city, name='legacy-key', display_name='کوی معلم')
        response = self.resolve(display_name='  كوي\t معلم  ')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['id'], district.pk)
        district.refresh_from_db()
        self.assertEqual(district.name, 'legacy-key')
        self.assertEqual(district.display_name, 'کوی معلم')

    def test_same_name_in_other_city_is_not_reused(self):
        other = City.objects.create(name='other', display_name='آزمایشی دیگر', province=self.province)
        District.objects.create(city=other, name='same', display_name='معلم')
        self.assertEqual(self.resolve().status_code, 201)

    def test_inactive_exact_is_rejected_without_reactivation_or_duplicate(self):
        district = District.objects.create(city=self.city, name='inactive', display_name='معلم', is_active=False)
        self.assertEqual(self.resolve().status_code, 400)
        district.refresh_from_db()
        self.assertFalse(district.is_active)
        self.assertEqual(District.objects.count(), 1)

    def test_active_exact_match_is_preferred_to_inactive_legacy_duplicate(self):
        District.objects.create(city=self.city, name='inactive-old', display_name='معلم', is_active=False)
        active = District.objects.create(city=self.city, name='active-old', display_name='معلم')
        response = self.resolve()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['id'], active.pk)
        self.assertEqual(District.objects.count(), 2)

    def test_invalid_inputs_and_mismatched_or_inactive_parents_do_not_write(self):
        for value in ('', '   ', 'x' * 256, 42, True, [], {}):
            with self.subTest(value=value):
                self.assertEqual(self.resolve(display_name=value).status_code, 400)
        for field in ('city', 'province'):
            for value in (None, True, [], {}, 'invalid', -1):
                with self.subTest(field=field, value=value):
                    self.assertEqual(self.resolve(**{field: value}).status_code, 400)
        other = Province.objects.create(name='other', display_name='آزمایشی دیگر')
        self.assertEqual(self.resolve(province=other.pk).status_code, 400)
        self.city.is_active = False
        self.city.save()
        self.assertEqual(self.resolve().status_code, 400)
        self.city.is_active = True
        self.city.save()
        self.province.is_active = False
        self.province.save()
        self.assertEqual(self.resolve().status_code, 400)
        self.assertEqual(District.objects.count(), 0)

    def test_authentication_active_user_and_permission_required_without_opening_crud(self):
        self.client.force_authenticate(None)
        self.assertIn(self.resolve().status_code, (401, 403, 404))
        self.client.force_authenticate(self.user)
        self.user.groups.clear()
        self.assertEqual(self.client.post('/basics/api/districts/', {'city': self.city.pk, 'displayName': 'آزمایشی'}, format='json').status_code, 403)
        self.user.groups.clear()
        self.assertEqual(self.resolve().status_code, 403)
        group = Group.objects.create(name='آزمایشی سفارشی')
        content_type = ContentType.objects.get_for_model(get_user_model())
        permission, _ = Permission.objects.get_or_create(content_type=content_type, codename='case.appraise', defaults={'name': 'case.appraise'})
        group.permissions.add(permission)
        self.user.groups.add(group)
        self.assertEqual(self.resolve().status_code, 403)
        grant(self.user, 'basics.manage')
        self.assertEqual(self.resolve().status_code, 201)
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.resolve().status_code, 403)


class InlineDistrictConcurrencyTests(TransactionTestCase):
    def test_concurrent_requests_create_one_row(self):
        user = get_user_model().objects.create_user(username='آزمایشی-race', role='AGENT')
        grant(user, 'basics.manage')
        province = Province.objects.create(name='race-province', display_name='آزمایشی استان')
        city = City.objects.create(name='race-city', display_name='آزمایشی شهر', province=province)
        barrier = Barrier(2)

        def resolve():
            close_old_connections()
            try:
                client = APIClient()
                client.force_authenticate(get_user_model().objects.get(pk=user.pk))
                barrier.wait(timeout=10)
                response = client.post(URL, {'city': city.pk, 'province': province.pk, 'display_name': 'آزمایشی معلم'}, format='json')
                return response.status_code, response.data
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: resolve(), range(2)))
        self.assertEqual(sorted(status for status, _ in results), [200, 201], results)
        self.assertEqual(len({body['id'] for _, body in results}), 1)
        self.assertEqual(District.objects.filter(city=city).count(), 1)

class InlineDistrictExplicitPermissionTests(TestCase):
    def test_case_permissions_alone_do_not_allow_district_creation(self):
        user = get_user_model().objects.create_user(username='آزمایشی-no-district', role='AGENT')
        client = APIClient()
        client.force_authenticate(user)
        province = Province.objects.create(name='permission-province', display_name='آزمایشی استان')
        city = City.objects.create(name='permission-city', display_name='آزمایشی شهر', province=province)
        payload = {'city': city.pk, 'province': province.pk, 'display_name': 'آزمایشی محله'}
        for code in ('case.create', 'case.appraise'):
            grant(user, code)
            self.assertEqual(client.post(URL, payload, format='json').status_code, 403)
            self.assertFalse(District.objects.filter(city=city).exists())
        grant(user, 'basics.manage')
        self.assertEqual(client.post(URL, payload, format='json').status_code, 201)
        user.groups.clear()
        self.assertEqual(client.post(URL, {**payload, 'display_name':'آزمایشی دوم'}, format='json').status_code, 403)
        self.assertEqual(District.objects.filter(city=city).count(), 1)
