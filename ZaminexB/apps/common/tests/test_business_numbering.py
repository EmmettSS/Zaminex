from django.contrib.auth import get_user_model
from django.test import TestCase

from apps.properties.models import Property


class BusinessNumberingTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username='numbering-test')

    def test_property_starts_with_shared_format(self):
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=90)
        self.assertEqual(prop.internal_code, 'ZF-1111')

    def test_entities_share_one_sequence_and_registry(self):
        from apps.common.models import BusinessNumber
        from apps.crm.models import Contact, Inquiry, PropertyRegistrationRequest
        from apps.tickets.models import Ticket
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=90)
        person = Contact.objects.create(full_name='آزمایشی')
        case = PropertyRegistrationRequest.objects.create(contact=person, created_by=self.user)
        inquiry = Inquiry.objects.create(contact=person, created_by=self.user)
        ticket = Ticket.objects.create(subject_type='PROPERTY', subject_id=prop.pk, property=prop, created_by=self.user)
        self.assertEqual([prop.internal_code, case.code, inquiry.code, ticket.ticket_number],
                         ['ZF-1111', 'ZF-1112', 'ZF-1113', 'ZF-1114'])
        self.assertEqual(BusinessNumber.objects.get(number=case.code).target_model,
                         'crm.propertyregistrationrequest')
        self.assertEqual(BusinessNumber.objects.get(number=inquiry.code).target_id, inquiry.pk)

    def test_deleting_last_record_never_reuses_number(self):
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=90)
        prop.delete()
        new = Property.objects.create(title='آزمایشی', consultant=self.user, area=90)
        self.assertEqual(new.internal_code, 'ZF-1112')

    def test_rollback_restores_record_registry_and_counter(self):
        from apps.common.models import BusinessNumber, NumberingRule
        from django.db import transaction
        with self.assertRaises(ValueError):
            with transaction.atomic():
                Property.objects.create(title='آزمایشی', consultant=self.user, area=90)
                raise ValueError('rollback')
        self.assertFalse(BusinessNumber.objects.exists())
        self.assertFalse(NumberingRule.objects.exists())
        self.assertFalse(Property.objects.exists())
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=90)
        self.assertEqual(prop.internal_code, 'ZF-1111')

    def test_zero_and_five_digit_numbers_are_allowed(self):
        from apps.common.models import NumberingRule
        rule = NumberingRule.objects.create(last_value=1999)
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=90)
        self.assertEqual(prop.internal_code, 'ZF-2000')
        rule.last_value = 9999
        rule.save(update_fields=['last_value'])
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=90)
        self.assertEqual(prop.internal_code, 'ZF-10000')

    def test_preview_does_not_allocate(self):
        from apps.common.models import BusinessNumber, NumberingRule
        from apps.common.numbering import preview_next_number
        self.assertEqual(preview_next_number(), 'ZF-1111')
        self.assertEqual(preview_next_number(), 'ZF-1111')
        self.assertFalse(NumberingRule.objects.exists())
        self.assertFalse(BusinessNumber.objects.exists())

    def test_historical_conversion_is_dry_by_default_and_idempotent(self):
        from io import StringIO
        import json
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from django.core.management import call_command
        from apps.common.models import BusinessNumber, NumberingRule
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=90, internal_code='ZF_1111')
        before = Property._base_manager.values().get(pk=prop.pk)
        call_command('normalize_business_numbers', stdout=StringIO())
        prop.refresh_from_db()
        self.assertEqual(prop.internal_code, 'ZF_1111')
        self.assertFalse(NumberingRule.objects.exists())
        with TemporaryDirectory() as temp:
            backup = Path(temp) / 'numbers.json'
            call_command('normalize_business_numbers', apply=True, backup=str(backup), stdout=StringIO())
            self.assertEqual(backup.stat().st_mode & 0o777, 0o600)
            self.assertEqual(json.loads(backup.read_text())['changes'][0]['previous_number'], 'ZF_1111')
            prop.refresh_from_db()
            self.assertEqual(prop.internal_code, 'ZF-1111')
            entry = BusinessNumber.objects.get(number=prop.internal_code)
            self.assertEqual(entry.previous_number, 'ZF_1111')
            after = Property._base_manager.values().get(pk=prop.pk)
            self.assertEqual({k:v for k,v in before.items() if k != 'internal_code'},
                             {k:v for k,v in after.items() if k != 'internal_code'})
            call_command('normalize_business_numbers', apply=True, backup=str(Path(temp) / 'second.json'), stdout=StringIO())
            self.assertEqual(BusinessNumber.objects.count(), 1)
            self.assertEqual(NumberingRule.objects.get().last_value, 1111)

    def test_contract_uses_same_registry(self):
        from apps.crm.models import Contact, Inquiry, Introduction, Deal, Contract
        from apps.listings.models import PropertyFile
        from apps.common.models import BusinessNumber
        person = Contact.objects.create(full_name='آزمایشی')
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=90)
        listing = PropertyFile.objects.create(property=prop, created_by=self.user, title='آزمایشی')
        inquiry = Inquiry.objects.create(contact=person, created_by=self.user)
        intro = Introduction.objects.create(inquiry=inquiry, property_file=listing)
        deal = Deal.objects.create(introduction=intro, inquiry=inquiry, property_file=listing)
        contract = Contract.objects.create(deal=deal)
        self.assertEqual(contract.contract_number, 'ZF-1113')
        entry = BusinessNumber.objects.get(number=contract.contract_number)
        self.assertEqual(entry.target_model, 'crm.contract')
        contract.subject_text = 'آزمایشی'
        contract.save(update_fields=['subject_text'])
        self.assertEqual(BusinessNumber.objects.count(), 3)

    def test_conversion_backup_failure_rolls_back_everything(self):
        from tempfile import TemporaryDirectory
        from pathlib import Path
        from io import StringIO
        from django.core.management import call_command
        from django.core.management.base import CommandError
        from apps.common.models import BusinessNumber, NumberingRule
        prop = Property.objects.create(title='آزمایشی', consultant=self.user, area=90, internal_code='ZF_1111')
        with TemporaryDirectory() as directory:
            backup = Path(directory) / 'existing.json'
            backup.write_text('must remain')
            with self.assertRaises(CommandError):
                call_command('normalize_business_numbers', apply=True, backup=str(backup), stdout=StringIO())
            self.assertEqual(backup.read_text(), 'must remain')
        prop.refresh_from_db()
        self.assertEqual(prop.internal_code, 'ZF_1111')
        self.assertFalse(BusinessNumber.objects.exists())
        self.assertFalse(NumberingRule.objects.exists())


from django.test import TransactionTestCase


class NumberingConcurrencyTests(TransactionTestCase):
    def test_simultaneous_first_allocations_are_unique_and_in_order(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        from django.db import close_old_connections, connections
        from apps.common.models import BusinessNumber, NumberingRule
        user = get_user_model().objects.create_user(username='numbering-concurrency')
        barrier = Barrier(6)

        def create_record(index):
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                return Property.objects.create(title=f'آزمایشی {index}', consultant_id=user.pk, area=90).internal_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=6) as pool:
            numbers = list(pool.map(create_record, range(6)))
        self.assertEqual(sorted(numbers), [f'ZF-{value}' for value in range(1111, 1117)])
        self.assertEqual(BusinessNumber.objects.count(), 6)
        self.assertEqual(NumberingRule.objects.get().last_value, 1116)
