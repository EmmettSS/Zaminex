"""Admin cannot exclude a legitimate assignee by role or bypass CRM reassignment."""
from django.contrib import admin
from django.contrib.auth.models import Group, Permission
from django.core.exceptions import ValidationError
from django.test import RequestFactory, TestCase

from apps.accounts.models import User
from apps.properties.admin import PropertyAdmin
from apps.properties.models import Property


class AdminConsultantScopeTests(TestCase):
    def setUp(self):
        self.model_admin = PropertyAdmin(Property, admin.site)
        self.factory = RequestFactory()

    def actor(self, role, suffix, grants=('case.appraise', 'case.assign', 'property.create')):
        user = User.objects.create_user(username=f'آزمایشی-admin-{role}-{suffix}', role=role)
        for group in user.groups.all():
            group.permissions.clear()
        group = Group.objects.create(name=f'آزمایشی-admin-grants-{suffix}-{role}')
        group.permissions.add(*Permission.objects.filter(codename__in=grants))
        user.groups.add(group)
        return user

    def request(self, actor):
        request = self.factory.get('/')
        request.user = actor
        return request

    def consultant_field(self, actor):
        return self.model_admin.formfield_for_foreignkey(Property._meta.get_field('consultant'), self.request(actor))

    def test_model_fk_accepts_qualified_internal_and_range_managers(self):
        field = Property._meta.get_field('consultant')
        for role in ('INTERNAL_MANAGER', 'RANGE_MANAGER'):
            with self.subTest(role=role):
                user = self.actor(role, 'model')
                self.assertEqual(field.clean(user.pk, Property(consultant=user)), user.pk)

    def test_new_admin_property_offers_only_qualified_active_self(self):
        for role in ('INTERNAL_MANAGER', 'RANGE_MANAGER'):
            with self.subTest(role=role):
                user = self.actor(role, 'self')
                foreign = self.actor('AGENT', 'foreign-'+role)
                field = self.consultant_field(user)
                self.assertEqual(list(field.queryset.values_list('pk', flat=True)), [user.pk])
                self.assertEqual(field.clean(user.pk).pk, user.pk)
                with self.assertRaises(ValidationError):
                    field.clean(foreign.pk)

    def test_new_admin_property_does_not_infer_assignment_or_creation_permission_from_role(self):
        for index, grants in enumerate((('case.appraise', 'property.create'), ('case.appraise', 'case.assign'))):
            with self.subTest(grants=grants):
                user = self.actor('INTERNAL_MANAGER', 'missing-'+str(index), grants)
                field = self.consultant_field(user)
                self.assertFalse(field.queryset.exists())
                with self.assertRaises(ValidationError):
                    field.clean(user.pk)

    def test_new_admin_property_excludes_unqualified_or_inactive_self(self):
        user = self.actor('INTERNAL_MANAGER', 'revoked', ('case.assign', 'property.create'))
        self.assertFalse(self.consultant_field(user).queryset.exists())
        active = self.actor('RANGE_MANAGER', 'inactive')
        active.is_active = False
        active.save(update_fields=['is_active'])
        self.assertFalse(self.consultant_field(active).queryset.exists())

    def test_existing_property_preserves_historical_internal_assignee_after_revocation(self):
        current = self.actor('INTERNAL_MANAGER', 'existing', ())
        current.is_active = False
        current.save(update_fields=['is_active'])
        prop = Property(consultant=current, title='ملک آزمایشی مسئول قبلی')
        editor = self.actor('GENERAL_MANAGER', 'editor')
        request = self.request(editor)
        self.assertIn('consultant', self.model_admin.get_readonly_fields(request, prop))
        self.assertNotIn('consultant', self.model_admin.get_form(request, obj=prop).base_fields)
        # The model validates unchanged historical foreign keys without a role ceiling.
        self.assertEqual(Property._meta.get_field('consultant').clean(current.pk, prop), current.pk)
        self.assertEqual(prop.consultant_id, current.pk)
