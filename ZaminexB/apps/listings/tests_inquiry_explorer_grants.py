from types import SimpleNamespace
from unittest.mock import patch

from django.test import SimpleTestCase
from rest_framework.exceptions import PermissionDenied

from apps.listings.views import PropertyFileViewSet


class InquiryExplorerGrantTests(SimpleTestCase):
    def test_inquiry_context_requires_view_grant_before_reading_for_all_scopes(self):
        for action in ('explore', 'explore_detail'):
            for company_manager in (False, True):
                with self.subTest(action=action, company_manager=company_manager):
                    request = SimpleNamespace(
                        user=SimpleNamespace(pk=1), query_params={'inquiry_id': '1'}
                    )
                    with (
                        patch('apps.listings.views._active_property_file_queryset'),
                        patch('apps.listings.views.has_permission', return_value=False),
                        patch('apps.accounts.permissions.user_is_general_manager', return_value=company_manager),
                        patch('apps.listings.views.get_object_or_404', side_effect=AssertionError('inquiry read before grant')) as read,
                    ):
                        with self.assertRaises(PermissionDenied):
                            if action == 'explore_detail':
                                PropertyFileViewSet().explore_detail(request, pk='1')
                            else:
                                PropertyFileViewSet().explore(request)
                        read.assert_not_called()

    def test_granted_inquiry_context_still_checks_data_scope(self):
        request = SimpleNamespace(
            user=SimpleNamespace(pk=1), query_params={'inquiry_id': '1'}
        )
        for action in ('explore', 'explore_detail'):
            with (
                self.subTest(action=action),
                patch('apps.listings.views._active_property_file_queryset'),
                patch('apps.listings.views.has_permission', return_value=True),
                patch('apps.listings.views.get_object_or_404', return_value=SimpleNamespace(pk=1)),
                patch('apps.crm.services.can_view_case', return_value=False) as scope,
            ):
                with self.assertRaisesMessage(PermissionDenied, 'شما به این درخواست دسترسی ندارید.'):
                    if action == 'explore_detail':
                        PropertyFileViewSet().explore_detail(request, pk='1')
                    else:
                        PropertyFileViewSet().explore(request)
                scope.assert_called_once()
