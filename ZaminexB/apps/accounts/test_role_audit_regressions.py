"""Role audit regressions: revocation must precede data construction."""
from types import SimpleNamespace
from unittest.mock import patch
from django.test import SimpleTestCase
from rest_framework.test import APIRequestFactory, force_authenticate
from rest_framework.views import APIView
from apps.accounts.permissions import has_permission
from apps.common.views import AdminPasswordChangeView
from apps.common.access import can_access_property
from apps.common.document_search import can_view_document
from apps.common.media import _can_access_media
from apps.reports.views import PropertyReportView, ConsultantScopeReportView, PropertyOptionsView

class RoleAuditRegressionTests(SimpleTestCase):
    def setUp(self):
        self.user=SimpleNamespace(pk=11,is_authenticated=True,is_active=True,is_superuser=False)
        self.factory=APIRequestFactory()
        for target,value in [('apps.accounts.permissions.user_group_names',{'GENERAL_MANAGER'}),('apps.accounts.permissions.permission_codes_for_user',set())]:
            p=patch(target,return_value=value);p.start();self.addCleanup(p.stop)
        p=patch.object(APIView,'get_throttles',return_value=[]);p.start();self.addCleanup(p.stop)

    def call(self,view,method='get',**kwargs):
        request=getattr(self.factory,method)('/audit/',{},format='json')
        force_authenticate(request,user=self.user)
        return view.as_view()(request,**kwargs)

    def test_legacy_password_uses_reset_permission(self):
        with patch('apps.accounts.permissions.permission_codes_for_user',return_value={'consultant.manage'}):
            self.assertEqual(self.call(AdminPasswordChangeView,'post',user_id=12).status_code,403)
        with patch('apps.accounts.permissions.permission_codes_for_user',return_value={'consultant.password_reset'}):
            self.assertEqual(self.call(AdminPasswordChangeView,'post',user_id=12).status_code,400)

    def test_property_scope_does_not_replace_view_grant(self):
        self.assertFalse(can_access_property(self.user,SimpleNamespace(pk=1)))
        self.assertFalse(can_access_property(self.user,None))

    def test_document_scope_does_not_replace_entity_grant(self):
        for entity in ('properties.property','crm.inquiry','crm.contract','tickets.ticket'):
            self.assertFalse(can_view_document(self.user,entity,SimpleNamespace(pk=1)))
        self.assertFalse(can_view_document(self.user,'unknown',SimpleNamespace(pk=1)))

    def test_general_manager_cannot_read_arbitrary_media(self):
        self.assertFalse(_can_access_media(self.user,'unknown/private.txt'))
        self.assertFalse(_can_access_media(self.user,'properties/images/missing.jpg'))

    def test_report_guards_precede_data_loading(self):
        for view,kwargs in ((PropertyReportView,{'property_id':1}),(ConsultantScopeReportView,{}),(PropertyOptionsView,{})):
            self.assertEqual(self.call(view,**kwargs).status_code,403)

    def test_task_and_followup_reads_require_separate_view_grants(self):
        from apps.tasks.views import TaskViewSet
        from apps.followups.views import FollowUpViewSet
        from rest_framework.response import Response
        for view,code in ((TaskViewSet,'task.view'),(FollowUpViewSet,'followup.view')):
            for granted in (False,True):
                with self.subTest(view=view.__name__,granted=granted), patch('apps.accounts.permissions.permission_codes_for_user',return_value={code} if granted else {'task.manage','followup.manage'}):
                    request=self.factory.get('/audit/')
                    force_authenticate(request,user=self.user)
                    with patch.object(view,'list',return_value=Response({})):
                        response=view.as_view({'get':'list'})(request)
                    self.assertEqual(response.status_code,200 if granted else 403)

    def test_base_data_families_are_independent(self):
        from apps.basics.views import ReadAnyWriteAdmin, PropertyTypeViewSet, AttributeViewSet, CityViewSet
        request=SimpleNamespace(user=self.user,method='POST')
        for view,code in ((PropertyTypeViewSet,'basics.property_types'),(AttributeViewSet,'basics.attributes'),(CityViewSet,'basics.manage')):
            for grant in ('basics.manage','basics.property_types','basics.attributes'):
                with self.subTest(view=view.__name__,grant=grant),patch('apps.accounts.permissions.permission_codes_for_user',return_value={grant}):
                    self.assertEqual(ReadAnyWriteAdmin().has_permission(request,view()),grant==code)

    def test_staff_creation_no_longer_uses_edit_grant(self):
        from apps.accounts.views import ConsultantProfileViewSet
        from apps.crm.foundation_api import StaffViewSet
        from rest_framework.response import Response
        for view in (ConsultantProfileViewSet,StaffViewSet):
            for code in ('consultant.manage','staff.create'):
                with self.subTest(view=view.__name__,code=code),patch('apps.accounts.permissions.permission_codes_for_user',return_value={code}):
                    request=self.factory.post('/audit/',{},format='json')
                    force_authenticate(request,user=self.user)
                    with patch.object(view,'create',return_value=Response({})):
                        response=view.as_view({'post':'create'})(request)
                    self.assertEqual(response.status_code,200 if code=='staff.create' else 403)

    def test_task_type_options_allow_creation_without_task_list_access(self):
        from apps.tasks.views import TaskViewSet
        from rest_framework.response import Response
        with patch('apps.accounts.permissions.permission_codes_for_user',return_value={'task.manage'}):
            request=self.factory.get('/audit/')
            force_authenticate(request,user=self.user)
            with patch.object(TaskViewSet,'types',return_value=Response([])):
                self.assertEqual(TaskViewSet.as_view({'get':'types'})(request).status_code,200)

    def test_staff_explorer_aliases_follow_listing_view(self):
        from apps.crm.views import ExploreCrmViewSet,PropertyFileCrmViewSet
        from apps.listings.views import PublicPropertyFileExploreView,PublicPropertyFileDetailView
        from rest_framework.response import Response
        for cls,handler in ((ExploreCrmViewSet,'list'),(PropertyFileCrmViewSet,'explore'),(PublicPropertyFileExploreView,'get'),(PublicPropertyFileDetailView,'get')):
            for granted in (False,True):
                with self.subTest(view=cls.__name__,granted=granted),patch('apps.accounts.permissions.permission_codes_for_user',return_value={'listing.view'} if granted else set()):
                    request=self.factory.get('/audit/')
                    force_authenticate(request,user=self.user)
                    with patch.object(cls,handler,return_value=Response([])):
                        endpoint=cls.as_view({'get':handler}) if cls in (ExploreCrmViewSet,PropertyFileCrmViewSet) else cls.as_view()
                        self.assertEqual(endpoint(request).status_code,200 if granted else 403)

    def test_property_ai_denies_before_external_provider(self):
        from apps.analytics.views import AIInsightView
        with patch('apps.properties.models.Property.objects.filter') as properties, patch('apps.analytics.ai_service.get_cached_description') as provider:
            properties.return_value.first.return_value=SimpleNamespace(pk=1)
            response=self.call(AIInsightView,'post',entity='property',pk=1)
            self.assertEqual(response.status_code,403)
            provider.assert_not_called()
