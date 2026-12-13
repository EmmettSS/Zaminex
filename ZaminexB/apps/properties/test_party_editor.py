from django.test import TestCase
from apps.common.testing import CRMAPIClient as APIClient
from apps.accounts.models import User
from apps.crm.models import Contact, ContactPhone, PropertyParty
from apps.properties.models import Property


class PropertyPartyEditorTests(TestCase):
    def setUp(self):
        self.admin=User.objects.create_user(username='party-edit-admin',role='ADMIN',password='pw')
        self.client=APIClient();self.client.force_authenticate(self.admin)
        self.prop=Property.objects.create(title='آزمایشی',internal_code='PE-1',consultant=self.admin,property_type='APARTMENT',area=100,address='نشانی')
        self.first=Contact.objects.create(full_name='مالک اول',created_by=self.admin)
        self.second=Contact.objects.create(full_name='مالک دوم',created_by=self.admin)
        ContactPhone.objects.create(contact=self.first,phone='09123456789',normalized_phone='09123456789',is_primary=True)
        PropertyParty.objects.create(property=self.prop,contact=self.first,role='OWNER',share_percent=100,is_primary=True)

    def test_edit_keeps_multiple_owners_and_syncs_primary_display(self):
        response=self.client.patch(f'/properties/api/properties/{self.prop.pk}/',{'partiesInput':[
            {'contact':self.first.pk,'role':'OWNER','share_percent':40,'is_primary':True},
            {'contact':self.second.pk,'role':'OWNER','share_percent':60,'is_primary':False},
        ]},format='json')
        self.assertEqual(response.status_code,200,response.content)
        active=PropertyParty.objects.filter(property=self.prop,ended_at__isnull=True)
        self.assertEqual(active.count(),2)
        self.assertEqual(active.get(contact=self.second).share_percent,60)
        self.assertEqual(len(response.data['parties']),2)
        self.prop.refresh_from_db();self.assertEqual(self.prop.owner_first_name,'مالک')

    def test_invalid_shares_are_atomic_and_omission_keeps_owners(self):
        bad=self.client.patch(f'/properties/api/properties/{self.prop.pk}/',{'title':'نباید ذخیره شود','partiesInput':[{'contact':self.first.pk,'role':'OWNER','share_percent':150,'is_primary':True}]},format='json')
        self.assertEqual(bad.status_code,400,bad.content)
        self.prop.refresh_from_db();self.assertEqual(self.prop.title,'آزمایشی')
        okay=self.client.patch(f'/properties/api/properties/{self.prop.pk}/',{'description':'اصلاح متن'},format='json')
        self.assertEqual(okay.status_code,200,okay.content)
        self.assertEqual(PropertyParty.objects.filter(property=self.prop,ended_at__isnull=True).count(),1)

    def test_preserves_unrelated_links_and_ends_removed_owner_without_renaming_contact(self):
        tenant=Contact.objects.create(full_name='مستأجر آزمایشی',created_by=self.admin)
        PropertyParty.objects.create(property=self.prop,contact=tenant,role='TENANT')
        response=self.client.patch(f'/properties/api/properties/{self.prop.pk}/',{'partiesInput':[{'contact':self.second.pk,'role':'OWNER','share_percent':100,'is_primary':True}]},format='json')
        self.assertEqual(response.status_code,200,response.content)
        self.assertTrue(PropertyParty.objects.filter(property=self.prop,contact=tenant,role='TENANT',ended_at__isnull=True).exists())
        self.assertTrue(PropertyParty.objects.filter(property=self.prop,contact=self.first,ended_at__isnull=False).exists())
        self.first.refresh_from_db();self.assertEqual(self.first.full_name,'مالک اول')

    def test_rejects_out_of_scope_contacts_and_conflicting_legacy_fields(self):
        from .party_editor import validate_parties
        from rest_framework.exceptions import ValidationError
        from unittest.mock import patch
        actor=User.objects.create_user(username='party-editor-agent',role='AGENT')
        with patch('apps.properties.party_editor.has_permission',return_value=False):
            with self.assertRaises(ValidationError):
                validate_parties([{'contact':self.second.pk,'role':'OWNER','share_percent':100,'is_primary':True}],self.prop,actor)
        mixed=self.client.patch(f'/properties/api/properties/{self.prop.pk}/',{'ownerFirstName':'تغییر شخص اصلی','partiesInput':[{'contact':self.first.pk,'role':'OWNER','share_percent':100,'is_primary':True}]},format='json')
        self.assertEqual(mixed.status_code,400,mixed.content)
        self.first.refresh_from_db();self.assertEqual(self.first.full_name,'مالک اول')

    def test_representative_can_be_the_only_known_ownership_contact(self):
        response=self.client.patch(f'/properties/api/properties/{self.prop.pk}/',{'partiesInput':[{'contact':self.second.pk,'role':'OWNER_REPRESENTATIVE','share_percent':None,'is_primary':True}]},format='json')
        self.assertEqual(response.status_code,200,response.content)
        self.assertTrue(PropertyParty.objects.filter(property=self.prop,contact=self.second,role='OWNER_REPRESENTATIVE',ended_at__isnull=True).exists())
