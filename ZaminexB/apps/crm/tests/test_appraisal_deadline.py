from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase
from django.utils import timezone
from django.core.exceptions import ValidationError
from apps.crm import models
from apps.crm.services.supply_workflow import save_workspace, submit_property_for_review


class AppraisalDeadlineTests(SimpleTestCase):
    def setUp(self):
        super().setUp()
        # These unit tests substitute all persistence; lock ordering has real PostgreSQL tests.
        self.enterContext(patch("apps.basics.identifiers.lock_identifier_graph"))
        self.enterContext(patch("apps.crm.services.supply_workflow.require_permission"))

    def test_expired_case_blocks_save_and_submit_before_any_write(self):
        for operation in (save_workspace, submit_property_for_review):
            subject = models.PropertyRegistrationRequest(id=1, version=1, assigned_to_id=7, acceptance_status='ACCEPTED', lead_status='ACCEPTED', status='ACTIVE', due_at=timezone.now() - timedelta(seconds=1))
            with self.subTest(operation=operation.__name__), patch.object(models.PropertyRegistrationRequest.objects, 'select_for_update') as query:
                query.return_value.select_related.return_value.get.return_value = subject
                with self.assertRaisesMessage(ValidationError, 'مهلت کارشناسی'):
                    operation.__wrapped__(subject, SimpleNamespace(pk=7), {'version': 1})
