from apps.common.testing import enter_private_crm
import io
import tempfile
from PIL import Image
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from apps.accounts.models import User
from apps.common.models import CompanySettings
from apps.common.serializers import CompanySettingsSerializer


class PrintLetterheadTests(TestCase):
    def setUp(self):
        self.media = tempfile.TemporaryDirectory()
        self.addCleanup(self.media.cleanup)
        self.override = override_settings(MEDIA_ROOT=self.media.name)
        self.override.enable()
        self.addCleanup(self.override.disable)
        self.client = APIClient()
        enter_private_crm(self.client)
        self.admin = User.objects.create_user(username='letterhead-admin', role='ADMIN')
        self.admin.groups.add(Group.objects.get_or_create(name='GENERAL_MANAGER')[0])
        self.agent = User.objects.create_user(username='letterhead-agent', role='AGENT')

    def image(self):
        data = io.BytesIO()
        Image.new('RGB', (60, 30), 'white').save(data, 'PNG')
        return SimpleUploadedFile('logo.png', data.getvalue(), content_type='image/png')

    def test_manager_uploads_letterhead_and_authenticated_users_can_read_logo(self):
        self.client.force_authenticate(self.admin)
        response = self.client.patch('/common/api/company-settings/', {'companyName':'مجموعه آزمایشی', 'printDescription':'توضیح آزمایشی', 'printLogo': self.image()}, format='multipart')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn('/media/company/letterhead/', response.data['printLogo'])
        logo = response.data['printLogo']
        self.client.force_authenticate(self.agent)
        self.assertEqual(self.client.get('/common/api/company-settings/').data['printDescription'], 'توضیح آزمایشی')
        # Protected media uses Django session authentication.
        self.client.force_login(self.agent)
        enter_private_crm(self.client)
        self.assertEqual(self.client.get(logo).status_code, 200)
        self.client.logout()
        self.assertEqual(self.client.get(logo).status_code, 404)
        self.assertNotIn("_crm_entry_grant", self.client.session)

    def test_non_manager_cannot_change_letterhead(self):
        self.client.force_authenticate(self.agent)
        response = self.client.patch('/common/api/company-settings/', {'printDescription':'تغییر غیرمجاز'}, format='json')
        self.assertEqual(response.status_code, 403)

    def test_delegated_company_permission_does_not_allow_letterhead_changes(self):
        from unittest.mock import patch
        self.client.force_authenticate(self.agent)
        with patch("apps.common.views.has_permission", return_value=True):
            response = self.client.patch('/common/api/company-settings/', {'printDescription':'غیرمجاز'}, format='json')
        self.assertEqual(response.status_code, 403)

    def test_invalid_image_and_long_description_are_rejected(self):
        serializer = CompanySettingsSerializer(CompanySettings.get_solo(), data={'printLogo':SimpleUploadedFile('logo.svg',b'<svg/>',content_type='image/svg+xml')}, partial=True)
        self.assertFalse(serializer.is_valid())
        serializer = CompanySettingsSerializer(CompanySettings.get_solo(), data={'printDescription':'x'*301}, partial=True)
        self.assertFalse(serializer.is_valid())

    def test_logo_can_be_removed_without_erasing_company_name(self):
        self.client.force_authenticate(self.admin)
        response = self.client.patch('/common/api/company-settings/', {'printLogo':self.image()}, format='multipart')
        self.assertEqual(response.status_code, 200)
        original = CompanySettings.get_solo().company_name
        response = self.client.patch('/common/api/company-settings/', {'printLogo':''}, format='multipart')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIsNone(response.data['printLogo'])
        self.assertEqual(CompanySettings.get_solo().company_name, original)

    def test_contract_identifiers_are_saved_separately_and_read_by_print_users(self):
        self.client.force_authenticate(self.admin)
        response = self.client.patch('/common/api/company-settings/', {
            'licenseNumber': 'LICENSE-42', 'guildId': '0012345678', 'realEstateId': '0099',
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.client.force_authenticate(self.agent)
        data = self.client.get('/common/api/company-settings/').data
        self.assertEqual(data['licenseNumber'], 'LICENSE-42')
        self.assertEqual(data['guildId'], '0012345678')
        self.assertEqual(data['realEstateId'], '0099')
        obj = CompanySettings.get_solo()
        self.assertEqual(obj.guild_id, '0012345678')
        self.assertEqual(obj.real_estate_id, '0099')

    def test_contract_identifiers_can_be_cleared_and_reject_long_values(self):
        obj = CompanySettings.get_solo()
        serializer = CompanySettingsSerializer(obj, data={'guildId': '', 'realEstateId': ''}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        serializer.save()
        for key in ('guildId', 'realEstateId'):
            serializer = CompanySettingsSerializer(obj, data={key: '1' * 51}, partial=True)
            self.assertFalse(serializer.is_valid())
            self.assertIn(key, serializer.errors)
