from unittest.mock import patch
from django.db import transaction
from django.utils import timezone
from apps.accounts.models import SmsProviderSettings
from apps.crm import models
from apps.crm.services.sms_notifications import process_pending, payload
from .test_inquiry_workflow import InquiryFlowBase


class ListingOwnerSmsTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        config = SmsProviderSettings.get_solo()
        config.notification_enabled = True
        config.save()

    def create_listing(self, status='DRAFT'):
        listing = type(self.listing).objects.get(pk=self.listing.pk)
        # Respect the existing one-nonarchived-file-per-property/deal constraint.
        type(listing).objects.filter(property_id=listing.property_id, deal_type_id=listing.deal_type_id).update(status='ARCHIVED')
        listing.pk = None
        listing.version = 1
        listing.first_publication_recorded_at = None
        listing.status = status
        listing.save()
        return listing

    def test_only_publication_queues_once_without_network(self):
        with patch('apps.crm.services.sms_notifications.send_notification') as send:
            draft = self.create_listing()
            self.assertFalse(models.SmsNotification.objects.filter(kind='listing').exists())
            draft.status = 'ACTIVE'
            draft.save()
            draft.title = 'عنوان ویرایش شده'
            draft.save()
            for status in ('ACTIVE', 'PAUSED', 'ACTIVE'):
                draft.status = status
                draft.save()
            active = self.create_listing('ACTIVE')
        send.assert_not_called()
        rows = models.SmsNotification.objects.filter(kind='listing')
        self.assertEqual(rows.count(), 2)
        self.assertEqual(set(rows.values_list('subject_id', flat=True)), {draft.pk, active.pk})
        self.assertEqual(payload(rows.get(subject_id=draft.pk))['TITLE'], draft.deal_type.display_name)

    def test_rollback_removes_new_listing_and_queue(self):
        try:
            with transaction.atomic():
                listing = self.create_listing('ACTIVE')
                pk = listing.pk
                raise ValueError()
        except ValueError:
            pass
        self.assertFalse(type(self.listing).objects.filter(pk=pk).exists())
        self.assertFalse(models.SmsNotification.objects.filter(kind='listing').exists())

    def test_departed_owner_is_not_sent_and_new_owner_does_not_receive_old_event(self):
        self.create_listing('ACTIVE')
        models.PropertyParty.objects.filter(property=self.property).update(ended_at=timezone.now())
        models.PropertyParty.objects.create(property=self.property, contact=self.buyer, role='OWNER')
        with patch('apps.crm.services.sms_notifications.send_notification') as send:
            process_pending()
        send.assert_not_called()
        self.assertEqual(models.SmsNotification.objects.get(kind='listing').error_code, 'stale_event')

    def test_disabled_publication_is_not_retroactive(self):
        config = SmsProviderSettings.get_solo()
        config.notification_enabled = False
        config.save()
        listing = self.create_listing('ACTIVE')
        config.notification_enabled = True
        config.save()
        listing.status = 'ACTIVE'
        listing.save()
        self.assertFalse(models.SmsNotification.objects.filter(kind='listing').exists())

    def test_partial_save_cannot_publish_persisted_draft(self):
        type(self.listing).objects.filter(pk=self.listing.pk).update(first_publication_recorded_at=None, status='DRAFT')
        self.listing.refresh_from_db()
        self.listing.title = 'فقط ویرایش'
        self.listing.save(update_fields=['title'])
        self.listing.status = 'ACTIVE'
        self.listing.save(update_fields=['title'])
        self.assertFalse(models.SmsNotification.objects.filter(kind='listing').exists())

    def test_owner_phone_duplicate_is_one_message_and_representative_excluded(self):
        other = models.Contact.objects.create(full_name='مالک دوم آزمایشی', created_by=self.agent)
        models.ContactPhone.objects.bulk_create([models.ContactPhone(contact=other, phone='09121111111', normalized_phone='09121111111')])
        models.PropertyParty.objects.create(property=self.property, contact=other, role='OWNER')
        models.PropertyParty.objects.create(property=self.property, contact=self.buyer, role='REPRESENTATIVE')
        self.create_listing('ACTIVE')
        self.assertEqual(models.SmsNotification.objects.filter(kind='listing').count(), 1)

    def test_worker_sends_after_publication_and_preserves_title(self):
        listing = self.create_listing()
        with patch('apps.crm.services.sms_notifications.send_notification') as send:
            process_pending()
        send.assert_not_called()
        listing.status = 'ACTIVE'
        listing.save()
        listing.title = 'عنوان بعدی'
        listing.save(update_fields=['title'])
        with patch('apps.crm.services.sms_notifications.send_notification', return_value='smsir') as send:
            process_pending()
        self.assertEqual(send.call_count, 1)
        self.assertEqual(send.call_args.args[2], 'listing')
        self.assertEqual(send.call_args.args[3]['TITLE'], listing.deal_type.display_name)

    def test_general_manager_can_configure_both_templates(self):
        self.auth(self.gm)
        response = self.client.patch('/crm/api/sms-settings/current/', {'smsir_listing_template_id': '123', 'smsir_negotiation_template_id': '456', 'notification_public_base_url':'https://example.test'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['smsir_listing_template_id'], '123')
        self.assertEqual(response.data['smsir_negotiation_template_id'], '456')
        self.auth(self.agent)
        self.assertEqual(self.client.patch('/crm/api/sms-settings/current/', {'smsir_negotiation_template_id':'777'}, format='json').status_code, 403)

    def test_pending_event_bound_to_original_property(self):
        listing = self.create_listing('ACTIVE')
        row = models.SmsNotification.objects.get(kind='listing')
        from apps.crm.services.sms_notifications import _is_current
        from apps.properties.models import Property
        another = Property.objects.create(title='ملک دوم آزمایشی', internal_code='SMS-OTHER', consultant=self.agent, area=100)
        type(listing).objects.filter(pk=listing.pk).update(property=another)
        self.assertFalse(_is_current(row))
