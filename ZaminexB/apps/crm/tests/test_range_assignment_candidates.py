from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from apps.accounts.models import User, SalesRange, ScopeMembership
from apps.crm.services import assignable_property_staff_users


class RangeAssignmentCandidatesTests(TestCase):
    def test_company_manager_gets_only_active_selected_range_members(self):
        manager = User.objects.create_user(username='range-test-manager', role='INTERNAL_MANAGER')
        north = SalesRange.objects.create(name='رنج شمال آزمایشی')
        south = SalesRange.objects.create(name='رنج جنوب آزمایشی')
        agent = User.objects.create_user(username='range-test-north', role='AGENT')
        other = User.objects.create_user(username='range-test-south', role='AGENT')
        inactive = User.objects.create_user(username='range-test-inactive', role='AGENT', is_active=False)
        north.members.add(agent, inactive)
        south.members.add(other)
        self.assertEqual(set(assignable_property_staff_users(north.pk, actor=manager).values_list('pk', flat=True)), {agent.pk})
        self.assertEqual(set(assignable_property_staff_users(south.pk, actor=manager).values_list('pk', flat=True)), {other.pk})
        ScopeMembership.objects.filter(user=agent, sales_range=north).update(ended_at=timezone.now()-timedelta(seconds=1))
        self.assertFalse(assignable_property_staff_users(north.pk, actor=manager).exists())

    def test_empty_range_does_not_fall_back_to_company_managers(self):
        manager = User.objects.create_user(username='range-test-empty-manager', role='ADMIN')
        empty = SalesRange.objects.create(name='رنج خالی آزمایشی')
        self.assertFalse(assignable_property_staff_users(empty.pk, actor=manager).exists())
        self.assertIn(manager, assignable_property_staff_users(None, actor=manager))
