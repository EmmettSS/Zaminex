from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase
from apps.crm.services import appraisal_supply as service


class CompletedSupplyPreparationTests(SimpleTestCase):
    def test_prepares_only_confirmed_case_range(self):
        case=SimpleNamespace(pk=7,status='COMPLETED',resulting_property_id=9,sales_range_id=3,created_by_id=4,assigned_to_id=4)
        with patch.object(service,'appraisal_supply_options',return_value=[{'id':2,'ranges':[{'id':3}]}]), patch.object(service,'create_selected_appraisal_supply',return_value={'id':8}) as create:
            self.assertEqual(service.prepare_completed_appraisal_supply(case,'actor'),{'id':8})
            create.assert_called_once_with(7,'actor',deal_type_id=2,sales_range_id=3)

    def test_missing_property_or_unfinished_case_does_not_create(self):
        with patch.object(service,'create_selected_appraisal_supply') as create:
            for status,prop in [('ACTIVE',9),('COMPLETED',None)]:
                service.prepare_completed_appraisal_supply(SimpleNamespace(status=status,resulting_property_id=prop,sales_range_id=3),'actor')
            create.assert_not_called()

    def test_ambiguous_or_ineligible_options_do_not_create(self):
        case=SimpleNamespace(pk=7,status='COMPLETED',resulting_property_id=9,sales_range_id=3,created_by_id=4,assigned_to_id=4)
        with patch.object(service,'create_selected_appraisal_supply') as create:
            for options in [[],[{'id':2,'ranges':[{'id':4}]}],[{'id':2,'ranges':[{'id':3}]},{'id':5,'ranges':[{'id':3}]}]]:
                with patch.object(service,'appraisal_supply_options',return_value=options):
                    service.prepare_completed_appraisal_supply(case,'actor')
            create.assert_not_called()
