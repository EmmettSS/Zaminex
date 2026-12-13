from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase
from apps.crm import services
from apps.crm import models
from apps.crm.workflow_policy import automatic_assignment


class OptionalPropertyRangeUnitTests(SimpleTestCase):
    def test_explicit_optional_range_never_guesses_membership(self):
        with patch.object(services, 'active_sales_range_for_user', side_effect=AssertionError('must not guess')):
            self.assertIsNone(services.resolve_sales_range(SimpleNamespace(), None, required=False))

    def test_unranged_self_appraisal_uses_assignment_validation(self):
        user = SimpleNamespace(pk=7, is_active=True)
        subject = models.PropertyRegistrationRequest(created_by_id=7, version=1)
        candidates = SimpleNamespace(filter=lambda **kw: SimpleNamespace(first=lambda: user))
        settings = SimpleNamespace(auto_accept_property_leads=False, default_assignment_due_days=2)
        with patch('apps.accounts.permissions.user_is_general_manager', return_value=False), \
             patch('apps.accounts.permissions.has_permission', return_value=False), \
             patch.object(services, 'can_manage_sales_range', return_value=False), \
             patch.object(services, 'assignable_property_staff_users', return_value=candidates) as candidate_call, \
             patch.object(services, 'accept_lead') as accept, \
             patch.object(services, 'assign_case') as assign:
            automatic_assignment(subject, user, {}, settings)
        candidate_call.assert_called_once_with(None, actor=user)
        accept.assert_called_once()
        self.assertEqual(assign.call_args.args[2].pk, 7)

    def test_supply_permission_revocation_prevents_scope_expansion(self):
        from apps.crm.services import supply_access
        user = SimpleNamespace(pk=7, is_active=True, is_authenticated=True)
        prop = SimpleNamespace(status='AVAILABLE', review_status='APPROVED', registration_case=None)
        for revoked in ('listing.create', 'property_file.assign'):
            with self.subTest(revoked=revoked), \
                 patch.object(supply_access, 'has_permission', side_effect=lambda u, code: code != revoked), \
                 patch.object(supply_access, 'supply_creation_ranges', side_effect=AssertionError('no scope expansion without grant')):
                self.assertFalse(supply_access.can_create_supply(user, prop))

    def test_creation_uses_matching_transaction_and_district(self):
        from apps.crm.services import supply_access, range_routing
        from unittest.mock import Mock
        user = SimpleNamespace(pk=7, is_active=True, is_authenticated=True)
        case = SimpleNamespace(status='COMPLETED', assigned_to_id=7, sales_range_id=3)
        prop = SimpleNamespace(pk=9, district_id=4, registration_case=case)
        ranges = Mock()
        with patch.object(range_routing, 'matching_ranges', return_value=ranges) as matching, \
             patch.object(supply_access, 'active_memberships') as memberships:
            memberships.return_value.filter.return_value.exists.return_value = True
            supply_access.supply_creation_ranges(user, prop, 8)
        matching.assert_called_once_with(deal_type_id=8, district_id=4)
        condition = ranges.filter.call_args.args[0]
        self.assertIn(('pk', 3), condition.children)

    def test_no_range_or_other_appraiser_never_provides_own_supply_scope(self):
        from apps.crm.services import supply_access, range_routing
        from unittest.mock import Mock
        user = SimpleNamespace(pk=7, is_active=True, is_authenticated=True)
        for owner, selected in ((7, None), (8, 3)):
            with self.subTest(owner=owner, selected=selected):
                prop = SimpleNamespace(pk=9, district_id=4, registration_case=SimpleNamespace(status='COMPLETED', assigned_to_id=owner, sales_range_id=selected))
                ranges = Mock()
                with patch.object(range_routing, 'matching_ranges', return_value=ranges), patch.object(supply_access, 'active_memberships'):
                    supply_access.supply_creation_ranges(user, prop, 8)
                self.assertIn(('pk', None), ranges.filter.call_args.args[0].children)

    def test_self_appraisal_cannot_be_redirected_to_another_user(self):
        from django.core.exceptions import PermissionDenied
        user = SimpleNamespace(pk=7, is_active=True)
        subject = models.PropertyRegistrationRequest(created_by_id=7, version=1)
        settings = SimpleNamespace(auto_accept_property_leads=False, default_assignment_due_days=2)
        with patch('apps.accounts.permissions.user_is_general_manager', return_value=False), \
             patch('apps.accounts.permissions.has_permission', return_value=False), \
             patch.object(services, 'can_manage_sales_range', return_value=False), \
             self.assertRaises(PermissionDenied):
            automatic_assignment(subject, user, {'assigned_to': 8}, settings)
