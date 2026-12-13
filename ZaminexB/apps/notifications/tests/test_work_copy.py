from django.test import TestCase, SimpleTestCase
from django.contrib.auth.models import Group, Permission
from apps.accounts.models import User, SalesRange
from apps.basics.models import Province, City, District, DealType
from apps.common.testing import CRMAPIClient
from apps.common.test_deal_schemas import dynamic_version_fixture
from apps.crm.models import RangeRoute
from apps.crm.services.range_notifications import notify_route_change
from apps.listings.models import PropertyFile
from apps.notifications.models import Notification
from apps.properties.models import Property


class HistoricalNotificationCopyTests(SimpleTestCase):
    def test_only_known_ambiguous_titles_with_matching_metadata_are_clarified(self):
        from apps.notifications.presentation import notification_title
        for subject, expected in [('PROPERTY_FILE', 'مسئول عرضه تعیین شد'), ('INQUIRY', 'مسئول درخواست متقاضی تعیین شد')]:
            note = Notification(title='تعیین کارشناس ارجاع', metadata={'subject_type':subject, 'event_kind':'range_route_assigned'})
            self.assertEqual(notification_title(note), expected)
            self.assertEqual(note.title, 'تعیین کارشناس ارجاع')
        for metadata in [None, [], {'subject_type':'PROPERTY_CASE','event_kind':'range_route_assigned'}, {'subject_type':'PROPERTY_FILE','event_kind':['bad']}]:
            note = Notification(title='تعیین کارشناس ارجاع', metadata=metadata)
            self.assertEqual(notification_title(note), note.title)
        note = Notification(title='درخواست در انتظار تأیید', metadata={'subject_type':'INQUIRY','event_kind':'range_route_assigned'})
        self.assertEqual(notification_title(note), note.title)


class WorkNotificationCopyTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='آزمایشی-متن-عرضه', role='AGENT')
        group = Group.objects.get(name='AGENT')
        group.permissions.add(*Permission.objects.filter(codename__in=['listing.view', 'listing.manage', 'property.view', 'task.view', 'followup.view']))
        city = City.objects.create(name='شهر آزمایشی متن', province=Province.objects.create(name='استان آزمایشی متن'))
        self.district = District.objects.create(name='محله آزمایشی متن', city=city)
        self.deal = DealType.objects.create(name='اجاره آزمایشی متن')
        version = dynamic_version_fixture(self.deal, 'RENT')
        self.range = SalesRange.objects.create(name='رنج آزمایشی متن')
        self.range.districts.add(self.district)
        self.range.deal_types.add(self.deal)
        self.range.members.add(self.user)
        prop = Property.objects.create(title='ملک آزمایشی متن', consultant=self.user, area=100, address='آزمایشی', district=self.district, status='AVAILABLE', review_status='APPROVED')
        self.listing = PropertyFile.objects.create(property=prop, deal_type=self.deal, deal_type_version=version, title='عرضه آزمایشی متن', created_by=self.user, assigned_to=self.user, status='DRAFT')
        self.route = RangeRoute.objects.create(listing=self.listing, deal_type=self.deal, district=self.district, sales_range=self.range, assigned_to=self.user, state='ASSIGNED')
        self.client = CRMAPIClient()
        self.client.force_authenticate(self.user)

    def test_supply_assignment_explains_the_actual_next_action(self):
        notify_route_change(self.route, {'state':'AWAITING_AGENT'}, actor=self.user)
        note = Notification.objects.get(metadata__event_kind='range_route_assigned')
        self.assertEqual(note.title, 'مسئول عرضه تعیین شد')
        self.assertIn('تکمیل قیمت و شرایط', note.message)
        self.assertIn(self.listing.title, note.message)
        self.assertEqual(note.metadata['subject_id'], self.listing.pk)
        self.assertEqual(note.metadata['subject_type'], 'PROPERTY_FILE')
        notify_route_change(self.route, {'state':'ASSIGNED', 'assigned_to_id':self.user.pk}, actor=self.user)
        self.assertEqual(Notification.objects.count(), 1)

    def test_poll_clarifies_known_old_title_without_rewriting_history(self):
        note = Notification.objects.create(user=self.user, type='task_assigned', title='تعیین کارشناس ارجاع', message='متن تاریخی', metadata={'event_kind':'range_route_assigned','subject_type':'PROPERTY_FILE','subject_id':self.listing.pk,'property_file_id':self.listing.pk,'range_route_id':self.route.pk})
        response = self.client.get('/common/api/notifications/')
        self.assertEqual(response.status_code, 200)
        row = next(row for row in response.data['notifications'] if row['id'] == note.pk)
        self.assertEqual(row['title'], 'مسئول عرضه تعیین شد')
        note.refresh_from_db()
        self.assertEqual(note.title, 'تعیین کارشناس ارجاع')
        self.assertEqual(row['message'], 'متن تاریخی')

    def test_supply_filters_keep_the_same_work_topic_on_server(self):
        from django.utils import timezone
        from apps.tasks.models import Task
        from apps.followups.models import FollowUp
        task = Task.objects.create(title='آزمایشی تکمیل عرضه', assigned_to=self.user, created_by=self.user, property=self.listing.property, due_date=timezone.localdate(), workflow_purpose='SUPPLY_ROUTE')
        self.route.task = task
        self.route.save(update_fields=['task'])
        follow = FollowUp.objects.create(title='آزمایشی پیگیری عرضه', consultant=self.user, created_by=self.user, range_route=self.route, property=self.listing.property, scheduled_at=timezone.now(), linked_task=task)
        Task.objects.create(title='آزمایشی کار مستقل', assigned_to=self.user, created_by=self.user, due_date=timezone.localdate())
        FollowUp.objects.create(title='آزمایشی پیگیری مستقل', consultant=self.user, created_by=self.user, scheduled_at=timezone.now())
        for path, expected in [('/tasks/api/tasks/?category=supply&scope=mine', task.pk), ('/followups/api/followups/?category=supply', follow.pk)]:
            response = self.client.get(path)
            self.assertEqual(response.status_code, 200)
            self.assertEqual([row['id'] for row in response.data['results']], [expected])
        response = self.client.get('/followups/api/followups/?category=followup')
        self.assertNotIn(follow.pk, [row['id'] for row in response.data['results']])

    def test_supply_note_disappears_after_read_permission_is_revoked(self):
        notify_route_change(self.route, {'state':'AWAITING_AGENT'}, actor=self.user)
        self.assertEqual(self.client.get('/common/api/notifications/').data['unreadCount'], 1)
        self.user.groups.clear()
        self.client.force_authenticate(User.objects.get(pk=self.user.pk))
        self.assertEqual(self.client.get('/common/api/notifications/').data['notifications'], [])

    def test_manager_role_without_read_grant_cannot_receive_supply_copy(self):
        group = Group.objects.get(name='GENERAL_MANAGER')
        group.permissions.clear()
        self.user.groups.set([group])
        notify_route_change(self.route, {'state':'AWAITING_AGENT'}, actor=self.user)
        self.assertFalse(Notification.objects.exists())

    def test_same_grant_outside_assignment_scope_does_not_expose_supply_note(self):
        outsider = User.objects.create_user(username='آزمایشی-خارج-متن', role='AGENT')
        Notification.objects.create(user=outsider, type='task_assigned', title='تعیین کارشناس ارجاع', metadata={'event_kind':'range_route_assigned','subject_type':'PROPERTY_FILE','subject_id':self.listing.pk,'range_route_id':self.route.pk})
        self.client.force_authenticate(outsider)
        self.assertEqual(self.client.get('/common/api/notifications/').data['notifications'], [])
