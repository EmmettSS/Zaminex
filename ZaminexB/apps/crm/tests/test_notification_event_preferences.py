from apps.common.testing import CRMClient
from apps.crm.models import WorkflowSettings
from apps.notifications.models import Notification
from apps.notifications.services import notify_users
from .test_introduction_followup import PublicInterestNotificationTests
from .test_system_notification_settings import SystemNotificationSettingsTests
from apps.crm.services.inquiry_shares import create_share, link_path


class EventPreferenceTests(SystemNotificationSettingsTests):
    def test_specific_event_can_override_legacy_group_and_other_events_stay_off(self):
        settings = WorkflowSettings.load()
        settings.notification_preferences = {'task_assigned': False, 'event.public_interest': True}
        settings.save()
        notify_users([self.agent], notification_type='task_assigned', event_kind='public_interest', title='آزمایشی علاقه', message='')
        notify_users([self.agent], notification_type='task_assigned', event_kind='introduction_created', title='آزمایشی معرفی', message='')
        self.assertEqual(list(Notification.objects.values_list('title', flat=True)), ['آزمایشی علاقه'])
        self.assertEqual(Notification.objects.get().metadata['event_kind'], 'public_interest')

    def test_api_expands_legacy_effective_values_without_changing_stored_preferences(self):
        settings = WorkflowSettings.load()
        settings.notification_preferences = {'task_assigned': False}
        settings.save()
        self.client.force_authenticate(self.admin)
        data = self.client.get(self.url).data
        self.assertFalse(data['notification_preferences']['event.public_interest'])
        self.assertFalse(data['notification_preferences']['event.introduction_created'])
        settings.refresh_from_db()
        self.assertEqual(settings.notification_preferences, {'task_assigned': False})

    def test_saving_one_expanded_event_keeps_other_legacy_disabled_events_off(self):
        settings = WorkflowSettings.load()
        settings.notification_preferences = {'task_assigned': False}
        settings.save()
        self.client.force_authenticate(self.admin)
        preferences = self.client.get(self.url).data['notification_preferences']
        preferences['event.public_interest'] = True
        response = self.client.patch(self.url, {'notification_preferences': preferences}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data['notification_preferences']['event.public_interest'])
        self.assertFalse(response.data['notification_preferences']['event.introduction_created'])

    def test_ticket_switches_cover_close_reopen_and_metadata_routes(self):
        from apps.tickets.models import Ticket, TicketParticipant, TicketStatus
        from apps.tickets.services import close_ticket, reopen_ticket, update_ticket_metadata
        from apps.tasks.models import Task
        from django.utils import timezone
        task = Task.objects.create(title='آزمایشی', assigned_to=self.agent, created_by=self.admin, due_date=timezone.localdate())
        ticket = Ticket.objects.create(title='آزمایشی', subject_type='TASK', subject_id=task.pk, task=task, created_by=self.admin)
        TicketParticipant.objects.create(ticket=ticket, user=self.admin, role='OWNER')
        TicketParticipant.objects.create(ticket=ticket, user=self.agent, role='RECIPIENT')
        operations = [
            ('ticket_closed', TicketStatus.WAITING_REPLY, lambda: close_ticket(ticket=ticket, actor=self.admin)),
            ('ticket_reopened', TicketStatus.CLOSED, lambda: reopen_ticket(ticket=ticket, actor=self.admin)),
            ('ticket_closed', TicketStatus.WAITING_REPLY, lambda: update_ticket_metadata(ticket=ticket, actor=self.admin, changes={'status':TicketStatus.CLOSED})),
            ('ticket_reopened', TicketStatus.CLOSED, lambda: update_ticket_metadata(ticket=ticket, actor=self.admin, changes={'status':TicketStatus.WAITING_REPLY})),
            ('ticket_status_updated', TicketStatus.WAITING_REPLY, lambda: update_ticket_metadata(ticket=ticket, actor=self.admin, changes={'status':TicketStatus.ANSWERED})),
        ]
        for kind, initial, action in operations:
            with self.subTest(kind=kind, initial=initial):
                settings = WorkflowSettings.load()
                settings.notification_preferences = {f'event.{kind}': False}
                settings.save()
                Ticket.objects.filter(pk=ticket.pk).update(status=initial)
                before = Notification.objects.count()
                action()
                self.assertEqual(Notification.objects.count(), before)
                settings.notification_preferences = {f'event.{kind}': True}
                settings.save()
                Ticket.objects.filter(pk=ticket.pk).update(status=initial)
                action()
                note = Notification.objects.latest('pk')
                self.assertEqual(note.metadata['event_kind'], kind)
                self.assertEqual(note.user_id, self.agent.pk)
                self.assertEqual(note.metadata['ticketId'], ticket.pk)

    def test_finance_receive_and_pay_switches_are_independent(self):
        from apps.crm.services.finance_workflow import _notify_finance
        settings = WorkflowSettings.load()
        settings.notification_preferences = {'event.payment_received': False, 'event.payment_payout_reversed': False}
        settings.save()
        for kind, parent in [('payment_received','payment_recorded'), ('payment_paid','payment_recorded'), ('payment_receipt_reversed','payment_reversed'), ('payment_payout_reversed','payment_reversed')]:
            _notify_finance([self.agent], notification_type=parent, event_kind=kind, title='آزمایشی مالی', message='', metadata={'subject_type':'PAYMENT','subject_id':1}, event_key=f'آزمایشی:{kind}')
        self.assertEqual(set(Notification.objects.values_list('metadata__event_kind',flat=True)), {'payment_paid','payment_receipt_reversed'})


class PublicInterestPreferenceTests(PublicInterestNotificationTests):
    def test_disabling_public_interest_keeps_feedback_but_suppresses_notification(self):
        settings = WorkflowSettings.load()
        settings.notification_preferences = {'event.public_interest': False}
        settings.save()
        self.intro.customer_interest = 'UNKNOWN'
        self.intro.save(update_fields=['customer_interest'])
        link = create_share(self.inquiry.pk, self.agent2, 'آزمایشی-interest-disabled')
        public = CRMClient()
        response = public.post(link_path(link)+f'feedback/{self.intro.pk}/', {'customer_interest':'INTERESTED','version':self.intro.version},content_type='application/json')
        self.assertEqual(response.status_code, 200, response.content)
        self.intro.refresh_from_db()
        self.assertEqual(self.intro.customer_interest, 'INTERESTED')
        self.assertFalse(Notification.objects.filter(title='علاقه‌مندی متقاضی به ملک').exists())
