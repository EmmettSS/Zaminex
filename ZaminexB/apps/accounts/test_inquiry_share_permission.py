from types import SimpleNamespace
from unittest.mock import patch
from django.core.exceptions import PermissionDenied
from django.test import SimpleTestCase
from apps.accounts.permission_catalog import PERMISSION_CODES
from apps.crm.services.inquiry_shares import require_manager


class InquirySharePermissionTests(SimpleTestCase):
    def test_permission_is_in_assignable_catalog(self):
        self.assertIn('inquiry.share', PERMISSION_CODES)

    def test_share_guard_requires_independent_permission(self):
        with patch('apps.crm.services.inquiry_shares.require_permission') as require, patch('apps.crm.services.inquiry_shares.can_manage_inquiry', return_value=True):
            require_manager(SimpleNamespace(), SimpleNamespace())
            require.assert_called_once_with(require.call_args.args[0], 'inquiry.share')

    def test_share_permission_does_not_bypass_inquiry_scope(self):
        with patch('apps.crm.services.inquiry_shares.require_permission'), patch('apps.crm.services.inquiry_shares.can_manage_inquiry', return_value=False):
            with self.assertRaises(PermissionDenied):
                require_manager(SimpleNamespace(), SimpleNamespace())
