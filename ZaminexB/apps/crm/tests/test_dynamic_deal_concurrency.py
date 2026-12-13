"""Independent PostgreSQL connections exercise contested versioning/finalization."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from threading import Barrier
from django.core.exceptions import ValidationError
from django.db import connections, transaction
from django.test import TransactionTestCase


class DynamicDealConcurrencyTests(TransactionTestCase):
    def setUp(self):
        from apps.crm.tests.test_dynamic_deal_workflow import DynamicFinalizationTests
        with transaction.atomic():
            DynamicFinalizationTests.setUp(self)

    def race(self, operation):
        gate = Barrier(2)
        def worker(index):
            connections.close_all()
            try:
                gate.wait(timeout=10)
                return operation(index)
            finally:
                connections.close_all()
        with ThreadPoolExecutor(max_workers=2) as pool:
            return list(pool.map(worker, range(2)))

    def test_behavior_revision_number_allocation_is_unique_under_concurrent_creation(self):
        from apps.basics.models import DealBehaviorRevision
        revision = self.contract.deal_type_version.behavior_revision
        def operation(_):
            row = DealBehaviorRevision.objects.create(behavior_id=revision.behavior_id, policy=deepcopy(revision.policy))
            return row.version_number
        numbers = self.race(operation)
        self.assertEqual(len(set(numbers)), 2)
        self.assertEqual(sorted(numbers), [revision.version_number + 1, revision.version_number + 2])

    def test_two_incompatible_finalizations_cannot_both_succeed(self):
        from apps.basics.models import DealBehaviorRevision, DealTypeVersion
        from apps.crm import models
        from apps.listings.models import PropertyFile
        from apps.crm.services.inquiry_workflow import finalize_contract
        old = self.contract.deal_type_version
        policy = deepcopy(old.behavior_snapshot)
        policy['conflict_groups'] = ['آزمایشی تعارض همزمان']
        base = old.behavior_revision.behavior
        base.conflict_groups = ['آزمایشی تعارض همزمان']
        base.save()
        policy['parallel'] = 'incompatible'
        policy['commission'] = {'enabled': False, 'debtors': []}
        for role in policy['roles']:
            role['signature'] = False
        revision = DealBehaviorRevision.objects.create(behavior=old.behavior_revision.behavior, policy=policy, status='PUBLISHED')
        version = DealTypeVersion.objects.create(deal_type=old.deal_type, behavior_revision=revision,
                                                 terms_schema=deepcopy(old.terms_schema), status='PUBLISHED')
        self.contract.deal_type_version = version
        self.contract.save(update_fields=['deal_type_version'])
        models.ContractSignature.objects.filter(contract_party__contract=self.contract).delete()
        original_file = self.contract.deal.property_file
        PropertyFile.objects.filter(pk=original_file.pk).update(deal_type_version=version)
        models.Deal.objects.filter(pk=self.contract.deal_id).update(deal_type_version=version)
        original_file.refresh_from_db()
        fresh_file = original_file
        inquiry = models.Inquiry.objects.create(contact=self.contacts[1])
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=fresh_file)
        deal = models.Deal.objects.create(inquiry=inquiry, introduction=intro, property_file=fresh_file,
                                         deal_type_version=version, stage='CONTRACT')
        other = models.Contract.objects.create(deal=deal, deal_type_version=version,
                                               terms_snapshot=deepcopy(self.contract.terms_snapshot))
        for party in self.parties:
            models.ContractParty.objects.create(contract=other, contact=party.contact, party_role=party.party_role)
        ids = [self.contract.pk, other.pk]
        def operation(index):
            try:
                result, changed = finalize_contract(ids[index], self.user, {'version': 1})
                return result.status if changed else 'unchanged'
            except ValidationError:
                return 'rejected'
        result = self.race(operation)
        self.assertEqual(sorted(result), ['FINALIZED', 'rejected'])
        self.assertEqual(models.Contract.objects.filter(pk__in=ids, status='FINALIZED').count(), 1)

    def test_existing_worker_cache_refreshes_after_another_process_changes_definition(self):
        import json
        import os
        import select
        import subprocess
        import sys
        from apps.basics.models import DealPartyRole
        role = DealPartyRole.objects.create(display_name='آزمایشی عنوان پیشین')
        script = '''import django,json,sys
from django.conf import settings
settings.DATABASES['default']['NAME']=sys.argv[1]
django.setup()
from apps.basics.models import DealPartyRole
from apps.basics.definition_cache import cached_public
for _ in range(2):
 value=cached_public('concurrent-role-probe',lambda:DealPartyRole.objects.get(pk=int(sys.argv[2])).display_name)
 print(json.dumps(value),flush=True)
 if _ == 0: sys.stdin.readline()
'''
        worker = subprocess.Popen([sys.executable, '-c', script,
            connections['default'].settings_dict['NAME'], str(role.pk)],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            text=True, env=os.environ.copy())
        def read():
            ready, _, _ = select.select([worker.stdout], [], [], 15)
            self.assertTrue(ready, 'Separate definition reader did not respond')
            return json.loads(worker.stdout.readline())
        try:
            self.assertEqual(read(), 'آزمایشی عنوان پیشین')
            role.display_name = 'آزمایشی عنوان تازه'
            role.save(update_fields=['display_name'])
            worker.stdin.write('refresh\n')
            worker.stdin.flush()
            self.assertEqual(read(), 'آزمایشی عنوان تازه')
            self.assertEqual(worker.wait(timeout=10), 0)
        finally:
            if worker.poll() is None:
                worker.kill()
                worker.wait(timeout=5)
            for stream in (worker.stdin, worker.stdout, worker.stderr):
                stream.close()


class IdentifierPublicationConcurrencyTests(TransactionTestCase):
    def run_race(self, target):
        from threading import Event
        from concurrent.futures import TimeoutError as FutureTimeout
        from unittest.mock import patch
        from apps.basics import deal_behaviors
        from apps.basics.models import Attribute, DealBehavior, DealBehaviorRevision, DealPartyRole
        from apps.basics.tests.test_deal_behaviors import sample
        policy = sample()
        roles = [DealPartyRole.objects.create(display_name=r['label']) for r in policy['roles']]
        for definition, role in zip(roles, policy['roles']):
            role['code'] = definition.code
        field = Attribute.objects.create(entity='deal_term', display_name='آزمایشی رقابت شناسه', data_type='integer', unit='تومان')
        policy['financial_mapping'] = {'sale_price': field.name}
        base = DealBehavior.objects.create(display_name='آزمایشی رقابت انتشار')
        validated, release = Event(), Event()
        original = deal_behaviors.validate_behavior
        def pause_after_validation(*args, **kwargs):
            result = original(*args, **kwargs)
            if kwargs.get('check_roles'):
                validated.set()
                if not release.wait(10):
                    raise RuntimeError('Publication test gate timed out')
            return result
        def publish():
            connections.close_all()
            try:
                return DealBehaviorRevision.objects.create(behavior_id=base.pk, policy=policy, status='PUBLISHED').pk
            finally:
                connections.close_all()
        def rename():
            connections.close_all()
            try:
                row = DealPartyRole.objects.get(pk=roles[0].pk) if target == 'role' else Attribute.objects.get(pk=field.pk)
                setattr(row, 'code' if target == 'role' else 'name', 'renamed_identifier')
                try:
                    row.save()
                    return True
                except ValidationError:
                    return False
            finally:
                connections.close_all()
        with patch.object(deal_behaviors, 'validate_behavior', side_effect=pause_after_validation), ThreadPoolExecutor(max_workers=2) as pool:
            publishing = pool.submit(publish)
            self.assertTrue(validated.wait(10))
            renaming = pool.submit(rename)
            try:
                try:
                    renamed_early = renaming.result(timeout=0.3)
                except FutureTimeout:
                    renamed_early = False
            finally:
                release.set()
            self.assertIsNotNone(publishing.result(timeout=10))
            renamed = renaming.result(timeout=10)
        self.assertFalse(renamed_early or renamed, 'A published definition must not lose its referenced English identifier')
        roles[0].refresh_from_db()
        field.refresh_from_db()
        self.assertEqual(roles[0].code, policy['roles'][0]['code'])
        self.assertEqual(field.name, policy['financial_mapping']['sale_price'])

    def test_role_rename_cannot_race_publication(self):
        self.run_race('role')

    def test_field_rename_cannot_race_publication(self):
        self.run_race('field')
