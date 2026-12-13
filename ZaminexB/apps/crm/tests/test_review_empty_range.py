from django.test import TestCase
from rest_framework.test import APIClient
from apps.accounts.models import User, CRMEntrySettings
from apps.crm.models import PropertyReview
from apps.properties.models import Property


class ReviewEmptyRangeTests(TestCase):
    def setUp(self):
        self.manager = User.objects.create_user(username='review-empty-manager', role='RANGE_MANAGER')
        self.client = APIClient()
        self.client.get("/" + CRMEntrySettings.get_solo().path + "/")
        self.client.force_authenticate(self.manager)
        prop = Property.objects.create(title="ملک آزمایشی خارج از رنج", consultant=self.manager, area=80)
        self.review = PropertyReview.objects.create(property=prop, version=1)

    def test_manager_without_range_gets_empty_paginated_queue(self):
        response = self.client.get('/crm/api/reviews/?decision=PENDING&page_size=1')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['count'], 0)
        self.assertEqual(response.data['results'], [])

    def test_all_decisions_remain_empty_without_range(self):
        response = self.client.get('/crm/api/reviews/?decision=ALL')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['results'], [])

    def test_unassigned_manager_cannot_retrieve_or_decide(self):
        self.assertEqual(self.client.get(f'/crm/api/reviews/{self.review.pk}/').status_code, 404)
        self.assertEqual(self.client.post(f'/crm/api/reviews/{self.review.pk}/decide/', {'decision':'APPROVED'}, format='json').status_code, 404)

    def test_agent_still_cannot_access_queue(self):
        agent = User.objects.create_user(username='review-empty-agent', role='AGENT')
        self.client.force_authenticate(agent)
        self.assertEqual(self.client.get('/crm/api/reviews/').status_code, 403)

    def test_anonymous_still_cannot_access_queue(self):
        self.client.force_authenticate(None)
        self.assertIn(self.client.get('/crm/api/reviews/').status_code, (401, 403, 404))

    def test_general_manager_still_sees_queue(self):
        user = User.objects.create_user(username='review-empty-general', role='GENERAL_MANAGER')
        self.client.force_authenticate(user)
        response = self.client.get('/crm/api/reviews/?decision=PENDING&page_size=1')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['count'], 1)
        self.assertEqual(response.data['results'][0]['id'], self.review.pk)
