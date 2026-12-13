"""Single-responsible-person contract, without a database connection."""
from django.test import SimpleTestCase
from django.core.exceptions import ValidationError
from apps.crm.services import supply_workflow as workflow


class SingleCaseOwnerPayloadTests(SimpleTestCase):
    def test_owner_only_is_accepted_for_new_clients(self):
        self.assertEqual(workflow.case_responsible_id({'case_owner': '7'}), 7)

    def test_legacy_appraiser_only_is_still_accepted(self):
        self.assertEqual(workflow.case_responsible_id({'assigned_to': 7}), 7)

    def test_equal_legacy_fields_are_accepted(self):
        self.assertEqual(workflow.case_responsible_id({'case_owner': '7', 'assigned_to': 7}), 7)

    def test_conflicting_fields_are_rejected(self):
        with self.assertRaises(ValidationError):
            workflow.case_responsible_id({'case_owner': 7, 'assigned_to': 8})

    def test_conflict_with_explicit_service_target_is_rejected(self):
        with self.assertRaises(ValidationError):
            workflow.case_responsible_id({'case_owner': 8}, target_id=7)

    def test_empty_selection_is_absent(self):
        self.assertIsNone(workflow.case_responsible_id({'assigned_to': '', 'case_owner': None}))

    def test_invalid_identifier_has_validation_error(self):
        for value in ('bad', True, 0, -1, 1.2):
            with self.subTest(value=value), self.assertRaises(ValidationError):
                workflow.case_responsible_id({'case_owner': value})
