"""Populated-record evidence, exclusively on audit_settings disposable DB."""
from django.test import TestCase
from django.utils import timezone
from apps.accounts.test_employee_permission_database import EmployeePermissionDatabaseTests
from apps.accounts.permissions import has_permission
from apps.crm import models
from apps.crm.views import InquiryViewSet,IntroductionViewSet,ManagementScopeViewSet,ScopeMembershipViewSet
from apps.reports.views import ConsultantScopeReportView,PropertyReportView

class RoleAuditDatabaseTests(TestCase):
    setUp=EmployeePermissionDatabaseTests.setUp
    call=EmployeePermissionDatabaseTests.call
    grant=EmployeePermissionDatabaseTests.grant

    def test_introduction_revoke_blocks_direct_api_and_inquiry_timeline(self):
        contact=models.Contact.objects.create(full_name='متقاضی آزمایشی',created_by=self.agent)
        inquiry=models.Inquiry.objects.create(contact=contact,created_by=self.agent,assigned_to=self.agent,sales_range=self.range)
        intro=models.Introduction.objects.create(inquiry=inquiry,property_file=self.listing,introduced_by=self.agent,feedback='بازخورد آزمایشی محروم از مشاهده')
        self.grant('AGENT',['inquiry.view'])
        self.assertFalse(has_permission(self.agent,'introduction.view'))
        direct=self.call(IntroductionViewSet,'list',self.agent)
        self.assertEqual(direct.status_code,403)
        timeline=self.call(InquiryViewSet,'timeline',self.agent,pk=inquiry.pk)
        self.assertEqual(timeline.status_code,200,timeline.data)
        events=timeline.data.get('results',[]) if isinstance(timeline.data,dict) else timeline.data
        leaked=[e for e in events if e['type']=='introduction']
        self.assertEqual(leaked, [])

    def test_scopes_legacy_reads_require_scope_view(self):
        self.grant('RANGE_MANAGER',[])
        for view in (ManagementScopeViewSet,ScopeMembershipViewSet):
            with self.subTest(view=view.__name__):
                response=self.call(view,'list',self.manager)
                self.assertEqual(response.status_code,403)

    def test_scope_report_denies_without_report_grants(self):
        self.grant('AGENT',[])
        response=self.call(ConsultantScopeReportView,None,self.agent)
        self.assertEqual(response.status_code,403)

    def test_property_report_denies_without_property_or_report_grants(self):
        self.grant('AGENT',[])
        from rest_framework.test import force_authenticate
        request=self.factory.get('/audit-report/')
        force_authenticate(request,user=self.agent)
        response=PropertyReportView.as_view()(request,property_id=self.prop.pk)
        self.assertEqual(response.status_code,403)

    def test_timeline_each_related_section_has_independent_view_grant(self):
        from apps.tasks.models import Task
        from apps.followups.models import FollowUp
        from apps.accounts.permission_catalog import PERMISSION_CODES
        person=models.Contact.objects.create(full_name='متقاضی تاریخچه آزمایشی')
        inquiry=models.Inquiry.objects.create(contact=person,created_by=self.agent,assigned_to=self.agent,sales_range=self.range)
        intro=models.Introduction.objects.create(inquiry=inquiry,property_file=self.listing,introduced_by=self.agent,buyer_consultant=self.agent)
        models.Viewing.objects.create(introduction=intro,assigned_to=self.agent,scheduled_at=timezone.now(),notes='بازدید محرمانه آزمایشی')
        models.Deal.objects.create(introduction=intro,inquiry=inquiry,property_file=self.listing,assigned_to=self.agent,result_notes='مذاکره محرمانه آزمایشی')
        Task.objects.create(due_date=timezone.localdate(),title='کار تاریخچه آزمایشی',inquiry=inquiry,assigned_to=self.agent,created_by=self.agent)
        FollowUp.objects.create(title='پیگیری تاریخچه آزمایشی',inquiry=inquiry,consultant=self.agent,created_by=self.agent,scheduled_at=timezone.now())
        sections={'introduction':'introduction.view','viewing':'viewing.view','deal':'deal.view','task':'task.view','followup':'followup.view'}
        for expected,code in sections.items():
            with self.subTest(section=expected):
                self.grant('AGENT',['inquiry.view',code])
                response=self.call(InquiryViewSet,'timeline',self.agent,pk=inquiry.pk)
                self.assertEqual(response.status_code,200,response.data)
                rows=response.data.get('results',[]) if isinstance(response.data,dict) else response.data
                found={item['type'] for item in rows} & sections.keys()
                self.assertEqual(found,{expected})

    def test_document_and_media_revoke_cannot_be_bypassed_by_management_scope(self):
        from apps.accounts.models import User
        from apps.common.document_search import can_view_document
        from apps.common.media import _can_access_media
        from apps.properties.models import PropertyImage
        image=PropertyImage.objects.create(property=self.prop,image='properties/images/audit-access.jpg')
        for role in ('GENERAL_MANAGER','INTERNAL_MANAGER','RANGE_MANAGER','AGENT','FINANCE'):
            actor=self.agent if role=='AGENT' else self.manager if role=='RANGE_MANAGER' else User.objects.create_user(username=f'فایل آزمایشی {role}',role=role)
            self.grant(role,[])
            self.assertFalse(can_view_document(actor,'properties.property',self.prop))
            self.assertFalse(_can_access_media(actor,image.image.name))
            self.grant(role,['property.view'])
            self.assertEqual(can_view_document(actor,'properties.property',self.prop),role!='FINANCE')
            self.assertEqual(_can_access_media(actor,image.image.name),role!='FINANCE')

    def test_report_related_sources_disappear_after_revocation_without_cache_delay(self):
        from apps.reports.caching import cached_property_report
        from apps.tasks.models import Task
        Task.objects.create(due_date=timezone.localdate(),title='کار گزارش آزمایشی',property=self.prop,assigned_to=self.agent,created_by=self.agent)
        self.grant('AGENT',['property.view','report.view','task.view','listing.view'])
        report=cached_property_report(self.prop,user=self.agent)
        self.assertEqual(report['kpis']['listingCount'],1)
        self.grant('AGENT',['property.view','report.view'])
        report=cached_property_report(self.prop,user=self.agent)
        self.assertEqual(report['kpis']['listingCount'],0)
        self.assertEqual(report['charts']['exposureTimeline'],[])

    def test_staff_status_grant_is_independent_and_cannot_change_notes(self):
        from apps.accounts.models import StaffProfile
        from apps.accounts.views import ConsultantProfileViewSet
        from apps.crm.foundation_api import StaffViewSet
        profile,_=StaffProfile.objects.get_or_create(user=self.agent,defaults={'full_name':'کارمند آزمایشی'})
        self.grant('RANGE_MANAGER',['staff.status'])
        for view in (ConsultantProfileViewSet,StaffViewSet):
            payload={'is_active':False}
            if view is StaffViewSet:payload['version']=profile.version
            response=self.call(view,'partial_update',self.manager,'patch',payload,profile.pk)
            self.assertEqual(response.status_code,200,response.data)
            profile.refresh_from_db();self.agent.refresh_from_db()
            self.assertFalse(profile.is_active);self.assertFalse(self.agent.is_active)
            # Restore only the synthetic fixture so both API aliases get the same case.
            profile.is_active=True;profile.save(update_fields=['is_active'])
            self.agent.is_active=True;self.agent.save(update_fields=['is_active'])
            payload={'notes':'غیرمجاز آزمایشی','version':profile.version}
            response=self.call(view,'partial_update',self.manager,'patch',payload,profile.pk)
            self.assertEqual(response.status_code,403,response.data)

    def test_base_data_and_channels_valid_writes_are_independent(self):
        from apps.basics.views import PropertyUsageViewSet,CityViewSet
        from apps.basics.channel_api import MarketingChannelViewSet
        self.grant('AGENT',['basics.manage'])
        response=self.call(PropertyUsageViewSet,'create',self.agent,'post',{'name':'کاربری آزمایشی','displayName':'آزمایشی'})
        self.assertEqual(response.status_code,403,response.data)
        self.grant('AGENT',['basics.property_types'])
        response=self.call(PropertyUsageViewSet,'create',self.agent,'post',{'name':'کاربری آزمایشی','displayName':'آزمایشی'})
        self.assertEqual(response.status_code,201,response.data)
        self.grant('AGENT',['channels.incoming'])
        for kind,expected in [('publish',403),('incoming',201)]:
            response=self.call(MarketingChannelViewSet,'create',self.agent,'post',{'kind':kind,'label':'کانال مستقل آزمایشی'})
            self.assertEqual(response.status_code,expected,response.data)

    def test_dashboard_and_form_options_keep_read_grants(self):
        from apps.crm.views import DashboardViewSet
        self.grant('AGENT',[])
        self.assertEqual(self.call(DashboardViewSet,'summary',self.agent).status_code,403)
        self.grant('AGENT',['analytics.view'])
        response=self.call(DashboardViewSet,'summary',self.agent,data={'from':'2026-11-01','to':'2026-11-23'})
        self.assertEqual(response.status_code,200,response.data)
        self.assertEqual(response.data['team'],[])
        self.assertEqual(response.data['finance'],{})
        self.assertEqual(response.data['counters']['property_cases'],0)
        self.grant('AGENT',['inquiry.view'])
        response=self.call(ManagementScopeViewSet,'form_options',self.agent)
        self.assertEqual(response.status_code,200,response.data)
        self.assertTrue(response.data)
        self.assertEqual(set(response.data[0]),{'id','name','is_active'})
        response=self.call(ScopeMembershipViewSet,'form_options',self.agent)
        self.assertEqual(response.status_code,200,response.data)
        self.assertTrue(response.data)
        self.assertEqual(set(response.data[0]),{'id','user','full_name'})

    def test_legacy_analytics_dashboard_cannot_reintroduce_revoked_data(self):
        from apps.analytics.views import AnalyticsDashboardView
        self.grant('AGENT',['analytics.view'])
        response=self.call(AnalyticsDashboardView,None,self.agent)
        self.assertEqual(response.status_code,200,response.data)
        self.assertEqual(response.data['propertyCount'],0)
        self.assertEqual(response.data['listingCount'],0)
        self.assertEqual(response.data['revenueMonthly'],[])
        self.assertEqual(response.data['topConsultants'],[])
        self.assertIsNone(response.data['myReport'])

    def test_staff_directory_does_not_imply_performance_access(self):
        from apps.accounts.models import StaffProfile
        from apps.accounts.views import ConsultantProfileViewSet
        profile,_=StaffProfile.objects.get_or_create(user=self.agent,defaults={'full_name':'کارمند آزمایشی'})
        self.grant('RANGE_MANAGER',['staff.manage'])
        response=self.call(ConsultantProfileViewSet,'retrieve',self.manager,pk=profile.pk)
        self.assertEqual(response.status_code,200,response.data)
        for key in ('tasksOverdueCount','closedDealsCount','headlineValue','completedWorkCount'):
            self.assertNotIn(key,response.data)

    def test_catalog_migration_preserves_existing_role_and_group_selections(self):
        import importlib
        from django.apps import apps
        from django.db import connection
        from apps.accounts.models import Role
        from django.contrib.auth.models import Group
        self.grant('AGENT',['listing.edit'])
        before_roles={role.code:tuple(role.permissions.values_list('code',flat=True).order_by('code')) for role in Role.objects.all()}
        before_groups={group.name:tuple(group.permissions.values_list('codename',flat=True).order_by('codename')) for group in Group.objects.all()}
        migration=importlib.import_module('apps.accounts.migrations.0043_audit_permission_catalog')
        from types import SimpleNamespace
        migration.add_definitions(apps,SimpleNamespace(connection=connection))
        self.assertEqual(before_roles,{role.code:tuple(role.permissions.values_list('code',flat=True).order_by('code')) for role in Role.objects.all()})
        self.assertEqual(before_groups,{group.name:tuple(group.permissions.values_list('codename',flat=True).order_by('codename')) for group in Group.objects.all()})

    def test_print_context_does_not_bypass_report_source_grants(self):
        from apps.reports.printing import build_print_report_context
        from apps.reports.caching import cached_property_report
        self.grant('AGENT',['property.view','report.view','property.export'])
        context=build_print_report_context(self.prop,cached_property_report(self.prop,user=self.agent),self.agent)
        self.assertEqual(context['listings'],[])
        self.assertEqual(context['tasks'],[])
        self.assertEqual(context['followups'],[])
        self.assertEqual(context['logs'],[])

    def test_legacy_analytics_metrics_omit_revoked_work_sources(self):
        from apps.analytics.views import PropertyAnalyticsView,PropertyFileAnalyticsView
        for view,code in ((PropertyAnalyticsView,'property.view'),(PropertyFileAnalyticsView,'listing.view')):
            self.grant('AGENT',[code])
            response=self.call(view,None,self.agent)
            self.assertEqual(response.status_code,200,response.data)
            rows=response.data.get('results',response.data.get('properties',response.data.get('property_files',[])))
            self.assertTrue(rows)
            self.assertNotIn('engagementHeatScore',rows[0])
            self.assertNotIn('generatedHighProbLeads',rows[0])
            for channel in response.data.get('channels',[]):
                self.assertNotIn('generatedHighProbLeads',channel)

    def test_contract_attachment_uses_view_grant_and_contract_scope(self):
        from apps.accounts.models import User
        from apps.common.media import _can_access_media
        actor=User.objects.create_user(username='پیوست مدیر داخلی آزمایشی',role='INTERNAL_MANAGER')
        contract=EmployeePermissionDatabaseTests.contract(self,actor)
        attachment=models.ContractAttachment.objects.create(contract=contract,file='contracts/attachments/audit-private.pdf')
        self.grant('INTERNAL_MANAGER',[])
        self.assertFalse(_can_access_media(actor,attachment.file.name))
        self.grant('INTERNAL_MANAGER',['contract.view'])
        self.assertTrue(_can_access_media(actor,attachment.file.name))
        self.grant('AGENT',['contract.view'])
        self.assertFalse(_can_access_media(self.other,attachment.file.name))
        self.assertFalse(_can_access_media(actor,'contracts/attachments/nonexistent.pdf'))
