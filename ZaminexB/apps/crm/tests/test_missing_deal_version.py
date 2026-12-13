from apps.common.test_deal_schemas import behavior_policy_for_test
from types import SimpleNamespace

from django.core.exceptions import ValidationError
from django.test import SimpleTestCase

from apps.basics.deal_roles import version_role_policy
from apps.crm.serializers import DealSerializer


class MissingDealVersionTests(SimpleTestCase):
    def test_missing_version_does_not_break_deal_representation(self):
        policy = DealSerializer().get_role_policy(SimpleNamespace(deal_type_version_id=None, deal_type_version=None))
        self.assertEqual(policy['party_roles'], {})
        self.assertTrue(policy['configuration_error'])
        self.assertIsNone(policy['default_add_role'])

    def test_missing_version_is_explicit_validation_error_for_writes(self):
        with self.assertRaises(ValidationError):
            version_role_policy(None)

    def test_configured_version_keeps_canonical_roles(self):
        policy = DealSerializer().get_role_policy(SimpleNamespace(
            deal_type_version_id=1, deal_type_version=SimpleNamespace(required_roles=['TENANT', 'LANDLORD'], behavior_snapshot={**behavior_policy_for_test('RENT'), 'roles':[{**role, 'label':{'TENANT':'مستأجر','LANDLORD':'موجر'}[role['code']]} for role in behavior_policy_for_test('RENT')['roles']]})))
        self.assertEqual(policy['party_roles'], {'TENANT': 'مستأجر', 'LANDLORD': 'موجر'})
        self.assertEqual(policy['default_add_role'], 'TENANT')
