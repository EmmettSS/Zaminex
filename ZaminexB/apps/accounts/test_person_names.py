from django.test import SimpleTestCase
from django.utils import timezone
from types import SimpleNamespace
from apps.accounts.models import User, ConsultantProfile


class PersonNamesTests(SimpleTestCase):
    def person(self, named=True):
        user = User(pk=23, username='staff4', first_name='نام حساب')
        user._state.fields_cache['consultant_profile'] = ConsultantProfile(user=user, full_name='کیمیا یزدانی') if named else None
        return user

    def test_shared_serializers_use_profile_name(self):
        from apps.tasks.serializers import UserMiniSerializer as TaskUser
        from apps.listings.serializers import UserMiniSerializer as ListingUser
        for serializer in (TaskUser, ListingUser):
            with self.subTest(serializer=serializer):
                self.assertEqual(serializer().get_name(self.person()), 'کیمیا یزدانی')

    def test_notification_actor_uses_profile(self):
        from apps.notifications.services import actor_display_name
        self.assertEqual(actor_display_name(self.person()), 'کیمیا یزدانی')

    def test_next_step_owner_uses_profile(self):
        from apps.crm.services.next_steps import describe_deal
        deal = SimpleNamespace(pk=1, assigned_to=self.person(), stage='NEGOTIATION', inquiry=SimpleNamespace(status='ACTIVE'), closed_at=None)
        result = describe_deal(deal, can_manage=False, result_only=False, contract=None, can_contract=False, contract_known=False, now=timezone.now())
        self.assertEqual(result['owner'], 'کیمیا یزدانی')

    def test_no_name_does_not_reveal_login(self):
        from apps.notifications.services import actor_display_name
        user = self.person(False)
        user.first_name = ''
        self.assertEqual(actor_display_name(user), 'نام و نام خانوادگی ثبت نشده')

    def test_followup_ignores_stale_username_snapshot(self):
        from apps.followups.serializers import FollowUpListSerializer
        obj = SimpleNamespace(consultant=self.person(), consultant_name='staff4')
        self.assertEqual(FollowUpListSerializer().fields['consultant'].to_representation(
            FollowUpListSerializer().fields['consultant'].get_attribute(obj)), 'کیمیا یزدانی')

    def test_profile_history_resolves_actor_instead_of_old_login_snapshot(self):
        from unittest.mock import patch
        from apps.accounts.profile_history import own_history
        person = self.person()
        profile = SimpleNamespace(user_id=person.pk, pk=9)
        log = SimpleNamespace(pk=1, user=person, created_at=timezone.now(), metadata={'actor_name':'staff4', 'changes':[]})
        with patch('apps.accounts.profile_history.ActivityLog.objects') as objects:
            objects.filter.return_value.select_related.return_value = [log]
            self.assertEqual(own_history(profile, SimpleNamespace(user=person))[0]['actor'], 'کیمیا یزدانی')

    def test_empty_profile_uses_account_name_and_missing_user_stays_null(self):
        from apps.accounts.names import staff_display_name
        self.assertEqual(staff_display_name(self.person(False)), 'نام حساب')
        self.assertIsNone(staff_display_name(None))

    def test_legacy_profile_containing_login_is_not_a_person_name(self):
        from apps.accounts.names import staff_display_name
        user = self.person()
        user.consultant_profile.full_name = 'staff4'
        self.assertEqual(staff_display_name(user), 'نام حساب')
        user.first_name = ''
        self.assertEqual(staff_display_name(user), 'نام و نام خانوادگی ثبت نشده')

    def test_implicit_user_labels_are_names_but_login_identifier_is_unchanged(self):
        user = self.person()
        self.assertEqual(str(user), 'کیمیا یزدانی')
        self.assertEqual(user.get_username(), 'staff4')
