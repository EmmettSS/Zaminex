"""A visible inquiry does not grant visibility to every independent saved need."""
from types import SimpleNamespace
from django.test import TestCase
from apps.crm.models import InquiryPreference
from apps.crm.serializers import InquirySerializer
from . import test_inquiry_responsibilities as fixtures


class NeedVisibilityTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        fixtures.InquiryResponsibilityTests.setUpTestData.__func__(cls)

    make_inquiry = fixtures.InquiryResponsibilityTests.make_inquiry
    assign = fixtures.InquiryResponsibilityTests.assign

    def two_needs(self):
        inquiry, first = self.make_inquiry([self.districts[0]])
        second = InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.buy)
        second.districts.set([self.districts[0]])
        from apps.crm.services import range_routing
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        self.assign(inquiry.range_routes.get(preference=first), self.agent)
        self.assign(inquiry.range_routes.get(preference=second), self.other)
        return inquiry, first, second

    def needs(self, inquiry, user):
        # Exercise the actual nested field without unrelated workflow queries.
        serializer = InquirySerializer(context={'request': SimpleNamespace(user=user)})
        field = serializer.fields['preferences']
        return {row['id'] for row in field.to_representation(field.get_attribute(inquiry))}

    def test_assigned_expert_only_receives_the_assigned_need(self):
        inquiry, first, second = self.two_needs()
        self.assertEqual(self.needs(inquiry, self.agent), {first.pk})
        self.assertEqual(self.needs(inquiry, self.other), {second.pk})

    def test_reassignment_revokes_old_expert_need_without_disclosing_sibling(self):
        inquiry, first, second = self.two_needs()
        self.assign(inquiry.range_routes.get(preference=first), self.other)
        self.assertEqual(self.needs(inquiry, self.agent), set())
        self.assertEqual(self.needs(inquiry, self.other), {first.pk, second.pk})

    def test_managers_only_receive_needs_in_their_managed_ranges(self):
        inquiry, first, second = self.two_needs()
        second.districts.set([self.districts[50]])
        from apps.crm.services import range_routing
        range_routing.sync_inquiry_routes(inquiry.pk, actor=self.actor)
        self.r2.managers.remove(self.manager)
        self.assertEqual(self.needs(inquiry, self.manager), {first.pk})

    def test_effective_general_manager_keeps_full_needs(self):
        inquiry, first, second = self.two_needs()
        self.assertEqual(self.needs(inquiry, self.actor), {first.pk, second.pk})

    def test_read_permission_revocation_hides_all_needs(self):
        inquiry, _, _ = self.two_needs()
        from django.contrib.auth.models import Group, Permission
        from apps.accounts.models import User
        Group.objects.get(name='AGENT').permissions.remove(Permission.objects.get(codename='inquiry.view'))
        self.assertEqual(self.needs(inquiry, User.objects.get(pk=self.agent.pk)), set())

    def test_saving_visible_need_preserves_omitted_hidden_sibling(self):
        inquiry, first, second = self.two_needs()
        from apps.common.test_deal_schemas import dynamic_version_fixture
        from apps.crm.services.inquiry_workflow import save_inquiry_needs
        version = dynamic_version_fixture(self.buy, 'SALE')
        for pref in (first, second):
            pref.deal_type_version = version
            pref.max_amount = 2000000
            pref.save()
        before = (second.pk, second.max_amount, second.deal_type_version_id)
        inquiry.refresh_from_db()
        save_inquiry_needs(inquiry.pk, self.agent, {'version': inquiry.version, 'preferences': [
            {'id': first.pk, 'deal_type': self.buy.pk, 'districts': [self.districts[0].pk], 'max_amount': 3000000},
        ]})
        first.refresh_from_db(); second.refresh_from_db()
        self.assertEqual(first.max_amount, 3000000)
        self.assertEqual((second.pk, second.max_amount, second.deal_type_version_id), before)

    def test_pending_creator_keeps_draft_needs_but_not_after_acceptance(self):
        inquiry, first = self.make_inquiry([self.districts[0]])
        inquiry.created_by = self.agent
        inquiry.lead_status = 'PENDING'
        inquiry.save(update_fields=['created_by', 'lead_status'])
        self.assertEqual(self.needs(inquiry, self.agent), {first.pk})
        inquiry.lead_status = 'ACCEPTED'
        inquiry.save(update_fields=['lead_status'])
        self.assertEqual(self.needs(inquiry, self.agent), set())

    def test_company_role_without_read_permission_does_not_receive_needs(self):
        inquiry, _, _ = self.two_needs()
        from django.contrib.auth.models import Group
        from apps.accounts.models import User
        user = User.objects.create_user(username='need-visibility-company-test', role='GENERAL_MANAGER')
        Group.objects.get(name='GENERAL_MANAGER').permissions.clear()
        self.assertEqual(self.needs(inquiry, user), set())

    def test_sibling_unassigned_route_does_not_override_own_matching_stage(self):
        inquiry, first, second = self.two_needs()
        from django.utils import timezone
        inquiry.needs_confirmed_at = timezone.now()
        inquiry.save(update_fields=['needs_confirmed_at'])
        route = inquiry.range_routes.get(preference=second)
        route.assigned_to = None
        route.state = 'AWAITING_AGENT'
        route.save(update_fields=['assigned_to', 'state'])
        self.assertEqual(InquirySerializer(context={'request': SimpleNamespace(user=self.agent)}).get_stage(inquiry), 'matching')
        self.assertEqual(InquirySerializer(context={'request': SimpleNamespace(user=self.manager)}).get_stage(inquiry), 'routing')

    def test_stage_responsible_only_names_experts_for_visible_needs(self):
        self.agent.first_name = 'کارشناس اول آزمایشی'
        self.agent.save(update_fields=['first_name'])
        self.other.first_name = 'کارشناس دوم آزمایشی'
        self.other.save(update_fields=['first_name'])
        inquiry, first, second = self.two_needs()
        from apps.crm.staff_names import staff_display_name
        self.assertEqual(InquirySerializer(context={'request': SimpleNamespace(user=self.agent)}).get_stage_responsible(inquiry), staff_display_name(self.agent))

    def test_prefetched_needs_cannot_be_reused_under_another_account(self):
        from apps.crm.views import InquiryViewSet
        inquiry, first, second = self.two_needs()
        view = InquiryViewSet()
        view.request = SimpleNamespace(user=self.actor, method='GET', query_params={})
        view.action='list';view.kwargs={}
        prefetched = view.get_queryset().get(pk=inquiry.pk)
        self.assertEqual(self.needs(prefetched, self.agent), {first.pk})
