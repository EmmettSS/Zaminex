from django.test import TestCase
from django.utils import timezone

from apps.crm import models
from apps.crm.services import range_routing, range_work
from apps.followups.models import FollowUp
from apps.listings.models import PropertyFile
from apps.properties.models import Property
from apps.tasks.models import Task
from . import test_range_routing as routing_fixtures


class RouteMilestoneDatabaseTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        routing_fixtures.RangeRoutingTests.setUpTestData.__func__(cls)

    def prepare(self):
        from apps.common.test_deal_schemas import dynamic_version_fixture
        version = dynamic_version_fixture(self.buy, 'SALE')
        self.r1.members.add(self.actor)
        self.r2.members.add(self.actor)
        self.r2.deal_types.add(self.buy)
        inquiry = models.Inquiry.objects.create(contact=self.contact, created_by=self.actor,
            lead_status='ACCEPTED', acceptance_status='ACCEPTED', needs_confirmed_at=timezone.now())
        pref = models.InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.buy, deal_type_version=version)
        pref.districts.set([self.a, self.b])
        range_routing.sync_inquiry_routes(inquiry.pk, self.actor)
        for route in inquiry.range_routes.all():
            route.refresh_from_db()
            range_routing.decide_route(route.pk, self.actor, version=route.version, assigned_to_id=self.actor.pk)
        prop = Property.objects.create(consultant=self.actor, title='ملک آزمایشی تکمیل کار', area=100, address='آزمایشی',
            district=self.a, review_status='APPROVED', status='AVAILABLE', property_type='APARTMENT')
        listing = PropertyFile.objects.create(property=prop, deal_type=self.buy, deal_type_version=version,
            title='عرضه آزمایشی تکمیل کار', created_by=self.actor, status='DRAFT',
            sale_price=1000000, terms={'sale_price': 1000000})
        intro = models.Introduction.objects.create(inquiry=inquiry, property_file=listing,
            introduced_by=self.actor, buyer_consultant=self.actor)
        return inquiry, listing, intro

    def test_introduction_completes_only_its_neighborhood_and_preserves_response_work(self):
        inquiry, listing, intro = self.prepare()
        response = FollowUp.objects.create(inquiry=inquiry, introduction=intro, consultant=self.actor,
            created_by=self.actor, title='آزمایشی دریافت نظر معرفی', scheduled_at=timezone.now(),
            origin=FollowUp.Origin.AUTOMATIC, purpose=FollowUp.Purpose.INTRODUCTION_RESPONSE)
        manual = Task.objects.create(inquiry=inquiry, assigned_to=self.actor, created_by=self.actor,
            title='آزمایشی کار دستی', due_date=timezone.localdate(), source='manual')
        from django.db import transaction
        with transaction.atomic():
            range_work.complete_introduction_search(intro, self.actor)
        own = inquiry.range_routes.get(district=self.a)
        other = inquiry.range_routes.get(district=self.b)
        self.assertEqual(own.task.status, 'COMPLETED')
        self.assertEqual(other.task.status, 'PENDING')
        result = FollowUp.objects.get(responsibility=own.responsibility, purpose=FollowUp.Purpose.RANGE_ROUTE, status='completed')
        self.assertIn('1 ملک معرفی شد', result.outcome)
        response.refresh_from_db(); manual.refresh_from_db(); inquiry.refresh_from_db()
        self.assertEqual(response.status, 'scheduled')
        self.assertEqual(manual.status, 'PENDING')
        self.assertEqual(inquiry.status, 'ACTIVE')

    def test_rejection_starts_a_new_search_cycle_and_keeps_completed_history(self):
        inquiry, listing, intro = self.prepare()
        from django.db import transaction
        with transaction.atomic():
            range_work.complete_introduction_search(intro, self.actor)
        route = inquiry.range_routes.get(district=self.a)
        old_task = route.task
        range_work.sync_route_work(route, self.actor)
        route.refresh_from_db()
        self.assertEqual(route.task_id, old_task.pk)
        intro.customer_interest = 'NOT_INTERESTED'; intro.status = 'CLOSED'
        intro.save(update_fields=['customer_interest', 'status'])
        range_work.sync_route_work(route, self.actor)
        route.refresh_from_db(); old_task.refresh_from_db()
        self.assertNotEqual(route.task_id, old_task.pk)
        self.assertEqual(old_task.status, 'COMPLETED')
        self.assertEqual(route.task.status, 'PENDING')

    def test_publishing_supply_completes_its_registration_work(self):
        inquiry, listing, intro = self.prepare()
        range_routing.sync_listing_routes(listing.pk, self.actor)
        route = listing.range_routes.get()
        range_routing.decide_route(route.pk, self.actor, version=route.version, assigned_to_id=self.actor.pk)
        listing.refresh_from_db(); route.refresh_from_db()
        task_id = route.task_id
        self.assertEqual(route.task.status, 'PENDING')
        from apps.crm.services.supply_workflow import save_listing
        save_listing(self.actor, {'version': listing.version, 'status': 'ACTIVE'}, listing_instance=listing)
        task = Task.objects.get(pk=task_id)
        self.assertEqual(task.status, 'COMPLETED')
        self.assertEqual(task.resolution_reason, 'ثبت و انتشار فایل عرضه انجام شد.')


    def test_active_supply_reconciliation_finishes_work_and_uses_descriptive_title(self):
        _, listing, _ = self.prepare()
        range_routing.sync_listing_routes(listing.pk, self.actor)
        route = listing.range_routes.get()
        range_routing.decide_route(route.pk, self.actor, version=route.version, assigned_to_id=self.actor.pk)
        listing.refresh_from_db(); route.refresh_from_db()
        self.assertEqual(route.task.title, f'تکمیل و انتشار «{listing.title}»')
        PropertyFile.objects.filter(pk=listing.pk).update(status='ACTIVE')
        range_routing.sync_listing_routes(listing.pk, self.actor)
        route.refresh_from_db()
        self.assertEqual(route.task.status, 'COMPLETED')
        followup = FollowUp.objects.get(range_route=route, linked_task=route.task)
        self.assertEqual(followup.status, 'completed')
        self.assertEqual(followup.result_source, 'supply_registered')
        from apps.tasks.serializers import TaskSerializer
        from apps.followups.serializers import FollowUpListSerializer
        from types import SimpleNamespace
        context = {'request': SimpleNamespace(user=self.actor)}
        self.assertEqual(TaskSerializer(route.task, context=context).data['supplyFileId'], listing.pk)
        self.assertEqual(FollowUpListSerializer(followup, context=context).data['supplyFileId'], listing.pk)
        task_id = route.task_id
        range_routing.sync_listing_routes(listing.pk, self.actor)
        route.refresh_from_db()
        self.assertEqual(route.task_id, task_id)
        self.assertEqual(route.task.status, 'COMPLETED')

    def test_introduction_after_reset_creates_finished_search_before_main_sync(self):
        inquiry, listing, intro = self.prepare()
        route = inquiry.range_routes.get(district=self.a)
        FollowUp.objects.filter(responsibility=route.responsibility, purpose=FollowUp.Purpose.RANGE_ROUTE).delete()
        Task.objects.filter(pk=route.task_id).delete()
        route.refresh_from_db()
        self.assertIsNone(route.task_id)
        from django.db import transaction
        from apps.crm.services.inquiry_work_tasks import sync_main_inquiry_task
        with transaction.atomic():
            range_work.complete_introduction_search(intro, self.actor)
            sync_main_inquiry_task(inquiry, self.actor)
        route.refresh_from_db()
        self.assertEqual(route.task.status, 'COMPLETED')
        self.assertEqual(route.task.workflow_introduction_id, intro.pk)
        self.assertEqual(FollowUp.objects.get(responsibility=route.responsibility, purpose=FollowUp.Purpose.RANGE_ROUTE).status, 'completed')
        self.assertFalse(Task.objects.filter(inquiry=inquiry, workflow_purpose='INQUIRY_ROUTE', status='PENDING', coverage_routes__district=self.a).exists())
        self.assertEqual(inquiry.range_routes.get(district=self.b).task.status, 'PENDING')

    def test_five_introductions_resume_search_only_after_the_last_rejection(self):
        inquiry, listing, intro = self.prepare()
        intros = [intro]
        for index in range(4):
            prop = Property.objects.create(consultant=self.actor, title=f'ملک آزمایشی {index}', area=100,
                address='آزمایشی', district=self.a, review_status='APPROVED', status='AVAILABLE', property_type='APARTMENT')
            extra = PropertyFile.objects.create(property=prop, deal_type=self.buy, deal_type_version=listing.deal_type_version,
                title=f'عرضه آزمایشی {index}', created_by=self.actor, status='DRAFT', sale_price=1000000, terms={'sale_price':1000000})
            intros.append(models.Introduction.objects.create(inquiry=inquiry, property_file=extra,
                introduced_by=self.actor, buyer_consultant=self.actor))
        from django.db import transaction
        with transaction.atomic():
            range_work.complete_introduction_search(intros[-1], self.actor)
        route = inquiry.range_routes.get(district=self.a)
        original_id = route.task_id
        for item in intros[:-1]:
            item.customer_interest='NOT_INTERESTED'; item.status='CLOSED'
            item.save(update_fields=['customer_interest','status'])
            range_work.sync_route_work(route,self.actor)
            route.refresh_from_db()
            self.assertEqual(route.task_id,original_id)
            self.assertEqual(route.task.status,'COMPLETED')
        last=intros[-1]; last.customer_interest='NOT_INTERESTED'; last.status='CLOSED'
        last.save(update_fields=['customer_interest','status'])
        range_work.sync_route_work(route,self.actor)
        route.refresh_from_db()
        self.assertNotEqual(route.task_id,original_id)
        self.assertEqual(route.task.status,'PENDING')
        range_work.sync_route_work(route,self.actor)
        self.assertEqual(Task.objects.filter(inquiry=inquiry,workflow_purpose='INQUIRY_ROUTE',status='PENDING',coverage_routes__district=self.a).count(),1)

    def test_sale_introduction_does_not_finish_rental_search_in_the_same_district(self):
        inquiry, listing, intro = self.prepare()
        self.r1.deal_types.add(self.rent)
        pref = models.InquiryPreference.objects.create(inquiry=inquiry, deal_type=self.rent)
        pref.districts.set([self.a])
        range_routing.sync_inquiry_routes(inquiry.pk, self.actor)
        rent_route = inquiry.range_routes.get(district=self.a, deal_type=self.rent)
        range_routing.decide_route(rent_route.pk, self.actor, version=rent_route.version, assigned_to_id=self.actor.pk)
        from django.db import transaction
        with transaction.atomic():
            range_work.complete_introduction_search(intro, self.actor)
        rent_route.refresh_from_db()
        self.assertEqual(rent_route.task.status, 'PENDING')
        sale_route = inquiry.range_routes.get(district=self.a, deal_type=self.buy)
        self.assertEqual(sale_route.task.status, 'COMPLETED')

    def test_expanding_completed_single_district_search_opens_new_cycle_without_reassignment(self):
        from apps.basics.models import District
        from django.db import transaction
        inquiry, _, intro = self.prepare()
        own = inquiry.range_routes.get(district=self.a)
        other = inquiry.range_routes.get(district=self.b)
        with transaction.atomic():
            range_work.complete_introduction_search(intro, self.actor)
        own.refresh_from_db(); other.refresh_from_db()
        old_task = own.task
        responsibility = own.responsibility
        old_version = responsibility.version
        events = responsibility.events.count()
        untouched = (other.task_id, other.responsibility.version)
        self.assertEqual(old_task.status, Task.Status.COMPLETED)
        district = District.objects.create(name='محله آزمایشی پوشش افزوده', city=self.city)
        self.r1.districts.add(district)
        pref = inquiry.preferences.get(deal_type=self.buy)
        pref.districts.add(district)
        range_routing.sync_inquiry_routes(inquiry.pk, self.actor)
        responsibility.refresh_from_db(); other.refresh_from_db(); old_task.refresh_from_db()
        self.assertEqual(responsibility.assigned_to_id, self.actor.pk)
        self.assertEqual(responsibility.version, old_version)
        self.assertEqual(responsibility.events.count(), events)
        self.assertNotEqual(responsibility.task_id, old_task.pk)
        self.assertEqual(responsibility.task.status, Task.Status.PENDING)
        self.assertEqual(old_task.status, Task.Status.COMPLETED)
        current = FollowUp.objects.get(responsibility=responsibility,
            purpose=FollowUp.Purpose.RANGE_ROUTE, status='scheduled')
        self.assertEqual(current.linked_task_id, responsibility.task_id)
        self.assertEqual(set(inquiry.range_routes.filter(responsibility=responsibility, criteria_active=True)
            .values_list('task_id', flat=True)), {responsibility.task_id})
        self.assertEqual((other.task_id, other.responsibility.version), untouched)
