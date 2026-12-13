from apps.common.test_deal_schemas import dynamic_version_fixture, versioned_listing_metadata
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone
from apps.common.testing import CRMAPIClient as APIClient

from apps.accounts.models import User
from apps.basics.models import DealType, DealTypeVersion
from apps.listings.models import Listing
from apps.properties.models import Property


class CrmListingReuseTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="reuse-gm", password="x", role="ADMIN"
        )
        self.deal_type = DealType.objects.create(
            name="reuse-sale", display_name="فروش"
        )
        self.version = dynamic_version_fixture(self.deal_type, 'SALE')
        self.property = Property.objects.create(
            title="ملک استفاده مجدد",
            internal_code="P-RU-1",
            consultant=self.admin,
            area=90,
            address="تهران",
            status=Property.Status.AVAILABLE,
            review_status=Property.ReviewStatus.APPROVED,
        )
        self.active_listing = Listing.objects.create(
            **versioned_listing_metadata(self.deal_type, sale_price=1000),
            property=self.property,
            deal_type=self.deal_type,
            title="آگهی فعال",
            publish_channel=Listing.PublishChannel.WEBSITE,
            created_by=self.admin,
            status=Listing.Status.ACTIVE,
            sale_price=Decimal("1000"),
        )
        self.archived_listing = Listing.objects.create(
            **versioned_listing_metadata(self.deal_type, sale_price=2000),
            property=self.property,
            deal_type=self.deal_type,
            title="آگهی بایگانی",
            publish_channel=Listing.PublishChannel.WEBSITE,
            created_by=self.admin,
            status=Listing.Status.ARCHIVED,
            sale_price=Decimal("2000"),
        )
        Listing.objects.filter(pk=self.archived_listing.pk).update(
            created_at=timezone.now()
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def _save_listing(self, price="3000"):
        return self.client.post(
            f"/crm/api/properties/{self.property.pk}/listings/",
            {
                "property": self.property.pk,
                "deal_type": self.deal_type.pk,
                "deal_type_version": self.version.pk,
                "terms": {"sale_price": price},
                "status": Listing.Status.ACTIVE,
            },
            format="json",
        )

    def test_save_listing_reuses_active_listing_instead_of_archived_one(self):
        response = self._save_listing()
        self.assertEqual(response.status_code, 200, response.content[:400])
        self.active_listing.refresh_from_db()
        self.archived_listing.refresh_from_db()
        self.assertEqual(self.active_listing.version, 2)
        self.assertEqual(self.active_listing.sale_price, Decimal("3000"))
        self.assertEqual(self.archived_listing.status, Listing.Status.ARCHIVED)
        self.assertEqual(
            Listing.objects.filter(
                property=self.property, deal_type=self.deal_type
            ).count(),
            2,
        )

    def test_save_listing_creates_new_listing_when_only_archived_exists(self):
        self.active_listing.status = Listing.Status.ARCHIVED
        self.active_listing.save(update_fields=["status"])
        response = self._save_listing()
        self.assertEqual(response.status_code, 200, response.content[:400])
        created = Listing.objects.get(pk=response.json()["id"])
        self.assertNotIn(created.pk, (self.active_listing.pk, self.archived_listing.pk))
        self.assertEqual(created.status, Listing.Status.ACTIVE)
        self.assertEqual(
            Listing.objects.filter(
                property=self.property,
                deal_type=self.deal_type,
                status=Listing.Status.ACTIVE,
            ).count(),
            1,
        )
