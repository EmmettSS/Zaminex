from apps.common.test_deal_schemas import behavior_policy_for_test
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from django.test import SimpleTestCase
from django.core.exceptions import ValidationError
from apps.crm.services.inquiry_workflow import save_contract_content

class FinancialArticleDocumentTests(SimpleTestCase):
    def setUp(self):
        super().setUp()
        # These unit tests substitute all persistence; lock ordering has real PostgreSQL tests.
        self.enterContext(patch("apps.basics.identifiers.lock_identifier_graph"))
        self.enterContext(patch("apps.crm.services.access.require_contract_management"))

    def contract(self):
        party_manager=MagicMock()
        party_manager.filter.return_value.exists.return_value=False
        party_manager.all.return_value=[]
        return SimpleNamespace(pk=9,deal_type_version_id=1,deal_type_version=SimpleNamespace(behavior_snapshot=behavior_policy_for_test('RENT')),version=1,status='DRAFT',parties=party_manager,contract_details={},content_documents={},payment_schedule=[],general_terms_snapshot={},specific_terms='',registration_details={},subject_text='',content_history=[],save=MagicMock())

    def save(self, contract, shared=True,key='financial_article'):
        schema={'sections':[], 'party_fields':[], 'layout':{'sections':[{'key':'subject','placement':'subject'},{'key':'price','placement':'financial'},{'key':'effects'}], **({'shared_articles':{'financial':{}}} if shared else {})}}
        document={'type':'doc','content':[{'type':'paragraph','content':[{'type':'text','text':'ماده ثمن آزمایشی','marks':[{'type':'bold'},{'type':'textStyle','attrs':{'color':'#b91c1c'}}]}]}]}
        with patch('apps.crm.services.company_contract_text.company_name', return_value='شرکت آزمایشی'), patch('apps.crm.services.inquiry_workflow.user_is_general_manager',return_value=True), patch('apps.crm.services.inquiry_workflow.models.Contract.objects') as objects, patch('apps.crm.services.inquiry_workflow.schema_for',return_value=schema):
            objects.select_for_update.return_value.get.return_value=contract
            return save_contract_content(9,SimpleNamespace(pk=1),{'version':1,'content_documents':{key:document}})

    def test_saves_rich_article_without_changing_canonical_financial_details(self):
        contract=self.contract()
        self.save(contract)
        self.assertEqual(contract.version,2)
        self.assertIn('financial_article',contract.content_documents)
        self.assertEqual(contract.contract_details,{})
        self.assertEqual(contract.content_history[0]['content_documents'],{})
        contract.save.assert_called_once()

    def test_rejects_on_legacy_contract_and_after_signature(self):
        contract=self.contract()
        with self.assertRaises(ValidationError): self.save(contract,shared=False)
        contract.save.assert_not_called()
        contract.parties.filter.return_value.exists.return_value=True
        with self.assertRaises(ValidationError): self.save(contract)
        contract.save.assert_not_called()

    def test_rejects_stale_version_without_writing(self):
        from apps.crm.services.supply_workflow import CaseVersionConflict
        contract=self.contract()
        contract.version=2
        with self.assertRaises(CaseVersionConflict): self.save(contract)
        contract.save.assert_not_called()

    def test_other_article_documents_are_private_to_known_snapshot_articles(self):
        for key in ('subject_article', 'article_effects'):
            contract=self.contract()
            self.save(contract,key=key)
            self.assertIn(key,contract.content_documents)
            self.assertEqual(contract.contract_details,{})
        contract=self.contract()
        with self.assertRaises(ValidationError): self.save(contract,key='article_unknown')
        with self.assertRaises(ValidationError): self.save(contract,key='parties_article')
        contract.save.assert_not_called()
