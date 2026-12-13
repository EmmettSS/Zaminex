from apps.common.test_deal_schemas import schema_for_family, historical_registry, dynamic_version_fixture
from zoneinfo import ZoneInfo
from datetime import timedelta

from django.contrib.auth.models import Group
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import ManagementScope, ScopeMembership, User
from apps.basics.models import City, DealType, DealTypeVersion, District, Province
from apps.crm import models
from apps.followups.models import FollowUp
from apps.listings.models import PropertyFile
from apps.properties.models import Property
from apps.tasks.models import Task


def meeting_payload(days=2):
    start = timezone.now() + timedelta(days=days)
    return {'meeting_at': start.isoformat(), 'meeting_ends_at': (start + timedelta(hours=1)).isoformat()}


class InquiryFlowBase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.gm = User.objects.create_user(username="gm-flow", password="x", role="ADMIN")
        self.manager = User.objects.create_user(username="rm-flow", password="x", role="RANGE_MANAGER")
        self.agent = User.objects.create_user(username="ag-flow", password="x", role="AGENT")
        self.agent2 = User.objects.create_user(username="ag2-flow", password="x", role="AGENT")
        self.finance = User.objects.create_user(username="fin-flow", password="x", role="FINANCE")
        for name in ["GENERAL_MANAGER", "RANGE_MANAGER", "AGENT", "FINANCE"]:
            Group.objects.get_or_create(name=name)
        self.gm.groups.add(Group.objects.get(name="GENERAL_MANAGER"))
        self.manager.groups.add(Group.objects.get(name="RANGE_MANAGER"))
        self.agent.groups.add(Group.objects.get(name="AGENT"))
        self.agent2.groups.add(Group.objects.get(name="AGENT"))
        self.finance.groups.add(Group.objects.get(name="FINANCE"))
        now = timezone.now()
        self.scope = ManagementScope.objects.create(name="رنج آزمون")
        ScopeMembership.objects.create(scope=self.scope, user=self.manager, membership_role="MANAGER", started_at=now)
        ScopeMembership.objects.create(scope=self.scope, user=self.agent, membership_role="MEMBER", started_at=now)
        ScopeMembership.objects.create(scope=self.scope, user=self.agent2, membership_role="MEMBER", started_at=now)
        province = Province.objects.create(name="province-flow", display_name="تهران")
        city = City.objects.create(name="city-flow", display_name="تهران", province=province)
        self.district = District.objects.create(name="district-flow", display_name="ونک", city=city)
        self.owner = models.Contact.objects.create(full_name="مالک آزمون", created_by=self.agent)
        models.ContactPhone.objects.create(contact=self.owner, phone="09121111111", normalized_phone="09121111111", is_primary=True)
        self.buyer = models.Contact.objects.create(full_name="متقاضی آزمون", created_by=self.agent2)
        models.ContactPhone.objects.create(contact=self.buyer, phone="09122222222", normalized_phone="09122222222", is_primary=True)
        self.deal_type, _ = DealType.objects.get_or_create(name="sale-flow", defaults={"display_name": "فروش"})
        self.sale_version = dynamic_version_fixture(self.deal_type, "SALE")
        # The contract fields are authored explicitly; dynamic types have no
        # family-derived delivery/transaction form.
        self.sale_version.rules = {'contract_layout': self.contract_layout_fixture()}
        self.sale_version.save(update_fields=['rules'])
        self.rent_type, _ = DealType.objects.get_or_create(name="rent-flow", defaults={"display_name": "رهن و اجاره"})
        self.rent_version = dynamic_version_fixture(self.rent_type, "RENT")
        self.property = Property.objects.create(
            title="آپارتمان آزمون",
            internal_code="P-FLOW-1",
            consultant=self.agent2,
            property_type=Property.PropertyType.APARTMENT,
            area=120,
            rooms=3,
            address="تهران، ونک",
            district=self.district,
            review_status=Property.ReviewStatus.APPROVED,
            status=Property.Status.AVAILABLE,
        )
        models.PropertyParty.objects.create(property=self.property, contact=self.owner, role=models.PropertyParty.Role.OWNER, is_primary=True)
        self.listing = PropertyFile.objects.create(
            property=self.property,
            deal_type=self.deal_type,
            deal_type_version=self.sale_version,
            title="فروش آپارتمان آزمون",
            publish_channel=PropertyFile.PublishChannel.WEBSITE,
            created_by=self.agent2,
            assigned_to=self.agent2,
            status=PropertyFile.Status.DRAFT,
            sale_price=1000000,
            terms={"sale_price": 1000000},
        )

        self.scope.deal_types.add(self.deal_type, self.rent_type)
        self.scope.districts.add(self.district)
        if getattr(self, "fixture_listing_status", PropertyFile.Status.ACTIVE) == PropertyFile.Status.ACTIVE:
            self.activate_supply_fixture(self.listing)

    def activate_supply_fixture(self, listing):
        from apps.crm.services import range_routing
        range_routing.sync_listing_routes(listing.pk, self.gm)
        route = listing.range_routes.get()
        range_routing.decide_route(route.pk, self.gm, version=route.version, assigned_to_id=self.agent2.pk)
        listing.refresh_from_db()
        listing.status = PropertyFile.Status.ACTIVE
        listing.save(update_fields=['status'])

    def route_inquiry(self, inquiry, user=None):
        from apps.crm.services import range_routing
        preference = inquiry.preferences.first()
        if preference is None:
            preference = models.InquiryPreference.objects.create(
                inquiry=inquiry, deal_type=self.deal_type, deal_type_version=self.sale_version)
        preference.districts.add(self.district)
        range_routing.sync_inquiry_routes(inquiry.pk, self.gm)
        route = inquiry.range_routes.get(preference=preference, district=self.district)
        range_routing.decide_route(route.pk, self.gm, version=route.version,
            responsibility_version=route.responsibility.version, assigned_to_id=(user or self.agent2).pk)
        inquiry.refresh_from_db()
        route.refresh_from_db()
        return route

    @staticmethod
    def contract_layout_fixture():
        return {'financial_title': 'شرایط مالی', 'sections': [{
            'key': 'delivery', 'title': 'تحویل آزمایشی', 'template': '',
            'fields': [
                {'key': key, 'label': label, 'type': kind}
                for key, label, kind in [
                    ('handover_date', 'تاریخ تحویل', 'date'),
                    ('transfer_date', 'تاریخ انتقال', 'date'),
                    ('notary_time', 'ساعت دفترخانه', 'text'),
                    ('notary_number', 'شماره دفترخانه', 'text'),
                    ('notary_address', 'نشانی دفترخانه', 'text'),
                    ('handover_conditions', 'شرایط تحویل', 'textarea'),
                ]],
        }]}

    def enable_automatic_commission_fixture(self):
        policy = models.CommissionPolicyVersion.objects.create(
            name='سیاست فروش آزمایشی', deal_type=self.deal_type, version_number=1,
            calculation_method='PERCENT', parameters={'percent': '2'}, status='PUBLISHED')
        version = dynamic_version_fixture(self.deal_type, 'SALE', policy_overrides={
            'financial_mapping': {'sale_price': 'sale_price', 'commission_base': 'sale_price'},
            'commission': {'enabled': True, 'policy_version': policy.pk,
                           'debtors': [{'role': 'BUYER', 'percent': 100, 'split': 'equal'}]},
        })
        version.rules = {'contract_layout': self.contract_layout_fixture()}
        version.save(update_fields=['rules'])
        self.listing.delete()
        self.sale_version = version
        self.listing = PropertyFile.objects.create(
            property=self.property, deal_type=self.deal_type, deal_type_version=version,
            title='عرضه آزمایشی کمیسیون', created_by=self.agent2, assigned_to=self.agent2,
            status=PropertyFile.Status.DRAFT, publish_channel=PropertyFile.PublishChannel.WEBSITE,
            sale_price=1000000, terms={'sale_price': 1000000})
        self.activate_supply_fixture(self.listing)
        return policy

    def auth(self, user):
        from apps.accounts.models import CRMEntrySettings
        gate = self.client.get("/" + CRMEntrySettings.get_solo().path + "/")
        self.assertEqual(gate.status_code, 302)
        self.assertEqual(gate["Location"], "/accounts/login/")
        self.client.force_authenticate(user=user)

    def create_accepted_inquiry(self):
        self.auth(self.agent2)
        res = self.client.post("/crm/api/inquiries/", {"contact": self.buyer.pk, "description": "خریدار آزمون"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        inquiry = models.Inquiry.objects.get(pk=res.data["id"])
        self.auth(self.manager)
        self.assertEqual(self.client.post(f"/crm/api/inquiries/{inquiry.pk}/accept_lead/", {"assigned_to":self.agent2.pk,"due_at":(timezone.now()+timedelta(days=3)).isoformat()}, format="json").status_code, 200)
        self.assertEqual(self.client.post(f"/crm/api/inquiries/{inquiry.pk}/assign/", {"assigned_to": self.agent2.pk, "due_at": (timezone.now() + timedelta(days=3)).isoformat()}, format="json").status_code, 200)
        self.auth(self.agent2)
        self.assertEqual(self.client.post(f"/crm/api/inquiries/{inquiry.pk}/accept_assignment/", {}, format="json").status_code, 200)
        inquiry.refresh_from_db()
        return inquiry

    def save_needs(self, inquiry, **extra):
        payload = {
            "preferences": [
                {
                    "deal_type": self.deal_type.pk,
                    "max_amount": "1500000",
                    "max_deposit": "800000",
                    "districts": [self.district.pk],
                    "min_area": 80,
                    "min_rooms": 2,
                    "required_conditions": [{"label": "طبقه", "field": "area", "operator": "GTE", "value": 50}],
                }
            ],
            "version": inquiry.version,
        }
        payload.update(extra)
        self.auth(self.agent2)
        res = self.client.post(f"/crm/api/inquiries/{inquiry.pk}/save_needs/", payload, format="json")
        inquiry.refresh_from_db()
        return res

    def introduced(self, inquiry, *, interested=True):
        self.auth(self.agent2)
        res = self.client.post(f"/crm/api/inquiries/{inquiry.pk}/introduce/", {"listing_id": self.listing.pk}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        intro = models.Introduction.objects.get(pk=res.data["id"])
        if interested:
            feedback = self.client.post(f"/crm/api/introductions/{intro.pk}/feedback/", {"customer_interest": "INTERESTED", "version": intro.version}, format="json")
            self.assertEqual(feedback.status_code, 200, feedback.content)
            intro.refresh_from_db()
        return intro

    def completed_viewing(self, intro):
        self.auth(self.agent2)
        res = self.client.post("/crm/api/viewings/", {"introduction": intro.pk, "scheduled_at": (timezone.now() + timedelta(days=1)).isoformat()}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        viewing = models.Viewing.objects.get(pk=res.data["id"])
        res = self.client.post(f"/crm/api/viewings/{viewing.pk}/complete/", {"result": "INTERESTED", "notes": "پسندید"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        viewing.refresh_from_db()
        return viewing

    def agreed_deal(self, inquiry, intro, viewing):
        self.auth(self.agent2)
        res = self.client.post("/crm/api/deals/", {"viewing": viewing.pk, **meeting_payload(2)}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        deal = models.Deal.objects.get(pk=res.data["id"])
        res = self.client.post(f"/crm/api/deals/{deal.pk}/succeed/", {"result_notes": "توافق"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        deal.refresh_from_db()
        return deal

    def contract_with_terms(self, deal):
        self.auth(self.gm)
        res = self.client.post("/crm/api/contracts/", {"deal": deal.pk}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        contract = models.Contract.objects.get(pk=res.data["id"])
        res = self.client.post(f"/crm/api/contracts/{contract.pk}/save_terms/", {"terms": {"sale_price": 900000}, "version": contract.version}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        contract.refresh_from_db()
        from .ownership_test_support import prepare_test_sale_transfer
        return prepare_test_sale_transfer(contract,self.gm)


class InquiryNeedsAndMatchingTests(InquiryFlowBase):
    def test_stage_and_version_conflict(self):
        inquiry = self.create_accepted_inquiry()
        stale = self.save_needs(inquiry, version=inquiry.version + 5)
        self.assertEqual(stale.status_code, 409, stale.content)
        self.assertEqual(stale.data["detail"], "پرونده توسط کاربر دیگری تغییر کرده است؛ اطلاعات را تازه کنید")
        ok = self.save_needs(inquiry)
        self.assertEqual(ok.status_code, 200, ok.content)
        self.assertEqual(ok.data["stage"], "matching")
        self.assertEqual(ok.data["stage_label"], "فایل‌های پیشنهادی")
        self.assertIsNotNone(ok.data["needs_confirmed_at"])
        self.assertEqual(len(ok.data["preferences"]), 1)
        self.assertEqual(ok.data["preferences"][0]["criteria"]["min_rooms"], 2)

    def test_matching_is_read_only_and_explains_reasons(self):
        inquiry = self.create_accepted_inquiry()
        self.assertEqual(self.save_needs(inquiry).status_code, 200)
        before = (
            models.Introduction.objects.count(),
            models.Deal.objects.count(),
            Task.objects.count(),
        )
        self.auth(self.agent2)
        res = self.client.get(f"/crm/api/inquiries/{inquiry.pk}/matches/")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertTrue(res.data)
        top = res.data[0]
        self.assertTrue(top["matched"], top)
        self.assertEqual(top["match_percent"], 100)
        self.assertTrue(any(reason["label"] == "منطقه" and reason["passed"] for reason in top["reasons"]))
        after = (
            models.Introduction.objects.count(),
            models.Deal.objects.count(),
            Task.objects.count(),
        )
        self.assertEqual(before, after)

    def test_matching_reports_budget_blocker(self):
        inquiry = self.create_accepted_inquiry()
        self.assertEqual(self.save_needs(inquiry, preferences=[{"deal_type": self.deal_type.pk, "max_amount": "500000"}]).status_code, 200)
        self.auth(self.agent2)
        res = self.client.get(f"/crm/api/inquiries/{inquiry.pk}/matches/")
        self.assertEqual(res.status_code, 200, res.content)
        top = res.data[0]
        self.assertFalse(top["matched"])
        self.assertLess(top["match_percent"], 100)
        self.assertIn("مبلغ یا ودیعه خارج از بودجه است", top["blockers"])

    def test_creator_cannot_change_submitted_needs_while_waiting_for_manager(self):
        self.auth(self.agent2)
        res = self.client.post("/crm/api/inquiries/", {"contact": self.buyer.pk}, format="json")
        inquiry = models.Inquiry.objects.get(pk=res.data["id"])
        res = self.client.post(f"/crm/api/inquiries/{inquiry.pk}/save_needs/", {"preferences": [{"deal_type": self.deal_type.pk}]}, format="json")
        self.assertEqual(res.status_code, 403, res.content)
        detail = self.client.get(f"/crm/api/inquiries/{inquiry.pk}/")
        self.assertEqual(detail.data["stage"], "reception")
        self.assertFalse(detail.data["can_edit_needs"])
        self.auth(self.agent)
        other = self.client.post(f"/crm/api/inquiries/{inquiry.pk}/save_needs/", {"preferences": [{"deal_type": self.deal_type.pk}]}, format="json")
        self.assertIn(other.status_code, (403, 404))


class IntroductionAndViewingTests(InquiryFlowBase):
    def test_introduction_is_idempotent_and_keeps_snapshot(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        self.assertEqual(intro.introduced_terms_snapshot["sale_price"], "1000000")
        self.auth(self.agent2)
        again = self.client.post(f"/crm/api/inquiries/{inquiry.pk}/introduce/", {"listing_id": self.listing.pk}, format="json")
        self.assertEqual(again.status_code, 200, again.content)
        self.assertEqual(again.data["id"], intro.pk)
        self.assertEqual(models.Introduction.objects.filter(inquiry=inquiry).count(), 1)
        self.listing.sale_price = 2000000
        self.listing.save()
        intro.refresh_from_db()
        self.assertEqual(intro.introduced_terms_snapshot["sale_price"], "1000000")

    def test_match_history_distinguishes_open_introduction_from_reintroduction(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        self.auth(self.agent2)
        def match():
            response = self.client.get(f"/crm/api/inquiries/{inquiry.pk}/matches/")
            self.assertEqual(response.status_code, 200, response.content)
            rows = response.data.get("results", response.data) if isinstance(response.data, dict) else response.data
            return next(row for row in rows if row["property_file_id"] == self.listing.pk)
        self.assertFalse(match()["previously_introduced"])
        def explore():
            response = self.client.get(f"/property-files/api/property-files/explore/?inquiry_id={inquiry.pk}")
            self.assertEqual(response.status_code, 200, response.content)
            return next(row for row in response.data["results"] if row["id"] == self.listing.pk)
        self.assertFalse(explore()["previously_introduced"])
        intro = self.introduced(inquiry)
        self.assertTrue(explore()["already_introduced"])
        self.assertTrue(match()["already_introduced"])
        self.assertTrue(match()["previously_introduced"])
        response = self.client.post(f"/crm/api/introductions/{intro.pk}/feedback/", {"customer_interest":"NOT_INTERESTED","rejection_reason":"آزمایشی: نامناسب بودن فایل","version":intro.version}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertFalse(match()["already_introduced"])
        self.assertTrue(match()["previously_introduced"])
        self.assertFalse(explore()["already_introduced"])
        self.assertTrue(explore()["previously_introduced"])
        again = self.client.post(f"/crm/api/inquiries/{inquiry.pk}/introduce/", {"listing_id":self.listing.pk}, format="json")
        self.assertEqual(again.status_code, 201, again.content)
        self.assertNotEqual(again.data["id"], intro.pk)
        self.assertEqual(models.Introduction.objects.filter(inquiry=inquiry).count(), 2)
        self.assertTrue(match()["already_introduced"])

    def test_suggestions_introductions_and_viewings_are_distinct_stages(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        def stage():
            response = self.client.get(f"/crm/api/inquiries/{inquiry.pk}/")
            self.assertEqual(response.status_code, 200, response.content)
            return response.data["stage"]
        self.assertEqual(stage(), "matching")
        intro = self.introduced(inquiry, interested=False)
        self.assertEqual(stage(), "introductions")
        response = self.client.post(f"/crm/api/introductions/{intro.pk}/feedback/", {"customer_interest": "INTERESTED", "version": intro.version}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(stage(), "introductions")
        created = self.client.post("/crm/api/viewings/", {"introduction": intro.pk, "scheduled_at": (timezone.now()+timedelta(days=2)).isoformat()}, format="json")
        self.assertEqual(created.status_code, 201, created.content)
        self.assertEqual(stage(), "viewings")
        cancelled = self.client.post(f"/crm/api/viewings/{created.data['id']}/cancel/", {}, format="json")
        self.assertEqual(cancelled.status_code, 200, cancelled.content)
        self.assertEqual(stage(), "introductions")
        intro.refresh_from_db()
        rejected = self.client.post(f"/crm/api/introductions/{intro.pk}/feedback/", {"customer_interest": "NOT_INTERESTED", "rejection_reason": "نامناسب", "version": intro.version}, format="json")
        self.assertEqual(rejected.status_code, 200, rejected.content)
        self.assertEqual(stage(), "matching")

    def test_introduction_and_viewing_cards_share_real_property_image(self):
        from apps.properties.models import PropertyImage
        PropertyImage.objects.create(property=self.property, image="properties/images/recognition-test.jpg", sort_order=0)
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        introduction = self.client.get(f"/crm/api/introductions/{intro.pk}/")
        self.assertEqual(introduction.status_code, 200, introduction.content)
        card = introduction.data["property_file_card"]
        self.assertEqual(card["id"], self.listing.pk)
        self.assertTrue(card["imageUrl"].endswith("recognition-test.jpg"))
        self.assertEqual(card["area"], self.property.area)
        viewing = self.client.post("/crm/api/viewings/", {"introduction": intro.pk, "scheduled_at": (timezone.now()+timedelta(days=2)).isoformat()}, format="json")
        self.assertEqual(viewing.status_code, 201, viewing.content)
        self.assertEqual(viewing.data["property_file_card"], card)

    def test_introduction_rejection_reason_is_optional_and_explicit_notes_remain_supported(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        self.auth(self.agent2)
        res = self.client.post(f"/crm/api/introductions/{intro.pk}/feedback/", {"customer_interest": "NOT_INTERESTED"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        intro.refresh_from_db()
        self.assertEqual(intro.status, models.Introduction.Status.CLOSED)
        self.assertEqual(intro.rejection_reason, "")
        intro = self.introduced(inquiry)
        res = self.client.post(f"/crm/api/introductions/{intro.pk}/feedback/", {"customer_interest": "NOT_INTERESTED", "rejection_reason": "قیمت بالا"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        intro.refresh_from_db()
        self.assertEqual(intro.status, models.Introduction.Status.CLOSED)
        self.assertEqual(intro.rejection_reason, "قیمت بالا")

    def test_one_viewing_per_inquiry_listing_including_reintroduction(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        scheduled = timezone.now() + timedelta(days=2)
        body = {"introduction":intro.pk,"scheduled_at":scheduled.isoformat()}
        first = self.client.post("/crm/api/viewings/", body, format="json")
        self.assertEqual(first.status_code, 201, first.content)
        same = self.client.post("/crm/api/viewings/", body, format="json")
        self.assertEqual(same.status_code, 200, same.content)
        later = self.client.post("/crm/api/viewings/", {**body,"scheduled_at":(scheduled+timedelta(days=1)).isoformat()}, format="json")
        self.assertEqual(later.status_code, 400, later.content)
        intro.status = models.Introduction.Status.CLOSED
        intro.save(update_fields=["status"])
        new_intro = self.introduced(inquiry)
        again = self.client.post("/crm/api/viewings/", {**body,"introduction":new_intro.pk}, format="json")
        self.assertEqual(again.status_code, 400, again.content)
        self.assertEqual(models.Viewing.objects.filter(introduction__inquiry=inquiry,introduction__property_file=self.listing).count(), 1)

    def test_changing_interest_to_rejected_cancels_pending_viewing_and_task(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        interested = self.client.post(f"/crm/api/introductions/{intro.pk}/feedback/", {"customer_interest":"INTERESTED","version":intro.version}, format="json")
        self.assertEqual(interested.status_code, 200, interested.content)
        intro.refresh_from_db()
        created = self.client.post("/crm/api/viewings/", {"introduction":intro.pk,"scheduled_at":(timezone.now()+timedelta(days=2)).isoformat()}, format="json")
        self.assertEqual(created.status_code, 201, created.content)
        viewing = models.Viewing.objects.get(pk=created.data["id"])
        rejected = self.client.post(f"/crm/api/introductions/{intro.pk}/feedback/", {"customer_interest":"NOT_INTERESTED","version":intro.version}, format="json")
        self.assertEqual(rejected.status_code, 200, rejected.content)
        viewing.refresh_from_db();viewing.task.refresh_from_db()
        self.assertEqual(viewing.result, models.Viewing.Result.CANCELLED)
        self.assertIsNotNone(viewing.cancelled_at)
        self.assertIsNone(viewing.completed_at)
        self.assertEqual(viewing.cancellation_reason, "عدم علاقه متقاضی")
        self.assertEqual(viewing.task.status, "CANCELLED")
        attempted = self.client.post(f"/crm/api/viewings/{viewing.pk}/complete/", {"result":"INTERESTED"}, format="json")
        self.assertEqual(attempted.status_code, 400, attempted.content)
        followup = self.client.post("/followups/api/followups/", {"introductionId":intro.pk,"inquiryId":inquiry.pk,"title":"موضوع جعلی","type":"Call","contact":"متقاضی","consultantId":self.agent2.pk,"date":(timezone.now()+timedelta(days=2)).isoformat()}, format="json")
        self.assertEqual(followup.status_code, 400, followup.content)

    def test_reintroduction_can_schedule_after_cancelled_viewing(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        scheduled = timezone.now() + timedelta(days=2)
        created = self.client.post("/crm/api/viewings/", {"introduction": intro.pk, "scheduled_at": scheduled.isoformat()}, format="json")
        self.assertEqual(created.status_code, 201, created.content)
        old = models.Viewing.objects.get(pk=created.data["id"])
        rejected = self.client.post(f"/crm/api/introductions/{intro.pk}/feedback/", {"customer_interest": "NOT_INTERESTED", "rejection_reason": "پشیمان شد"}, format="json")
        self.assertEqual(rejected.status_code, 200, rejected.content)
        new_intro = self.introduced(inquiry)
        body = {"introduction": new_intro.pk, "scheduled_at": scheduled.isoformat()}
        again = self.client.post("/crm/api/viewings/", body, format="json")
        self.assertEqual(again.status_code, 201, again.content)
        self.assertNotEqual(again.data["id"], old.pk)
        repeated = self.client.post("/crm/api/viewings/", body, format="json")
        self.assertEqual(repeated.status_code, 200, repeated.content)
        self.assertEqual(repeated.data["id"], again.data["id"])
        later = self.client.post("/crm/api/viewings/", {**body, "scheduled_at": (scheduled + timedelta(days=1)).isoformat()}, format="json")
        self.assertEqual(later.status_code, 400, later.content)
        old.refresh_from_db(); old.task.refresh_from_db()
        self.assertEqual(old.result, models.Viewing.Result.CANCELLED)
        self.assertEqual(old.task.status, "CANCELLED")
        self.assertEqual(models.Viewing.objects.filter(introduction__inquiry=inquiry).count(), 2)

    def test_inquiry_explorer_and_introduction_include_other_consultants_sale_files(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        other = User.objects.create_user(username="other-explorer-agent", password="x", role="AGENT")
        other.groups.add(Group.objects.get(name="AGENT"))
        self.property.consultant = other
        self.property.save(update_fields=["consultant"])
        self.listing.assigned_to = other
        self.listing.save(update_fields=["assigned_to"])
        response = self.client.get(f"/property-files/api/property-files/explore/?inquiry_id={inquiry.pk}")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertIn(self.listing.pk, [row["id"] for row in response.data["results"]])
        intro = self.introduced(inquiry)
        self.assertEqual(intro.seller_consultant_id, other.pk)
        self.assertEqual(intro.buyer_consultant_id, self.agent2.pk)
        rental = PropertyFile.objects.create(property=self.property, deal_type=self.rent_type, deal_type_version=self.rent_version, terms={"deposit": 100000, "monthly_rent": 1000}, title="اجاره همکار", created_by=other, assigned_to=other, status=PropertyFile.Status.ACTIVE)
        response = self.client.get(f"/property-files/api/property-files/explore/?inquiry_id={inquiry.pk}")
        self.assertNotIn(rental.pk, [row["id"] for row in response.data["results"]])
        forbidden_type = self.client.post(f"/crm/api/inquiries/{inquiry.pk}/introduce/", {"listing_id": rental.pk}, format="json")
        self.assertEqual(forbidden_type.status_code, 400, forbidden_type.content)
        self.auth(other)
        denied = self.client.get(f"/property-files/api/property-files/explore/?inquiry_id={inquiry.pk}")
        self.assertEqual(denied.status_code, 403, denied.content)

    def test_rejected_introduction_preserves_completed_viewing(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        viewing = self.completed_viewing(intro)
        intro.refresh_from_db()
        response = self.client.post(f"/crm/api/introductions/{intro.pk}/feedback/", {"customer_interest":"NOT_INTERESTED","rejection_reason":"پس از بازدید منصرف شد","version":intro.version}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        viewing.refresh_from_db();viewing.task.refresh_from_db()
        self.assertEqual(viewing.result, models.Viewing.Result.INTERESTED)
        self.assertIsNotNone(viewing.completed_at)
        self.assertIsNone(viewing.cancelled_at)
        self.assertEqual(viewing.task.status, "COMPLETED")

    def test_reschedule_and_manual_cancel_keep_one_viewing_and_update_task(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        created = self.client.post("/crm/api/viewings/", {"introduction":intro.pk,"scheduled_at":(timezone.now()+timedelta(days=2)).isoformat()}, format="json")
        viewing = models.Viewing.objects.get(pk=created.data["id"])
        new_time = (timezone.now()+timedelta(days=4)).replace(hour=22,minute=30,second=0,microsecond=0)
        self.auth(self.finance)
        for endpoint in ("cancel", "reschedule"):
            forbidden = self.client.post(f"/crm/api/viewings/{viewing.pk}/{endpoint}/", {"scheduled_at":new_time.isoformat(),"version":viewing.version}, format="json")
            self.assertEqual(forbidden.status_code,403,forbidden.content)
        self.auth(self.agent2)
        response = self.client.post(f"/crm/api/viewings/{viewing.pk}/reschedule/", {"version":viewing.version,"scheduled_at":new_time.isoformat(),"reason":"هماهنگی با متقاضی"}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        viewing.refresh_from_db();viewing.task.refresh_from_db()
        self.assertEqual(viewing.scheduled_at,new_time)
        self.assertEqual(viewing.task.due_date,timezone.localtime(new_time, ZoneInfo("Asia/Tehran")).date())
        self.assertEqual(len(viewing.reschedule_history),1)
        self.assertEqual(viewing.reschedule_history[0]["actor_id"],self.agent2.pk)
        self.assertEqual(models.Viewing.objects.filter(introduction=intro).count(),1)
        cancelled = self.client.post(f"/crm/api/viewings/{viewing.pk}/cancel/", {"version":viewing.version,"reason":"لغو هماهنگی"}, format="json")
        self.assertEqual(cancelled.status_code,200,cancelled.content)
        viewing.refresh_from_db();viewing.task.refresh_from_db()
        self.assertEqual(viewing.result,"CANCELLED")
        self.assertEqual(viewing.task.status,"CANCELLED")
        blocked = self.client.post(f"/crm/api/viewings/{viewing.pk}/reschedule/", {"scheduled_at":new_time.isoformat(),"version":viewing.version}, format="json")
        self.assertEqual(blocked.status_code,400,blocked.content)

    def test_followup_precedes_feedback_but_viewing_requires_confirmed_interest(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry, interested=False)
        date = (timezone.now() + timedelta(days=2)).isoformat()
        viewing_body = {"introduction": intro.pk, "scheduled_at": date}
        followup_body = {"introductionId": intro.pk, "inquiryId": inquiry.pk, "title": "آزمایشی", "type": "Call", "contact": "متقاضی", "consultantId": self.agent2.pk, "date": date}
        self.assertEqual(self.client.post("/crm/api/viewings/", viewing_body, format="json").status_code, 400)
        self.assertEqual(self.client.post("/followups/api/followups/", followup_body, format="json").status_code, 201)
        self.assertFalse(models.Viewing.objects.filter(introduction=intro).exists())
        feedback = self.client.post(f"/crm/api/introductions/{intro.pk}/feedback/", {"customer_interest": "INTERESTED", "version": intro.version}, format="json")
        self.assertEqual(feedback.status_code, 200, feedback.content)
        self.assertEqual(self.client.post("/crm/api/viewings/", viewing_body, format="json").status_code, 201)
        self.assertEqual(self.client.post("/followups/api/followups/", followup_body, format="json").status_code, 201)

    def test_introduction_followup_title_is_derived_on_server(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        response = self.client.post("/followups/api/followups/", {"introductionId":intro.pk,"inquiryId":inquiry.pk,"title":"عنوان ورودی جایگزین شود","type":"Meeting","contact":"متقاضی","consultantId":self.agent2.pk,"date":(timezone.now()+timedelta(days=2)).isoformat()}, format="json")
        self.assertEqual(response.status_code,201,response.content)
        self.assertEqual(response.data["title"],f"پیگیری معرفی فایل {self.listing.title}")
        self.assertEqual(response.data["type"], "Meeting")
        self.assertEqual(FollowUp.objects.get(pk=response.data["id"]).follow_up_type, "Meeting")

    def test_completing_future_viewing_moves_it_to_actual_time_and_preserves_plan(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        scheduled = timezone.now() + timedelta(days=3)
        self.auth(self.agent2)
        created = self.client.post("/crm/api/viewings/", {"introduction": intro.pk, "scheduled_at": scheduled.isoformat()}, format="json")
        self.assertEqual(created.status_code, 201, created.content)
        viewing = models.Viewing.objects.get(pk=created.data["id"])
        before = timezone.now()
        result = self.client.post(f"/crm/api/viewings/{viewing.pk}/complete/", {"result":"INTERESTED"}, format="json")
        self.assertEqual(result.status_code, 200, result.content)
        viewing.refresh_from_db()
        self.assertEqual(viewing.scheduled_at, viewing.completed_at)
        self.assertGreaterEqual(viewing.scheduled_at, before)
        self.assertLessEqual(viewing.scheduled_at, timezone.now())
        self.assertEqual(viewing.reschedule_history[-1]["from"], scheduled.isoformat())
        self.assertEqual(viewing.reschedule_history[-1]["to"], viewing.completed_at.isoformat())
        self.assertEqual(viewing.reschedule_history[-1]["event"], "COMPLETED")
        viewing.task.refresh_from_db()
        self.assertEqual(viewing.task.due_date, timezone.localtime(viewing.completed_at, ZoneInfo("Asia/Tehran")).date())
        completed = viewing.completed_at
        history = viewing.reschedule_history
        repeated = self.client.post(f"/crm/api/viewings/{viewing.pk}/complete/", {"result":"INTERESTED"}, format="json")
        self.assertEqual(repeated.status_code, 200)
        viewing.refresh_from_db()
        self.assertEqual(viewing.completed_at, completed)
        self.assertEqual(viewing.reschedule_history, history)

    def test_viewing_schedules_task_and_completion_closes_it(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        scheduled = timezone.now() + timedelta(days=2)
        self.auth(self.agent2)
        res = self.client.post("/crm/api/viewings/", {"introduction": intro.pk, "scheduled_at": scheduled.isoformat()}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        viewing = models.Viewing.objects.get(pk=res.data["id"])
        self.assertIsNotNone(viewing.task_id)
        self.assertEqual(viewing.task.inquiry_id, inquiry.pk)
        self.assertEqual(viewing.task.due_date, scheduled.date())
        res = self.client.post(f"/crm/api/viewings/{viewing.pk}/complete/", {"result": "INTERESTED"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        viewing.task.refresh_from_db()
        self.assertEqual(viewing.task.status, Task.Status.COMPLETED)
        intro.refresh_from_db()
        self.assertEqual(intro.customer_interest, models.Introduction.Interest.INTERESTED)
        repeat = self.client.post(f"/crm/api/viewings/{viewing.pk}/complete/", {"result": "INTERESTED"}, format="json")
        self.assertEqual(repeat.status_code, 200, repeat.content)


class DealAndContractTests(InquiryFlowBase):
    def test_range_manager_can_load_explorer_photo_without_opening_private_reports(self):
        from apps.common.media import _can_access_media
        from apps.properties.models import PropertyImage
        self.listing.publish_channel = PropertyFile.PublishChannel.INSTAGRAM
        self.listing.save(update_fields=["publish_channel"])
        image = PropertyImage.objects.create(property=self.property, image="properties/images/authorized-photo.jpg")
        self.assertTrue(_can_access_media(self.manager, image.image.name))
        self.assertTrue(_can_access_media(self.agent, image.image.name))
        self.assertFalse(_can_access_media(None, image.image.name))
        self.listing.status = PropertyFile.Status.PAUSED
        self.listing.save(update_fields=["status"])
        self.assertTrue(_can_access_media(self.manager, image.image.name))
        self.assertFalse(_can_access_media(self.agent, image.image.name))
        self.assertFalse(_can_access_media(self.manager, "properties/appraisals/private.pdf"))
        self.assertFalse(_can_access_media(self.manager, "contracts/attachments/private.pdf"))
        self.assertTrue(_can_access_media(self.agent2, image.image.name))

    def test_multiple_files_keep_independent_viewings_and_negotiations(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        first_intro = self.introduced(inquiry)
        first_viewing = self.completed_viewing(first_intro)
        first = self.client.post("/crm/api/deals/", {"viewing": first_viewing.pk, **meeting_payload(2)}, format="json")
        self.assertEqual(first.status_code, 201, first.content)
        second_property = Property.objects.create(title="ملک آزمایشی دوم", internal_code="P-FLOW-2", consultant=self.agent2, area=100, review_status=Property.ReviewStatus.APPROVED, status=Property.Status.AVAILABLE, address="نشانی آزمایشی دوم")
        models.PropertyParty.objects.create(property=second_property, contact=self.owner, role=models.PropertyParty.Role.OWNER, is_primary=True)
        second_file = PropertyFile.objects.create(property=second_property, deal_type=self.deal_type, deal_type_version=self.sale_version, terms={"sale_price": 1000000}, title="فایل آزمایشی دوم", status=PropertyFile.Status.ACTIVE, assigned_to=self.agent2, created_by=self.agent2)
        second_intro = models.Introduction.objects.create(inquiry=inquiry, property_file=second_file, introduced_by=self.agent2, buyer_consultant=self.agent2, seller_consultant=self.agent2, customer_interest="INTERESTED")
        second_viewing = self.completed_viewing(second_intro)
        second = self.client.post("/crm/api/deals/", {"viewing": second_viewing.pk, **meeting_payload(3)}, format="json")
        self.assertEqual(second.status_code, 201, second.content)
        self.assertNotEqual(first.data["id"], second.data["id"])
        self.assertEqual(models.Deal.objects.filter(inquiry=inquiry, stage="NEGOTIATION").count(), 2)
        repeat = self.client.post("/crm/api/deals/", {"viewing": second_viewing.pk, **meeting_payload(3)}, format="json")
        self.assertEqual(repeat.data["id"], second.data["id"])
        detail = self.client.get(f"/crm/api/viewings/{second_viewing.pk}/")
        self.assertEqual(detail.data["property_address"], "نشانی آزمایشی دوم")

    def test_meeting_overlap_is_per_consultant_not_per_inquiry_or_viewing(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        viewing = self.completed_viewing(intro)
        first = models.Deal.objects.create(inquiry=inquiry, introduction=intro, viewing=viewing, property_file=self.listing, assigned_to=self.agent2)
        other = models.Deal.objects.create(inquiry=inquiry, introduction=intro, property_file=self.listing, assigned_to=self.agent2)
        start = timezone.now() + timedelta(days=3)
        def schedule(deal, begins, ends, **extra):
            deal.refresh_from_db()
            return self.client.post(f"/crm/api/deals/{deal.pk}/schedule_meeting/", {"version":deal.version, "meeting_at":begins.isoformat(), "meeting_ends_at":ends.isoformat(), **extra}, format="json")
        self.auth(self.agent2)
        self.assertEqual(schedule(first,start,start+timedelta(hours=1)).status_code,200)
        overlap = schedule(other,start+timedelta(minutes=30),start+timedelta(hours=2))
        self.assertEqual(overlap.status_code,400,overlap.content)
        self.assertEqual(schedule(other,start+timedelta(hours=1),start+timedelta(hours=2)).status_code,200)
        # Editing itself and exact adjacent appointments are permitted.
        self.assertEqual(schedule(first,start,start+timedelta(hours=1)).status_code,200)
        self.assertEqual(schedule(other,start,start).status_code,400)
        other.assigned_to=self.agent
        other.save(update_fields=["assigned_to"])
        self.assertEqual(schedule(other,start,start+timedelta(hours=1)).status_code,200)
        first.refresh_from_db()
        stale = self.client.post(f"/crm/api/deals/{first.pk}/schedule_meeting/", {"version":first.version-1,"cancel":True},format="json")
        self.assertEqual(stale.status_code,409,stale.content)
        cancelled = self.client.post(f"/crm/api/deals/{first.pk}/schedule_meeting/", {"version":first.version,"cancel":True},format="json")
        self.assertEqual(cancelled.status_code,200,cancelled.content)
        first.refresh_from_db()
        self.assertIsNone(first.meeting_at)
        self.assertEqual(models.Deal.objects.filter(inquiry=inquiry).count(),2)

    def prepare_deal(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        viewing = self.completed_viewing(intro)
        deal = self.agreed_deal(inquiry, intro, viewing)
        return inquiry, intro, viewing, deal

    def test_deal_requires_positive_viewing_and_participants(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        self.auth(self.agent2)
        res = self.client.post("/crm/api/deals/", {"introduction": intro.pk, **meeting_payload()}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.data["property_file_card"]["id"], self.listing.pk)
        self.assertIn("imageUrl", res.data["property_file_card"])
        deal = models.Deal.objects.get(pk=res.data["id"])
        roles = set(deal.participants.values_list("participant_role", flat=True))
        self.assertEqual(roles, {"BUYER", "SELLER"})
        res = self.client.post(f"/crm/api/deals/{deal.pk}/close/", {}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.client.post(f"/crm/api/deals/{deal.pk}/close/", {"closure_reason": "عدم توافق", "next_action": "REQUEST_CLOSE"}, format="json")
        self.assertEqual(res.status_code, 200)
        deal.refresh_from_db()
        self.assertEqual(deal.stage, models.Deal.Stage.LOST)

    def test_full_contract_cycle_and_commission(self):
        self.enable_automatic_commission_fixture()
        inquiry, intro, viewing, deal = self.prepare_deal()
        rental = PropertyFile.objects.create(property=self.property, deal_type=self.rent_type, deal_type_version=self.rent_version, terms={'deposit': 100000, 'monthly_rent': 1000}, title='اجاره آزمایشی همان ملک', created_by=self.agent2)
        draft = historical_registry().get_model('listings', 'PropertyFile').objects.create(property_id=self.property.pk, title='پیش‌نویس آزمایشی', status='DRAFT', created_by_id=self.agent2.pk)
        self.assertEqual(deal.stage, models.Deal.Stage.AGREED)
        self.assertTrue(Task.objects.filter(inquiry=inquiry, task_type=Task.TaskType.CONTRACT, status=Task.Status.PENDING).exists())
        contract = self.contract_with_terms(deal)
        deal.refresh_from_db()
        self.assertEqual(deal.stage, models.Deal.Stage.CONTRACT)
        self.assertEqual(contract.terms_snapshot, {"sale_price": 900000})
        self.assertFalse(Task.objects.filter(inquiry=inquiry, task_type=Task.TaskType.CONTRACT, status=Task.Status.PENDING).exists())
        self.auth(self.gm)
        early = self.client.post(f"/crm/api/contracts/{contract.pk}/finalize/", {"version":models.Contract.objects.get(pk=contract.pk).version}, format="json")
        self.assertEqual(early.status_code, 400, early.content)
        for party in contract.parties.all():
            res = self.client.post(f"/crm/api/contracts/{contract.pk}/sign/", {"contract_party": party.pk,"version":models.Contract.objects.get(pk=contract.pk).version}, format="json")
            self.assertEqual(res.status_code, 200, res.content)
        res = self.client.post(f"/crm/api/contracts/{contract.pk}/finalize/", {"version":models.Contract.objects.get(pk=contract.pk).version}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        contract.refresh_from_db()
        self.assertEqual(contract.status, models.Contract.Status.FINALIZED)
        deal.refresh_from_db()
        self.assertEqual(deal.stage, models.Deal.Stage.FINALIZED)
        self.listing.refresh_from_db()
        self.assertEqual(self.listing.status, PropertyFile.Status.ARCHIVED)
        rental.refresh_from_db()
        self.assertEqual(rental.status, PropertyFile.Status.ARCHIVED)
        self.assertTrue(rental.versions.filter(snapshot__status='ARCHIVED').exists())
        draft.refresh_from_db()
        self.assertEqual(draft.status, PropertyFile.Status.ARCHIVED)
        inquiry.refresh_from_db()
        self.assertEqual(inquiry.status, models.CaseStatus.COMPLETED)
        commission = models.Commission.objects.get(contract=contract)
        self.assertEqual(commission.final_amount, 18000)

    def test_contract_terms_must_match_schema(self):
        inquiry, intro, viewing, deal = self.prepare_deal()
        self.auth(self.gm)
        res = self.client.post("/crm/api/contracts/", {"deal": deal.pk}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.data["inquiry"], inquiry.pk)
        self.assertEqual(res.data["property_file_card"]["id"], self.listing.pk)
        self.assertIn("imageUrl", res.data["property_file_card"])
        contract = models.Contract.objects.get(pk=res.data["id"])
        from apps.crm.serializers import FinanceContractSerializer
        finance_data = FinanceContractSerializer(contract).data
        self.assertNotIn("property_file_card", finance_data)
        self.assertNotIn("inquiry", finance_data)
        res = self.client.post(f"/crm/api/contracts/{contract.pk}/save_terms/", {"terms": {"sale_price": "abc"}, "version": contract.version}, format="json")
        self.assertEqual(res.status_code, 400, res.content)
        self.assertIn("sale_price", res.data)
        res = self.client.post(f"/crm/api/contracts/{contract.pk}/save_terms/", {"terms": {"deposit": 1000}, "version": contract.version}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.client.post(f"/crm/api/contracts/{contract.pk}/save_terms/", {"terms": {"sale_price": 900000}, "version": contract.version}, format="json")
        self.assertEqual(res.status_code, 200)
        contract.refresh_from_db()
        from .ownership_test_support import prepare_test_sale_transfer
        contract = prepare_test_sale_transfer(contract, self.gm)
        party = contract.parties.first()
        signed = self.client.post(f"/crm/api/contracts/{contract.pk}/sign/", {"contract_party": party.pk,"version":models.Contract.objects.get(pk=contract.pk).version}, format="json")
        self.assertEqual(signed.status_code, 200, signed.content)
        contract.refresh_from_db()
        locked = self.client.post(f"/crm/api/contracts/{contract.pk}/save_terms/", {"terms": {"sale_price": 800000}, "version": contract.version}, format="json")
        self.assertEqual(locked.status_code, 400)

    def test_conflicting_finalized_contract_is_blocked_and_state_is_unchanged(self):
        inquiry, intro, viewing, deal = self.prepare_deal()
        contract = self.contract_with_terms(deal)
        other_contact = models.Contact.objects.create(full_name="طرف دیگر", created_by=self.gm)
        second_type, _ = DealType.objects.get_or_create(name="sale-flow-2", defaults={"display_name": "فروش دوم"})
        second_version = dynamic_version_fixture(second_type, "SALE")
        second_listing = PropertyFile.objects.create(
            property=self.property,
            deal_type=second_type,
            deal_type_version=second_version,
            title="فایل دوم",
            publish_channel=PropertyFile.PublishChannel.WEBSITE,
            created_by=self.agent,
            assigned_to=self.agent,
            status=PropertyFile.Status.ACTIVE,
            sale_price=1100000,
            terms={"sale_price": 1100000},
        )
        second_intro = models.Introduction.objects.create(inquiry=inquiry, property_file=second_listing, introduced_by=self.agent2, buyer_consultant=self.agent2, seller_consultant=self.agent)
        second_deal = models.Deal.objects.create(introduction=second_intro, property_file=second_listing, inquiry=inquiry, assigned_to=self.agent2, deal_type_version=second_version, stage=models.Deal.Stage.CONTRACT)
        conflict = models.Contract.objects.create(
            deal=second_deal,
            contract_number="C-CONFLICT-1",
            deal_type_version=second_version,
            terms_snapshot={"sale_price": 1},
            status=models.Contract.Status.FINALIZED,
            created_by=self.gm,
        )
        models.ContractParty.objects.create(contract=conflict, contact=other_contact, party_role="BUYER")
        self.auth(self.gm)
        for party in contract.parties.all():
            self.client.post(f"/crm/api/contracts/{contract.pk}/sign/", {"contract_party": party.pk,"version":models.Contract.objects.get(pk=contract.pk).version}, format="json")
        res = self.client.post(f"/crm/api/contracts/{contract.pk}/finalize/", {"version":models.Contract.objects.get(pk=contract.pk).version}, format="json")
        self.assertEqual(res.status_code, 400, res.content)
        contract.refresh_from_db()
        deal.refresh_from_db()
        self.listing.refresh_from_db()
        inquiry.refresh_from_db()
        self.assertEqual(contract.status, models.Contract.Status.SIGNING)
        self.assertEqual(deal.stage, models.Deal.Stage.CONTRACT)
        self.assertEqual(self.listing.status, PropertyFile.Status.ACTIVE)
        self.assertEqual(inquiry.status, models.CaseStatus.ACTIVE)

    def test_finance_cannot_advance_deal_or_create_contract(self):
        inquiry, intro, viewing, deal = self.prepare_deal()
        self.auth(self.finance)
        res = self.client.post(f"/crm/api/deals/{deal.pk}/succeed/", {}, format="json")
        self.assertEqual(res.status_code, 403)
        res = self.client.post("/crm/api/contracts/", {"deal": deal.pk}, format="json")
        self.assertEqual(res.status_code, 403)
        self.auth(self.gm)
        res = self.client.post("/crm/api/contracts/", {"deal": deal.pk}, format="json")
        self.assertEqual(res.status_code, 201, res.content)

    def test_amendment_requires_reason_and_effective_date(self):
        inquiry, intro, viewing, deal = self.prepare_deal()
        contract = self.contract_with_terms(deal)
        self.auth(self.gm)
        for party in contract.parties.all():
            self.client.post(f"/crm/api/contracts/{contract.pk}/sign/", {"contract_party": party.pk,"version":models.Contract.objects.get(pk=contract.pk).version}, format="json")
        self.assertEqual(self.client.post(f"/crm/api/contracts/{contract.pk}/finalize/", {"version":models.Contract.objects.get(pk=contract.pk).version}, format="json").status_code, 200)
        res = self.client.post(f"/crm/api/contracts/{contract.pk}/amendments/", {"reason": "تغییر مبلغ", "new_terms_snapshot": {"sale_price": 950000}}, format="json")
        self.assertEqual(res.status_code, 400, res.content)
        self.assertIn("effective_at", res.data)
        res = self.client.post(
            f"/crm/api/contracts/{contract.pk}/amendments/",
            {"reason": "تغییر مبلغ", "new_terms_snapshot": {"sale_price": 950000}, "effective_at": timezone.now().isoformat()},
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.content)
        contract.refresh_from_db()
        self.assertEqual(contract.terms_snapshot, {"sale_price": 900000})
        self.assertEqual(contract.amendments.count(), 1)


class FollowUpCommandTests(InquiryFlowBase):
    def test_follow_up_reschedule_and_complete(self):
        inquiry = self.create_accepted_inquiry()
        self.auth(self.agent2)
        res = self.client.post(
            "/followups/api/followups/",
            {
                "title": "تماس با متقاضی",
                "type": "Call",
                "contact": "متقاضی آزمون",
                "date": (timezone.now() + timedelta(days=1)).isoformat(),
                "consultantId": self.agent2.pk,
                "inquiryId": inquiry.pk,
            },
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.content)
        followup = FollowUp.objects.get(pk=res.data["id"])
        self.assertEqual(followup.inquiry_id, inquiry.pk)
        self.assertTrue(Task.objects.filter(inquiry=inquiry, task_type=Task.TaskType.FOLLOW_UP, title="پیگیری: تماس با متقاضی").exists())
        res = self.client.post(f"/followups/api/followups/{followup.pk}/reschedule/", {"scheduled_at": (timezone.now() + timedelta(days=3)).isoformat()}, format="json")
        self.assertEqual(res.status_code, 400, res.content)
        res = self.client.post(
            f"/followups/api/followups/{followup.pk}/reschedule/",
            {"scheduled_at": (timezone.now() + timedelta(days=3)).isoformat(), "reason": "سفر متقاضی"},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.content)
        followup.refresh_from_db()
        self.assertEqual(len(followup.reschedule_history), 1)
        self.assertEqual(followup.reschedule_history[0]["reason"], "سفر متقاضی")
        res = self.client.post(f"/followups/api/followups/{followup.pk}/complete/", {}, format="json")
        self.assertEqual(res.status_code, 400, res.content)
        res = self.client.post(f"/followups/api/followups/{followup.pk}/complete/", {"outcome": "پاسخ نداد", "next_action": "تماس دوباره"}, format="json")
        self.assertEqual(res.status_code, 400, res.content)
        next_at = timezone.now() + timedelta(days=5)
        res = self.client.post(
            f"/followups/api/followups/{followup.pk}/complete/",
            {"outcome": "پاسخ نداد", "next_action": "تماس دوباره", "next_action_at": next_at.isoformat()},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.content)
        followup.refresh_from_db()
        self.assertEqual(followup.status, "completed")
        self.assertIsNotNone(followup.completed_at)
        self.assertIsNotNone(res.data["next_follow_up"])
        self.assertEqual(FollowUp.objects.filter(inquiry=inquiry, status="scheduled").count(), 1)


class IdempotencyAndGuardTests(InquiryFlowBase):
    def test_viewing_creation_is_idempotent_for_the_same_time(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        self.auth(self.agent2)
        payload = {"introduction": intro.pk, "scheduled_at": (timezone.now() + timedelta(days=1)).isoformat()}
        first = self.client.post("/crm/api/viewings/", payload, format="json")
        second = self.client.post("/crm/api/viewings/", payload, format="json")
        self.assertEqual(first.status_code, 201, first.content)
        self.assertEqual(second.status_code, 200, second.content)
        self.assertEqual(first.data["id"], second.data["id"])
        self.assertEqual(models.Viewing.objects.filter(introduction=intro).count(), 1)
        self.assertEqual(Task.objects.filter(inquiry=inquiry, task_type=Task.TaskType.VIEWING).count(), 1)

    def test_finalize_is_idempotent_and_keeps_a_single_commission(self):
        self.enable_automatic_commission_fixture()
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        viewing = self.completed_viewing(intro)
        deal = self.agreed_deal(inquiry, intro, viewing)
        contract = self.contract_with_terms(deal)
        for party in contract.parties.all():
            self.client.post(f"/crm/api/contracts/{contract.pk}/sign/", {"contract_party": party.pk,"version":models.Contract.objects.get(pk=contract.pk).version}, format="json")
        first = self.client.post(f"/crm/api/contracts/{contract.pk}/finalize/", {"version":models.Contract.objects.get(pk=contract.pk).version}, format="json")
        second = self.client.post(f"/crm/api/contracts/{contract.pk}/finalize/", {"version":models.Contract.objects.get(pk=contract.pk).version}, format="json")
        self.assertEqual(first.status_code, 200, first.content)
        self.assertEqual(second.status_code, 200, second.content)
        self.assertEqual(models.Commission.objects.filter(contract=contract).count(), 1)

    def test_finance_cannot_change_inquiry_stage_or_assignment(self):
        inquiry = self.create_accepted_inquiry()
        self.auth(self.finance)
        close = self.client.post(f"/crm/api/inquiries/{inquiry.pk}/change_status/", {"status": "CLOSED", "reason": "تلاش مالی"}, format="json")
        assign = self.client.post(f"/crm/api/inquiries/{inquiry.pk}/assign/", {"assigned_to": self.agent.pk, "due_at": (timezone.now() + timedelta(days=2)).isoformat()}, format="json")
        self.assertIn(close.status_code, (403, 404), close.content)
        self.assertIn(assign.status_code, (403, 404), assign.content)
        inquiry.refresh_from_db()
        self.assertEqual(inquiry.status, models.CaseStatus.ACTIVE)
        self.assertEqual(inquiry.assigned_to_id, self.agent2.pk)

    def test_closed_inquiry_blocks_needs_and_introduction(self):
        inquiry = self.create_accepted_inquiry()
        self.auth(self.manager)
        closed = self.client.post(f"/crm/api/inquiries/{inquiry.pk}/change_status/", {"status": "CLOSED", "reason": "انصراف متقاضی"}, format="json")
        self.assertEqual(closed.status_code, 200, closed.content)
        inquiry.refresh_from_db()
        needs = self.save_needs(inquiry)
        self.assertEqual(needs.status_code, 400, needs.content)
        self.auth(self.agent2)
        intro = self.client.post(f"/crm/api/inquiries/{inquiry.pk}/introduce/", {"listing_id": self.listing.pk}, format="json")
        self.assertEqual(intro.status_code, 400, intro.content)
        self.assertFalse(models.Introduction.objects.filter(inquiry=inquiry).exists())
