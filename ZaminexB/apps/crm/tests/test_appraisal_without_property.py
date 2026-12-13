from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.crm.tests import test_supply_lifecycle as lifecycle
from apps.crm.views import PropertyCaseViewSet


class AppraisalWithoutPropertyTests(TestCase):
    setUp = lifecycle.SupplyLifecycleIntegrationTests.setUp

    def test_initial_case_detail_and_assignment_do_not_require_a_property(self):
        self.case.appraisal.delete()
        self.case.resulting_property = None
        self.case.save(update_fields=["resulting_property"])
        for user in (self.admin, self.agent):
            with self.subTest(user=user.role):
                request = APIRequestFactory().get("/")
                force_authenticate(request, user)
                response = PropertyCaseViewSet.as_view({"get": "retrieve"})(request, pk=self.case.pk)
                self.assertEqual(response.status_code, 200, response.data)
                self.assertIsNone(response.data["resulting_property"])
                self.assertIsNone(response.data["resulting_property_detail"])

    def test_first_workspace_save_creates_the_property_before_detail_is_loaded(self):
        from apps.crm.services import supply_workflow
        from apps.properties.views import PropertyViewSet
        self.case.appraisal.delete()
        self.case.resulting_property = None
        self.case.save(update_fields=["resulting_property"])
        saved = supply_workflow.save_workspace(self.case, self.admin, {
            "version": self.case.version, "district": self.prop.district_id,
            "area": 125, "address": "نشانی آزمایشی نخستین کارشناسی",
            "report_text": "گزارش آزمایشی نخستین کارشناسی",
        })
        self.assertIsNotNone(saved.resulting_property_id)
        self.assertNotEqual(saved.resulting_property_id, self.prop.pk)
        request = APIRequestFactory().get("/")
        force_authenticate(request, self.admin)
        response = PropertyViewSet.as_view({"get": "retrieve"})(request, pk=saved.resulting_property_id)
        self.assertEqual(response.status_code, 200, response.data)
