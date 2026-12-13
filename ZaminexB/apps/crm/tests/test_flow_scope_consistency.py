from types import SimpleNamespace
from django.contrib.auth.models import Group, Permission
from django.utils import timezone
from apps.crm import models
from apps.crm.tests.test_inquiry_workflow import InquiryFlowBase
from apps.crm.services.pipeline_board import _filtered_queryset
from apps.crm.views import IntroductionViewSet, ViewingViewSet
from apps.tasks.serializers import TaskSerializer


class FlowScopeConsistencyTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        grants = Permission.objects.filter(codename__in=['introduction.view', 'viewing.view'])
        for name in ('AGENT', 'RANGE_MANAGER'):
            Group.objects.get(name=name).permissions.add(*grants)
        self.inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent2,
            assigned_to=self.agent2, sales_range=self.scope)
        self.intro = models.Introduction.objects.create(inquiry=self.inquiry, property_file=self.listing,
            introduced_by=self.agent2, buyer_consultant=self.agent2, seller_consultant=self.agent2)
        self.viewing = models.Viewing.objects.create(introduction=self.intro, assigned_to=self.agent2,
            scheduled_at=timezone.now())

    def queryset(self, cls, user):
        view = cls()
        view.request = SimpleNamespace(user=user, method='GET')
        return view.get_queryset()

    def test_inquiry_pipeline_uses_inquiry_permission_without_case_permission(self):
        self.agent.groups.clear()
        group = Group.objects.create(name='FLOW_INQUIRY_ONLY')
        group.permissions.add(Permission.objects.get(codename='inquiry.view'))
        self.agent.groups.add(group)
        self.inquiry.created_by = self.agent
        self.inquiry.save(update_fields=['created_by'])
        self.assertTrue(_filtered_queryset('inquiries', self.agent, {}).filter(pk=self.inquiry.pk).exists())

    def test_plain_range_membership_does_not_expose_other_introductions(self):
        self.assertFalse(self.queryset(IntroductionViewSet, self.agent).filter(pk=self.intro.pk).exists())
        self.assertTrue(self.queryset(IntroductionViewSet, self.agent2).filter(pk=self.intro.pk).exists())
        self.assertTrue(self.queryset(IntroductionViewSet, self.manager).filter(pk=self.intro.pk).exists())

    def test_plain_range_membership_does_not_expose_other_viewings(self):
        self.assertFalse(self.queryset(ViewingViewSet, self.agent).filter(pk=self.viewing.pk).exists())
        self.assertTrue(self.queryset(ViewingViewSet, self.agent2).filter(pk=self.viewing.pk).exists())
        self.assertTrue(self.queryset(ViewingViewSet, self.manager).filter(pk=self.viewing.pk).exists())

    def test_manager_reschedule_flags_require_effective_permission(self):
        from apps.accounts.permissions import user_is_general_manager
        group = Group.objects.get(name='GENERAL_MANAGER')
        group.permissions.remove(*Permission.objects.filter(codename__in=['task.manage', 'followup.manage']))
        self.gm.groups.clear()
        self.gm.groups.add(group)
        self.assertTrue(user_is_general_manager(self.gm))
        serializer = TaskSerializer(context={'request': SimpleNamespace(user=self.gm)})
        self.assertFalse(serializer._reschedule_permissions[0])
        self.assertFalse(serializer._followup_reschedule_permissions[0])

    def test_manager_without_operation_permissions_cannot_read_stage_records(self):
        group = Group.objects.get(name='RANGE_MANAGER')
        group.permissions.remove(*Permission.objects.filter(codename__in=['introduction.view', 'viewing.view']))
        self.assertFalse(self.queryset(IntroductionViewSet, self.manager).exists())
        self.assertFalse(self.queryset(ViewingViewSet, self.manager).exists())

    def test_membership_revocation_removes_manager_stage_scope(self):
        from apps.accounts.models import ScopeMembership
        ScopeMembership.objects.filter(user=self.manager).delete()
        self.assertFalse(self.queryset(IntroductionViewSet, self.manager).filter(pk=self.intro.pk).exists())
        self.assertFalse(self.queryset(ViewingViewSet, self.manager).filter(pk=self.viewing.pk).exists())

    def test_granted_manager_reschedule_permissions_remain_true(self):
        Group.objects.get(name='GENERAL_MANAGER').permissions.add(
            *Permission.objects.filter(codename__in=['task.manage', 'followup.manage']))
        serializer = TaskSerializer(context={'request': SimpleNamespace(user=self.gm)})
        self.assertTrue(serializer._reschedule_permissions[0])
        self.assertTrue(serializer._followup_reschedule_permissions[0])
