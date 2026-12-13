from apps.common.test_deal_schemas import schema_for_family, dynamic_version_fixture
from django.contrib.auth.models import Group
from django.db import IntegrityError, transaction
from django.test import TestCase, tag
from apps.common.testing import CRMAPIClient as APIClient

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

    def test_me_has_permissions_and_scopes(self):
        response = self.client.get("/crm/api/me/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("staff.manage", response.data["permissions"])
        self.assertTrue(response.data["capabilities"]["staff.manage"])
        self.assertEqual(response.data["groups"][0]["name"], "SYSTEM_MANAGER")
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

    def test_staff_endpoint_rejects_agents_and_finance(self):
        for user in [self.agent, self.finance]:
            self.client.force_authenticate(user)
            response = self.client.get("/crm/api/staff/")
            self.assertEqual(response.status_code, 403, response.data)

    def test_group_management_endpoints_are_gone(self):
        for endpoint in ["groups", "permissions"]:
            self.assertEqual(self.client.get(f"/crm/api/{endpoint}/").status_code, 404, endpoint)

    def test_contacts_reject_duplicate_normalized_numbers_without_partial_writes(self):
        payload = {"full_name": "شخص نمونه", "phones": [{"phone": "۰۹۱۲۳۴۵۶۷۸۹"}, {"phone": "+98 912 345 6789"}]}
        response = self.client.post("/crm/api/contacts/", payload, format="json")
        self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(Contact.objects.filter(full_name="شخص نمونه").exists())

    def test_contact_landlines_allow_sharing_but_are_unique_per_contact(self):
        from django.core.exceptions import ValidationError
        one = Contact.objects.create(full_name="شخص اول")
        two = Contact.objects.create(full_name="شخص دوم")
        ContactPhone.objects.create(contact=one, phone="۰۲۱۱۲۳۴۵۶۷۸")
        ContactPhone.objects.create(contact=two, phone="02112345678")
        self.assertEqual(normalize_phone("٠٢١١٢٣٤٥٦٧٨"), "02112345678")
        self.assertEqual(ContactPhone.objects.filter(normalized_phone="02112345678").count(), 2)
        with self.assertRaises(ValidationError), transaction.atomic():
            ContactPhone.objects.create(contact=one, phone="02112345678")

    def test_duplicate_mobile_rejection_rolls_back_new_contact(self):
        one = Contact.objects.create(full_name="صاحب موبایل", created_by=self.admin)
        ContactPhone.objects.create(contact=one, phone="۰۹۱۲۳۴۵۶۷۸۹")
        before = Contact.objects.count()
        response = self.client.post("/crm/api/contacts/", {"full_name": "تکراری آزمایشی",
            "phones": [{"phone": "+98 912 345 6789"}]}, format="json")
        self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(Contact.objects.count(), before)
        self.assertEqual(ContactPhone.objects.filter(normalized_phone="09123456789").count(), 1)

    def test_pagination_search_and_boolean_filter(self):
        StaffProfile.objects.create(user=self.agent, full_name="مشاور روشن", branch="مرکز", is_active=False)
        response = self.client.get("/crm/api/staff/", {"search": "روشن", "active": "false", "page_size": 1, "ordering": "full_name"})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(len(response.data["results"]), 1)

    def test_membership_revocation_via_reverse_relation_is_immediate(self):
        group = Group.objects.get(name="SYSTEM_MANAGER")
        self.assertEqual(self.admin.role, "ADMIN")
        group.user_set.remove(self.admin)
        self.assertEqual(self.admin.role, "")
        self.assertNotIn("staff.manage", permission_codes_for_user(self.admin))

    def test_phone_duplicate_hints_do_not_disclose_other_ranges(self):
        visible = Contact.objects.create(full_name="شخص قابل مشاهده", created_by=self.agent)
        hidden = Contact.objects.create(full_name="شخص خارج از حوزه", created_by=self.finance)
        ContactPhone.objects.create(contact=visible, phone="02112345678")
        ContactPhone.objects.create(contact=hidden, phone="02112345678")
        self.client.force_authenticate(self.agent)
        response = self.client.get(f"/crm/api/contacts/{visible.pk}/")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["duplicate_phone_ids"], [])

    def test_staff_update_ignores_group_assignment(self):
        profile = StaffProfile.objects.create(user=self.agent, full_name="کارمند", branch="مرکز")
        before = set(self.agent.groups.values_list("name", flat=True))
        response = self.client.patch(f"/crm/api/staff/{profile.pk}/", {"version": 1, "groups": [Group.objects.get(name="SYSTEM_MANAGER").pk]}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(set(self.agent.groups.values_list("name", flat=True)), before)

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
        self.assertEqual(hidden.status_code, 200)
        self.assertFalse(hidden.data["properties"][0]["can_view_detail"])
        self.assertNotIn("title", hidden.data["properties"][0])
        self.assertFalse(Contact.objects.filter(pk=contact.pk, property_links__isnull=False).count() > 1)


class DealTypeSchemaTests(TestCase):
    def test_all_four_supported_fixtures_have_labels_types_and_required_fields(self):
        from apps.basics.terms import validate_terms_schema

        for behavior in ("SALE", "RENT", "PRE_SALE", "PARTNERSHIP"):
            schema = schema_for_family(behavior)
            self.assertEqual(validate_terms_schema(schema), schema)
            self.assertTrue(all(field["label"] and isinstance(field["required"], bool) for field in schema["fields"]))

    def test_unused_versions_are_editable_and_used_snapshots_are_immutable(self):
        from django.core.exceptions import ValidationError
        from apps.basics.models import DealType, DealTypeVersion

        deal_type = DealType.objects.create(name="schema-sale", display_name="فروش")
        version = dynamic_version_fixture(deal_type, "SALE")
        version.rules = {"note": "ویرایش نسخه استفاده‌نشده"}
        version.terms_schema["fields"][0]["label"] = "مبلغ آزمایشی سفارشی"
        version.save()
        version.refresh_from_db()
        self.assertEqual(version.rules["note"], "ویرایش نسخه استفاده‌نشده")
        from apps.properties.models import Property
        from apps.listings.models import PropertyFile
        owner = User.objects.create_user(username="schema-snapshot-owner", role="ADMIN")
        from apps.accounts.models import SalesRange
        from apps.basics.models import Province, City, District, MarketingChannel
        from apps.crm.models import RangeRoute
        province = Province.objects.create(name='استان آزمایشی نسخه')
        city = City.objects.create(name='شهر آزمایشی نسخه', province=province)
        district = District.objects.create(name='محله آزمایشی نسخه', city=city)
        scope = SalesRange.objects.create(name='رنج آزمایشی نسخه')
        scope.members.add(owner); scope.deal_types.add(deal_type); scope.districts.add(district)
        MarketingChannel.objects.get_or_create(kind='publish', code='WEBSITE', defaults={'label':'وب‌سایت آزمایشی'})
        prop = Property.objects.create(title="آزمایشی قفل نسخه", consultant=owner, area=80, address="آزمایشی", district=district, review_status='APPROVED')
        listing = PropertyFile.objects.create(property=prop, title="آزمایشی", created_by=owner,
            assigned_to=owner, publish_channel='WEBSITE', deal_type=deal_type, deal_type_version=version,
            terms={"sale_price": 1000}, sale_price=1000, status='DRAFT')
        RangeRoute.objects.create(listing=listing, deal_type=deal_type, district=district,
            sales_range=scope, assigned_to=owner, state='ASSIGNED')
        listing.status='ACTIVE'; listing.save()
        version.refresh_from_db()
        from apps.basics.version_usage import usage_for_version
        self.assertTrue(usage_for_version(version)["has_been_used"])
        snapshot = version.terms_schema.copy()
        version.rules = {"note": "بازنویسی غیرمجاز"}
        with self.assertRaises(ValidationError):
            version.save()
        version.refresh_from_db()
        self.assertEqual(version.rules["note"], "ویرایش نسخه استفاده‌نشده")
        self.assertEqual(version.terms_schema, snapshot)
        version.terms_schema = {"fields": []}
        with self.assertRaises(ValidationError):
            version.save()
        version.refresh_from_db()
        self.assertEqual(version.terms_schema, snapshot)
        self.assertEqual(listing.terms, {"sale_price": 1000})
        # Persist the sticky cache on a permitted metadata-only save, even with update_fields.
        version.save(update_fields=["updated_at"])
        version.refresh_from_db()
        self.assertTrue(version.has_been_used)
        version.has_been_used = False
        version.save(update_fields=["has_been_used"])
        version.refresh_from_db()
        self.assertTrue(version.has_been_used)

    def test_integer_toman_and_required_fields_are_validated(self):
        from django.core.exceptions import ValidationError
        from apps.basics.terms import validate_terms

        schema = schema_for_family("RENT")
        schema["financial_mapping"] = {"deposit": "deposit", "monthly_rent": "monthly_rent"}
        for invalid in [{}, {"deposit": "1.5", "monthly_rent": 10}, {"deposit": -1, "monthly_rent": 10}, {"deposit": "NaN", "monthly_rent": 10}]:
            with self.assertRaises(ValidationError):
                validate_terms(schema, invalid)
        self.assertEqual(validate_terms(schema, {"deposit": 0, "monthly_rent": "1000"})["deposit"], 0)

    def test_deal_type_list_exposes_only_the_latest_published_version(self):
        from apps.basics.models import DealType, DealTypeVersion

        client = APIClient()
        client.force_authenticate(User.objects.create_user(username="dealtype-reader", password="test-password", role="AGENT"))

        released_twice = DealType.objects.create(name="ops-sale", display_name="فروش", sort_order=1)
        dynamic_version_fixture(released_twice, "SALE")
        latest = dynamic_version_fixture(released_twice, "SALE")
        # A newer draft must never be offered to the registration wizard.
        DealTypeVersion.objects.create(deal_type=released_twice, version_number=3, behavior_revision=latest.behavior_revision, status="DRAFT", terms_schema=schema_for_family("SALE"))

        unreleased = DealType.objects.create(name="ops-rent", display_name="رهن و اجاره", sort_order=2)
        DealTypeVersion.objects.create(deal_type=unreleased, version_number=1, behavior_snapshot=latest.behavior_snapshot, status="DRAFT", terms_schema=schema_for_family("SALE"))

        response = client.get("/crm/api/deal-types/")
        self.assertEqual(response.status_code, 200, response.data)
        rows = {row["name"]: row for row in response.data["results"]}
        self.assertIn("ops-sale", rows)
        self.assertIn("ops-rent", rows)

        published = rows["ops-sale"]["published_version"]
        self.assertIsNotNone(published)
        self.assertEqual(published["id"], latest.id)
        self.assertEqual(published["version_number"], 2)
        self.assertEqual(published["status"], "PUBLISHED")
        self.assertTrue(published["terms_schema"]["fields"])

        self.assertIsNone(rows["ops-rent"]["published_version"])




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


@tag("legacy_data")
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
