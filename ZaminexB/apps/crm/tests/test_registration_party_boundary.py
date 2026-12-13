"""Untrusted appraisal parties must not widen contact scope or crash with bad IDs/decimals."""
from django.contrib.auth.models import Group, Permission
from django.core.exceptions import ValidationError
from django.db import transaction
from django.test import TestCase

from apps.accounts.models import User
from apps.crm.models import Contact, PropertyParty, PropertyRegistrationRequest
from apps.crm.services.supply_workflow import _sync_property_parties
from apps.crm.services.ownership_transfer import ownership_version
from apps.properties.models import Property


class RegistrationPartyBoundaryTests(TestCase):
    def setUp(self):
        self.actor=User.objects.create_user(username='party-boundary-appraiser',role='AGENT')
        self.other=User.objects.create_user(username='party-boundary-other',role='AGENT')
        group=Group.objects.create(name='party-boundary-grants')
        group.permissions.add(*Permission.objects.filter(codename__in=['case.appraise','contact.view']))
        self.actor.groups.set([group])
        self.group=group
        self.known=Contact.objects.create(full_name='مالک پرونده آزمایشی',created_by=self.other)
        self.foreign=Contact.objects.create(full_name='شخص خارج قلمرو آزمایشی',created_by=self.other)
        self.own=Contact.objects.create(full_name='شخص مجاز آزمایشی',created_by=self.actor)
        self.prop=Property.objects.create(title='ملک آزمایشی اشخاص',property_type='APARTMENT',area=80,address='آزمایشی',consultant=self.actor)
        self.case=PropertyRegistrationRequest.objects.create(contact=self.known,created_by=self.other,assigned_to=self.actor,resulting_property=self.prop)
        self.link=PropertyParty.objects.create(property=self.prop,contact=self.known,role='OWNER',is_primary=True)

    def sync(self,parties):
        with transaction.atomic():
            _sync_property_parties(self.prop,self.case,{'parties':parties,'ownership_version':ownership_version(self.prop.pk)},self.actor)

    def assert_original_preserved(self):
        self.link.refresh_from_db()
        self.assertIsNone(self.link.ended_at)
        self.assertTrue(self.link.is_primary)
        self.assertEqual(PropertyParty.objects.filter(property=self.prop).count(),1)

    def test_existing_case_contact_can_be_retained_without_contact_directory_permission(self):
        self.group.permissions.remove(*Permission.objects.filter(codename='contact.view'))
        self.sync([{'contact':self.known.pk,'role':'OWNER','share_percent':'0'}])
        self.assert_original_preserved()

    def test_foreign_contact_id_cannot_be_attached_even_when_its_name_is_supplied(self):
        with self.assertRaises(ValidationError):
            self.sync([{'contact':self.foreign.pk,'full_name':'نام ارسالی آزمایشی','role':'OWNER'}])
        self.assert_original_preserved()

    def test_new_existing_contact_requires_its_view_grant_even_if_owned(self):
        self.group.permissions.remove(*Permission.objects.filter(codename='contact.view'))
        with self.assertRaises(ValidationError):
            self.sync([{'contact':self.own.pk,'role':'OWNER'}])
        self.assert_original_preserved()

    def test_own_readable_contact_and_new_contact_remain_supported(self):
        self.sync([{'contact':self.own.pk,'role':'OWNER','share_percent':'100'}])
        self.assertTrue(PropertyParty.objects.filter(property=self.prop,contact=self.own,ended_at__isnull=True).exists())
        self.sync([{'full_name':'مالک تازه آزمایشی','phone':'09121119988','role':'OWNER'}])
        self.assertTrue(Contact.objects.filter(full_name='مالک تازه آزمایشی',created_by=self.actor).exists())

    def test_invalid_ids_and_nonfinite_or_malformed_shares_are_validation_errors_with_rollback(self):
        cases=[{'contact':'bad'}, {'contact':True}, {'contact':-1}, {'contact':'999999999999999999999999999999'},
               *[{'contact':self.known.pk,'share_percent':value} for value in ('NaN','sNaN','Infinity','-Infinity','bad',-1,101)]]
        for item in cases:
            with self.subTest(item=item):
                with self.assertRaises(ValidationError):
                    self.sync([{'role':'OWNER','full_name':'نام آزمایشی',**item}])
                self.assert_original_preserved()

    def test_malformed_party_collection_is_not_silently_ignored(self):
        for value in ({'contact':self.known.pk},'bad'):
            with self.subTest(value=value),self.assertRaises(ValidationError):
                self.sync(value)
            self.assert_original_preserved()
