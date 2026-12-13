from django.test import SimpleTestCase
from django.core.exceptions import ValidationError
from apps.crm.services.contract_rich_text import validate_contract_document, document_text

class ContractRichTextTests(SimpleTestCase):
    def test_keeps_formatting_and_extracts_plain_text(self):
        doc={'type':'doc','content':[{'type':'paragraph','attrs':{'textAlign':'right'},'content':[{'type':'text','text':'بند عمومی','marks':[{'type':'bold'}]}]}]}
        self.assertEqual(validate_contract_document(doc),doc)
        self.assertEqual(document_text(doc),'بند عمومی')

    def test_rejects_links_images_unknown_attributes_and_deep_input(self):
        invalid=[{'type':'doc','content':[{'type':'image','attrs':{'src':'x'}}]}, {'type':'doc','content':[{'type':'paragraph','content':[{'type':'text','text':'متن','marks':[{'type':'link','attrs':{'href':'javascript:alert(1)'}}]}]}]}, {'type':'doc','attrs':{'onclick':'x'},'content':[]}]
        for doc in invalid:
            with self.assertRaises(ValidationError): validate_contract_document(doc)

    def test_accepts_only_hex_text_color(self):
        from copy import deepcopy
        doc={'type':'doc','content':[{'type':'paragraph','content':[{'type':'text','text':'تبصره','marks':[{'type':'bold'},{'type':'italic'},{'type':'underline'},{'type':'textStyle','attrs':{'color':'#b91c1c'}}]}]}]}
        self.assertEqual(validate_contract_document(doc),doc)
        for color in ('red','url(x)','#12','var(--x)','rgb(1,2,3)'):
            bad=deepcopy(doc)
            bad['content'][0]['content'][0]['marks'][-1]['attrs']['color']=color
            with self.assertRaises(ValidationError): validate_contract_document(bad)
