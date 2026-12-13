from apps.crm import models
from apps.crm.serializers import InquiryPreferenceSerializer
from apps.crm.tests import test_inquiry_workflow as fixtures


class PreferenceBudgetSnapshotTests(fixtures.InquiryFlowBase):
    def test_saved_policy_is_read_only_and_available_after_version_archive(self):
        inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent)
        pref = models.InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.deal_type,
            deal_type_version=self.sale_version)
        self.sale_version.status = 'ARCHIVED'
        # Historical fixture: bypass immutability guard, never a product write path.
        from django.db.models import Model
        Model.save(self.sale_version, update_fields=['status'])
        data = InquiryPreferenceSerializer(pref).data
        self.assertIn('budget_policy', data)
        self.assertEqual(data['budget_policy']['financial_mapping'], self.sale_version.behavior_snapshot['financial_mapping'])
        self.assertEqual(data['budget_policy']['terms_schema'], self.sale_version.terms_schema)
        self.assertEqual(data['deal_type_name'], self.deal_type.display_name)
        serializer = InquiryPreferenceSerializer(data={'budget_policy': {'financial_mapping': {'deposit': 'fake'}}}, partial=True)
        self.assertTrue(serializer.is_valid())
        self.assertNotIn('budget_policy', serializer.validated_data)
