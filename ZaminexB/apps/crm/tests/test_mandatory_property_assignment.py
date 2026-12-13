from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from apps.common.testing import CRMAPIClient as APIClient
from apps.accounts.models import User
from apps.crm import models


class MandatoryPropertyAssignmentTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='mandatory-admin', role='ADMIN')
        self.expert = User.objects.create_user(username='mandatory-expert', role='AGENT')
        self.client = APIClient()
        from apps.accounts.models import CRMEntrySettings
        gate = self.client.get('/' + CRMEntrySettings.get_solo().path + '/')
        self.assertEqual(gate.status_code, 302)
        self.assertEqual(gate["Location"], "/accounts/login/")
        self.client.force_authenticate(self.user)
        response = self.client.post('/crm/api/property-cases/', {'contact_full_name': 'مالک آزمایشی', 'contact_phone': '09123456789', 'description': 'پرونده آزمایشی', 'assigned_to': self.expert.pk}, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        self.case_id = response.data['id']

    def assign(self):
        # Registration now atomically accepts and assigns the chosen responsible person.
        return self.client.get(f'/crm/api/property-cases/{self.case_id}/')

    def test_assignment_opens_appraisal_without_consultant_confirmation(self):
        response = self.assign()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['stage'], 'appraisal')
        self.assertEqual(response.data['acceptance_status'], 'ACCEPTED')
        self.assertTrue(models.PropertyAppraisal.objects.filter(registration_request_id=self.case_id).exists())

    def test_registration_assigns_same_owner_and_appraiser_in_current_cycle(self):
        assigned = self.assign()
        self.assertEqual(assigned.status_code, 200, assigned.content)
        case = models.PropertyRegistrationRequest.objects.get(pk=self.case_id)
        self.assertEqual(case.case_owner_id, self.expert.pk)
        self.assertEqual(case.assigned_to_id, self.expert.pk)
        self.assertEqual(case.cycles.get(number=case.appraisal_cycle).appraiser_id, self.expert.pk)
        response = self.client.get(f'/crm/api/property-cases/{self.case_id}/')
        self.assertEqual(response.data['stage'], 'appraisal')

    def test_consultant_cannot_reject_mandatory_assignment(self):
        assigned = self.assign()
        self.assertEqual(assigned.status_code, 200, assigned.content)
        self.client.force_authenticate(self.expert)
        response = self.client.post(f'/crm/api/property-cases/{self.case_id}/reject_assignment/', {'reason': 'رد آزمایشی'}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_assigned_consultant_can_save_without_separate_acceptance(self):
        assigned = self.assign()
        self.assertEqual(assigned.status_code, 200, assigned.content)
        agent = self.expert
        case = models.PropertyRegistrationRequest.objects.get(pk=self.case_id)
        self.client.force_authenticate(agent)
        response = self.client.post(f'/crm/api/property-cases/{self.case_id}/save_workspace/', {'version': case.version, 'area': 80, 'address': 'نشانی آزمایشی'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        case.refresh_from_db()
        self.assertEqual(case.acceptance_status, 'ACCEPTED')

    def test_first_step_candidates_and_atomic_assignment(self):
        from apps.accounts.models import SalesRange
        scope = SalesRange.objects.create(name='رنج آزمایشی مرحله اول')
        manager = User.objects.create_user(username='first-step-manager', role='RANGE_MANAGER')
        agent = User.objects.create_user(username='first-step-agent', role='AGENT')
        finance = User.objects.create_user(username='first-step-finance', role='FINANCE')
        scope.managers.add(manager)
        scope.members.add(agent, finance, self.user)
        url = f'/crm/api/scopes/{scope.pk}/assignable-staff/'
        candidates = self.client.get(url)
        self.assertEqual(candidates.status_code, 200, candidates.data)
        self.assertEqual({row['id'] for row in candidates.data}, {manager.pk, agent.pk, self.expert.pk, self.user.pk})
        body = {'contact_full_name': 'مالک آزمایشی ارجاع', 'contact_phone': '09121112233', 'description': 'ملک آزمایشی', 'sales_range': scope.pk, 'assigned_to': agent.pk, 'due_at': (timezone.now() + timedelta(days=3)).isoformat()}
        response = self.client.post('/crm/api/property-cases/', body, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['assigned_to'], agent.pk)
        self.assertEqual(response.data['stage'], 'appraisal')
        contact_id = response.data['contact']
        self.client.force_authenticate(manager)
        scoped = self.client.get(url)
        self.assertEqual(scoped.status_code, 200)
        self.assertEqual({row['id'] for row in scoped.data}, {manager.pk, agent.pk, self.user.pk})
        body.pop('contact_full_name')
        body.pop('contact_phone')
        body['contact'] = contact_id
        response = self.client.post('/crm/api/property-cases/', body, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['stage'], 'appraisal')

    def test_invalid_explicit_deadline_rolls_back_registration(self):
        from apps.accounts.models import SalesRange
        scope = SalesRange.objects.create(name='رنج آزمایشی اعتبارسنجی')
        agent = User.objects.create_user(username='first-step-no-due', role='AGENT')
        scope.members.add(agent)
        before = (models.Contact.objects.count(), models.PropertyRegistrationRequest.objects.count())
        response = self.client.post('/crm/api/property-cases/', {'contact_full_name': 'مالک آزمایشی ناقص', 'contact_phone': '09120001122', 'sales_range': scope.pk, 'assigned_to': agent.pk, 'due_at': (timezone.now()-timedelta(days=1)).isoformat()}, format='json')
        self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(before, (models.Contact.objects.count(), models.PropertyRegistrationRequest.objects.count()))

    def test_registration_without_due_uses_five_day_policy(self):
        case = models.PropertyRegistrationRequest.objects.get(pk=self.case_id)
        self.assertEqual(case.acceptance_status, 'ACCEPTED')
        self.assertAlmostEqual((case.due_at-case.created_at).total_seconds(), 5*86400, delta=5)

    def test_manager_accepts_and_assigns_consultants_lead_in_one_action(self):
        from apps.accounts.models import SalesRange
        scope = SalesRange.objects.create(name='رنج آزمایشی پذیرش')
        manager = User.objects.create_user(username='reception-manager', role='RANGE_MANAGER')
        agent = User.objects.create_user(username='reception-agent', role='AGENT')
        scope.managers.add(manager)
        scope.members.add(agent)
        self.client.force_authenticate(agent)
        lead = self.client.post('/crm/api/property-cases/', {'contact_full_name': 'مالک آزمایشی سرنخ', 'contact_phone': '09124445566', 'sales_range': scope.pk}, format='json')
        self.assertEqual(lead.status_code, 201, lead.data)
        self.assertEqual(lead.data['stage'], 'reception')
        self.assertEqual(lead.data['created_by'], agent.pk)
        self.client.force_authenticate(manager)
        url = f"/crm/api/property-cases/{lead.data['id']}/accept_lead/"
        invalid = self.client.post(url, {'version': lead.data['version'], 'assigned_to': agent.pk, 'due_at': (timezone.now()-timedelta(days=1)).isoformat()}, format='json')
        self.assertEqual(invalid.status_code, 400, invalid.data)
        self.assertEqual(models.PropertyRegistrationRequest.objects.get(pk=lead.data['id']).lead_status, 'PENDING')
        response = self.client.post(url, {'version': lead.data['version'], 'assigned_to': agent.pk, 'due_at': (timezone.now() + timedelta(days=3)).isoformat()}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['stage'], 'appraisal')
        self.assertEqual(response.data['assigned_to'], agent.pk)
