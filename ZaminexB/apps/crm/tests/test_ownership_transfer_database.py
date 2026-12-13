"""PostgreSQL integration coverage; never points tests at the product database."""
from copy import deepcopy
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.crm import models
from apps.crm.services.inquiry_workflow import finalize_contract, sign_contract
from apps.crm.services.ownership_transfer import save_transfer_plan, property_ownership_history
from apps.listings.models import PropertyFile
from apps.listings.supply import available_supply
from .test_inquiry_workflow import InquiryFlowBase


class OwnershipDatabaseTests(InquiryFlowBase):
    def make_contract(self, listing=None):
        listing = listing or self.listing
        version = listing.deal_type_version
        inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent2, assigned_to=self.agent2, sales_range=self.scope)
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=listing, introduced_by=self.agent2)
        deal = models.Deal.objects.create(introduction=intro, inquiry=inquiry, property_file=listing, assigned_to=self.agent2, deal_type_version=version, stage="CONTRACT")
        contract = models.Contract.objects.create(deal=deal, created_by=self.gm, deal_type_version=version, terms_schema_snapshot=deepcopy(version.terms_schema), terms_snapshot={"sale_price": 900000} if version.behavior_snapshot["ownership"]["enabled"] else {"deposit": 500000, "monthly_rent": 1000}, details_schema_snapshot={"sections": [], "party_fields": [], "layout": {"sections": []}})
        roles = tuple(r["code"] for r in version.behavior_snapshot["roles"])
        for contact, role in ((self.owner, roles[0]), (self.buyer, roles[1])):
            party = models.ContractParty.objects.create(contract=contract, contact=contact, party_role=role, identity_snapshot={"full_name": contact.full_name})
            models.ContractSignature.objects.create(contract_party=party)
        return contract

    def plan_and_sign(self, contract, share="50"):
        models.PropertyParty.objects.filter(property=self.property, contact=self.owner, role="OWNER").update(share_percent=100)
        contract = save_transfer_plan(contract.pk, self.gm, {"version": contract.version, "transfers": [{"from_party": contract.parties.get(contact=self.owner).pk, "to_party": contract.parties.get(contact=self.buyer).pk, "share_percent": share}]})
        with transaction.atomic():
            for party in contract.parties.all():
                sign_contract(contract.pk, self.gm, {"contract_party": party.pk,"version":contract.version})
                contract.refresh_from_db()
        contract.refresh_from_db()
        return contract

    def finalize(self, contract):
        contract.refresh_from_db()
        return finalize_contract(contract.pk,self.gm,{"version":contract.version})

    def test_partial_sale_is_atomic_idempotent_and_preserves_contract_snapshot(self):
        contract = self.plan_and_sign(self.make_contract())
        identities = list(contract.parties.values_list("identity_snapshot", flat=True))
        self.finalize(contract)
        self.finalize(contract)
        self.assertEqual(dict(models.PropertyParty.objects.filter(property=self.property, role="OWNER", ended_at__isnull=True).values_list("contact_id", "share_percent")), {self.owner.pk: Decimal("50"), self.buyer.pk: Decimal("50")})
        self.assertEqual(list(contract.parties.values_list("identity_snapshot", flat=True)), identities)
        self.assertEqual(len(property_ownership_history(self.property.pk)), 1)
        self.assertEqual(property_ownership_history(self.property.pk)[0]["contract_number"], contract.contract_number)

    def test_sale_archives_old_files_and_allows_a_fresh_rental_for_staff(self):
        old_rental = PropertyFile.objects.create(property=self.property, deal_type=self.rent_type, deal_type_version=self.rent_version, terms={"deposit": 500000, "monthly_rent": 1000}, title="اجاره قدیمی آزمایشی", publish_channel="WEBSITE", created_by=self.agent2, status="ACTIVE")
        contract = self.plan_and_sign(self.make_contract(), "100")
        self.finalize(contract)
        self.listing.refresh_from_db(); old_rental.refresh_from_db()
        self.assertEqual(self.listing.status, "ARCHIVED")
        self.assertEqual(old_rental.status, "ARCHIVED")
        with self.assertRaises(ValidationError):
            old_rental.transition_to("DRAFT")
        new = PropertyFile.objects.create(property=self.property, deal_type=self.rent_type, deal_type_version=self.rent_version, terms={"deposit": 500000, "monthly_rent": 1000}, title="اجاره تازه آزمایشی", publish_channel="WEBSITE", created_by=self.agent2, status="ACTIVE")
        self.assertNotEqual(new.pk, old_rental.pk)
        self.assertEqual(new.status, "ACTIVE")
        self.assertTrue(available_supply(PropertyFile.objects.filter(pk=new.pk)).exists())
        self.assertFalse(models.PropertyParty.objects.filter(property=self.property, contact=self.owner, role="OWNER", ended_at__isnull=True).exists())

    def test_unknown_shares_signed_plan_changes_and_stale_versions_are_rejected(self):
        contract = self.make_contract()
        data = {"version":contract.version,"transfers":[{"from_party":contract.parties.get(contact=self.owner).pk,"to_party":contract.parties.get(contact=self.buyer).pk,"share_percent":"50"}]}
        with self.assertRaises(ValidationError):
            save_transfer_plan(contract.pk, self.gm, data)
        contract = self.plan_and_sign(contract)
        contract.refresh_from_db()
        with self.assertRaises(ValidationError):
            save_transfer_plan(contract.pk, self.gm, {**data,"version":contract.version})

    def test_missing_or_changed_ownership_rolls_back_finalization(self):
        contract = self.plan_and_sign(self.make_contract())
        models.PropertyParty.objects.filter(property=self.property, contact=self.owner, role="OWNER").update(share_percent=60)
        with self.assertRaises(ValidationError):
            self.finalize(contract)
        contract.refresh_from_db();self.listing.refresh_from_db()
        self.assertEqual(contract.status,"SIGNING")
        self.assertEqual(self.listing.status,"ACTIVE")
        self.assertFalse(property_ownership_history(self.property.pk))

    def test_non_sale_contracts_do_not_modify_ownership(self):
        rental = PropertyFile.objects.create(property=self.property, deal_type=self.rent_type, deal_type_version=self.rent_version, terms={"deposit": 500000, "monthly_rent": 1000}, title="اجاره آزمایشی", publish_channel="WEBSITE", created_by=self.agent2, status="ACTIVE")
        contract = self.make_contract(rental)
        before = list(models.PropertyParty.objects.filter(property=self.property).values())
        contract.parties.update(identity_snapshot={"full_name":"طرف آزمایشی"})
        models.ContractSignature.objects.filter(contract_party__contract=contract).update(status="SIGNED")
        self.finalize(contract)
        self.assertEqual(list(models.PropertyParty.objects.filter(property=self.property).values()),before)
        self.assertEqual(property_ownership_history(self.property.pk),[])

    def test_transfer_endpoint_is_manager_only_and_get_does_not_write(self):
        contract = self.make_contract()
        self.auth(self.agent2)
        response = self.client.post(f"/crm/api/contracts/{contract.pk}/ownership-plan/", {"version":contract.version,"transfers":[]},format="json")
        self.assertIn(response.status_code,(403,404))
        self.auth(self.gm)
        before = deepcopy(contract.content_history)
        self.client.get(f"/crm/api/contracts/{contract.pk}/")
        contract.refresh_from_db()
        self.assertEqual(contract.content_history,before)

    def test_legacy_signed_sale_can_explicitly_reopen_and_obtain_new_signatures(self):
        from apps.crm.services.ownership_transfer import reopen_transfer_plan
        contract=self.make_contract()
        models.ContractSignature.objects.filter(contract_party__contract=contract).update(status="SIGNED",signed_at=timezone.now(),recorded_by=self.gm)
        contract.status="SIGNING";contract.save()
        reopened=reopen_transfer_plan(contract.pk,self.gm,{"version":contract.version,"reason":"بازبینی درصدهای آزمایشی"})
        self.assertEqual(reopened.status,"DRAFT")
        self.assertTrue(all(s.status=="PENDING" for s in models.ContractSignature.objects.filter(contract_party__contract=contract)))
        old=[e for e in reopened.content_history if e.get("action")=="ownership_reopen"][0]
        self.assertTrue(all(s["status"]=="SIGNED" for s in old["signatures"]))
        self.assertFalse(property_ownership_history(self.property.pk))
        contract=self.plan_and_sign(reopened)
        self.finalize(contract)
        self.assertEqual(len(property_ownership_history(self.property.pk)),1)

    def test_stale_signature_and_finalization_versions_are_rejected(self):
        contract=self.plan_and_sign(self.make_contract())
        from apps.crm.services.supply_workflow import CaseVersionConflict
        with self.assertRaises(CaseVersionConflict),transaction.atomic():
            finalize_contract(contract.pk,self.gm,{"version":contract.version-1})
        contract.refresh_from_db()
        self.assertEqual(contract.status,"SIGNING")

    def test_completed_files_cannot_be_sold_moved_or_reactivated_through_generic_api(self):
        contract=self.plan_and_sign(self.make_contract())
        self.finalize(contract)
        self.auth(self.gm)
        for action in ("sold","unarchive"):
            response=self.client.post(f"/listings/api/property-files/{self.listing.pk}/{action}/",{},format="json")
            self.assertEqual(response.status_code,400,response.content)
        self.listing.refresh_from_db()
        self.listing.status="SOLD"
        with self.assertRaises(ValidationError):
            self.listing.save()
        self.listing.refresh_from_db()
        self.assertEqual(self.listing.status,"ARCHIVED")

    def test_stale_owner_editor_cannot_overwrite_the_sale(self):
        from apps.properties.party_editor import save_parties
        from rest_framework.exceptions import ValidationError as ApiValidationError
        contract=self.plan_and_sign(self.make_contract())
        self.finalize(contract)
        with self.assertRaises(ApiValidationError):
            save_parties(self.property,[{"contact":self.owner.pk,"role":"OWNER","is_primary":True,"share_percent":100}],0)
        self.assertEqual(models.PropertyParty.objects.get(property=self.property,contact=self.buyer,role="OWNER").share_percent,50)
