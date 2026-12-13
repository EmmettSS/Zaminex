from datetime import timedelta
from django.contrib.auth.models import Group, Permission
from django.test import override_settings, TestCase
from django.utils import timezone
from apps.accounts.models import User, ScopeMembership
from apps.accounts.permission_catalog import DEFAULT_ROLE_PERMISSIONS
from apps.crm import models
from .test_auto_reception import AutoReceptionFixture


@override_settings(CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}})
class DirectManagerAppraisalTests(AutoReceptionFixture, TestCase):
    def setUp(self):
        super().setUp()
        from apps.basics.models import MarketingChannel
        MarketingChannel.objects.get_or_create(kind='incoming', code='OWNER_REFERRAL', defaults={'label': 'آزمایشی'})

    def test_direct_creation_records_real_manager_with_policy_on_or_off(self):
        for role in ('INTERNAL_MANAGER', 'GENERAL_MANAGER', 'RANGE_MANAGER'):
            actor = User.objects.create_user(username='direct-' + role)
            group = Group.objects.get_or_create(name=role)[0]
            group.permissions.add(*Permission.objects.filter(codename__in=DEFAULT_ROLE_PERMISSIONS[role]))
            actor.groups.add(group)
            ScopeMembership.objects.create(sales_range=self.scope, user=actor,
                membership_role='MANAGER', started_at=timezone.now())
            for enabled in (False, True):
                self.policy(enabled, enabled)
                for target in (actor, self.agent):
                    with self.subTest(role=role, automatic=enabled, target=target.pk):
                        obj = self.create('property', actor, assigned_to=target.pk,
                            due_at=timezone.now() + timedelta(days=1))
                        self.assertFalse(obj.lead_auto_accepted)
                        self.assertEqual(obj.lead_accepted_by_id, actor.pk)
                        self.assertEqual(obj.assigned_to_id, target.pk)
                        transition = models.StageTransitionHistory.objects.get(
                            subject_type='PROPERTY_CASE', subject_id=obj.pk, to_stage='ACCEPTED')
                        self.assertEqual(transition.changed_by_id, actor.pk)
                        self.assertNotIn('خودکار', transition.reason)
                        assignment = models.AssignmentHistory.objects.get(property_case=obj, action='ASSIGNED')
                        self.assertEqual(assignment.actor_id, actor.pk)
                        self.assertNotIn('خودکار', assignment.reason)

    def test_ordinary_agent_keeps_real_automatic_flow(self):
        self.policy(True, True)
        obj = self.create('property')
        self.assertTrue(obj.lead_auto_accepted)
        self.assertIsNone(obj.lead_accepted_by_id)
        self.assertEqual(obj.assigned_to_id, self.agent.pk)

    def test_direct_creation_without_range_records_creator(self):
        self.policy(True, True)
        from apps.basics.models import DealType
        from apps.common.test_deal_schemas import dynamic_version_fixture
        deal = DealType.objects.create(name='فروش آزمایشی ثبت مستقیم')
        dynamic_version_fixture(deal, 'SALE')
        self.scope.deal_types.add(deal)
        obj = self.create('property', self.gm, sales_range=None, appraisal_deal_type_ids=[deal.pk])
        self.assertFalse(obj.lead_auto_accepted)
        self.assertEqual(obj.lead_accepted_by_id, self.gm.pk)
        assignment = models.AssignmentHistory.objects.get(property_case=obj, action='ASSIGNED')
        self.assertEqual(assignment.actor_id, self.gm.pk)
        self.assertNotIn('خودکار', assignment.reason)

    def test_direct_creation_cannot_bypass_permission_or_scope(self):
        from django.core.exceptions import PermissionDenied
        from apps.crm import services
        from apps.accounts.models import SalesRange
        self.policy(True, True)
        other = SalesRange.objects.create(name='رنج خارج قلمرو آزمایشی')
        with self.assertRaises(PermissionDenied):
            self.create('property', self.manager, sales_range=other.pk,
                        assigned_to=self.agent.pk)
        for missing in ('case.accept_lead', 'case.assign'):
            with self.subTest(missing=missing):
                group = self.manager.groups.get(name='RANGE_MANAGER')
                permission = Permission.objects.get(codename=missing)
                group.permissions.remove(permission)
                obj = models.PropertyRegistrationRequest(created_by=self.manager,
                    sales_range=self.scope, version=1)
                with self.assertRaises(PermissionDenied):
                    services.accept_lead(obj, self.manager, _direct_creation=True)
                self.assertEqual(obj.lead_status, 'PENDING')
                group.permissions.add(permission)
