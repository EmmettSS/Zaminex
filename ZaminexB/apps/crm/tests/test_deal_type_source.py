from importlib import import_module

from django.contrib import admin
from django.test import TestCase, RequestFactory, tag
from apps.common.testing import CRMAPIClient as APIClient, CRMClient

from apps.accounts.models import User
from apps.basics.models import DealType, DealTypeVersion
from apps.common.test_deal_schemas import historical_registry, schema_for_family, dynamic_version_fixture


class DealTypeSourceTests(TestCase):
    client_class = CRMClient

    @tag("legacy_data")
    def test_legacy_repair_creates_new_versions_without_rewriting_history(self):
        registry = historical_registry()
        LegacyDealType = registry.get_model('basics', 'DealType')
        LegacyVersion = registry.get_model('basics', 'DealTypeVersion')
        cases = {
            'mortgage_rent': ('RENT', ['deposit', 'monthly_rent']),
            'full_mortgage': ('FULL_MORTGAGE', ['deposit']),
            'presale': ('PRE_SALE', ['down_payment', 'installments']),
            'partnership': ('PARTNERSHIP', ['owner_share', 'contribution']),
            'exchange': ('EXCHANGE', ['exchange_asset', 'cash_difference']),
            'sale': ('SALE', ['sale_price']),
        }
        old_versions = []
        for name in cases:
            deal_type = LegacyDealType.objects.create(name='source-' + name, display_name=name, family='SALE')
            # Match the actual built-in technical name; preserve unrelated seeded rows.
            deal_type.name = name + '-test'
            deal_type.save()
            version = LegacyVersion.objects.create(deal_type=deal_type, version_number=1, family='SALE', status='PUBLISHED', terms_schema={}, financial_fields=['sale_price'])
            old_versions.append((deal_type, version))
        # Names are unique; use the real names in a clean namespace.
        for deal_type, _ in old_versions:
            LegacyDealType.objects.filter(name=deal_type.display_name).exclude(pk=deal_type.pk).delete()
            LegacyDealType.objects.filter(pk=deal_type.pk).update(name=deal_type.display_name)
        from apps.properties.models import Property
        from apps.listings.models import PropertyFile
        user = User.objects.create_user(username='source-history', role='AGENT')
        prop = Property.objects.create(title='آزمایشی', internal_code='source-history', consultant=user,
                                       property_type='APARTMENT', area=100, address='آزمایشی')
        historical_file = PropertyFile.objects.create(property=prop, deal_type_id=old_versions[0][0].pk,
            deal_type_version_id=old_versions[0][1].pk, title='آزمایشی', status='DRAFT', created_by=user)
        snapshot = historical_file.snapshot()
        migration = import_module('apps.basics.migrations.0010_repair_legacy_deal_terms')
        migration.forwards(registry, None)
        for deal_type, old in old_versions:
            old.refresh_from_db()
            self.assertEqual(old.terms_schema, {})
            self.assertEqual(old.family, 'SALE')
            current = deal_type.versions.filter(status='PUBLISHED').latest('version_number')
            family, keys = cases[deal_type.display_name]
            self.assertNotEqual(current.pk, old.pk)
            self.assertEqual(current.family, family)
            self.assertEqual([field['key'] for field in current.terms_schema['fields']], keys)
            deal_type.refresh_from_db()
            self.assertEqual(deal_type.family, family)
        historical_file.refresh_from_db()
        self.assertEqual(historical_file.snapshot(), snapshot)
        count = DealTypeVersion.objects.count()
        migration.forwards(registry, None)
        self.assertEqual(DealTypeVersion.objects.count(), count)

    @tag("legacy_data")
    def test_explicit_custom_schema_is_preserved_by_repair(self):
        deal_type = DealType.objects.create(name='source-custom', display_name='سفارشی', family='RENT')
        schema = {'fields': [{'key': 'custom_amount', 'label': 'مبلغ سفارشی', 'type': 'integer', 'unit': 'تومان', 'required': True}]}
        version = DealTypeVersion.objects.create(deal_type=deal_type, version_number=1, family='RENT', terms_schema=schema, status='PUBLISHED')
        import_module('apps.basics.migrations.0010_repair_legacy_deal_terms').forwards(historical_registry(), None)
        self.assertEqual(deal_type.versions.count(), 1)
        version.refresh_from_db()
        self.assertEqual(version.terms_schema, schema)

    def test_publication_derives_financial_fields_and_preserves_matching_behavior(self):
        deal_type = DealType.objects.create(name='source-publish', display_name='آزمایشی')
        version = dynamic_version_fixture(deal_type, 'PARTNERSHIP')
        version.financial_fields = ['sale_price']
        version.save()
        self.assertEqual(version.financial_fields, ['owner_share'])
        self.assertEqual(version.behavior_snapshot['financial_mapping'], {'owner_share': 'owner_share'})
        self.assertNotIn('family', {field.name for field in DealType._meta.fields})
        client = APIClient()
        client.force_authenticate(User.objects.create_user(username='source-reader', role='AGENT'))
        response = client.get('/crm/api/deal-types/')
        self.assertEqual(response.status_code, 200)
        row = next(row for row in response.data['results'] if row['id'] == deal_type.pk)
        self.assertEqual(row['published_version']['terms_schema'], version.terms_schema)

    def test_admin_inline_cannot_mutate_versions_and_current_behavior_is_readonly(self):
        from apps.basics.admin import DealTypeVersionInline
        request = RequestFactory().get('/')
        request.user = User.objects.create_superuser(username='source-admin', password='test-password')
        deal_type = DealType.objects.create(name='source-admin-type', display_name='آزمایشی')
        dynamic_version_fixture(deal_type, 'SALE')
        inline = DealTypeVersionInline(DealType, admin.site)
        self.assertFalse(inline.has_add_permission(request, deal_type))
        self.assertFalse(inline.has_delete_permission(request, deal_type))
        self.assertIn('name', admin.site._registry[DealType].get_readonly_fields(request, deal_type))
        self.assertNotIn('family', {field.name for field in DealType._meta.fields})

    @tag("legacy_data")
    def test_newer_draft_number_is_preserved_and_older_publication_does_not_replace_current_behavior(self):
        registry = historical_registry()
        LegacyDealType = registry.get_model('basics', 'DealType')
        LegacyVersion = registry.get_model('basics', 'DealTypeVersion')
        deal_type = LegacyDealType.objects.create(name='source-order', display_name='آزمایشی', family='SALE')
        old = LegacyVersion.objects.create(deal_type=deal_type, version_number=1, family='SALE', status='PUBLISHED', terms_schema={})
        draft = LegacyVersion.objects.create(deal_type=deal_type, version_number=8, family='PARTNERSHIP', terms_schema=schema_for_family('PARTNERSHIP'))
        import_module('apps.basics.migrations.0010_repair_legacy_deal_terms').forwards(registry, None)
        current = deal_type.versions.filter(status='PUBLISHED').latest('version_number')
        self.assertEqual(current.version_number, 9)
        draft.status = 'PUBLISHED'
        draft.save()
        deal_type.refresh_from_db()
        self.assertEqual(deal_type.family, 'SALE')

    def test_admin_draft_requires_explicit_terms_instead_of_family_fallback(self):
        request = RequestFactory().get('/')
        request.user = User.objects.create_superuser(username='source-form-admin', password='test-password')
        deal_type = DealType.objects.create(name='source-form', display_name='آزمایشی')
        reference = dynamic_version_fixture(deal_type, 'RENT')
        form_class = admin.site._registry[DealTypeVersion].get_form(request)
        form = form_class(data={'deal_type': deal_type.pk, 'behavior_revision': reference.behavior_revision_id,
                               'status': 'DRAFT', 'required_roles': '[]', 'rules': '{}', 'behavior_snapshot': '{}'})
        self.assertNotIn('family', form.fields)
        self.assertTrue(form.is_valid(), form.errors)
        version = form.save()
        self.assertEqual(version.terms_schema['fields'], [])
        self.assertEqual(version.required_roles, ['LANDLORD', 'TENANT'])
        self.assertEqual(version.financial_fields, ['deposit', 'monthly_rent'])
        version.status = 'PUBLISHED'
        from django.core.exceptions import ValidationError
        with self.assertRaises(ValidationError):
            version.save()

    def test_published_version_admin_change_page_renders_without_editable_roles_field(self):
        user = User.objects.create_superuser(username='published-role-admin', password='test-password')
        deal_type = DealType.objects.create(name='published-role-test', display_name='آزمایشی')
        version = dynamic_version_fixture(deal_type, 'SALE')
        self.client.force_login(user)
        response = self.client.get(f'/admin/basics/dealtypeversion/{version.pk}/change/')
        self.assertEqual(response.status_code, 200)
        self.assertNotIn('required_roles', response.context['adminform'].form.fields)
        self.assertIn('required_roles', response.context['adminform'].readonly_fields)
        self.assertNotIn('family', response.context['adminform'].form.fields)

    def test_draft_version_admin_uses_explicit_behavior_instead_of_family_choices(self):
        user = User.objects.create_superuser(username='draft-role-admin', password='test-password')
        deal_type = DealType.objects.create(name='draft-role-test', display_name='آزمایشی')
        reference = dynamic_version_fixture(deal_type, 'PARTNERSHIP')
        version = DealTypeVersion.objects.create(deal_type=deal_type, behavior_revision=reference.behavior_revision,
                                                terms_schema=schema_for_family('PARTNERSHIP'))
        self.client.force_login(user)
        response = self.client.get(f'/admin/basics/dealtypeversion/{version.pk}/change/')
        self.assertEqual(response.status_code, 200)
        fields = response.context['adminform'].form.fields
        self.assertNotIn('family', fields)
        self.assertIn('behavior_revision', fields)
        self.assertEqual(version.required_roles, ['SELLER', 'BUYER'])
