import json
from types import SimpleNamespace
from unittest.mock import patch, MagicMock
from django.test import SimpleTestCase
from apps.analytics import ai_service


class AIResponseHandlingTests(SimpleTestCase):
    def completion(self, payload):
        response = MagicMock()
        response.__enter__.return_value.read.return_value = json.dumps(payload).encode()
        config = SimpleNamespace(ai_api_base_url='https://api.openai.com/v1', ai_model='test', ai_api_key_plain='')
        with patch.object(ai_service, 'ai_config', return_value=config), patch.object(ai_service, '_urlopen', return_value=response) as provider:
            try:
                return ai_service._chat_completion('system', 'user')
            finally:
                self.assertEqual(provider.call_count, 1)

    def test_empty_choices_reports_a_useful_error_without_retry(self):
        with self.assertRaisesRegex(ai_service.AIError, 'پاسخ.*خالی'):
            self.completion({'choices': []})

    def test_token_limit_is_reported_as_incomplete_instead_of_empty(self):
        with self.assertRaisesRegex(ai_service.AIError, 'سقف.*خروجی'):
            self.completion({'choices': [{'finish_reason': 'length', 'message': {'content': None}}]})

    def test_text_blocks_are_read_as_text(self):
        self.assertEqual(self.completion({'choices': [{'message': {'content': [{'type': 'text', 'text': 'متن پاسخ'}]}}]}), 'متن پاسخ')

    def test_empty_analysis_is_never_a_success(self):
        with self.assertRaisesRegex(ai_service.AIError, 'خالی'):
            ai_service._parse_description('{"summary":"", "positives":[], "negatives":[]}')

    def test_prompt_explicitly_forbids_internal_identifiers_and_explains_null(self):
        prompt = ai_service.build_consultant_prompt({'fullName': 'آزمایشی'})
        self.assertIn('نام فیلدهای داخلی', prompt)
        self.assertIn('ثبت نشده', prompt)
        self.assertIn('فارسی', prompt)
