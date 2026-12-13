"""Saved need identity stays independent across save, matching and introduction."""
from django.core.exceptions import ValidationError
from django.test import TestCase
from django.utils import timezone
from apps.common.test_deal_schemas import dynamic_version_fixture
from apps.crm import models
from apps.crm.services import inquiry_workflow as workflow, range_routing
from apps.listings.models import PropertyFile
from apps.properties.models import Property
from apps.tasks.models import Task
from apps.followups.models import FollowUp


class SameTypeNeedsWorkflowTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from apps.crm.tests.test_inquiry_responsibilities import InquiryResponsibilityTests
        InquiryResponsibilityTests.setUpTestData.__func__(cls)
        cls.version = dynamic_version_fixture(cls.buy,'SALE')
        cls.r1.members.add(cls.actor)

    def make(self, count=2):
        inquiry = models.Inquiry.objects.create(contact=self.contact,created_by=self.actor,
            lead_status='ACCEPTED',acceptance_status='ACCEPTED',needs_confirmed_at=timezone.now())
        prefs = []
        for i in range(count):
            pref = models.InquiryPreference.objects.create(inquiry=inquiry,deal_type=self.buy,
                deal_type_version=self.version,max_amount=2000000+i*1000000)
            pref.districts.add(self.districts[0])
            prefs.append(pref)
        range_routing.sync_inquiry_routes(inquiry.pk,self.actor)
        for pref, agent in zip(prefs,[self.agent,self.other]):
            route = inquiry.range_routes.get(preference=pref)
            range_routing.decide_route(route.pk,self.actor,version=route.version,
                responsibility_version=route.responsibility.version,assigned_to_id=agent.pk)
        inquiry.refresh_from_db()
        return inquiry,prefs

    def payload(self,pref,**changes):
        return {'id':pref.pk,'deal_type':pref.deal_type_id,'districts':[self.districts[0].pk],
                'max_amount':int(pref.max_amount),**changes}

    def save(self,inquiry,items,user=None):
        inquiry.refresh_from_db()
        return workflow.save_inquiry_needs(inquiry.pk,user or self.actor,{'version':inquiry.version,'preferences':items})

    def listing(self):
        prop = Property.objects.create(consultant=self.actor,title='ملک آزمایشی دو نیاز',area=100,
            address='آزمایشی',district=self.districts[0],review_status='APPROVED',
            status='AVAILABLE',property_type='APARTMENT')
        listing = PropertyFile.objects.create(property=prop,deal_type=self.buy,deal_type_version=self.version,
            title='عرضه آزمایشی دو نیاز',created_by=self.actor,status='DRAFT',sale_price=1000000,
            terms={'sale_price':1000000})
        range_routing.sync_listing_routes(listing.pk,self.actor)
        route = listing.range_routes.get()
        range_routing.decide_route(route.pk,self.actor,version=route.version,assigned_to_id=self.actor.pk)
        listing.refresh_from_db()
        from apps.crm.services.supply_workflow import save_listing
        save_listing(self.actor,{'version':listing.version,'status':'ACTIVE'},listing_instance=listing)
        listing.refresh_from_db()
        return listing

    def test_edit_by_ids_preserves_two_same_type_rows_owners_and_budget_versions(self):
        inquiry,prefs = self.make()
        owners = dict(inquiry.responsibilities.values_list('preference_id','assigned_to_id'))
        self.save(inquiry,[self.payload(prefs[0],max_amount=4000000),self.payload(prefs[1])])
        self.assertEqual(list(inquiry.preferences.order_by('pk').values_list('pk',flat=True)),[pref.pk for pref in prefs])
        self.assertEqual(dict(inquiry.responsibilities.values_list('preference_id','assigned_to_id')),owners)
        self.assertEqual(set(inquiry.preferences.values_list('deal_type_version_id',flat=True)),{self.version.pk})
        prefs[0].refresh_from_db();prefs[1].refresh_from_db()
        self.assertEqual((prefs[0].max_amount,prefs[1].max_amount),(4000000,3000000))

    def test_existing_id_plus_new_idless_need_creates_independent_row(self):
        inquiry,prefs = self.make(count=1)
        new = self.payload(prefs[0],max_amount=8000000);new.pop('id')
        self.save(inquiry,[self.payload(prefs[0]),new])
        self.assertEqual(inquiry.preferences.count(),2)
        self.assertTrue(inquiry.preferences.filter(pk=prefs[0].pk,max_amount=2000000).exists())

    def test_idless_legacy_single_need_updates_same_saved_identity(self):
        inquiry,prefs = self.make(count=1)
        item = self.payload(prefs[0],max_amount=6000000);item.pop('id')
        self.save(inquiry,[item])
        self.assertEqual(inquiry.preferences.get().pk,prefs[0].pk)

    def test_ambiguous_idless_payload_never_overwrites_or_deletes_existing_needs(self):
        inquiry,prefs = self.make()
        item = self.payload(prefs[0]);item.pop('id')
        with self.assertRaises(ValidationError):
            self.save(inquiry,[item])
        self.assertEqual(set(inquiry.preferences.values_list('pk',flat=True)),{pref.pk for pref in prefs})

    def test_duplicate_and_foreign_ids_rejected_atomically(self):
        inquiry,prefs = self.make()
        other,foreign = self.make(count=1)
        for rows in ([self.payload(prefs[0]),self.payload(prefs[0])],
                     [self.payload(prefs[0]),self.payload(foreign[0])]):
            with self.subTest(rows=rows),self.assertRaises(ValidationError):
                self.save(inquiry,rows)
        self.assertEqual(inquiry.preferences.count(),2)

    def test_matching_emits_each_need_and_independent_prior_introduction_state(self):
        inquiry,prefs = self.make();listing = self.listing()
        rows = workflow.match_listings(inquiry.pk,self.actor)
        self.assertEqual({row['preference'] for row in rows},{pref.pk for pref in prefs})
        first,_ = workflow.introduce_listing(inquiry.pk,self.actor,{'listing_id':listing.pk,'preference':prefs[0].pk})
        rows = {row['preference']:row for row in workflow.match_listings(inquiry.pk,self.actor)}
        self.assertTrue(rows[prefs[0].pk]['already_introduced'])
        self.assertFalse(rows[prefs[1].pk]['already_introduced'])
        self.assertEqual(rows[prefs[0].pk]['buyer_consultant_id'],self.agent.pk)
        self.assertEqual(rows[prefs[1].pk]['buyer_consultant_id'],self.other.pk)

    def test_same_listing_two_needs_create_distinct_intros_and_response_work_for_actual_owners(self):
        inquiry,prefs = self.make();listing = self.listing()
        intros = []
        for pref,buyer in zip(prefs,[self.agent,self.other]):
            intro,created = workflow.introduce_listing(inquiry.pk,self.actor,{'listing_id':listing.pk,'preference':pref.pk})
            self.assertTrue(created);intros.append(intro)
            self.assertEqual(intro.buyer_consultant_id,buyer.pk)
            self.assertEqual(intro.preference_id,pref.pk)
            self.assertEqual(intro.preference_id_snapshot,pref.pk)
            self.assertEqual(FollowUp.objects.get(introduction=intro,purpose=FollowUp.Purpose.INTRODUCTION_RESPONSE).consultant_id,buyer.pk)
            self.assertEqual(Task.objects.get(workflow_introduction=intro,workflow_purpose=Task.WorkflowPurpose.INTRO_RESPONSE).assigned_to_id,buyer.pk)
            again,created = workflow.introduce_listing(inquiry.pk,self.actor,{'listing_id':listing.pk,'preference':pref.pk})
            self.assertFalse(created);self.assertEqual(again.pk,intro.pk)
        self.assertNotEqual(intros[0].pk,intros[1].pk)

    def test_ambiguous_introduction_requires_need_and_foreign_need_is_rejected(self):
        inquiry,prefs = self.make();listing = self.listing()
        foreign,_ = self.make(count=1)
        for data in ({'listing_id':listing.pk}, {'listing_id':listing.pk,'preference':foreign.preferences.get().pk}):
            with self.subTest(data=data),self.assertRaises(ValidationError):
                workflow.introduce_listing(inquiry.pk,self.actor,data)
        self.assertFalse(inquiry.introductions.exists())

    def test_deleted_need_preserves_intro_history_but_cannot_target_other_need(self):
        inquiry,prefs = self.make();listing = self.listing()
        intro,_ = workflow.introduce_listing(inquiry.pk,self.actor,{'listing_id':listing.pk,'preference':prefs[0].pk})
        saved_id = prefs[0].pk;prefs[0].delete();intro.refresh_from_db()
        self.assertIsNone(intro.preference_id)
        self.assertEqual(intro.preference_id_snapshot,saved_id)
        with self.assertRaises(ValidationError):
            workflow.update_introduction(intro.pk,self.actor,{'version':intro.version,'feedback':'آزمایشی'})
        self.assertFalse(workflow.can_manage_introduction_route(self.other,intro))
        self.assertTrue(models.Introduction.objects.filter(pk=intro.pk).exists())

    def test_out_of_scope_same_type_need_cannot_be_changed_or_deleted(self):
        from django.contrib.auth.models import Group, Permission
        from apps.accounts.models import User
        from django.core.exceptions import PermissionDenied
        inquiry,prefs = self.make()
        prefs[1].districts.set([self.districts[50]])
        range_routing.sync_inquiry_routes(inquiry.pk,self.actor)
        limited = User.objects.create_user(username='آزمایشی-مدیر-یک-رنج',role='RANGE_MANAGER')
        self.r1.managers.add(limited)
        Group.objects.get(name='RANGE_MANAGER').permissions.add(*Permission.objects.filter(codename='inquiry.manage'))
        protected = self.payload(prefs[1],districts=[self.districts[50].pk])
        self.save(inquiry,[self.payload(prefs[0],max_amount=9000000),protected],limited)
        prefs[1].refresh_from_db()
        self.assertEqual(prefs[1].max_amount,3000000)
        # Hidden siblings are omitted from reads and must remain unchanged on save.
        self.save(inquiry,[self.payload(prefs[0])],limited)
        with self.assertRaises(PermissionDenied):
            self.save(inquiry,[self.payload(prefs[0]),{**protected,'max_amount':1}],limited)
        self.assertTrue(inquiry.preferences.filter(pk=prefs[1].pk).exists())

    def test_matching_visibility_is_per_need_not_shared_deal_district(self):
        inquiry,prefs = self.make();self.listing()
        # Both experts share the range, but neither gains the other's need.
        rows = workflow.match_listings(inquiry.pk,self.agent)
        self.assertEqual({row['preference'] for row in rows},{prefs[0].pk})
        self.assertTrue(rows[0]['preference_label'])
        rows = workflow.match_listings(inquiry.pk,self.other)
        self.assertEqual({row['preference'] for row in rows},{prefs[1].pk})

    def test_explicit_null_replaces_sole_need_with_new_identity_and_preserves_history(self):
        inquiry,prefs = self.make(count=1)
        old = prefs[0]
        old_responsibility = inquiry.responsibilities.get(preference=old)
        old_task_id = old_responsibility.task_id
        listing = self.listing()
        intro,_ = workflow.introduce_listing(inquiry.pk,self.actor,{'listing_id':listing.pk,'preference':old.pk})
        old_id = old.pk
        self.save(inquiry,[self.payload(old,id=None,max_amount=7000000)])
        current = inquiry.preferences.get()
        self.assertNotEqual(current.pk,old_id)
        old_responsibility.refresh_from_db();intro.refresh_from_db()
        self.assertFalse(old_responsibility.active)
        self.assertIsNone(old_responsibility.preference_id)
        self.assertEqual(intro.preference_id_snapshot,old_id)
        self.assertIsNone(intro.preference_id)
        if old_task_id:
            self.assertTrue(Task.objects.filter(pk=old_task_id).exists())

    def test_existing_other_need_introduction_retry_does_not_disclose_to_wrong_owner(self):
        from django.core.exceptions import PermissionDenied
        from django.contrib.auth.models import Group, Permission
        Group.objects.get(name='AGENT').permissions.add(*Permission.objects.filter(codename='introduction.manage'))
        inquiry,prefs = self.make();listing = self.listing()
        hidden,_ = workflow.introduce_listing(inquiry.pk,self.actor,{'listing_id':listing.pk,'preference':prefs[1].pk})
        with self.assertRaises(PermissionDenied):
            workflow.introduce_listing(inquiry.pk,self.agent,{'listing_id':listing.pk,'preference':prefs[1].pk})
        self.assertEqual(models.Introduction.objects.filter(pk=hidden.pk).count(),1)

    def test_owner_of_one_need_cannot_change_or_delete_other_same_range_same_district_need(self):
        from django.core.exceptions import PermissionDenied
        inquiry,prefs = self.make()
        original_b = self.payload(prefs[1])
        # Verbatim preservation is allowed while editing the actor's own need.
        self.save(inquiry,[self.payload(prefs[0],max_amount=6000000),original_b],self.agent)
        prefs[1].refresh_from_db()
        self.assertEqual(prefs[1].max_amount,3000000)
        self.save(inquiry,[self.payload(prefs[0])],self.agent)
        with self.assertRaises(PermissionDenied):
            self.save(inquiry,[self.payload(prefs[0]),{**original_b,'max_amount':1}],self.agent)
        prefs[1].refresh_from_db()
        self.assertEqual(prefs[1].max_amount,3000000)
        self.assertEqual(set(inquiry.preferences.values_list('pk',flat=True)),{pref.pk for pref in prefs})
