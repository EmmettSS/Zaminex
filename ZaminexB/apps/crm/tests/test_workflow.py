from datetime import timedelta
from decimal import Decimal

from django.contrib.auth.models import Group
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import ManagementScope, ScopeMembership, User
from apps.basics.models import DealType, DealTypeVersion, District, City, Province
from apps.crm import models
from apps.listings.models import Listing
from apps.properties.models import Property


class CrmWorkflowTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(username="gm", password="x", role="ADMIN")
        self.manager = User.objects.create_user(username="rm", password="x", role="RANGE_MANAGER")
        self.agent = User.objects.create_user(username="ag1", password="x", role="AGENT")
        self.agent2 = User.objects.create_user(username="ag2", password="x", role="AGENT")
        self.finance = User.objects.create_user(username="fin", password="x", role="FINANCE")
        for name in ["GENERAL_MANAGER", "RANGE_MANAGER", "AGENT", "FINANCE"]:
            Group.objects.get_or_create(name=name)
        self.admin.groups.add(Group.objects.get(name="GENERAL_MANAGER"))
        self.manager.groups.add(Group.objects.get(name="RANGE_MANAGER"))
        self.agent.groups.add(Group.objects.get(name="AGENT"))
        self.agent2.groups.add(Group.objects.get(name="AGENT"))
        self.finance.groups.add(Group.objects.get(name="FINANCE"))
        self.scope = ManagementScope.objects.create(name="شمال")
        now = timezone.now()
        ScopeMembership.objects.create(scope=self.scope, user=self.manager, membership_role="MANAGER", started_at=now)
        ScopeMembership.objects.create(scope=self.scope, user=self.agent, membership_role="MEMBER", started_at=now)
        ScopeMembership.objects.create(scope=self.scope, user=self.agent2, membership_role="MEMBER", started_at=now)
        province = Province.objects.create(name="tehran", display_name="تهران")
        city = City.objects.create(name="tehran-city", display_name="تهران", province=province)
        self.district = District.objects.create(name="vanak", display_name="ونک", city=city)
        self.contact = models.Contact.objects.create(full_name="مالک تست", created_by=self.manager)
        models.ContactPhone.objects.create(contact=self.contact, phone="09120000000", normalized_phone="09120000000", is_primary=True)
        self.buyer = models.Contact.objects.create(full_name="متقاضی تست", created_by=self.agent)
        self.deal_type, _ = DealType.objects.get_or_create(name="sale", defaults={"display_name": "فروش"})
        DealTypeVersion.objects.get_or_create(deal_type=self.deal_type, version_number=1, defaults={"status": DealTypeVersion.Status.PUBLISHED, "published_at": timezone.now()})

    def auth(self, user):
        self.client.force_authenticate(user=user)

    def make_case(self):
        self.auth(self.agent)
        res = self.client.post("/crm/api/property-cases/", {"contact": self.contact.pk, "description": "سرنخ تست"}, format="json")
        assert res.status_code == 201, res.content
        return models.PropertyRegistrationRequest.objects.get(pk=res.data["id"])

    def approve_property(self, case):
        self.auth(self.manager)
        res = self.client.post(f"/crm/api/property-cases/{case.pk}/accept_lead/", {}, format="json")
        assert res.status_code == 200, res.content
        res = self.client.post(f"/crm/api/property-cases/{case.pk}/assign/", {"assigned_to": self.agent.pk, "due_at": (timezone.now() + timedelta(days=5)).isoformat()}, format="json")
        assert res.status_code == 200, res.content
        self.auth(self.agent)
        res = self.client.post(f"/crm/api/property-cases/{case.pk}/accept_assignment/", {}, format="json")
        assert res.status_code == 200, res.content
        res = self.client.post(f"/crm/api/property-cases/{case.pk}/save_workspace/", {"address": "تهران ونک", "district": self.district.pk, "area": 120, "rooms": 3, "report_text": "گزارش کامل", "is_complete": True, "findings": {"visit": "done"}}, format="json")
        assert res.status_code == 200, res.content
        res = self.client.post(f"/crm/api/property-cases/{case.pk}/submit_review/", {}, format="json")
        assert res.status_code == 201, res.content
        self.auth(self.manager)
        res = self.client.post(f"/crm/api/property-cases/{case.pk}/review/", {"decision": "APPROVED", "property_title": "آپارتمان ونک"}, format="json")
        assert res.status_code == 200, res.content
        case.refresh_from_db()
        return case

    def test_full_cycle_to_finalized_contract_and_finance(self):
        case = self.make_case()
        self.assertEqual(case.lead_status, models.LeadStatus.PENDING)
        case = self.approve_property(case)
        prop = case.resulting_property
        self.assertEqual(prop.review_status, Property.ReviewStatus.APPROVED)
        self.auth(self.agent)
        res = self.client.post("/crm/api/crm-listings/save_listing/", {"property": prop.pk, "deal_type": self.deal_type.pk, "sale_price": "1000000", "status": "ACTIVE"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        listing = Listing.objects.get(property=prop, deal_type=self.deal_type)
        self.auth(self.agent2)
        res = self.client.post("/crm/api/inquiries/", {"contact": self.buyer.pk, "description": "خریدار"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        inquiry = models.Inquiry.objects.get(pk=res.data["id"])
        self.auth(self.manager)
        self.client.post(f"/crm/api/inquiries/{inquiry.pk}/accept_lead/", {}, format="json")
        self.client.post(f"/crm/api/inquiries/{inquiry.pk}/assign/", {"assigned_to": self.agent2.pk, "due_at": (timezone.now() + timedelta(days=5)).isoformat()}, format="json")
        self.auth(self.agent2)
        self.client.post(f"/crm/api/inquiries/{inquiry.pk}/accept_assignment/", {}, format="json")
        res = self.client.post(f"/crm/api/inquiries/{inquiry.pk}/save_needs/", {"preferences": [{"deal_type": self.deal_type.pk, "max_amount": "2000000", "min_area": 50, "districts": [self.district.pk]}]}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        res = self.client.get(f"/crm/api/inquiries/{inquiry.pk}/matches/")
        self.assertTrue(res.data[0]["matched"])
        res = self.client.post(f"/crm/api/inquiries/{inquiry.pk}/introduce/", {"listing_id": listing.pk}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        intro = models.Introduction.objects.get(pk=res.data["id"])
        res = self.client.post("/crm/api/viewings/", {"introduction": intro.pk, "scheduled_at": (timezone.now() + timedelta(days=1)).isoformat()}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        viewing = models.Viewing.objects.get(pk=res.data["id"])
        self.client.post(f"/crm/api/viewings/{viewing.pk}/complete/", {"result": "INTERESTED"}, format="json")
        res = self.client.post(f"/crm/api/viewings/{viewing.pk}/start_deal/", {"participants": [{"contact": self.buyer.pk, "participant_role": "BUYER", "is_primary": True}, {"contact": self.contact.pk, "participant_role": "SELLER", "is_primary": True}]}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        deal = models.Deal.objects.get(pk=res.data["id"])
        self.auth(self.agent2)
        res = self.client.post(f"/crm/api/deals/{deal.pk}/succeed/", {"result_notes": "توافق شد"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        self.auth(self.finance)
        res = self.client.post("/crm/api/contracts/", {"deal": deal.pk}, format="json")
        self.assertEqual(res.status_code, 403)
        self.auth(self.admin)
        res = self.client.post("/crm/api/contracts/", {"deal": deal.pk}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        contract = models.Contract.objects.get(pk=res.data["id"])
        self.client.post(f"/crm/api/contracts/{contract.pk}/save_terms/", {"sale_price": "900000", "terms_snapshot": {"note": "شرایط"}}, format="json")
        for party in contract.parties.all():
            res = self.client.post(f"/crm/api/contracts/{contract.pk}/sign/", {"contract_party": party.pk}, format="json")
            self.assertEqual(res.status_code, 200, res.content)
        res = self.client.post(f"/crm/api/contracts/{contract.pk}/finalize/", {}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        contract.refresh_from_db()
        self.assertEqual(contract.status, models.Contract.Status.FINALIZED)
        policy = models.CommissionPolicyVersion.objects.create(name="فروش پایه", deal_type=self.deal_type, version_number=1, calculation_method="PERCENT", parameters={"percent": "10"}, status="PUBLISHED")
        self.auth(self.finance)
        res = self.client.post("/crm/api/commissions/create_from_contract/", {"contract": contract.pk, "debtor_contact": self.buyer.pk, "policy_version": policy.pk, "base_amount": "900000", "shares": [{"beneficiary_user": self.agent2.pk, "share_percent": "40"}]}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        commission = models.Commission.objects.get(pk=res.data["id"])
        self.assertEqual(commission.final_amount, Decimal("90000"))
        self.client.post(f"/crm/api/commissions/{commission.pk}/approve/", {}, format="json")
        share = commission.shares.first()
        res = self.client.post("/crm/api/payments/", {"direction": "IN", "contact": self.buyer.pk, "amount": "50000", "paid_at": timezone.now().isoformat(), "allocations": [{"commission": commission.pk, "amount": "50000"}]}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        commission.refresh_from_db()
        self.assertEqual(commission.status, models.Commission.Status.PARTIALLY_PAID)
        res = self.client.post("/crm/api/payments/", {"direction": "OUT", "user": self.agent2.pk, "amount": "999999", "paid_at": timezone.now().isoformat(), "allocations": [{"commission_share": share.pk, "amount": "999999"}]}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_assignment_waiting_period(self):
        case = self.make_case()
        self.auth(self.manager)
        self.client.post(f"/crm/api/property-cases/{case.pk}/accept_lead/", {}, format="json")
        res = self.client.post(f"/crm/api/property-cases/{case.pk}/assign/", {"assigned_to": self.agent.pk, "due_at": (timezone.now() + timedelta(days=5)).isoformat()}, format="json")
        self.assertEqual(res.status_code, 200)
        res = self.client.post(f"/crm/api/property-cases/{case.pk}/assign/", {"assigned_to": self.agent2.pk, "due_at": (timezone.now() + timedelta(days=5)).isoformat()}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_listing_review_endpoints_removed(self):
        self.auth(self.admin)
        res = self.client.post("/listings/api/listings/1/approve/", {}, format="json")
        self.assertIn(res.status_code, (404, 410))
