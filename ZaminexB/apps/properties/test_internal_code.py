"""The shared ZF counter replaces the former zero-skipping property-only sequence."""
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase

from apps.common.models import BusinessNumber, NumberingRule
from apps.common.numbering import preview_next_number
from apps.properties.models import Property


class InternalCodeSequenceTestCase(TestCase):
    def setUp(self):
        self.agent = get_user_model().objects.create_user(username='seq-agent')

    def make_property(self, code=''):
        return Property.objects.create(title='ملک آزمایشی', internal_code=code,
                                       consultant=self.agent, area=100)

    def test_codes_increase_one_at_a_time(self):
        self.assertEqual([self.make_property().internal_code for _ in range(3)],
                         ['ZF-1111', 'ZF-1112', 'ZF-1113'])

    def test_existing_manual_legacy_code_is_preserved_for_controlled_import(self):
        prop = self.make_property('ZF_4242')
        self.assertEqual(prop.internal_code, 'ZF_4242')
        self.assertEqual(preview_next_number(), 'ZF-1111')

    def test_explicit_current_code_advances_shared_counter(self):
        self.make_property('ZF-4242')
        self.assertEqual(self.make_property().internal_code, 'ZF-4243')

    def test_restored_codes_initialize_high_water_mark(self):
        Property.objects.bulk_create([
            Property(title='آزمایشی', internal_code='ZF-54321', consultant=self.agent, area=100)
        ])
        self.assertEqual(preview_next_number(), 'ZF-54322')
        self.assertEqual(self.make_property().internal_code, 'ZF-54322')

    def test_update_does_not_regenerate_the_code(self):
        prop = self.make_property()
        prop.title = 'ویرایش آزمایشی'
        prop.save()
        self.assertEqual(prop.internal_code, 'ZF-1111')
        self.assertEqual(BusinessNumber.objects.count(), 1)

    def test_no_five_digit_ceiling(self):
        NumberingRule.objects.create(last_value=99999)
        self.assertEqual(self.make_property().internal_code, 'ZF-100000')

    def test_counter_exhaustion_is_explicit(self):
        NumberingRule.objects.create(last_value=9223372036854775807)
        with self.assertRaisesMessage(ValueError, 'ظرفیت شماره‌گذاری'):
            self.make_property()
        self.assertFalse(Property.objects.exists())

    def test_duplicate_explicit_number_rolls_back(self):
        self.make_property('ZF-4242')
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                self.make_property('ZF-4242')
        self.assertEqual(Property.objects.count(), 1)
        self.assertEqual(BusinessNumber.objects.count(), 1)
        self.assertEqual(self.make_property().internal_code, 'ZF-4243')

    def test_configured_prefix_and_width_are_read_from_central_rule(self):
        NumberingRule.objects.create(prefix='ZF', width=6)
        self.assertEqual(self.make_property().internal_code, 'ZF-001111')

    def test_invalid_rule_is_rejected(self):
        for prefix, width in [('zf', 4), ('ZF-', 4), ('ZF', 0), ('ZF', 17)]:
            with self.subTest(prefix=prefix, width=width), self.assertRaises(ValidationError):
                NumberingRule(prefix=prefix, width=width).full_clean()

    def test_preview_is_one_query_after_initialization(self):
        self.make_property()
        with self.assertNumQueries(1):
            self.assertEqual(preview_next_number(), 'ZF-1112')
