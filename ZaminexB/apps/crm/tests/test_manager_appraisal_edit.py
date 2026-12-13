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


class ManagerAppraisalEditTests(TestCase):
    setUp = lifecycle.SupplyLifecycleIntegrationTests.setUp

    def save(self, user):
        self.case.refresh_from_db()
        return workflow.save_workspace(self.case, user, {
            "version": self.case.version, "area": 125,
            "report_text": "گزارش اصلاح‌شده آزمایشی",
        })

    def test_company_managers_correct_active_or_completed_and_cannot_edit_disabled_cases(self):
        for role in ("ADMIN", "GENERAL_MANAGER", "INTERNAL_MANAGER"):
            manager = User.objects.create_user(username=f"edit-{role} آزمایشی", role=role)
            for status in ("ACTIVE", "COMPLETED", "CLOSED", "CANCELLED", "DUPLICATE"):
                with self.subTest(role=role, status=status):
                    self.case.status = status
                    self.case.due_at = timezone.now() - timedelta(days=1)
                    self.case.save(update_fields=["status", "due_at"])
                    before = (self.case.assigned_to_id, self.case.case_owner_id, self.case.acceptance_status, self.case.completed_at)
                    old_area, old_version = self.prop.area, self.case.version
                    if status in ("CLOSED", "CANCELLED", "DUPLICATE"):
                        with self.assertRaises(ValidationError):
                            self.save(manager)
                    else:
                        self.save(manager)
                    self.case.refresh_from_db()
                    self.prop.refresh_from_db()
                    self.assertEqual(self.prop.area, old_area if status in ("CLOSED", "CANCELLED", "DUPLICATE") else 125)
                    if status in ("CLOSED", "CANCELLED", "DUPLICATE"):
                        self.assertEqual(self.case.version, old_version)
                        caps = PropertyCaseSerializer(context={"request": SimpleNamespace(user=manager)}).get_capabilities(self.case)
                        self.assertFalse(caps["can_edit_appraisal"])
                    self.assertEqual(self.case.status, status)
                    self.assertEqual((self.case.assigned_to_id, self.case.case_owner_id, self.case.acceptance_status, self.case.completed_at), before)

    def test_pending_review_and_completed_property_remain_in_the_same_state(self):
        self.case.status = "COMPLETED"
        self.case.save(update_fields=["status"])
        self.prop.review_status = "PENDING"
        self.prop.save(update_fields=["review_status"])
        self.save(self.admin)
        self.prop.refresh_from_db()
        self.assertEqual(self.prop.review_status, "PENDING")
        workflow.ensure_property_edit_access(self.prop, self.admin)

    def test_manager_can_edit_and_finalize_an_expired_active_case(self):
        self.case.due_at = timezone.now() - timedelta(days=1)
        self.case.save(update_fields=["due_at"])
        serializer = PropertyCaseSerializer(context={"request": SimpleNamespace(user=self.admin)})
        caps = serializer.get_capabilities(self.case)
        self.assertTrue(caps["can_edit_appraisal"])
        self.assertTrue(caps["can_finalize"])

    def test_permission_revocation_denies_manager_edits(self):
        manager = User.objects.create_user(username="edit-revoked آزمایشی", role="INTERNAL_MANAGER")
        group = Group.objects.get(name="INTERNAL_MANAGER")
        group.permissions.remove(Permission.objects.get(codename="property.edit"))
        with self.assertRaises(PermissionDenied):
            self.save(manager)
        serializer = PropertyCaseSerializer(context={"request": SimpleNamespace(user=manager)})
        self.assertFalse(serializer.get_capabilities(self.case)["can_edit_appraisal"])

    def test_agent_cannot_edit_another_appraisers_case_or_an_expired_case(self):
        with self.assertRaises(PermissionDenied):
            self.save(self.other)
        self.case.due_at = timezone.now() - timedelta(days=1)
        self.case.save(update_fields=["due_at"])
        with self.assertRaises(ValidationError):
            self.save(self.agent)

    def test_locked_contract_still_blocks_manager_and_preserves_data(self):
        with patch.object(workflow, "case_has_locked_contract", return_value=True):
            with self.assertRaises(ValidationError):
                self.save(self.admin)
        self.prop.refresh_from_db()
        self.assertEqual(self.prop.area, 100)

    def test_correction_preserves_approval_task_and_archived_reports(self):
        self.prop.review_status = "APPROVED"
        self.prop.save(update_fields=["review_status"])
        appraisal = self.case.appraisal
        appraisal.archived_reports = [{"report_text": "گزارش پیشین آزمایشی"}]
        appraisal.save(update_fields=["archived_reports"])
        self.save(self.admin)
        self.prop.refresh_from_db()
        self.task.refresh_from_db()
        appraisal.refresh_from_db()
        self.assertEqual(self.prop.review_status, "APPROVED")
        self.assertEqual(self.task.status, "IN_PROGRESS")
        self.assertEqual(appraisal.archived_reports, [{"report_text": "گزارش پیشین آزمایشی"}])
        self.assertEqual(appraisal.updated_by_id, self.admin.pk)

    def test_stale_version_does_not_overwrite_a_correction(self):
        version = self.case.version
        self.save(self.admin)
        with self.assertRaises(workflow.CaseVersionConflict):
            workflow.save_workspace(self.case, self.admin, {"version": version, "area": 999})
        self.prop.refresh_from_db()
        self.assertEqual(self.prop.area, 125)

    def test_inactive_manager_and_missing_appraisal_permission_are_denied(self):
        manager = User.objects.create_user(username="edit-inactive آزمایشی", role="INTERNAL_MANAGER", is_active=False)
        with self.assertRaises(PermissionDenied):
            self.save(manager)
        manager.is_active = True
        manager.save(update_fields=["is_active"])
        Group.objects.get(name="INTERNAL_MANAGER").permissions.remove(Permission.objects.get(codename="case.appraise"))
        with self.assertRaises(PermissionDenied):
            self.save(User.objects.get(pk=manager.pk))

    def test_completed_case_api_accepts_correction_without_changing_lifecycle(self):
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.crm.views import PropertyCaseViewSet
        self.case.status = "COMPLETED"
        self.case.save(update_fields=["status"])
        request = APIRequestFactory().post("/", {"version": self.case.version, "area": 130}, format="json")
        force_authenticate(request, self.admin)
        response = PropertyCaseViewSet.as_view({"post": "save_workspace"})(request, pk=self.case.pk)
        self.assertEqual(response.status_code, 200, response.data)
        self.case.refresh_from_db()
        self.assertEqual(self.case.status, "COMPLETED")
        self.assertTrue(response.data["can_edit_appraisal"])

    def test_direct_property_update_allows_manager_in_pending_review(self):
        from rest_framework.test import APIRequestFactory, force_authenticate
        from apps.properties.views import PropertyViewSet
        self.prop.review_status = "PENDING"
        self.prop.save(update_fields=["review_status"])
        request = APIRequestFactory().patch("/", {"area": 135}, format="json")
        force_authenticate(request, self.admin)
        response = PropertyViewSet.as_view({"patch": "partial_update"})(request, pk=self.prop.pk)
        self.assertEqual(response.status_code, 200, response.data)
        self.prop.refresh_from_db()
        self.assertEqual(self.prop.area, 135)
        self.assertEqual(self.prop.review_status, "PENDING")

    def test_real_completed_cycle_and_its_snapshot_are_not_reopened(self):
        workflow.submit_property_for_review(self.case, self.agent, {"version": self.case.version})
        self.case.refresh_from_db()
        completed_at = self.case.completed_at
        cycles = list(self.case.cycles.values())
        self.save(self.admin)
        self.case.refresh_from_db()
        self.task.refresh_from_db()
        self.assertEqual(self.case.status, "COMPLETED")
        self.assertEqual(self.case.completed_at, completed_at)
        self.assertEqual(list(self.case.cycles.values()), cycles)
        self.assertEqual(self.task.status, "COMPLETED")

    def test_manager_correction_does_not_accept_a_pending_assignment(self):
        self.case.acceptance_status = "PENDING"
        self.case.due_at = None
        self.case.save(update_fields=["acceptance_status", "due_at"])
        self.save(self.admin)
        self.case.refresh_from_db()
        self.assertEqual(self.case.acceptance_status, "PENDING")
        self.assertIsNone(self.case.due_at)
