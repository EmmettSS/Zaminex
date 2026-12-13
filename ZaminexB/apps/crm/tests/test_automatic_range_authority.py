from types import SimpleNamespace as NS
from unittest.mock import Mock, patch
from django.test import SimpleTestCase
from apps.crm import services

class AutomaticRangeAuthorityTests(SimpleTestCase):
    def test_random_choice_only_uses_authorized_managers_and_reuses_the_selected_one(self):
        first,second,denied=NS(pk=33),NS(pk=34),NS(pk=35)
        chain=Mock();chain.filter.return_value.order_by.return_value=[first,second,denied]
        subject=NS(sales_range_id=9,sales_range=NS(managers=chain))
        with patch.object(services,'has_permission',side_effect=lambda user,permission:user.pk!=35), patch('secrets.choice',return_value=second) as choose:
            self.assertIs(services.automatic_range_authority(subject,'case.accept_lead'),second)
            self.assertIs(services.automatic_range_authority(subject,'case.assign'),second)
            choose.assert_called_once_with([first,second])
        chain.filter.assert_called_with(is_active=True)
        with patch.object(services,'has_permission',return_value=False), patch('secrets.choice') as choose:
            self.assertIsNone(services.automatic_range_authority(subject,'case.assign'))
            choose.assert_not_called()
        chain.filter.return_value.order_by.return_value=[]
        self.assertIsNone(services.automatic_range_authority(subject,'case.assign'))
        self.assertIsNone(services.automatic_range_authority(NS(sales_range_id=None),'case.assign'))
