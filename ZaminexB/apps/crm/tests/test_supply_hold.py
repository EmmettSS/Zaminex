from django.core.exceptions import ValidationError
from apps.listings.explorer import active_property_file_queryset
from apps.listings.models import PropertyFile
from apps.listings.serializers import PropertyFileSerializer
from apps.crm.services.introduction_availability import introduction_state
from .test_inquiry_workflow import InquiryFlowBase
from apps.crm import models


class SupplyHoldTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        self.inquiry = self.create_accepted_inquiry()
        self.peer = self.create_accepted_inquiry()
        self.intro = models.Introduction.objects.create(inquiry=self.inquiry, property_file=self.listing)
        self.other_intro = models.Introduction.objects.create(inquiry=self.peer, property_file=self.listing)
        self.rental = PropertyFile.objects.create(property=self.property, deal_type=self.rent_type, deal_type_version=self.rent_version, title='اجاره آزمایشی', created_by=self.agent2, assigned_to=self.agent2, publish_channel='WEBSITE', deposit=100, monthly_rent=10, terms={'deposit': 100, 'monthly_rent': 10})
        self.deal = models.Deal.objects.create(inquiry=self.inquiry, property_file=self.listing, introduction=self.intro)

    def finalize_sale(self):
        from django.db import transaction
        from apps.crm.services.inquiry_workflow import finalize_contract, sign_contract
        from apps.crm.services.ownership_transfer import save_transfer_plan
        self.deal.stage = 'CONTRACT'
        self.deal.save(update_fields=['stage'])
        models.PropertyParty.objects.filter(property=self.property, role='OWNER').update(share_percent=100)
        contract = models.Contract.objects.create(deal=self.deal, created_by=self.gm,
            deal_type_version=self.sale_version, terms_snapshot={'sale_price': 1000000},
            terms_schema_snapshot=self.sale_version.terms_schema,
            details_schema_snapshot={'sections': [], 'party_fields': [], 'layout': {'sections': []}})
        parties = []
        for contact, role in [(self.owner, 'SELLER'), (self.buyer, 'BUYER')]:
            party = models.ContractParty.objects.create(contract=contract, contact=contact,
                party_role=role, identity_snapshot={'full_name': contact.full_name})
            models.ContractSignature.objects.create(contract_party=party)
            parties.append(party)
        with transaction.atomic():
            contract = save_transfer_plan(contract.pk, self.gm, {'version': contract.version,
                'transfers': [{'from_party': parties[0].pk, 'to_party': parties[1].pk, 'share_percent': '100'}]})
            for party in parties:
                sign_contract(contract.pk, self.gm, {'version': contract.version, 'contract_party': party.pk})
                contract.refresh_from_db()
            finalize_contract(contract.pk, self.gm, {'version': contract.version})
        contract.refresh_from_db()
        self.assertEqual(contract.status, 'FINALIZED')
        self.assertTrue(any(event.get('action') == 'ownership_transfer' for event in contract.content_history))
        return contract

    def test_negotiation_hides_all_types_without_changing_file_statuses(self):
        self.assertFalse(active_property_file_queryset().filter(property=self.property).exists())
        self.assertEqual(PropertyFileSerializer(self.rental).data['status'], 'ACTIVE')
        self.assertEqual(introduction_state(self.intro), 'NEGOTIATION')
        self.assertEqual(introduction_state(self.other_intro), 'UNAVAILABLE')
        self.deal.stage = 'LOST'
        self.deal.save(update_fields=['stage'])
        self.assertEqual(active_property_file_queryset().filter(property=self.property).count(), 2)
        self.listing.refresh_from_db()
        self.assertEqual(self.listing.status, 'ACTIVE')

    def test_contract_hides_all_types_and_manual_pause_stays_paused(self):
        self.deal.stage = 'CONTRACT'
        self.deal.save(update_fields=['stage'])
        self.assertFalse(active_property_file_queryset().filter(property=self.property).exists())
        self.deal.stage = 'LOST'
        self.deal.save(update_fields=['stage'])
        self.rental.status = 'PAUSED'
        self.rental.save(update_fields=['status'])
        self.assertEqual(list(active_property_file_queryset().filter(property=self.property).values_list('pk', flat=True)), [self.listing.pk])

    def test_supply_api_and_management_status_are_distinct_during_negotiation(self):
        self.auth(self.gm)
        response = self.client.get('/property-files/api/property-files/', {'status': 'ACTIVE'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], 2)
        response = self.client.get('/property-files/api/explore/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], 0)

    def test_own_case_can_read_details_but_other_case_and_anonymous_cannot(self):
        self.auth(self.gm)
        url = f'/property-files/api/property-files/explore/{self.listing.pk}/'
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.get(url, {'inquiry_id': self.inquiry.pk}).status_code, 200)
        self.assertEqual(self.client.get(url, {'inquiry_id': self.peer.pk}).status_code, 404)
        self.auth(self.agent)
        self.assertEqual(self.client.get(url, {'inquiry_id': self.inquiry.pk}).status_code, 403)
        self.client.force_authenticate(user=None)
        self.assertIn(self.client.get(url, {'inquiry_id': self.inquiry.pk}).status_code, (403, 404))

    def test_finalized_property_cannot_be_republished(self):
        self.finalize_sale()
        self.rental.refresh_from_db()
        self.assertEqual(self.rental.status, 'ARCHIVED')
        self.rental.status = 'ACTIVE'
        with self.assertRaises(ValidationError):
            self.rental.save(update_fields=['status'])
        self.rental.refresh_from_db()
        self.assertEqual(self.rental.status, 'ARCHIVED')
        self.assertFalse(active_property_file_queryset().filter(property=self.property).exists())

    def test_negotiation_visibility_setting_applies_to_all_types_and_other_cases(self):
        settings = models.WorkflowSettings.load()
        settings.hide_supply_during_negotiation = False
        settings.save()
        self.assertEqual(active_property_file_queryset().filter(property=self.property).count(), 2)
        self.assertEqual(introduction_state(models.Introduction.objects.get(pk=self.other_intro.pk)), 'AVAILABLE')
        self.assertEqual(introduction_state(models.Introduction.objects.get(pk=self.intro.pk)), 'NEGOTIATION')
        settings.hide_supply_during_negotiation = True
        settings.save()
        self.assertFalse(active_property_file_queryset().filter(property=self.property).exists())
        self.finalize_sale()
        settings.hide_supply_during_negotiation = False
        settings.save()
        self.assertFalse(active_property_file_queryset().filter(property=self.property).exists())

    def test_only_general_manager_can_change_visibility_setting(self):
        url = '/crm/api/workflow-settings/current/'
        self.auth(self.gm)
        response = self.client.patch(url, {'hide_supply_during_negotiation': False}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertFalse(self.client.get(url).data['hide_supply_during_negotiation'])
        self.auth(self.manager)
        self.assertEqual(self.client.patch(url, {'hide_supply_during_negotiation': True}, format='json').status_code, 403)
        self.assertFalse(models.WorkflowSettings.load().hide_supply_during_negotiation)
