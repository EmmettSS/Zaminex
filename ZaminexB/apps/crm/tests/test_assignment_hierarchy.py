from django.contrib.auth.models import Group
from django.test import TestCase
from apps.accounts.models import User, SalesRange
from apps.crm.services import assignable_property_staff_users
from apps.crm.serializers import AssignableStaffSerializer


class AssignmentHierarchyTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.people = {}
        for role in ['ADMIN', 'GENERAL_MANAGER', 'INTERNAL_MANAGER', 'RANGE_MANAGER', 'AGENT']:
            person = User.objects.create_user(username='hierarchy-test-' + role, role=role)
            cls.people[role] = person
        cls.scope = SalesRange.objects.create(name='فروش آزمایشی')
        cls.second = SalesRange.objects.create(name='اجاره آزمایشی')
        cls.scope.members.add(*cls.people.values())
        cls.second.members.add(cls.people['AGENT'])

    def ids(self, actor, scope=None):
        return set(assignable_property_staff_users(scope, actor=self.people[actor]).values_list('pk', flat=True))

    def test_internal_cannot_offer_company_superiors_globally_or_in_range(self):
        for scope in [None, self.scope.pk]:
            ids = self.ids('INTERNAL_MANAGER', scope)
            self.assertNotIn(self.people['ADMIN'].pk, ids)
            self.assertNotIn(self.people['GENERAL_MANAGER'].pk, ids)
            self.assertIn(self.people['INTERNAL_MANAGER'].pk, ids)
            self.assertIn(self.people['AGENT'].pk, ids)

    def test_general_cannot_offer_system_manager(self):
        self.assertNotIn(self.people['ADMIN'].pk, self.ids('GENERAL_MANAGER'))
        self.assertIn(self.people['GENERAL_MANAGER'].pk, self.ids('GENERAL_MANAGER'))

    def test_range_scope_does_not_override_hierarchy(self):
        ids = self.ids('RANGE_MANAGER', self.scope.pk)
        self.assertEqual(ids, {self.people['RANGE_MANAGER'].pk, self.people['AGENT'].pk})

    def test_secondary_low_role_does_not_hide_higher_role(self):
        self.people['ADMIN'].groups.add(Group.objects.get_or_create(name='AGENT')[0])
        self.assertNotIn(self.people['ADMIN'].pk, self.ids('INTERNAL_MANAGER'))

    def test_range_labels_only_include_current_active_membership(self):
        user = self.people['AGENT']
        self.assertEqual(set(AssignableStaffSerializer(user).data['range_names']), {'فروش آزمایشی', 'اجاره آزمایشی'})
        self.second.members.remove(user)
        self.assertEqual(AssignableStaffSerializer(user).data['range_names'], ['فروش آزمایشی'])
        self.scope.is_active = False
        self.scope.save(update_fields=['is_active'])
        self.assertEqual(AssignableStaffSerializer(user).data['range_names'], [])
