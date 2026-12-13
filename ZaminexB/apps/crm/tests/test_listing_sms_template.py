from types import SimpleNamespace
from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.test import SimpleTestCase

from apps.crm.listing_sms_template import render_listing_sms_title, validate_listing_sms_template
from apps.crm.serializers import WorkflowNotificationsSerializer


class ListingSmsTemplateTests(SimpleTestCase):
    def listing(self):
        prop = SimpleNamespace(property_type_ref=SimpleNamespace(name='apartment', display_name='آپارتمان'), area=120,
                               district=SimpleNamespace(display_name='محله آزمایشی'), neighborhood='قدیمی')
        return SimpleNamespace(property=prop, deal_type=SimpleNamespace(name='sale', display_name='فروش'), title='عنوان بلند ' * 100)

    def test_four_tags_and_short_title(self):
        listing = self.listing()
        self.assertEqual(render_listing_sms_title(listing, '#deal_type#'), 'فروش')
        self.assertEqual(render_listing_sms_title(listing, '#deal_type#، #property_type#، #area# متر، #region#'),
                         'فروش، آپارتمان، ۱۲۰ متر، محله آزمایشی')

    def test_missing_optional_references_use_property_values(self):
        listing = self.listing()
        listing.property.property_type_ref = None
        listing.property.get_property_type_display = lambda: 'زمین'
        listing.property.district = None
        self.assertEqual(render_listing_sms_title(listing, '#property_type# #region#'), 'زمین قدیمی')

    def test_rejects_blank_unknown_and_oversized_templates(self):
        for value in ('', ' ', '#title#', '#area', 'x' * 501):
            with self.subTest(value=value[:20]), self.assertRaises(ValidationError):
                validate_listing_sms_template(value)

    def test_serializer_accepts_template_and_rejects_unknown_tag(self):
        serializer = WorkflowNotificationsSerializer(data={'listing_sms_title_template': '#deal_type#'}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        serializer = WorkflowNotificationsSerializer(data={'listing_sms_title_template': '#title#'}, partial=True)
        self.assertFalse(serializer.is_valid())

    def test_queue_snapshots_rendered_title_for_all_owners(self):
        from apps.crm.services import sms_notifications as sms
        listing = self.listing()
        listing.pk, listing.property_id = 1, 2
        listing.first_publication_recorded_at = SimpleNamespace(isoformat=lambda: '2026-11-17')
        owners = [SimpleNamespace(contact=SimpleNamespace(number=number)) for number in ('09121111111', '09122222222')]
        with patch.object(sms.SmsProviderSettings, 'get_solo', return_value=SimpleNamespace(notification_enabled=True)), \
             patch.object(sms.models.WorkflowSettings, 'load', return_value=SimpleNamespace(listing_sms_title_template='#deal_type#')), \
             patch.object(sms.models.PropertyParty.objects, 'filter') as query, \
             patch.object(sms, 'contact_mobile', side_effect=lambda contact: contact.number), \
             patch.object(sms, '_queue') as queue:
            query.return_value.select_related.return_value.order_by.return_value = owners
            sms.queue_listing_publication(listing)
        self.assertEqual(queue.call_count, 2)
        self.assertTrue(all(call.args[4]['TITLE'] == 'فروش' for call in queue.call_args_list))
