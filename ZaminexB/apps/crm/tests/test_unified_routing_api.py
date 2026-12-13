from django.test import TestCase, SimpleTestCase
from django.urls import resolve, Resolver404
from django.test.utils import CaptureQueriesContext
from django.db import connection
from django.contrib.auth.models import Group, Permission
from apps.common.testing import CRMAPIClient
from apps.crm.models import Inquiry
from apps.crm.services import inquiry_intake, range_routing
from apps.accounts.models import User
from . import test_inquiry_responsibilities as responsibility_fixture


class RetiredRangeApiTests(SimpleTestCase):
    def test_removed_routes_do_not_resolve(self):
        for path in ['/crm/api/range-routes/', '/crm/api/range-routes/1/',
                     '/crm/api/range-routes/1/decide/', '/crm/api/range-routes/1/pause-supply/']:
            with self.subTest(path=path), self.assertRaises(Resolver404):
                resolve(path)


class UnifiedRoutingApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        responsibility_fixture.InquiryResponsibilityTests.setUpTestData.__func__(cls)
    make_inquiry = responsibility_fixture.InquiryResponsibilityTests.make_inquiry

    def client_for(self, actor):
        client = CRMAPIClient(); client.force_authenticate(actor); return client

    def url(self, inquiry):
        return f'/crm/api/inquiries/{inquiry.pk}/routing-setup/'

    def decision(self, route, **extra):
        return {'route_id': route.pk, 'version': route.version,
                'responsibility_version': route.responsibility.version,
                'assigned_to': self.agent.pk, **extra}

    def test_read_existing_assignment_is_read_only_and_grouped(self):
        inquiry, _ = self.make_inquiry()
        route = inquiry.range_routes.first()
        range_routing.decide_route(route.pk, self.manager, version=route.version, assigned_to_id=self.agent.pk)
        inquiry.refresh_from_db(); version = inquiry.version
        response = self.client_for(self.manager).get(self.url(inquiry))
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(len(response.data['routes']), 2)
        self.assertEqual({row['assigned_to'] for row in response.data['routes']}, {self.agent.pk})
        self.assertEqual(len({row['group'] for row in response.data['routes']}), 1)
        inquiry.refresh_from_db(); self.assertEqual(inquiry.version, version)

    def test_one_atomic_save_and_foreign_id_rejection_rolls_back_first_edit(self):
        inquiry, _ = self.make_inquiry([self.districts[0], self.districts[50]])
        routes = list(inquiry.range_routes.order_by('pk'))
        client = self.client_for(self.manager)
        bad = self.decision(routes[1], route_id=999999)
        response = client.post(self.url(inquiry), {'mode': 'manage', 'decisions': [self.decision(routes[0]), bad]}, format='json')
        self.assertIn(response.status_code, (403, 404), response.data)
        self.assertFalse(inquiry.range_routes.exclude(assigned_to=None).exists())
        response = client.post(self.url(inquiry), {'mode': 'manage', 'decisions': [self.decision(row) for row in routes]}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(set(inquiry.range_routes.values_list('assigned_to_id', flat=True)), {self.agent.pk})

    def test_pending_batch_acceptance_does_not_invalidate_later_decision(self):
        inquiry, _ = self.make_inquiry([self.districts[0], self.districts[50]])
        inquiry.lead_status = 'PENDING'
        inquiry.acceptance_status = 'UNASSIGNED'
        inquiry.save(update_fields=['lead_status', 'acceptance_status'])
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        client = self.client_for(self.manager)
        rows = client.get(self.url(inquiry)).data['routes']
        decisions = [{key: row[key] for key in ('route_id', 'version', 'responsibility_version')}
                     | {'assigned_to': self.agent.pk} for row in rows]
        response = client.post(self.url(inquiry), {'mode': 'manage', 'decisions': decisions}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        inquiry.refresh_from_db()
        self.assertEqual(inquiry.lead_status, 'ACCEPTED')
        self.assertEqual(set(inquiry.range_routes.values_list('assigned_to_id', flat=True)), {self.agent.pk})

    def test_pending_batch_stale_later_token_rolls_back_acceptance(self):
        for token in ('version', 'responsibility_version'):
            with self.subTest(token=token):
                inquiry, _ = self.make_inquiry([self.districts[0], self.districts[50]])
                inquiry.lead_status = 'PENDING'
                inquiry.acceptance_status = 'UNASSIGNED'
                inquiry.save(update_fields=['lead_status', 'acceptance_status'])
                range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
                routes = list(inquiry.range_routes.order_by('pk'))
                decisions = [self.decision(route) for route in routes]
                decisions[1][token] += 1
                response = self.client_for(self.manager).post(self.url(inquiry),
                    {'mode': 'manage', 'decisions': decisions}, format='json')
                self.assertEqual(response.status_code, 409, response.data)
                inquiry.refresh_from_db()
                self.assertEqual(inquiry.lead_status, 'PENDING')
                self.assertFalse(inquiry.range_routes.exclude(assigned_to=None).exists())

    def test_revoked_permission_cannot_write_even_as_manager(self):
        inquiry, _ = self.make_inquiry()
        route = inquiry.range_routes.first()
        group = Group.objects.get(name='RANGE_MANAGER')
        group.permissions.remove(*Permission.objects.filter(codename='case.assign'))
        client = self.client_for(User.objects.get(pk=self.manager.pk))
        response = client.get(self.url(inquiry))
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(all(scope['mode'] == 'waiting' for row in response.data['routes'] for scope in row['ranges']))
        response = client.post(self.url(inquiry), {'mode': 'manage', 'decisions': [self.decision(route)]}, format='json')
        self.assertEqual(response.status_code, 403, response.data)
        self.assertFalse(inquiry.range_routes.exclude(assigned_to=None).exists())

    def test_stale_responsibility_rejects_without_mutation(self):
        inquiry, _ = self.make_inquiry()
        route = inquiry.range_routes.first()
        response = self.client_for(self.manager).post(self.url(inquiry), {'mode': 'manage', 'decisions': [self.decision(route, responsibility_version=route.responsibility.version+1)]}, format='json')
        self.assertIn(response.status_code, (400, 409), response.data)
        self.assertFalse(inquiry.range_routes.exclude(assigned_to=None).exists())

    def test_read_grant_and_range_scope_are_both_required(self):
        inquiry, _ = self.make_inquiry()
        outsider = User.objects.create_user(username='routing-unrelated-test', role='RANGE_MANAGER')
        self.assertIn(self.client_for(outsider).get(self.url(inquiry)).status_code, (403, 404))
        Group.objects.get(name='RANGE_MANAGER').permissions.remove(*Permission.objects.filter(codename='inquiry.view'))
        self.assertEqual(self.client_for(User.objects.get(pk=self.manager.pk)).get(self.url(inquiry)).status_code, 403)

    def test_coverage_read_query_count_does_not_scale_with_districts(self):
        self.r1.districts.add(*self.districts); self.r2.districts.clear()
        small, _ = self.make_inquiry(self.districts[:1]); large, _ = self.make_inquiry(self.districts)
        def measure(inquiry):
            actor = User.objects.get(pk=self.manager.pk)
            with CaptureQueriesContext(connection) as queries:
                rows = inquiry_intake.managed_needs_routing(inquiry, actor)
            return len(queries), rows
        few, _ = measure(small); many, rows = measure(large)
        self.assertEqual(len(rows), 100)
        self.assertLessEqual(many, few+5, (few, many))
        self.assertLess(many, 100)


class ManagedRoutingReadUnitTests(SimpleTestCase):
    def test_hundred_districts_use_one_bulk_coverage_load_and_one_agent_load(self):
        from types import SimpleNamespace
        from unittest.mock import patch
        actor = SimpleNamespace(pk=7)
        scope = SimpleNamespace(pk=20, name='رنج آزمایشی')
        inquiry = SimpleNamespace(pk=1)
        responsibility = SimpleNamespace(version=3)
        rows = [SimpleNamespace(pk=index+1, version=2, responsibility_id=55, responsibility=responsibility,
            preference_id=31, deal_type_id=1, deal_type=SimpleNamespace(display_name='خرید', name='خرید'),
            district_id=index+1, district=f'محله آزمایشی {index}', sales_range_id=20, sales_range=scope,
            assigned_to_id=8, assigned_to=SimpleNamespace(pk=8)) for index in range(100)]
        matching = {(1, row.district_id): [scope] for row in rows}
        with patch.object(range_routing, 'visible_routes') as visible, \
             patch.object(inquiry_intake, 'matching_ranges_by_criteria', return_value=matching) as bulk, \
             patch.object(inquiry_intake, 'active_memberships') as memberships, \
             patch.object(inquiry_intake, 'require_permission'), \
             patch.object(inquiry_intake, 'has_permission', return_value=True), \
             patch.object(inquiry_intake, 'user_is_general_manager', return_value=False), \
             patch.object(range_routing, 'subject_allows_routing', return_value=True), \
             patch.object(inquiry_intake, 'inquiry_referral_agent_options', return_value=[{'id':8,'name':'آزمایشی'}]) as agents:
            memberships.return_value.filter.return_value.values_list.return_value = [20]
            visible.return_value.filter.return_value.select_related.return_value.order_by.return_value = rows
            result = inquiry_intake.managed_needs_routing(inquiry, actor)
            self.assertEqual(len(result), 100)
            self.assertEqual({row['group'] for row in result}, {55})
            self.assertEqual({row['route_id'] for row in result}, {1})
            bulk.assert_called_once(); agents.assert_called_once_with(20, actor)
            with patch.object(inquiry_intake, 'has_permission', return_value=False), \
                 patch('apps.crm.staff_names.staff_display_name', return_value='مسئول آزمایشی'):
                result = inquiry_intake.managed_needs_routing(inquiry, actor)
            self.assertTrue(all(row['ranges'][0]['mode']=='waiting' for row in result))
            self.assertEqual(agents.call_count, 1)


class ManagedRoutingMutationUnitTests(SimpleTestCase):
    def test_foreign_route_is_rejected_before_deciding(self):
        from types import SimpleNamespace
        from unittest.mock import patch
        from django.core.exceptions import PermissionDenied
        with patch.object(inquiry_intake, 'require_permission'), \
             patch('apps.basics.identifiers.lock_identifier_graph'), \
             patch('apps.crm.services.inquiry_workflow._lock_inquiry', return_value=SimpleNamespace(pk=42)), \
             patch('apps.crm.services.inquiry_workflow._require_open_inquiry'), \
             patch.object(range_routing, 'visible_routes') as visible, \
             patch.object(range_routing, 'decide_route') as decide:
            visible.return_value.filter.return_value.select_related.return_value.first.return_value = None
            with self.assertRaises(PermissionDenied):
                inquiry_intake.update_managed_needs_routing.__wrapped__(42, SimpleNamespace(pk=7),
                    {'decisions':[{'route_id':999,'version':1}]})
            visible.return_value.filter.assert_called_once_with(pk=999,inquiry_id=42,criteria_active=True)
            decide.assert_not_called()

    def test_assignment_grant_is_required_before_loading_data(self):
        from types import SimpleNamespace
        from unittest.mock import patch
        from django.core.exceptions import PermissionDenied
        def require(actor, code):
            if code=='case.assign': raise PermissionDenied('denied')
        with patch.object(inquiry_intake, 'require_permission', side_effect=require), \
             patch('apps.crm.services.inquiry_workflow._lock_inquiry') as lock:
            with self.assertRaises(PermissionDenied):
                inquiry_intake.update_managed_needs_routing.__wrapped__(42,SimpleNamespace(pk=7),{'decisions':[]})
            lock.assert_not_called()
