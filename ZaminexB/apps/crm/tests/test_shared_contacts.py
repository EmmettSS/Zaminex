from django.test import TestCase
from django.contrib.auth.models import Group, Permission
from django.utils import timezone
from apps.common.testing import CRMAPIClient as APIClient
from apps.accounts.models import User, ScopeMembership
from apps.crm.models import Contact, ContactPhone, WorkflowSettings


class SharedContactTests(TestCase):
    def setUp(self):
        from apps.accounts.permission_catalog import DEFAULT_ROLE_PERMISSIONS
        for role in ("AGENT", "RANGE_MANAGER"):
            group = Group.objects.get_or_create(name=role)[0]
            group.permissions.add(*Permission.objects.filter(codename__in=DEFAULT_ROLE_PERMISSIONS[role]))
        self.agent = User.objects.create_user(username='shared-agent', role='AGENT')
        self.other = User.objects.create_user(username='shared-other', role='AGENT')
        self.contact = Contact.objects.create(full_name='شخص آزمایشی', created_by=self.other, notes='یادداشت داخلی')
        ContactPhone.objects.create(contact=self.contact, phone='09123456789')
        self.client = APIClient()
        self.client.force_authenticate(self.agent)

    def test_other_agents_person_is_not_in_directory(self):
        response = self.client.get(f'/crm/api/contacts/{self.contact.pk}/')
        self.assertEqual(response.status_code, 404)

    def test_cannot_overwrite_private_notes_through_shared_person(self):
        response = self.client.patch(f'/crm/api/contacts/{self.contact.pk}/', {'version': 1, 'notes': 'تغییر'}, format='json')
        self.assertEqual(response.status_code, 404)
        self.contact.refresh_from_db()
        self.assertEqual(self.contact.notes, 'یادداشت داخلی')

    def test_phone_matches_are_normalized_and_shared(self):
        response = self.client.get('/crm/api/contacts/phone_matches/', {'phone': '+98 912 345 6789'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual([row['id'] for row in response.data], [self.contact.pk])
        self.assertNotIn('notes', response.data[0])

    def test_shared_phone_creates_distinct_person_without_merging(self):
        settings = WorkflowSettings.load()
        settings.prevent_duplicate_contact_mobile = False
        settings.save()
        response = self.client.post('/crm/api/contacts/', {'full_name': 'فرزند آزمایشی', 'phones': [{'phone': '09123456789'}]}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertNotEqual(response.data['id'], self.contact.pk)
        self.assertEqual(response.data['duplicate_phone_ids'], [])
        self.assertEqual(Contact.objects.count(), 2)

    def test_no_contact_permission_still_cannot_read_people(self):
        self.agent.groups.clear()
        response = self.client.get(f'/crm/api/contacts/{self.contact.pk}/')
        self.assertIn(response.status_code, (403, 404))

    def test_own_internal_note_remains_visible_and_editable(self):
        self.client.force_authenticate(self.other)
        response = self.client.patch(f'/crm/api/contacts/{self.contact.pk}/', {'version': 1, 'notes': 'یادداشت تازه'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['notes'], 'یادداشت تازه')

    def test_property_lead_with_shared_phone_does_not_reuse_another_person(self):
        settings = WorkflowSettings.load()
        settings.prevent_duplicate_contact_mobile = False
        settings.save()
        admin = User.objects.create_user(username='shared-admin', role='ADMIN')
        self.client.force_authenticate(admin)
        response = self.client.post('/crm/api/property-cases/', {'contact_full_name': 'فرزند آزمایشی', 'contact_phone': '09123456789', 'description': 'ملک آزمایشی'}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertNotEqual(response.data['contact'], self.contact.pk)
        self.assertEqual(Contact.objects.count(), 2)

    def test_property_lead_can_explicitly_reuse_shared_person(self):
        admin = User.objects.create_user(username='shared-admin', role='ADMIN')
        self.client.force_authenticate(admin)
        response = self.client.post('/crm/api/property-cases/', {'contact': self.contact.pk, 'description': 'ملک آزمایشی'}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['contact'], self.contact.pk)
        self.assertEqual(Contact.objects.count(), 1)

    def test_shared_person_exposes_only_summary_of_another_users_inquiry(self):
        from apps.crm.models import Inquiry
        Inquiry.objects.create(code='PRIVATE-INQUIRY-TEST', contact=self.contact, created_by=self.other)
        response = self.client.get(f'/crm/api/contacts/{self.contact.pk}/related/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data['inquiries']), 1)
        self.assertFalse(response.data['inquiries'][0]['can_view_detail'])
        self.assertNotIn('description', response.data['inquiries'][0])
        search = self.client.get('/crm/api/contacts/', {'search': 'PRIVATE-INQUIRY-TEST'})
        self.assertEqual(search.status_code, 200)
        self.assertEqual(search.data['count'], 0)

    def test_range_manager_cannot_find_person_outside_their_team(self):
        manager = User.objects.create_user(username='shared-manager', role='RANGE_MANAGER')
        self.client.force_authenticate(manager)
        response = self.client.get(f'/crm/api/contacts/{self.contact.pk}/')
        self.assertEqual(response.status_code, 404)

    def test_empty_phone_match_is_safe(self):
        response = self.client.get('/crm/api/contacts/phone_matches/', {'phone': ''})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, [])

    def test_admin_sees_all_people(self):
        admin = User.objects.create_user(username='directory-admin', role='ADMIN')
        self.client.force_authenticate(admin)
        response = self.client.get('/crm/api/contacts/')
        self.assertEqual(response.data['count'], Contact.objects.count())

    def test_manager_sees_team_people_but_agent_does_not_see_colleagues_people(self):
        from apps.accounts.models import SalesRange
        manager = User.objects.create_user(username='directory-manager', role='RANGE_MANAGER')
        sales_range = SalesRange.objects.create(name='رنج آزمایشی دسترسی')
        for user, role in ((manager, "MANAGER"), (self.agent, "MEMBER"), (self.other, "MEMBER")):
            ScopeMembership.objects.create(sales_range=sales_range, user=user, membership_role=role, started_at=timezone.now())
        self.client.force_authenticate(manager)
        response = self.client.get(f'/crm/api/contacts/{self.contact.pk}/')
        self.assertEqual(response.status_code, 200)
        self.client.force_authenticate(self.agent)
        response = self.client.get(f'/crm/api/contacts/{self.contact.pk}/')
        self.assertEqual(response.status_code, 404)
