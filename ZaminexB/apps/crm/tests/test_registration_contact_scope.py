"""Known contact IDs must not expand the registration actor's read scope."""
from django.contrib.auth.models import Permission
from django.test import TestCase
from rest_framework.test import force_authenticate

from apps.accounts.models import User
from apps.crm.models import Contact, ContactPhone, PropertyRegistrationRequest
from apps.crm.views import ContactViewSet, PropertyCaseViewSet
from . import test_registration_direct_grants as grants_fixture


class RegistrationContactScopeTests(TestCase):
    setUp = grants_fixture.RegistrationDirectGrantsTests.setUp
    actor = grants_fixture.RegistrationDirectGrantsTests.actor
    create = grants_fixture.RegistrationDirectGrantsTests.create

    def test_hidden_foreign_contact_cannot_be_attached_and_exposed_through_registration(self):
        actor = self.actor('AGENT', 'contact-scope')
        outsider = User.objects.create_user(username='مالک اطلاعات خارج محدوده آزمایشی', role='AGENT')
        foreign = Contact.objects.create(full_name='شخص محرمانه آزمایشی', created_by=outsider)
        ContactPhone.objects.create(contact=foreign, phone='09129990001', is_primary=True)
        request = self.factory.get('/')
        force_authenticate(request, actor)
        hidden = ContactViewSet.as_view({'get':'retrieve'})(request, pk=foreign.pk)
        self.assertEqual(hidden.status_code, 404)
        before = PropertyRegistrationRequest.objects.count()
        response = self.create(actor, contact=foreign.pk)
        self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(PropertyRegistrationRequest.objects.count(), before)
        self.assertNotIn(foreign.full_name, str(response.data))
        self.assertNotIn('09129990001', str(response.data))

    def test_own_contact_in_effective_read_scope_remains_usable(self):
        actor = self.actor('AGENT', 'own-contact')
        response = self.create(actor)
        self.assertEqual(response.status_code, 201, response.data)
        case = PropertyRegistrationRequest.objects.get(pk=response.data['id'])
        self.assertEqual(case.contact.created_by_id, actor.pk)

    def test_company_scope_does_not_replace_missing_contact_view_grant(self):
        actor = self.actor('INTERNAL_MANAGER', 'no-contact-view', ('case.accept_lead', 'case.assign'))
        for group in actor.groups.all():
            group.permissions.remove(*Permission.objects.filter(codename='contact.view'))
        before = PropertyRegistrationRequest.objects.count()
        response = self.create(actor)
        self.assertEqual(response.status_code, 403, response.data)
        self.assertEqual(PropertyRegistrationRequest.objects.count(), before)

    def test_new_contact_registration_does_not_require_reading_existing_contacts(self):
        actor = self.actor('AGENT', 'new-contact')
        for group in actor.groups.all():
            group.permissions.remove(*Permission.objects.filter(codename='contact.view'))
        request = self.factory.post('/', {'sales_range':self.scope.pk,
            'new_contact':{'full_name':'شخص جدید آزمایشی', 'phone':'09129990002'}}, format='json')
        force_authenticate(request, actor)
        response = PropertyCaseViewSet.as_view({'post':'create'})(request)
        self.assertEqual(response.status_code, 201, response.data)
        case = PropertyRegistrationRequest.objects.get(pk=response.data['id'])
        self.assertEqual(case.contact.created_by_id, actor.pk)
        self.assertEqual(case.contact.full_name, 'شخص جدید آزمایشی')
