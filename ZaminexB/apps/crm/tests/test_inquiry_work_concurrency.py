from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from django.db import close_old_connections
from django.test import Client, TransactionTestCase
from apps.accounts.models import StaffProfile
from apps.common.thread_locals import set_current_user
from apps.crm.services.inquiry_shares import create_share, link_path
from apps.followups.models import FollowUp
from .test_inquiry_workflow import InquiryFlowBase
from .test_introduction_followup_lifecycle import IntroductionFollowUpLifecycleTests


class InquiryWorkConcurrencyTests(TransactionTestCase):
    activate_supply_fixture = InquiryFlowBase.activate_supply_fixture
    route_inquiry = InquiryFlowBase.route_inquiry
    auth = InquiryFlowBase.auth
    contract_layout_fixture = staticmethod(InquiryFlowBase.contract_layout_fixture)

    def setUp(self):
        set_current_user(None)
        InquiryFlowBase.setUp(self)

    def tearDown(self):
        set_current_user(None)
        super().tearDown()

    def test_competing_public_responses_leave_one_real_resolution(self):
        inquiry, intro, followup = IntroductionFollowUpLifecycleTests.prepare(self)
        StaffProfile.objects.update_or_create(user=self.agent2, defaults={'mobile': '09121234567'})
        link = create_share(inquiry.pk, self.agent2, 'concurrency-test')
        path = link_path(link) + f'feedback/{intro.pk}/'
        barrier = Barrier(2)

        def respond(interest):
            close_old_connections()
            set_current_user(None)
            try:
                barrier.wait(timeout=15)
                return Client().post(path, {'customer_interest': interest, 'version': intro.version},
                    content_type='application/json').status_code
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as executor:
            futures = [executor.submit(respond, interest) for interest in ['INTERESTED', 'NOT_INTERESTED']]
            self.assertEqual(sorted(f.result(timeout=40) for f in futures), [200, 409])
        followup.refresh_from_db(); intro.refresh_from_db()
        self.assertEqual(followup.status, 'completed')
        self.assertEqual(followup.outcome, 'علاقه‌مند' if intro.customer_interest == 'INTERESTED' else 'عدم علاقه')
        self.assertEqual(followup.result_source, 'public')
        self.assertIsNone(followup.resolved_by_id)
        self.assertEqual(followup.linked_task.status, 'COMPLETED')
        self.assertEqual(FollowUp.objects.filter(introduction=intro, purpose='introduction_response', origin='automatic').count(), 1)
