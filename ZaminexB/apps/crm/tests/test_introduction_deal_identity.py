from apps.crm import models
from apps.crm.services.introduction_availability import with_introduction_state
from apps.listings.models import PropertyFile
from .test_inquiry_workflow import InquiryFlowBase


class IntroductionDealIdentityTests(InquiryFlowBase):
    fixture_listing_status = "DRAFT"
    def setUp(self):
        super().setUp()
        self.inquiry = models.Inquiry.objects.create(contact=self.buyer,created_by=self.agent2)
        self.sale = models.Introduction.objects.create(inquiry=self.inquiry, property_file=self.listing)

    def offer(self, deal_type, version):
        return PropertyFile.objects.create(property=self.property, deal_type=deal_type,
            deal_type_version=version, title="عرضه آزمایشی", created_by=self.agent2,
            assigned_to=self.agent2, status="DRAFT", publish_channel="WEBSITE")

    def test_different_transaction_on_same_property_does_not_supersede(self):
        rental = self.offer(self.rent_type, self.rent_version)
        other = models.Introduction.objects.create(inquiry=self.inquiry, property_file=rental)
        rows = list(with_introduction_state(models.Introduction.objects.filter(pk__in=[self.sale.pk, other.pk])))
        self.assertFalse(any(row._superseded or row._open_peer for row in rows))

    def test_same_property_and_transaction_supersedes_across_listing_ids(self):
        self.sale.status = "CLOSED"
        self.sale.save(update_fields=["status"])
        PropertyFile.objects.filter(pk=self.listing.pk).update(status="ARCHIVED")
        replacement = self.offer(self.deal_type, self.sale_version)
        latest = models.Introduction.objects.create(inquiry=self.inquiry, property_file=replacement)
        row = with_introduction_state(models.Introduction.objects.all()).get(pk=self.sale.pk)
        self.assertTrue(row._superseded)
        self.assertTrue(row._open_peer)
        self.assertFalse(with_introduction_state(models.Introduction.objects.all()).get(pk=latest.pk)._superseded)

    def test_newer_offer_for_another_inquiry_does_not_supersede(self):
        peer = models.Inquiry.objects.create(contact=self.buyer,created_by=self.agent2)
        models.Introduction.objects.create(inquiry=peer, property_file=self.listing)
        self.assertFalse(with_introduction_state(models.Introduction.objects.all()).get(pk=self.sale.pk)._superseded)
