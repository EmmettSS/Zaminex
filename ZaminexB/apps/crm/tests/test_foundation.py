from django.contrib.auth.models import Group, Permission
from django.contrib.contenttypes.models import ContentType
from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import StaffProfile, User
from apps.accounts.permissions import permission_codes_for_user
from apps.crm.models import CommandReceipt, Contact, ContactPhone
from apps.crm.phones import normalize_phone


class FoundationApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(username="foundation-admin", password="test-password", role="ADMIN")
        self.agent = User.objects.create_user(username="foundation-agent", password="test-password", role="AGENT")
        self.finance = User.objects.create_user(username="foundation-finance", password="test-password", role="FINANCE")
        self.client.force_authenticate(self.admin)

    def test_role_is_derived_from_groups_and_is_read_only(self):
        self.assertEqual(self.admin.role, "ADMIN")
        self.admin.groups.set([Group.objects.get(name="FINANCE")])
        self.assertEqual(self.admin.role, "FINANCE")
        with self.assertRaises(AttributeError):
            self.admin.role = "ADMIN"
        self.assertNotIn("role", {field.name for field in User._meta.fields})

    def test_me_has_groups_permissions_and_scopes(self):
        response = self.client.get("/crm/api/me/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("staff.manage", response.data["permissions"])
        self.assertTrue(response.data["capabilities"]["group.manage"])
        self.assertEqual(response.data["groups"][0]["name"], "GENERAL_MANAGER")
        self.assertEqual(response.data["scopes"], [])

    def test_staff_is_distinct_from_contacts_and_legacy_profile_is_preserved(self):
        payload = {"username": "foundation-staff", "password": "StrongPassword123", "full_name": "کارمند نمونه", "branch": "مرکز", "staff_code": "S-001"}
        response = self.client.post("/crm/api/staff/", payload, format="json", HTTP_IDEMPOTENCY_KEY="staff-once")
        self.assertEqual(response.status_code, 201, response.data)
        again = self.client.post("/crm/api/staff/", payload, format="json", HTTP_IDEMPOTENCY_KEY="staff-once")
        self.assertEqual(again.data["id"], response.data["id"])
        self.assertEqual(StaffProfile.objects.filter(staff_code="S-001").count(), 1)
        self.assertFalse(Contact.objects.filter(full_name="کارمند نمونه").exists())
        self.assertEqual(CommandReceipt.objects.filter(actor=self.admin, idempotency_key="staff-once").count(), 1)
        profile = StaffProfile.objects.get(pk=response.data["id"])
        self.assertEqual(profile.user.consultant_profile, profile)
        self.assertEqual(profile.user.role, "AGENT")

    def test_staff_version_conflict_is_409_and_does_not_change_record(self):
        profile = StaffProfile.objects.create(user=self.agent, full_name="مشاور نمونه", branch="مرکز")
        url = f"/crm/api/staff/{profile.pk}/"
        response = self.client.patch(url, {"version": 1, "full_name": "نام تازه"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["version"], 2)
        conflict = self.client.patch(url, {"version": 1, "full_name": "نام کهنه"}, format="json")
        self.assertEqual(conflict.status_code, 409, conflict.data)
        profile.refresh_from_db()
        self.assertEqual(profile.full_name, "نام تازه")

    def test_staff_and_group_endpoints_reject_agents_and_finance(self):
        for user in [self.agent, self.finance]:
            self.client.force_authenticate(user)
            for endpoint in ["staff", "groups", "permissions"]:
                response = self.client.get(f"/crm/api/{endpoint}/")
                self.assertEqual(response.status_code, 403, (endpoint, response.data))

    def test_group_permissions_apply_without_role_fallback(self):
        response = self.client.post("/crm/api/groups/", {"name": "CONTACT_CLERK", "permission_codes": ["contact.view"]}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        group = Group.objects.get(pk=response.data["id"])
        self.agent.groups.set([group])
        self.assertEqual(permission_codes_for_user(self.agent), {"contact.view"})
        self.assertEqual(self.agent.role, "")
        url = f"/crm/api/groups/{group.pk}/"
        update = self.client.patch(url, {"version": 1, "permission_codes": []}, format="json")
        self.assertEqual(update.status_code, 200, update.data)
        self.assertEqual(permission_codes_for_user(self.agent), set())
        stale = self.client.patch(url, {"version": 1, "name": "STALE"}, format="json")
        self.assertEqual(stale.status_code, 409)

    def test_contacts_reject_duplicate_normalized_numbers_without_partial_writes(self):
        payload = {"full_name": "شخص نمونه", "phones": [{"phone": "۰۹۱۲۳۴۵۶۷۸۹"}, {"phone": "+98 912 345 6789"}]}
        response = self.client.post("/crm/api/contacts/", payload, format="json")
        self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(Contact.objects.filter(full_name="شخص نمونه").exists())

    def test_contact_phones_allow_shared_numbers_but_are_unique_per_contact(self):
        one = Contact.objects.create(full_name="شخص اول")
        two = Contact.objects.create(full_name="شخص دوم")
        ContactPhone.objects.create(contact=one, phone="۰۹۱۲۳۴۵۶۷۸۹")
        ContactPhone.objects.create(contact=two, phone="0098 912 345 6789")
        self.assertEqual(normalize_phone("٠٩١٢٣٤٥٦٧٨٩"), "09123456789")
        self.assertEqual(ContactPhone.objects.filter(normalized_phone="09123456789").count(), 2)
        with self.assertRaises(IntegrityError), transaction.atomic():
            ContactPhone.objects.create(contact=one, phone="+98 912 345 6789")

    def test_pagination_search_and_boolean_filter(self):
        StaffProfile.objects.create(user=self.agent, full_name="مشاور روشن", branch="مرکز", is_active=False)
        response = self.client.get("/crm/api/staff/", {"search": "روشن", "active": "false", "page_size": 1, "ordering": "full_name"})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(len(response.data["results"]), 1)

    def test_membership_revocation_via_reverse_relation_is_immediate(self):
        group = Group.objects.get(name="GENERAL_MANAGER")
        self.assertEqual(self.admin.role, "ADMIN")
        group.user_set.remove(self.admin)
        self.assertEqual(self.admin.role, "")
        self.assertNotIn("staff.manage", permission_codes_for_user(self.admin))

    def test_phone_duplicate_hints_do_not_disclose_other_ranges(self):
        visible = Contact.objects.create(full_name="شخص قابل مشاهده", created_by=self.agent)
        hidden = Contact.objects.create(full_name="شخص خارج از حوزه", created_by=self.finance)
        ContactPhone.objects.create(contact=visible, phone="09123456789")
        ContactPhone.objects.create(contact=hidden, phone="+98 912 345 6789")
        self.client.force_authenticate(self.agent)
        response = self.client.get(f"/crm/api/contacts/{visible.pk}/")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["duplicate_phone_ids"], [])

    def test_staff_cannot_assign_groups_without_group_management(self):
        content_type = ContentType.objects.get_for_model(User)
        group = Group.objects.create(name="STAFF_ONLY")
        group.permissions.add(Permission.objects.get(content_type=content_type, codename="staff.manage"))
        self.agent.groups.set([group])
        profile = StaffProfile.objects.create(user=self.agent, full_name="کارمند", branch="مرکز")
        self.client.force_authenticate(self.agent)
        response = self.client.patch(f"/crm/api/staff/{profile.pk}/", {"version": 1, "groups": [Group.objects.get(name="GENERAL_MANAGER").pk]}, format="json")
        self.assertEqual(response.status_code, 403, response.data)
        self.assertEqual(self.agent.role, "")

    def test_contact_update_is_versioned_and_replays_safely(self):
        contact = Contact.objects.create(full_name="شخص نخست", created_by=self.admin)
        url = f"/crm/api/contacts/{contact.pk}/"
        payload = {"full_name": "شخص اصلاح‌شده", "version": 1, "phones": [{"phone": "09123456789", "is_primary": True}]}
        response = self.client.patch(url, payload, format="json", HTTP_IDEMPOTENCY_KEY="contact-update-once")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["version"], 2)
        replay = self.client.patch(url, payload, format="json", HTTP_IDEMPOTENCY_KEY="contact-update-once")
        self.assertEqual(replay.data, response.data)
        stale = self.client.patch(url, payload, format="json", HTTP_IDEMPOTENCY_KEY="contact-update-stale")
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(ContactPhone.objects.filter(contact=contact).count(), 1)
        contact.refresh_from_db()
        self.assertEqual(contact.version, 2)

    def test_contact_update_without_a_version_does_not_modify_nested_phones(self):
        contact = Contact.objects.create(full_name="شخص محفوظ", created_by=self.admin)
        phone = ContactPhone.objects.create(contact=contact, phone="09123456789")
        response = self.client.patch(f"/crm/api/contacts/{contact.pk}/", {"full_name": "تغییر بی‌نسخه", "phones": []}, format="json")
        self.assertEqual(response.status_code, 400)
        contact.refresh_from_db()
        self.assertEqual(contact.full_name, "شخص محفوظ")
        self.assertTrue(ContactPhone.objects.filter(pk=phone.pk).exists())

    def test_related_contacts_expose_owned_properties_within_scope(self):
        from apps.crm.models import PropertyParty
        from apps.properties.models import Property

        contact = Contact.objects.create(full_name="مالک مرتبط", created_by=self.admin)
        prop = Property.objects.create(title="ملک مرتبط", consultant=self.admin, area=80, address="نشانی", owner_first_name="مالک", owner_last_name="مرتبط")
        party = PropertyParty.objects.get(property=prop)
        response = self.client.get(f"/crm/api/contacts/{party.contact_id}/related/")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["properties"][0]["id"], prop.pk)
        self.assertEqual(response.data["properties"][0]["role"], "OWNER")
        self.client.force_authenticate(self.agent)
        hidden = self.client.get(f"/crm/api/contacts/{party.contact_id}/related/")
        self.assertEqual(hidden.status_code, 404)
        self.assertFalse(Contact.objects.filter(pk=contact.pk, property_links__isnull=False).count() > 1)


class DealTypeSchemaTests(TestCase):
    def test_all_six_schemas_have_labels_types_and_required_fields(self):
        from apps.basics.terms import BEHAVIOR_FIELDS, default_terms_schema, validate_terms_schema

        self.assertEqual(len(BEHAVIOR_FIELDS), 6)
        for behavior in BEHAVIOR_FIELDS:
            schema = default_terms_schema(behavior)
            self.assertEqual(validate_terms_schema(schema), schema)
            self.assertTrue(all(field["label"] and isinstance(field["required"], bool) for field in schema["fields"]))

    def test_published_versions_are_immutable(self):
        from django.core.exceptions import ValidationError
        from apps.basics.models import DealType, DealTypeVersion

        deal_type = DealType.objects.create(name="schema-sale", display_name="فروش", family="SALE")
        version = DealTypeVersion.objects.create(deal_type=deal_type, version_number=1, family="SALE", status="PUBLISHED")
        self.assertEqual(version.terms_schema["fields"][0]["key"], "sale_price")
        version.terms_schema = {"fields": []}
        with self.assertRaises(ValidationError):
            version.save()
        version.refresh_from_db()
        self.assertEqual(version.terms_schema["fields"][0]["key"], "sale_price")

    def test_integer_toman_and_required_fields_are_validated(self):
        from django.core.exceptions import ValidationError
        from apps.basics.terms import default_terms_schema, validate_terms

        schema = default_terms_schema("RENT")
        for invalid in [{}, {"deposit": "1.5", "monthly_rent": 10}, {"deposit": -1, "monthly_rent": 10}, {"deposit": "NaN", "monthly_rent": 10}]:
            with self.assertRaises(ValidationError):
                validate_terms(schema, invalid)
        self.assertEqual(validate_terms(schema, {"deposit": 0, "monthly_rent": "1000"})["deposit"], 0)


class DemoSeedTests(TestCase):
    def test_seed_is_idempotent_and_preserves_existing_passwords(self):
        from io import StringIO
        from django.core.management import call_command
        from apps.accounts.models import SalesRange
        from apps.crm import models
        from apps.listings.models import PropertyFile
        from apps.properties.models import Property
        from apps.notifications.models import Notification
        from apps.basics.models import DealTypeVersion

        output = StringIO()
        call_command("seed_crm_demo", password="DemoPasswordForTests329!", stdout=output)
        tracked = [User, StaffProfile, SalesRange, Contact, ContactPhone, models.PropertyParty, models.PropertyRegistrationRequest, Property, PropertyFile, models.Inquiry, models.Introduction, models.Viewing, models.Deal, models.Contract, models.Commission, models.Payment, models.PaymentAllocation, Notification, DealTypeVersion]
        counts = {model._meta.label: model.objects.count() for model in tracked}
        self.assertEqual(User.objects.filter(username__startswith="demo.").count(), 8)
        self.assertEqual(SalesRange.objects.count(), 3)
        self.assertEqual(Contact.objects.count(), 10)
        self.assertEqual(models.PropertyRegistrationRequest.objects.count(), 12)
        self.assertEqual(Property.objects.count(), 10)
        self.assertEqual(PropertyFile.objects.count(), 6)
        self.assertEqual(DealTypeVersion.objects.filter(status="PUBLISHED").count(), 6)
        password = User.objects.get(username="demo.general").password
        call_command("seed_crm_demo", password="DifferentPassword498!", stdout=output)
        self.assertEqual(counts, {model._meta.label: model.objects.count() for model in tracked})
        self.assertEqual(User.objects.get(username="demo.general").password, password)
        self.assertNotIn("DemoPasswordForTests", output.getvalue())


class GroupRevocationTests(TestCase):
    def test_empty_group_permissions_are_not_reseeded(self):
        from django.apps import apps
        from apps.accounts.signals import ensure_permission_catalog

        user = User.objects.create_user(username="revoked-agent", role="AGENT")
        group = Group.objects.get(name="AGENT")
        group.permissions.clear()
        ensure_permission_catalog(sender=apps.get_app_config("accounts"))
        self.assertEqual(permission_codes_for_user(user), set())

    def test_staff_role_input_cannot_bypass_group_permission(self):
        client = APIClient()
        admin = User.objects.create_user(username="staff-role-admin", role="ADMIN")
        client.force_authenticate(admin)
        response = client.post("/crm/api/staff/", {"username": "invalid-staff", "password": "StrongPassword482!", "full_name": "کارمند", "branch": "مرکز", "role": "RANGE_MANAGER"}, format="json")
        self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(User.objects.filter(username="invalid-staff").exists())


class IntegerTomanMigrationTests(TestCase):
    def test_fractional_legacy_amounts_stop_before_column_conversion(self):
        from decimal import Decimal
        from importlib import import_module
        from unittest.mock import MagicMock

        guard = import_module("apps.properties.migrations.0028_check_integer_toman_prices")
        apps = MagicMock()
        apps.get_model.return_value.objects.using.return_value.values_list.return_value.iterator.return_value = [(7, Decimal("1.50"))]
        with self.assertRaisesRegex(RuntimeError, "تعیین تکلیف"):
            guard.check_prices(apps, MagicMock())

    def test_integer_and_unknown_legacy_amounts_are_preserved(self):
        from decimal import Decimal
        from importlib import import_module
        from unittest.mock import MagicMock

        guard = import_module("apps.properties.migrations.0028_check_integer_toman_prices")
        apps = MagicMock()
        apps.get_model.return_value.objects.using.return_value.values_list.return_value.iterator.return_value = [(1, None), (2, Decimal("1200.00"))]
        guard.check_prices(apps, MagicMock())


class PropertyPartyShareTests(TestCase):
    def setUp(self):
        from apps.properties.models import Property

        self.user = User.objects.create_user(username="party-share-agent", role="AGENT")
        self.property = Property.objects.create(title="ملک سهم", consultant=self.user, property_type="APARTMENT", area=100, address="نشانی")
        self.contact = Contact.objects.create(full_name="مالک سهم")

    def test_database_rejects_negative_and_excessive_shares(self):
        from apps.crm.models import PropertyParty

        for share in (-1, 101):
            with self.subTest(share=share), self.assertRaises(IntegrityError), transaction.atomic():
                PropertyParty.objects.create(property=self.property, contact=self.contact, share_percent=share)

    def test_zero_full_and_unknown_shares_are_valid(self):
        from apps.crm.models import PropertyParty

        for share in (0, 100, None):
            contact = Contact.objects.create(full_name="ذی‌نفع")
            party = PropertyParty.objects.create(property=self.property, contact=contact, share_percent=share)
            party.refresh_from_db()
            self.assertEqual(party.share_percent, share)
