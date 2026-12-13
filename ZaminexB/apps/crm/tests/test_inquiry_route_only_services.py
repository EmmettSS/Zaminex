from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.db.models import Q
from django.test import TestCase

from apps.accounts.models import User
from apps.crm import models, services
from apps.crm.services.access import scoped_case_queryset, scoped_contact_queryset


class InquiryGlobalOperationTests(TestCase):
    def test_global_assignment_operations_reject_even_inquiry_without_routes(self):
        inquiry = models.Inquiry(pk=123)
        calls = [
            lambda: services.accept_lead(inquiry, None),
            lambda: services.assign_case(inquiry, None, None, None),
            lambda: services.accept_assignment(inquiry, None),
            lambda: services.request_extension(inquiry, None, None, ''),
            lambda: services.transfer_sales_range(inquiry, None, None),
            lambda: services._sync_assignment_task_deadline(inquiry, None),
        ]
        for call in calls:
            with self.subTest(operation=call), self.assertRaises(ValidationError):
                call()


class InquiryRouteOnlyReadTests(TestCase):
    def setUp(self):
        self.actor = User.objects.create_user(username='route-only-reader', role='AGENT')
        self.other = User.objects.create_user(username='route-only-other', role='AGENT')
        self.contact = models.Contact.objects.create(full_name='آزمایشی', created_by=self.other)
        self.inquiry = models.Inquiry.objects.create(contact=self.contact, created_by=self.other, assigned_to=self.actor)

    @patch('apps.crm.services.range_routing.inquiry_route_scope', return_value=Q(pk__in=[]))
    def test_stale_singleton_and_team_do_not_grant_inquiry_read(self, route_scope):
        with patch.object(services, 'has_permission', return_value=True), patch.object(services, 'user_is_general_manager', return_value=False):
            self.assertFalse(services.can_view_inquiry(self.actor, self.inquiry))
        with patch('apps.crm.services.access.has_permission', return_value=True), patch('apps.crm.services.access.user_is_general_manager', return_value=False), patch('apps.crm.services.access.scope_team_ids', return_value={self.actor.pk}):
            self.assertFalse(scoped_case_queryset(self.actor, models.Inquiry.objects.all(), 'inquiry.view').exists())
            self.assertFalse(scoped_contact_queryset(self.actor).filter(pk=self.contact.pk).exists())

    @patch('apps.crm.services.range_routing.inquiry_route_scope')
    def test_route_scope_grants_parent_and_contact_read(self, route_scope):
        route_scope.return_value = Q(pk=self.inquiry.pk)
        with patch('apps.crm.services.access.has_permission', return_value=True), patch('apps.crm.services.access.user_is_general_manager', return_value=False), patch('apps.crm.services.access.scope_team_ids', return_value={self.actor.pk}):
            self.assertTrue(scoped_case_queryset(self.actor, models.Inquiry.objects.all(), 'inquiry.view').filter(pk=self.inquiry.pk).exists())
            self.assertTrue(scoped_contact_queryset(self.actor).filter(pk=self.contact.pk).exists())
