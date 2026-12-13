from copy import deepcopy
from django.core.exceptions import ValidationError
from django.test import TestCase
from apps.basics.models import Attribute, DealType, DealTypeVersion
from apps.basics.terms import build_terms_schema, scope_terms_schema, validate_terms


def behavior_for_test():
    from apps.basics.models import DealPartyRole, DealBehavior, DealBehaviorRevision
    from apps.basics.tests.test_deal_behaviors import sample
    policy = sample()
    for role in policy['roles']:
        definition = DealPartyRole.objects.create(display_name=role['label'])
        role['code'] = definition.code
    return DealBehaviorRevision.objects.create(behavior=DealBehavior.objects.create(display_name='آزمایشی پایه فرم'), policy=policy, status='PUBLISHED')


class CentralTermsTests(TestCase):
    def field(self, **kwargs):
        return Attribute.objects.create(entity='deal_term', display_name='آزمایشی تاریخ تحویل',
                                        data_type='date', **kwargs)

    def test_automatic_key_survives_label_edit(self):
        field = self.field()
        original = field.name
        self.assertRegex(original, r'^field_[a-f0-9]{32}$')
        field.display_name = 'عنوان تازه'
        field.save()
        self.assertEqual(field.name, original)
        field.name = 'changed'
        field.save()
        kind = DealType.objects.create(name='central_key_guard', display_name='آزمایشی کلید')
        DealTypeVersion.objects.create(deal_type=kind, behavior_revision=behavior_for_test(), terms_schema=build_terms_schema([{'definition_id':field.pk}]))
        field.name = 'changed_again'
        with self.assertRaises(ValidationError):
            field.save()

    def test_snapshot_is_independent_and_validates_usage(self):
        field = self.field()
        snapshot = build_terms_schema([{'definition_id': field.pk, 'required': True, 'usage': 'final'}])
        frozen = deepcopy(snapshot)
        field.display_name = 'عنوان تازه'
        field.data_type = 'text'
        field.is_active = False
        field.save()
        self.assertEqual(snapshot, frozen)
        self.assertEqual(scope_terms_schema(snapshot, 'listing')['fields'], [])
        validate_terms(snapshot, {}, usage='listing')
        with self.assertRaises(ValidationError):
            validate_terms(snapshot, {}, usage='final')
        validate_terms(snapshot, {field.name: '2026-11-12'}, usage='final')
        with self.assertRaises(ValidationError):
            build_terms_schema([{'definition_id': field.pk, 'required': False}])

    def test_unknown_keys_and_boolean_as_integer_are_rejected(self):
        field = Attribute.objects.create(entity='deal_term', display_name='آزمایشی تعداد', data_type='integer')
        schema = build_terms_schema([{'definition_id': field.pk, 'required': True}])
        with self.assertRaises(ValidationError):
            validate_terms(schema, {field.name: True})
        with self.assertRaises(ValidationError):
            validate_terms(schema, {field.name: 3, 'unknown': 4})

    def test_used_version_queryset_mutation_and_snapshot_changes_are_blocked(self):
        field = self.field()
        deal_type = DealType.objects.create(name='central_test_sale', display_name='آزمایشی فروش')
        version = DealTypeVersion.objects.create(deal_type=deal_type, behavior_revision=behavior_for_test(),
                    terms_schema=build_terms_schema([{'definition_id': field.pk, 'required': False}]), status='PUBLISHED')
        with self.assertRaises(ValidationError):
            DealTypeVersion.objects.filter(pk=version.pk).update(terms_schema={'fields': []})
        with self.assertRaises(ValidationError):
            DealTypeVersion.objects.filter(pk=version.pk).delete()
        from apps.crm.models import Contact, Inquiry, InquiryPreference
        inquiry = Inquiry.objects.create(contact=Contact.objects.create(full_name='آزمایشی'))
        InquiryPreference.objects.create(inquiry=inquiry, deal_type=deal_type, deal_type_version=version)
        version.behavior_snapshot['supply'] = 'stop_all'
        with self.assertRaises(ValidationError):
            version.save()

    def test_auto_version_number_and_schema_copy(self):
        field = self.field()
        deal_type = DealType.objects.create(name='central_test_rent', display_name='آزمایشی اجاره')
        schema = build_terms_schema([{'definition_id': field.pk, 'required': False}])
        revision = behavior_for_test()
        first = DealTypeVersion.objects.create(deal_type=deal_type, behavior_revision=revision, terms_schema=schema)
        second = DealTypeVersion.objects.create(deal_type=deal_type, behavior_revision=revision, terms_schema=schema)
        self.assertEqual([first.version_number, second.version_number], [1, 2])


from django.test import SimpleTestCase, TransactionTestCase
from unittest.mock import patch
from apps.basics.serializers import TermFieldSerializer


class CentralTermsValidationTests(SimpleTestCase):
    def test_empty_scoped_schema_is_valid_but_unknown_keys_are_not(self):
        validate_terms({'fields': []}, {})
        with self.assertRaises(ValidationError):
            validate_terms({'fields': []}, {'unknown': 4})

    def test_options_snapshot_rejects_invalid_and_duplicate_values(self):
        schema = {'fields': [dict(key='choices', label='آزمایشی', type='multiselect', required=True,
                                 options=[dict(value='one', label='یک'), dict(value='two', label='دو')])]}
        validate_terms(schema, {'choices': ['one']})
        for value in [['one', 'one'], ['unknown'], 'one', [True]]:
            with self.subTest(value=value), self.assertRaises(ValidationError):
                validate_terms(schema, {'choices': value})

    def test_boolean_false_is_a_required_answer(self):
        schema = {'fields': [dict(key='answer', label='آزمایشی', type='boolean', required=True)]}
        validate_terms(schema, {'answer': False})

    def test_date_rejects_non_iso_input(self):
        schema = {'fields': [dict(key='delivery', label='آزمایشی', type='date', required=True)]}
        for value in ['2026-11-12junk', '20261112', True, ['2026-11-12']]:
            with self.subTest(value=value), self.assertRaises(ValidationError):
                validate_terms(schema, {'delivery': value})

    def test_choice_definition_serializes_persian_labels(self):
        field = Attribute(id=44, name='field_test', display_name='آزمایشی گزینه', entity='deal_term', data_type='select')
        from apps.basics.models import AttributeOption
        option = AttributeOption(attribute=field, value='stable', display_name='عنوان فارسی')
        field._prefetched_objects_cache = {'options': [option]}
        self.assertEqual(TermFieldSerializer(field).data['options'], [{'value': 'stable', 'label': 'عنوان فارسی'}])

    def test_blank_option_key_is_generated_and_semantic_input_rejected(self):
        serializer = TermFieldSerializer(data={'label': 'آزمایشی', 'type': 'select', 'options': [{'value': '', 'label': 'یک'}]})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertRegex(serializer.validated_data['options'][0]['value'], r'^option_[a-f0-9]{32}$')
        serializer = TermFieldSerializer(data={'label': 'آزمایشی', 'type': 'integer', 'semantic': 'sale_price'})
        self.assertFalse(serializer.is_valid())

    def test_cache_returns_detached_payload_and_handles_backend_failure(self):
        from apps.basics.definition_cache import cached_public
        with patch('apps.basics.definition_cache.revision', return_value=12), patch('apps.basics.definition_cache.cache_utils.cache_or_compute') as cache:
            cache.return_value = {'fields': [{'label': 'اصل'}]}
            result = cached_public('test', lambda: {})
            result['fields'][0]['label'] = 'تغییر'
            self.assertEqual(cache.return_value['fields'][0]['label'], 'اصل')
        from apps.common import cache_utils
        with patch.object(cache_utils, '_cache') as backend:
            backend.return_value.get.side_effect = RuntimeError('unavailable')
            backend.return_value.add.side_effect = RuntimeError('unavailable')
            backend.return_value.set.side_effect = RuntimeError('unavailable')
            self.assertEqual(cache_utils.cache_or_compute('test-unavailable', lambda: {'fields': []}, 60), {'fields': []})


class CentralDefinitionCacheDatabaseTests(TransactionTestCase):
    def test_hit_reduces_definition_queries_and_bulk_mutation_changes_epoch(self):
        from django.core.cache import cache
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from apps.basics.definition_cache import get_field_catalog, revision
        cache.clear()
        field = Attribute.objects.create(entity='deal_term', display_name='آزمایشی کش', data_type='text')
        with CaptureQueriesContext(connection) as miss:
            initial = get_field_catalog()
        with CaptureQueriesContext(connection) as hit:
            self.assertEqual(initial, get_field_catalog())
        self.assertLess(len(hit), len(miss))
        before = revision()
        Attribute.objects.filter(pk=field.pk).update(display_name='عنوان جدید')
        self.assertGreater(revision(), before)
        self.assertEqual(next(item for item in get_field_catalog() if item['id'] == field.pk)['label'], 'عنوان جدید')

    def test_rollback_does_not_advance_epoch_or_publish_cached_draft(self):
        from django.db import transaction
        from apps.basics.definition_cache import get_field_catalog, revision
        before = revision()
        with self.assertRaises(RuntimeError):
            with transaction.atomic():
                Attribute.objects.create(entity='deal_term', display_name='آزمایشی برگشت', data_type='text')
                get_field_catalog()
                raise RuntimeError('rollback')
        self.assertEqual(revision(), before)
        self.assertFalse(any(item['label'] == 'آزمایشی برگشت' for item in get_field_catalog()))


class CentralSemanticValidationTests(SimpleTestCase):
    def test_financial_identifier_preserves_type_and_unit_but_label_is_editable(self):
        field = Attribute(id=50, name='sale_price', display_name='ثمن معامله', entity='deal_term', data_type='integer', unit='تومان')
        for change in [{'type': 'text'}, {'unit': 'درصد'}]:
            with self.subTest(change=change):
                serializer = TermFieldSerializer(field, data=change, partial=True)
                self.assertFalse(serializer.is_valid())
        serializer = TermFieldSerializer(field, data={'label': 'ثمن توافق‌شده'}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)


    def test_custom_numeric_fields_do_not_inherit_money_sign_rules(self):
        custom = {'fields': [dict(key='adjustment', label='آزمایشی اختلاف', type='integer', required=True)]}
        validate_terms(custom, {'adjustment': -2})
        money = {'financial_mapping': {'sale_price': 'custom_money'}, 'fields': [dict(key='custom_money', label='ثمن', type='integer', required=True)]}
        with self.assertRaises(ValidationError):
            validate_terms(money, {'custom_money': -2})


class CentralVersionConcurrencyTests(TransactionTestCase):
    def test_concurrent_drafts_receive_different_server_numbers(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        from django.db import close_old_connections
        deal_type = DealType.objects.create(name='concurrent_central_sale', display_name='آزمایشی همزمان')
        revision = behavior_for_test()
        barrier = Barrier(2)

        def create():
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                return DealTypeVersion.objects.create(deal_type_id=deal_type.pk, behavior_revision_id=revision.pk,
                                                       terms_schema={'fields': []}).version_number
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(create) for _ in range(2)]
            self.assertEqual(sorted(future.result(timeout=15) for future in futures), [1, 2])
