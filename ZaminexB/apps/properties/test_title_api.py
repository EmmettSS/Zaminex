"""Title boundary regressions for an isolated PostgreSQL test database."""
from django.test import TestCase
from apps.accounts import test_employee_permission_database as fixtures
from apps.accounts.models import User
from apps.crm.views import PropertyFileCrmViewSet
from apps.listings.views import PropertyFileViewSet
from apps.properties.views import PropertyViewSet


class TitleApiTests(TestCase):
    setUp = fixtures.EmployeePermissionDatabaseTests.setUp
    call = fixtures.EmployeePermissionDatabaseTests.call
    grant = fixtures.EmployeePermissionDatabaseTests.grant

    def test_consultant_cannot_patch_property_title_but_can_edit_other_fields(self):
        self.grant('AGENT', ['property.edit', 'case.appraise'])
        old = self.prop.title
        response = self.call(PropertyViewSet, 'partial_update', self.agent, 'patch',
                             {'title':'عنوان دستکاری آزمایشی'}, self.prop.pk)
        self.assertEqual(response.status_code, 403, response.data)
        self.prop.refresh_from_db()
        self.assertEqual(self.prop.title, old)
        response = self.call(PropertyViewSet, 'partial_update', self.agent, 'patch',
                             {'description':'توضیح آزمایشی'}, self.prop.pk)
        self.assertEqual(response.status_code, 200, response.data)
        self.prop.refresh_from_db()
        self.assertEqual(self.prop.title, old)
        self.assertEqual(self.prop.description, 'توضیح آزمایشی')

    def test_consultant_cannot_patch_title_through_either_supply_api(self):
        self.grant('AGENT', ['listing.edit'])
        old = self.listing.title
        for view in (PropertyFileViewSet, PropertyFileCrmViewSet):
            with self.subTest(view=view.__name__):
                response = self.call(view, 'partial_update', self.agent, 'patch',
                                     {'title':'عنوان دستکاری آزمایشی'}, self.listing.pk)
                self.assertEqual(response.status_code, 403, response.data)
                self.listing.refresh_from_db()
                self.assertEqual(self.listing.title, old)
                response = self.call(view, 'partial_update', self.agent, 'patch',
                                     {'description':'توضیح عرضه آزمایشی'}, self.listing.pk)
                self.assertEqual(response.status_code, 200, response.data)

    def test_consultant_creates_supply_with_automatic_title(self):
        self.grant('AGENT', ['listing.create', 'listing.edit'])
        self.listing.delete()
        response = self.call(PropertyFileViewSet, 'create', self.agent, 'post', {
            'property':self.prop.pk, 'dealType':self.listing.deal_type_id,
            'publishChannel':'WEBSITE', 'terms':{'sale_price':100},
        })
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['title'], f'{self.listing.deal_type.display_name} {self.prop.title}')

    def test_range_internal_and_general_managers_can_override_with_edit_grants(self):
        for code, actor in (
            ('RANGE_MANAGER', self.manager),
            ('INTERNAL_MANAGER', User.objects.create_user(username='title-internal آزمایشی', role='INTERNAL_MANAGER')),
            ('GENERAL_MANAGER', User.objects.create_user(username='title-general آزمایشی', role='GENERAL_MANAGER')),
        ):
            with self.subTest(role=code):
                self.grant(code, ['property.edit', 'listing.edit'])
                response = self.call(PropertyViewSet, 'partial_update', actor, 'patch',
                                     {'title':f'عنوان مدیر {code}'}, self.prop.pk)
                self.assertEqual(response.status_code, 200, response.data)
                self.case.refresh_from_db()
                self.prop.refresh_from_db()
                self.assertEqual(self.case.property_title, self.prop.title)
                for view in (PropertyFileViewSet, PropertyFileCrmViewSet):
                    response = self.call(view, 'partial_update', actor, 'patch',
                                         {'title':f'عرضه مدیر {code}'}, self.listing.pk)
                    self.assertEqual(response.status_code, 200, response.data)
