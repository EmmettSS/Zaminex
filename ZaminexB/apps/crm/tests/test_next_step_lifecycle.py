"""Next actions follow the visible need and distinguish restricted work from errors."""
from datetime import timedelta
from django.contrib.auth.models import Group, Permission
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from apps.crm import models
from apps.crm.services import inquiry_workflow as workflow
from apps.crm.services.next_steps import inquiry_next_step
from . import test_same_type_needs_workflow as fixtures


class NeedNextStepTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        fixtures.SameTypeNeedsWorkflowTests.setUpTestData.__func__(cls)
        Group.objects.get(name='AGENT').permissions.add(*Permission.objects.filter(codename__in=[
            'introduction.view', 'introduction.manage', 'viewing.view', 'viewing.manage', 'deal.view', 'deal.manage']))

    make = fixtures.SameTypeNeedsWorkflowTests.make
    listing = fixtures.SameTypeNeedsWorkflowTests.listing

    def introduced(self, inquiry, preference, listing=None):
        intro, _ = workflow.introduce_listing(inquiry.pk, self.actor,
            {'listing_id': (listing or self.listing()).pk, 'preference': preference.pk})
        return intro

    def test_sibling_progress_does_not_obscure_own_matching(self):
        inquiry, prefs = self.make()
        self.introduced(inquiry, prefs[1])
        result = inquiry_next_step(inquiry, self.agent)
        self.assertEqual(result['key'], 'matching')
        self.assertTrue(result['canAct'])
        self.assertNotIn('کامل نیست', result['headline'])

    def test_hidden_response_followup_is_waiting_with_clear_reason(self):
        inquiry, prefs = self.make(count=1)
        self.introduced(inquiry, prefs[0])
        Group.objects.get(name='AGENT').permissions.remove(Permission.objects.get(codename='followup.view'))
        result = inquiry_next_step(inquiry, self.agent)
        self.assertEqual(result['key'], 'await_followup')
        self.assertEqual(result['state'], 'waiting')
        self.assertIsNone(result['target'])
        self.assertIn('پیگیری', result['headline'])
        self.assertIn('دسترسی', result['body'])

    def test_hidden_viewing_is_waiting_without_offering_duplicate(self):
        inquiry, prefs = self.make(count=1)
        intro = self.introduced(inquiry, prefs[0])
        intro.customer_interest='INTERESTED'; intro.save(update_fields=['customer_interest'])
        models.Viewing.objects.create(introduction=intro, assigned_to=self.other,
            scheduled_at=timezone.now()+timedelta(days=1))
        Group.objects.get(name='AGENT').permissions.remove(Permission.objects.get(codename='viewing.view'))
        result = inquiry_next_step(inquiry, self.agent)
        self.assertEqual(result['key'], 'await_viewing')
        self.assertEqual(result['state'], 'waiting')
        self.assertIsNone(result['target'])

    def test_more_visible_introductions_do_not_add_per_file_queries(self):
        inquiry, prefs = self.make(count=1)
        listing = self.listing()
        intro=self.introduced(inquiry,prefs[0],listing)
        intro.customer_interest='INTERESTED';intro.save(update_fields=['customer_interest'])
        with CaptureQueriesContext(connection) as one:
            inquiry_next_step(inquiry, self.actor)
        for number in range(5):
            file=self.listing()
            models.Introduction.objects.create(inquiry=inquiry, property_file=file,
                introduced_by=self.actor,buyer_consultant=self.agent,
                preference=prefs[0],preference_id_snapshot=prefs[0].pk,customer_interest='INTERESTED')
        with CaptureQueriesContext(connection) as many:
            inquiry_next_step(inquiry, self.actor)
        print(f'NEXT_STEP_SQL introductions=1:{len(one)}, introductions=6:{len(many)}')
        self.assertLessEqual(len(many),len(one)+3, f'one={len(one)}, many={len(many)}')

    def test_completed_uninterested_viewing_returns_to_matching(self):
        inquiry, prefs = self.make(count=1)
        intro = self.introduced(inquiry, prefs[0])
        intro.customer_interest='INTERESTED';intro.save(update_fields=['customer_interest'])
        models.Viewing.objects.create(introduction=intro, assigned_to=self.agent,
            scheduled_at=timezone.now()-timedelta(days=1), completed_at=timezone.now(), result='NOT_INTERESTED')
        self.assertEqual(inquiry_next_step(inquiry, self.agent)['key'], 'matching')

    def test_unavailable_visible_file_returns_to_matching(self):
        inquiry, prefs = self.make(count=1)
        intro = self.introduced(inquiry, prefs[0])
        from apps.properties.models import Property
        Property.objects.filter(pk=intro.property_file.property_id).update(status='INACTIVE')
        self.assertEqual(inquiry_next_step(inquiry, self.agent)['key'], 'matching')
