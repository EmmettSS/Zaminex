"""Standalone property API assignments use effective operation and candidate scope."""
from types import SimpleNamespace
from django.test import TestCase
from rest_framework import serializers
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.accounts.models import SalesRange
from apps.crm.models import Contact, PropertyRegistrationRequest
from apps.properties.models import Property
from apps.properties.serializers import PropertySerializer
from apps.properties.views import PropertyViewSet
from .test_admin_consultant_scope import AdminConsultantScopeTests


class PropertyConsultantFieldScopeTests(TestCase):
    actor = AdminConsultantScopeTests.actor

    def setUp(self):
        self.factory = APIRequestFactory()

    def field(self, actor, prop=None):
        serializer = PropertySerializer(instance=prop, context={'request':SimpleNamespace(user=actor)})
        return serializer.fields['consultant']

    def prop(self, consultant):
        return Property.objects.create(consultant=consultant, title='ملک آزمایشی انتخاب کارشناس',
            property_type='APARTMENT', area=80, status='AVAILABLE', review_status='APPROVED')

    def link_case(self, prop, actor, assigned):
        return PropertyRegistrationRequest.objects.create(contact=Contact.objects.create(full_name='مالک آزمایشی'),
            created_by=actor, assigned_to=assigned, case_owner=assigned, resulting_property=prop,
            status='COMPLETED', lead_status='ACCEPTED', acceptance_status='ACCEPTED')

    def test_company_assignment_grant_accepts_qualified_internal_and_range_managers(self):
        actor = self.actor('GENERAL_MANAGER', 'field-global', ('property.assign', 'case.appraise'))
        for role in ('INTERNAL_MANAGER', 'RANGE_MANAGER'):
            with self.subTest(role=role):
                target = self.actor(role, 'field-target-'+role, ('case.appraise',))
                self.assertEqual(self.field(actor).run_validation(target.pk).pk, target.pk)

    def test_without_assignment_grant_new_choice_is_only_qualified_self(self):
        actor = self.actor('GENERAL_MANAGER', 'field-self', ('case.appraise',))
        other = self.actor('AGENT', 'field-other', ('case.appraise',))
        self.assertEqual(self.field(actor).run_validation(actor.pk).pk, actor.pk)
        with self.assertRaises(serializers.ValidationError):
            self.field(actor).run_validation(other.pk)

    def test_range_manager_candidates_follow_managed_active_range_and_target_grants(self):
        actor = self.actor('RANGE_MANAGER', 'field-scoped', ('property.assign', 'case.appraise'))
        allowed = self.actor('AGENT', 'field-allowed', ('case.appraise',))
        outside = self.actor('AGENT', 'field-outside', ('case.appraise',))
        revoked = self.actor('AGENT', 'field-revoked', ())
        scope = SalesRange.objects.create(name='رنج آزمایشی انتخاب API')
        scope.managers.add(actor); scope.members.add(allowed, revoked)
        field = self.field(actor)
        self.assertEqual(field.run_validation(allowed.pk).pk, allowed.pk)
        for target in (outside, revoked):
            with self.subTest(target=target.pk), self.assertRaises(serializers.ValidationError):
                field.run_validation(target.pk)
        allowed.is_active = False; allowed.save(update_fields=['is_active'])
        with self.assertRaises(serializers.ValidationError):
            self.field(actor).run_validation(allowed.pk)

    def test_linked_case_accepts_unchanged_revoked_internal_but_never_api_reassignment(self):
        actor = self.actor('GENERAL_MANAGER', 'field-linked', ('property.assign', 'case.appraise'))
        current = self.actor('INTERNAL_MANAGER', 'field-historical', ())
        other = self.actor('AGENT', 'field-linked-other', ('case.appraise',))
        prop = self.prop(current); self.link_case(prop, actor, current)
        self.assertEqual(self.field(actor, prop).run_validation(current.pk).pk, current.pk)
        with self.assertRaises(serializers.ValidationError):
            self.field(actor, prop).run_validation(other.pk)

    def test_company_title_cannot_reassign_standalone_property_through_patch_without_grant(self):
        actor = self.actor('GENERAL_MANAGER', 'api-no-assign', ('case.appraise', 'property.view', 'property.edit'))
        current = self.actor('AGENT', 'api-current', ('case.appraise',))
        other = self.actor('AGENT', 'api-other', ('case.appraise',))
        prop = self.prop(current)
        request = self.factory.patch('/', {'consultant':other.pk}, format='json')
        force_authenticate(request, actor)
        response = PropertyViewSet.as_view({'patch':'partial_update'})(request, pk=prop.pk)
        self.assertEqual(response.status_code, 400, response.data)
        prop.refresh_from_db(); self.assertEqual(prop.consultant_id, current.pk)

    def test_unchanged_standalone_historical_assignee_remains_valid_without_assignment_grant(self):
        actor = self.actor('GENERAL_MANAGER', 'field-unchanged', ('case.appraise', 'property.edit'))
        current = self.actor('INTERNAL_MANAGER', 'field-unchanged-historical', ())
        current.is_active = False
        current.save(update_fields=['is_active'])
        prop = self.prop(current)
        self.assertEqual(self.field(actor, prop).run_validation(current.pk).pk, current.pk)

    def test_direct_django_appraise_grant_is_not_an_effective_crm_assignment_grant(self):
        from django.contrib.auth.models import Permission
        from apps.accounts.permissions import has_permission
        from apps.properties.admin import PropertyAdmin
        from django.contrib import admin
        actor = self.actor('GENERAL_MANAGER', 'field-direct-reader', ('property.assign', 'case.appraise'))
        target = self.actor('INTERNAL_MANAGER', 'field-direct-only', ('property.create', 'case.assign'))
        target.user_permissions.add(Permission.objects.get(codename='case.appraise'))
        self.assertFalse(has_permission(target, 'case.appraise'))
        with self.assertRaises(serializers.ValidationError):
            self.field(actor).run_validation(target.pk)
        request = SimpleNamespace(user=target)
        admin_field = PropertyAdmin(Property, admin.site).formfield_for_foreignkey(Property._meta.get_field('consultant'), request)
        self.assertFalse(admin_field.queryset.exists())
