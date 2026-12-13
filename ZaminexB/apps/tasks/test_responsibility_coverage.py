"""Task reads support multiple coverage projections without reverse one-to-one."""
from types import SimpleNamespace
from django.test import TestCase
from django.utils import timezone
from apps.common.testing import CRMAPIClient
from apps.common.test_deal_schemas import dynamic_version_fixture
from apps.crm.models import Inquiry, InquiryPreference, InquiryResponsibility, RangeRoute
from apps.listings.models import PropertyFile
from apps.properties.models import Property
from apps.tasks.models import Task
from apps.tasks.views import TaskViewSet
from apps.tasks.serializers import TaskSerializer


class TaskResponsibilityCoverageTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from apps.crm.tests.test_range_route_alerts import RangeRouteAlertTests
        RangeRouteAlertTests.setUpTestData.__func__(cls)
        cls.inquiry = Inquiry.objects.create(contact=cls.contact)
        cls.preference = InquiryPreference.objects.create(inquiry=cls.inquiry, deal_type=cls.buy)
        cls.preference.districts.add(cls.a, cls.b)
        cls.inquiry_task = Task.objects.create(title='نیاز آزمایشی', assigned_to=cls.agent,
            created_by=cls.actor, inquiry=cls.inquiry, due_date=timezone.localdate())
        cls.responsibility = InquiryResponsibility.objects.create(inquiry=cls.inquiry,
            preference=cls.preference, preference_id_snapshot=cls.preference.pk,
            sales_range=cls.r1, assigned_to=cls.agent, state='ASSIGNED', task=cls.inquiry_task)
        for district in (cls.a, cls.b):
            RangeRoute.objects.create(inquiry=cls.inquiry, preference=cls.preference,
                responsibility=cls.responsibility, district=district, deal_type=cls.buy,
                sales_range=cls.r1, assigned_to=cls.agent, state='ASSIGNED', task=cls.inquiry_task)
        prop = Property.objects.create(title='عرضه آزمایشی', consultant=cls.actor, area=100,
            address='آزمایشی', district=cls.a, review_status='APPROVED', status='AVAILABLE', property_type='APARTMENT')
        cls.listing = PropertyFile.objects.create(property=prop, deal_type=cls.buy,
            deal_type_version=dynamic_version_fixture(cls.buy,'SALE'), title='عرضه آزمایشی', created_by=cls.actor,
            status='DRAFT', sale_price=1000000, terms={'sale_price':1000000})
        cls.supply_task = Task.objects.create(title='کار عرضه آزمایشی', assigned_to=cls.agent,
            created_by=cls.actor, property=prop, due_date=timezone.localdate())
        RangeRoute.objects.create(listing=cls.listing, district=cls.a, deal_type=cls.buy,
            sales_range=cls.r1, assigned_to=cls.agent, state='ASSIGNED', task=cls.supply_task)

    def queryset(self):
        view = TaskViewSet()
        view.request = SimpleNamespace(user=self.actor, query_params={})
        view.action = 'list'
        return view.get_queryset().filter(pk__in=[self.supply_task.pk,self.inquiry_task.pk])

    def test_supply_annotation_preserved_and_inquiry_multicoverage_does_not_duplicate_task(self):
        qs = self.queryset()
        with self.assertNumQueries(1):
            rows = dict(qs.values_list('pk','supply_file_id'))
        self.assertEqual(rows, {self.supply_task.pk:self.listing.pk,self.inquiry_task.pk:None})

    def test_supply_file_serialization_needs_no_related_query(self):
        rows = list(self.queryset())
        serializer = TaskSerializer()
        with self.assertNumQueries(0):
            values = {row.pk:serializer.get_supplyFileId(row) for row in rows}
        self.assertEqual(values[self.supply_task.pk],self.listing.pk)
        self.assertIsNone(values[self.inquiry_task.pk])

    def test_task_list_evaluates_without_removed_reverse_one_to_one(self):
        client = CRMAPIClient(); client.force_authenticate(self.actor)
        response = client.get('/tasks/api/tasks/')
        self.assertEqual(response.status_code,200,response.data)
        data = response.data['results'] if isinstance(response.data,dict) else response.data
        rows = {row['id']:row for row in data}
        self.assertEqual(rows[self.supply_task.pk]['supplyFileId'],self.listing.pk)
        self.assertIsNone(rows[self.inquiry_task.pk]['supplyFileId'])

    def test_direct_serializer_resolves_supply_link_without_queryset_annotation(self):
        supply = Task.objects.get(pk=self.supply_task.pk)
        inquiry = Task.objects.get(pk=self.inquiry_task.pk)
        serializer = TaskSerializer()
        with self.assertNumQueries(1):
            self.assertEqual(serializer.get_supplyFileId(supply),self.listing.pk)
        with self.assertNumQueries(1):
            self.assertIsNone(serializer.get_supplyFileId(inquiry))
        self.assertEqual(TaskSerializer(supply).data['supplyFileId'],self.listing.pk)
