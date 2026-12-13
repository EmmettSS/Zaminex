from unittest.mock import patch
from django.core.exceptions import ValidationError
from apps.basics.models import DealTypeVersion
from apps.basics.version_usage import usage_for_version
from django.test import TestCase
from . import test_unranged_appraisal_supply as fixtures


class UnrangedUsedVersionTests(TestCase):
    setUp = fixtures.UnrangedAppraisalSupplyTests.setUp
    grant = fixtures.UnrangedAppraisalSupplyTests.grant
    create = fixtures.UnrangedAppraisalSupplyTests.create
    instruction = fixtures.UnrangedAppraisalSupplyTests.instruction
    def test_creating_instruction_never_resaves_selected_version(self):
        before = list(DealTypeVersion.objects.order_by('pk').values())
        with patch.object(DealTypeVersion, 'save', side_effect=ValidationError('نسخه استفاده‌شده قابل بازنویسی نیست')):
            case = self.create()
        self.assertIsNotNone(self.instruction(case))
        self.assertEqual(list(DealTypeVersion.objects.order_by('pk').values()), before)

    def test_requirement_counts_as_usage_without_mutating_version(self):
        self.create()
        self.sale_version.refresh_from_db()
        metadata = usage_for_version(self.sale_version)
        self.assertTrue(metadata['has_been_used'])
        self.assertFalse(metadata['can_edit_in_place'])
        self.assertEqual(metadata['usage_counts']['unranged_appraisal_requirements'], 1)
        self.sale_version.rules = {'changed': True}
        with self.assertRaises(ValidationError):
            self.sale_version.save()

    def test_registration_reuses_legacy_used_version_without_normalizing_its_roles(self):
        import json
        from django.db import connection
        with connection.cursor() as cursor:
            cursor.execute('UPDATE basics_dealtypeversion SET has_been_used=%s, required_roles=%s WHERE id=%s',
                [True, json.dumps(['legacy_required_role']), self.sale_version.pk])
        before = list(DealTypeVersion.objects.order_by('pk').values())
        case = self.create()
        self.assertIsNotNone(self.instruction(case))
        self.assertEqual(list(DealTypeVersion.objects.order_by('pk').values()), before)
