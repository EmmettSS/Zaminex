from django.contrib.auth.models import Group, Permission
from django.test import TestCase
from apps.accounts.models import SalesRange, User
from apps.accounts.permission_catalog import DEFAULT_ROLE_PERMISSIONS
from apps.common.testing import CRMAPIClient
from apps.crm.models import Contact, Inquiry, PropertyParty, PropertyRegistrationRequest
from apps.listings.models import PropertyFile
from apps.properties.models import Property


class ContactRelatedAccessTests(TestCase):
    def setUp(self):
        for role in ('AGENT', 'RANGE_MANAGER'):
            group, _ = Group.objects.get_or_create(name=role)
            group.permissions.add(*Permission.objects.filter(codename__in=DEFAULT_ROLE_PERMISSIONS[role]))
        self.admin = User.objects.create_user(username='related-admin', role='ADMIN')
        self.agent = User.objects.create_user(username='related-agent', role='AGENT')
        self.other = User.objects.create_user(username='related-other', role='AGENT')
        self.manager = User.objects.create_user(username='related-manager', role='RANGE_MANAGER')
        self.team = User.objects.create_user(username='related-team', role='AGENT')
        self.sales_range = SalesRange.objects.create(name='رنج آزمایشی روابط')
        self.sales_range.managers.add(self.manager)
        self.sales_range.members.add(self.team)
        self.contact = Contact.objects.create(full_name='مخاطب آزمایشی مشترک', created_by=self.admin, notes='PRIVATE-NOTE')
        self.client = CRMAPIClient()
        self.client.force_authenticate(self.agent)

    def case(self, owner, sales_range=None):
        return PropertyRegistrationRequest.objects.create(contact=self.contact, created_by=self.admin, assigned_to=owner, sales_range=sales_range, description='PRIVATE-DESCRIPTION')

    def property_and_file(self, owner, sales_range=None):
        prop = Property.objects.create(title='PRIVATE-TITLE', consultant=owner, area=80, address='PRIVATE-ADDRESS', owner_first_name='مالک', owner_last_name='آزمایشی')
        PropertyParty.objects.get_or_create(property=prop, contact=self.contact, role='OWNER')
        if sales_range:
            case = self.case(owner, sales_range)
            case.resulting_property = prop
            case.save(update_fields=['resulting_property'])
        file = PropertyFile.objects.create(property=prop, created_by=self.admin, assigned_to=owner, title='PRIVATE-SUPPLY', description='PRIVATE-FILE', publish_channel='OTHER', status='DRAFT')
        return prop, file

    def related(self, user=None):
        if user:
            self.client.force_authenticate(user)
        response = self.client.get(f'/crm/api/contacts/{self.contact.pk}/related/')
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def test_shared_identity_has_related_summary_without_private_data(self):
        case = self.case(self.other)
        inquiry = Inquiry.objects.create(contact=self.contact, created_by=self.other, description='PRIVATE-INQUIRY')
        prop, file = self.property_and_file(self.other)
        data = self.related()
        for key, obj in [('property_cases', case), ('inquiries', inquiry), ('properties', prop), ('property_files', file)]:
            row = next(item for item in data[key] if item['id'] == obj.pk)
            self.assertEqual(set(row), {'id', 'type', 'code', 'status', 'assigned_to', 'can_view_detail'})
            self.assertFalse(row['can_view_detail'])
        self.assertNotIn('PRIVATE-', str(data))
        self.assertEqual(self.client.get(f'/crm/api/contacts/{self.contact.pk}/').status_code, 404)
        self.assertEqual(self.client.patch(f'/crm/api/contacts/{self.contact.pk}/', {'version': 1, 'notes': 'changed'}, format='json').status_code, 404)
        for url in [f'/crm/api/property-cases/{case.pk}/', f'/crm/api/inquiries/{inquiry.pk}/', f'/properties/api/properties/{prop.pk}/', f'/listings/api/property-files/{file.pk}/']:
            self.assertEqual(self.client.get(url).status_code, 404, url)

    def test_agent_can_open_own_but_not_colleagues_items(self):
        own_case = self.case(self.agent)
        own_inquiry = Inquiry.objects.create(contact=self.contact, created_by=self.agent)
        other_case = self.case(self.other)
        prop, file = self.property_and_file(self.agent)
        data = self.related()
        for key, obj in [('property_cases', own_case), ('inquiries', own_inquiry), ('properties', prop), ('property_files', file)]:
            self.assertTrue(next(row for row in data[key] if row['id'] == obj.pk)['can_view_detail'])
        self.assertFalse(next(row for row in data['property_cases'] if row['id'] == other_case.pk)['can_view_detail'])
        for url in [f'/crm/api/property-cases/{own_case.pk}/', f'/crm/api/inquiries/{own_inquiry.pk}/', f'/properties/api/properties/{prop.pk}/', f'/listings/api/property-files/{file.pk}/']:
            self.assertEqual(self.client.get(url).status_code, 200, url)

    def test_manager_opens_team_or_managed_range_only(self):
        team_case = self.case(self.team)
        range_case = self.case(self.other, self.sales_range)
        outside_case = self.case(self.other)
        team_prop, team_file = self.property_and_file(self.team)
        range_prop, range_file = self.property_and_file(self.other, self.sales_range)
        outside_prop, outside_file = self.property_and_file(self.other)
        data = self.related(self.manager)
        for key, allowed, hidden in [('property_cases', [team_case, range_case], [outside_case]), ('properties', [team_prop, range_prop], [outside_prop]), ('property_files', [team_file, range_file], [outside_file])]:
            for obj in allowed + hidden:
                self.assertEqual(next(row for row in data[key] if row['id'] == obj.pk)['can_view_detail'], obj in allowed)
        for base, allowed, hidden in [('/crm/api/property-cases/', [team_case, range_case], [outside_case]), ('/properties/api/properties/', [team_prop, range_prop], [outside_prop]), ('/listings/api/property-files/', [team_file, range_file], [outside_file])]:
            for obj in allowed + hidden:
                self.assertEqual(self.client.get(f'{base}{obj.pk}/').status_code, 200 if obj in allowed else 404)

    def test_contact_permission_is_required_and_missing_contact_still_404(self):
        self.agent.groups.clear()
        self.assertIn(self.client.get(f'/crm/api/contacts/{self.contact.pk}/related/').status_code, (403, 404))
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get('/crm/api/contacts/99999999/related/').status_code, 404)

    def test_empty_shared_identity_returns_empty_lists(self):
        self.assertEqual(self.related(), {'properties': [], 'property_files': [], 'property_cases': [], 'inquiries': []})

    def test_revoked_resource_permissions_keep_summary_but_block_details(self):
        prop, file = self.property_and_file(self.agent)
        inquiry = Inquiry.objects.create(contact=self.contact, created_by=self.agent)
        group = self.agent.groups.get(name='AGENT')
        group.permissions.remove(*Permission.objects.filter(codename__in=['property.view', 'listing.view', 'inquiry.view']))
        data = self.related()
        for key in ('properties', 'property_files', 'inquiries'):
            self.assertFalse(data[key][0]['can_view_detail'])
        for url in [f'/properties/api/properties/{prop.pk}/', f'/listings/api/property-files/{file.pk}/', f'/crm/api/inquiries/{inquiry.pk}/']:
            self.assertIn(self.client.get(url).status_code, (403, 404), url)

    def test_manager_team_case_owner_and_range_inquiry_are_openable(self):
        case = self.case(self.other)
        case.case_owner = self.team
        case.save(update_fields=['case_owner'])
        inquiry = Inquiry.objects.create(contact=self.contact, created_by=self.other, sales_range=self.sales_range)
        data = self.related(self.manager)
        self.assertTrue(data['property_cases'][0]['can_view_detail'])
        self.assertTrue(data['inquiries'][0]['can_view_detail'])
        self.assertEqual(self.client.get(f'/crm/api/property-cases/{case.pk}/').status_code, 200)
        self.assertEqual(self.client.get(f'/crm/api/inquiries/{inquiry.pk}/').status_code, 200)
        self.sales_range.managers.remove(self.manager)
        data = self.related()
        self.assertFalse(data['property_cases'][0]['can_view_detail'])
        self.assertFalse(data['inquiries'][0]['can_view_detail'])
        self.assertEqual(self.client.get(f'/crm/api/property-cases/{case.pk}/').status_code, 404)
        self.assertEqual(self.client.get(f'/crm/api/inquiries/{inquiry.pk}/').status_code, 404)

    def test_property_derived_from_contact_case_is_listed_without_party_link(self):
        prop, file = self.property_and_file(self.other, self.sales_range)
        PropertyParty.objects.filter(property=prop, contact=self.contact).delete()
        data = self.related()
        self.assertEqual([row['id'] for row in data['properties']], [prop.pk])
        self.assertEqual([row['id'] for row in data['property_files']], [file.pk])
        self.assertFalse(data['properties'][0]['can_view_detail'])

    def test_agent_with_range_operation_permissions_still_sees_only_own_details(self):
        self.sales_range.members.add(self.agent)
        group = self.agent.groups.get(name='AGENT')
        group.permissions.add(*Permission.objects.filter(codename__in=['case.reopen', 'case.assign', 'case.assign_owner', 'case.assign_appraiser']))
        case = self.case(self.other, self.sales_range)
        data = self.related()
        self.assertFalse(data['property_cases'][0]['can_view_detail'])
        self.assertEqual(self.client.get(f'/crm/api/property-cases/{case.pk}/').status_code, 404)
        for action in ('history', 'timeline'):
            self.assertEqual(self.client.get(f'/crm/api/property-cases/{case.pk}/{action}/').status_code, 404)
        response = self.client.get('/crm/api/property-cases/')
        self.assertEqual(response.status_code, 200)
        self.assertNotIn(case.pk, [row['id'] for row in response.data['results']])

    def test_supply_versions_follow_the_same_scope_as_details(self):
        _, file = self.property_and_file(self.other, self.sales_range)
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.client.get(f'/listings/api/property-files/{file.pk}/versions/').status_code, 200)
        self.client.force_authenticate(self.agent)
        self.assertEqual(self.client.get(f'/listings/api/property-files/{file.pk}/versions/').status_code, 404)

    def test_property_supply_tab_uses_same_detail_scope(self):
        prop, file = self.property_and_file(self.other, self.sales_range)
        self.client.force_authenticate(self.manager)
        response = self.client.get('/property-files/api/property-files/', {'property': prop.pk})
        self.assertEqual(response.status_code, 200)
        self.assertEqual([row['id'] for row in response.data['results']], [file.pk])
        self.client.force_authenticate(self.agent)
        response = self.client.get('/property-files/api/property-files/', {'property': prop.pk})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['results'], [])

    def test_property_consultant_cannot_open_supply_assigned_to_colleague(self):
        prop, file = self.property_and_file(self.agent)
        file.assigned_to = self.other
        file.save(update_fields=['assigned_to'])
        data = self.related()
        self.assertTrue(data['properties'][0]['can_view_detail'])
        self.assertFalse(data['property_files'][0]['can_view_detail'])
        self.assertEqual(self.client.get(f'/listings/api/property-files/{file.pk}/').status_code, 404)
