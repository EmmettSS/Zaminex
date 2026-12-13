from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth.models import Group, Permission
from django.core.exceptions import PermissionDenied, ValidationError
from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import User
from apps.crm.serializers import PropertyCaseSerializer
from apps.crm.services import supply_workflow as workflow
from apps.crm.tests import test_supply_lifecycle as lifecycle


class ManagerAppraisalFinalizeTests(TestCase):
    setUp = lifecycle.SupplyLifecycleIntegrationTests.setUp

    def test_each_company_manager_can_finalize_expired_case_without_becoming_appraiser(self):
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.crm.views import PropertyCaseViewSet
        for role in ("ADMIN", "GENERAL_MANAGER", "INTERNAL_MANAGER"):
            with self.subTest(role=role):
                manager = User.objects.create_user(username=f"finalize-{role} آزمایشی", role=role)
                # Reuse the fixture in a savepoint so each role completes a real active cycle.
                from django.db import transaction
                with transaction.atomic():
                    self.case.refresh_from_db()
                    self.case.due_at = timezone.now() - timedelta(days=1)
                    self.case.save(update_fields=["due_at"])
                    caps = PropertyCaseSerializer(context={"request": SimpleNamespace(user=manager)}).get_capabilities(self.case)
                    self.assertTrue(caps["can_finalize"])
                    request = APIRequestFactory().post("/", {"version": self.case.version}, format="json")
                    force_authenticate(request, manager)
                    response = PropertyCaseViewSet.as_view({"post": "finalize_appraisal"})(request, pk=self.case.pk)
                    self.assertEqual(response.status_code, 201, response.data)
                    self.case.refresh_from_db(); self.task.refresh_from_db(); self.prop.refresh_from_db()
                    self.assertEqual(self.case.status, "COMPLETED")
                    self.assertEqual(self.case.completed_by_id, manager.pk)
                    self.assertEqual(self.case.assigned_to_id, self.agent.pk)
                    self.assertEqual(self.prop.consultant_id, self.agent.pk)
                    self.assertEqual(self.task.status, "COMPLETED")
                    self.assertIsNotNone(self.case.cycles.get(number=self.case.appraisal_cycle).completed_at)
                    transaction.set_rollback(True)

    def test_incomplete_data_cannot_be_completed_by_manager(self):
        self.prop.address = ""
        self.prop.save(update_fields=["address"])
        with self.assertRaises(ValidationError):
            workflow.submit_property_for_review(self.case, self.admin, {"version": self.case.version})
        self.case.refresh_from_db()
        self.assertEqual(self.case.status, "ACTIVE")

    def test_revoked_permission_denies_completion_and_capability(self):
        manager = User.objects.create_user(username="finalize-revoked آزمایشی", role="INTERNAL_MANAGER")
        Group.objects.get(name="INTERNAL_MANAGER").permissions.remove(Permission.objects.get(codename="case.appraise"))
        with self.assertRaises(PermissionDenied):
            workflow.submit_property_for_review(self.case, manager, {"version": self.case.version})
        self.assertFalse(PropertyCaseSerializer(context={"request": SimpleNamespace(user=manager)}).get_capabilities(self.case)["can_finalize"])

    def test_completed_case_cannot_be_finalized_twice(self):
        workflow.submit_property_for_review(self.case, self.agent, {"version": self.case.version})
        self.case.refresh_from_db()
        version, completed_at = self.case.version, self.case.completed_at
        with self.assertRaises(ValidationError):
            workflow.submit_property_for_review(self.case, self.admin, {"version": version})
        self.case.refresh_from_db()
        self.assertEqual((self.case.version, self.case.completed_at), (version, completed_at))

    def test_other_appraiser_is_still_denied(self):
        with self.assertRaises(PermissionDenied):
            workflow.submit_property_for_review(self.case, self.other, {"version": self.case.version})

    def test_locked_contract_cannot_be_completed_by_manager(self):
        with patch.object(workflow, "case_has_locked_contract", return_value=True):
            with self.assertRaises(ValidationError):
                workflow.submit_property_for_review(self.case, self.admin, {"version": self.case.version})

    def test_closed_cancelled_and_duplicate_cases_cannot_be_completed(self):
        for status in ("CLOSED", "CANCELLED", "DUPLICATE"):
            with self.subTest(status=status):
                self.case.status = status
                self.case.save(update_fields=["status"])
                with self.assertRaises(ValidationError):
                    workflow.submit_property_for_review(self.case, self.admin, {"version": self.case.version})
                caps = PropertyCaseSerializer(context={"request": SimpleNamespace(user=self.admin)}).get_capabilities(self.case)
                self.assertFalse(caps["can_finalize"])
                self.assertFalse(caps["can_edit_appraisal"])

    def test_range_manager_does_not_gain_company_manager_completion_authority(self):
        manager = User.objects.create_user(username="range-finalize آزمایشی", role="RANGE_MANAGER")
        self.range.managers.add(manager)
        with self.assertRaises(PermissionDenied):
            workflow.submit_property_for_review(self.case, manager, {"version": self.case.version})
