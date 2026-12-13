from types import SimpleNamespace as NS
from unittest.mock import patch, Mock
from django.test import SimpleTestCase
from apps.crm.services import next_steps as service

class PendingCaseSupplyTests(SimpleTestCase):
    def listing(self, deposit='100', rent=None):
        schema={'fields':[{'key':k,'label':k,'type':'integer','required':True,'usage':'listing'} for k in ('d','r')], 'financial_mapping':{'deposit':'d','monthly_rent':'r'}}
        return NS(deal_type_version=NS(terms_schema=schema),terms={},deposit=deposit,monthly_rent=rent)

    def test_required_prices_follow_version_and_zero_counts_as_set(self):
        self.assertTrue(service.missing_required_supply_price(self.listing()))
        self.assertFalse(service.missing_required_supply_price(self.listing(rent=0)))
        self.assertTrue(service.missing_required_supply_price(self.listing(rent=-1)))
        item=self.listing();item.terms={'r':'0'}
        self.assertFalse(service.missing_required_supply_price(item))

    def test_status_is_grant_scope_and_responsibility_bounded(self):
        case=NS(sales_range_id=None,resulting_property_id=8,resulting_property=Mock(),created_by_id=2,assigned_to_id=3)
        user=NS(pk=3)
        qs=Mock();qs.filter.return_value.exclude.return_value.select_related.return_value=[self.listing()]
        with patch.object(service,'has_permission',return_value=True), patch('apps.crm.services.supply_access.supply_scope_queryset',return_value=qs), patch('apps.crm.services.supply_access.can_operate_supply',return_value=True):
            self.assertEqual(service.pending_case_supply_step(case,user)['key'],'price_supply')
        qs.filter.return_value.exclude.return_value.select_related.return_value=[]
        with patch.object(service,'has_permission',return_value=True), patch('apps.crm.services.supply_access.supply_scope_queryset',return_value=qs), patch('apps.listings.models.PropertyFile.objects.filter') as files, patch('apps.crm.services.supply_access.can_create_supply',return_value=False), patch('apps.crm.services.appraisal_supply.appraisal_supply_options',return_value=[{}]) as options:
            files.return_value.exclude.return_value.exists.return_value=False
            self.assertIsNone(service.pending_case_supply_step(case,user))
            options.assert_not_called()
            with patch('apps.crm.services.supply_access.can_create_supply',return_value=True), patch('apps.crm.services.case_supply_referrals.referral_options',return_value={'available':[]}) as referral:
                self.assertIsNone(service.pending_case_supply_step(case,user))
                referral.return_value={'available':[{'id':1}]}
                self.assertEqual(service.pending_case_supply_step(case,user)['key'],'create_supply')
            case.created_by_id=3
            self.assertEqual(service.pending_case_supply_step(case,user)['key'],'create_supply')
        with patch.object(service,'has_permission',return_value=False), patch('apps.crm.services.supply_access.supply_scope_queryset') as scoped:
            self.assertIsNone(service.pending_case_supply_step(case,user))
            scoped.assert_not_called()
