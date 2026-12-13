"""Real matrix, group synchronization and API regression on isolated PostgreSQL."""
from datetime import timedelta
from django.contrib.auth.models import Group, Permission
from django.contrib.contenttypes.models import ContentType
from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIRequestFactory, force_authenticate
from apps.accounts.models import User, Role, SalesRange, group_name_for_role
from apps.accounts.permission_catalog import PERMISSION_CODES
from apps.accounts.permissions import has_permission, permission_codes_for_user
from apps.accounts.views import RolePermissionMatrixView
from apps.common.test_deal_schemas import published_version_for_test
from apps.basics.models import DealType, MarketingChannel
from apps.properties.models import Property
from apps.properties.views import PropertyViewSet
from apps.listings.models import PropertyFile
from apps.listings.views import PropertyFileViewSet
from apps.crm import models
from apps.crm.views import PropertyCrmViewSet, PropertyFileCrmViewSet


class EmployeePermissionDatabaseTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.factory = APIRequestFactory()
        for kind, code in (("publish", "WEBSITE"), ("incoming", "OWNER_REFERRAL")):
            MarketingChannel.objects.get_or_create(kind=kind,code=code,defaults={"label":"کانال آزمایشی"})
        self.admin = User.objects.create_user(username='permission-admin آزمایشی', role='ADMIN')
        self.manager = User.objects.create_user(username='permission-range آزمایشی', role='RANGE_MANAGER')
        self.agent = User.objects.create_user(username='permission-agent آزمایشی', role='AGENT')
        self.other = User.objects.create_user(username='permission-other آزمایشی', role='AGENT')
        self.range = SalesRange.objects.create(name='مجوز رنج آزمایشی')
        self.range.managers.add(self.manager)
        self.range.members.add(self.agent)
        self.prop = Property.objects.create(title='ملک مجوز آزمایشی', address='نشانی ملک آزمایشی', area=100,
            consultant=self.agent, property_type='APARTMENT', status='AVAILABLE', review_status='APPROVED')
        contact = models.Contact.objects.create(full_name='مالک مجوز آزمایشی', created_by=self.admin)
        self.case = models.PropertyRegistrationRequest.objects.create(contact=contact, created_by=self.admin,
            assigned_to=self.agent, case_owner=self.agent, sales_range=self.range, resulting_property=self.prop,
            status='ACTIVE', lead_status='ACCEPTED', acceptance_status='ACCEPTED', due_at=timezone.now()+timedelta(days=2))
        deal_type, _ = DealType.objects.get_or_create(name='permission-sale-test', defaults={'display_name':'فروش آزمایشی'})
        self.listing = PropertyFile.objects.create(property=self.prop, title='عرضه مجوز آزمایشی', created_by=self.agent,
            assigned_to=self.agent, deal_type=deal_type, deal_type_version=published_version_for_test(deal_type, 'SALE'),
            terms={'sale_price': 100}, status='DRAFT', publish_channel='WEBSITE')

    def call(self, view, action, user, method='get', data=None, pk=None):
        request = getattr(self.factory, method)('/permission-test/', data or {}, format='json')
        force_authenticate(request, user=user)
        endpoint = view.as_view({method: action}) if action else view.as_view()
        return endpoint(request, **({'pk':pk} if pk is not None else {}))

    def grant(self, role, codes):
        response = self.call(RolePermissionMatrixView, None, self.admin, 'patch', {'role':role, 'permissions':codes})
        self.assertEqual(response.status_code, 200, response.data)
        return response

    def test_matrix_roundtrip_all_catalog_permissions_for_every_editable_role(self):
        Role.objects.create(code='PERMISSION_TEST_CUSTOM', name='نقش سفارشی آزمایشی', permissions_provisioned=True)
        for role in ('GENERAL_MANAGER','INTERNAL_MANAGER','RANGE_MANAGER','AGENT','FINANCE','PERMISSION_TEST_CUSTOM'):
            actor = User.objects.create_user(username=f'matrix-{role} آزمایشی')
            group, _ = Group.objects.get_or_create(name=group_name_for_role(role))
            actor.groups.set([group])
            for code in PERMISSION_CODES:
                with self.subTest(role=role, code=code):
                    response = self.grant(role, [code])
                    row = next(row for row in response.data['roles'] if row['code'] == role)
                    self.assertEqual(row['permissions'], [code])
                    self.assertEqual(permission_codes_for_user(actor), {code})
                    self.assertTrue(has_permission(actor, code))
                    self.grant(role, [])
                    self.assertFalse(has_permission(actor, code))
                    self.assertEqual(permission_codes_for_user(actor), set())

    def test_multiple_groups_union_and_revocation_on_existing_user_instance(self):
        self.manager.groups.add(Group.objects.get(name='AGENT'))
        self.grant('RANGE_MANAGER', [])
        self.grant('AGENT', ['listing.edit'])
        self.assertTrue(has_permission(self.manager, 'listing.edit'))
        self.grant('AGENT', [])
        self.assertFalse(has_permission(self.manager, 'listing.edit'))

    def test_legacy_grant_never_restores_supply_edit_after_checkbox_revoked(self):
        self.grant('RANGE_MANAGER', ['listing.view'])
        Group.objects.get(name='RANGE_MANAGER').permissions.add(Permission.objects.get_or_create(codename='property_file.edit',content_type=ContentType.objects.get_for_model(User),defaults={'name':'مجوز قدیمی آزمایشی'})[0])
        for view in (PropertyFileViewSet, PropertyFileCrmViewSet):
            response = self.call(view,'partial_update',self.manager,'patch',{'title':'نباید ذخیره شود آزمایشی'}, self.listing.pk)
            self.assertEqual(response.status_code,403,response.data)
        self.listing.refresh_from_db()
        self.assertEqual(self.listing.title,'عرضه مجوز آزمایشی')

    def test_both_supply_apis_edit_only_when_granted_in_scope(self):
        for view in (PropertyFileViewSet, PropertyFileCrmViewSet):
            self.grant('RANGE_MANAGER', ['listing.view','listing.edit'])
            response = self.call(view,'partial_update',self.manager,'patch',{'title':'عرضه ویرایش آزمایشی'},self.listing.pk)
            self.assertEqual(response.status_code,200,response.data)
            self.listing.refresh_from_db()
            self.assertEqual(self.listing.title,'عرضه ویرایش آزمایشی')
            self.grant('RANGE_MANAGER', ['listing.view'])
            response = self.call(view,'partial_update',self.manager,'patch',{'title':'ممنوع آزمایشی'},self.listing.pk)
            self.assertEqual(response.status_code,403,response.data)

    def test_property_api_manager_can_edit_subordinate_without_being_appraiser(self):
        self.grant('RANGE_MANAGER', ['property.view','property.edit'])
        for status in ('ACTIVE','COMPLETED'):
            self.case.status=status; self.case.save(update_fields=['status'])
            for view in (PropertyViewSet,):
                response=self.call(view,'partial_update',self.manager,'patch',{'title':f'ویرایش مدیر آزمایشی {status}'},self.prop.pk)
                self.assertEqual(response.status_code,200,response.data)
                self.prop.refresh_from_db()
                self.assertEqual(self.prop.title,f'ویرایش مدیر آزمایشی {status}')
                self.assertEqual(self.prop.consultant_id,self.agent.pk)
                self.case.refresh_from_db();self.assertEqual(self.case.assigned_to_id,self.agent.pk)
        self.grant('RANGE_MANAGER', ['property.view'])
        for view in (PropertyViewSet,):
            response=self.call(view,'partial_update',self.manager,'patch',{'title':'ممنوع آزمایشی'},self.prop.pk)
            self.assertEqual(response.status_code,403,response.data)

    def test_property_edit_does_not_escape_range_or_inactive_membership(self):
        self.grant('RANGE_MANAGER',['property.view','property.edit'])
        other_prop=Property.objects.create(title='خارج رنج آزمایشی', address='نشانی آزمایشی',area=100,consultant=self.other)
        for view in (PropertyViewSet,):
            response=self.call(view,'partial_update',self.manager,'patch',{'title':'ممنوع آزمایشی'},other_prop.pk)
            self.assertEqual(response.status_code,404,response.data)
        self.range.is_active=False; self.range.save(update_fields=['is_active'])
        for view in (PropertyViewSet,):
            response=self.call(view,'partial_update',self.manager,'patch',{'title':'ممنوع آزمایشی'},self.prop.pk)
            self.assertEqual(response.status_code,404,response.data)

    def test_property_deadline_and_review_locks_still_block_manager(self):
        self.grant('RANGE_MANAGER',['property.view','property.edit'])
        self.case.due_at=timezone.now()-timedelta(days=1); self.case.save(update_fields=['due_at'])
        for view in (PropertyViewSet,):
            response=self.call(view,'partial_update',self.manager,'patch',{'title':'ممنوع آزمایشی'},self.prop.pk)
            self.assertEqual(response.status_code,400,response.data)
        self.case.due_at=timezone.now()+timedelta(days=2); self.case.save(update_fields=['due_at'])
        self.prop.review_status='PENDING'; self.prop.save(update_fields=['review_status'])
        for view in (PropertyViewSet,):
            response=self.call(view,'partial_update',self.manager,'patch',{'title':'ممنوع آزمایشی'},self.prop.pk)
            self.assertEqual(response.status_code,400,response.data)

    def test_real_read_apis_require_view_grants_for_all_editable_roles(self):
        from apps.crm.views import (IntroductionViewSet, ViewingViewSet, DealViewSet, ContractViewSet,
            CommissionViewSet, PaymentViewSet, PropertyCaseViewSet, InquiryViewSet, ContactViewSet)
        routes=((PropertyViewSet,'property.view'),(PropertyCrmViewSet,'property.view'),
            (PropertyFileViewSet,'listing.view'),(PropertyFileCrmViewSet,'listing.view'),
            (IntroductionViewSet,'introduction.view'),(ViewingViewSet,'viewing.view'),
            (DealViewSet,'deal.view'),(ContractViewSet,'contract.view'),
            (CommissionViewSet,'finance.view'),(PaymentViewSet,'finance.view'),
            (PropertyCaseViewSet,'case.view'),(InquiryViewSet,'inquiry.view'),(ContactViewSet,'contact.view'))
        Role.objects.get_or_create(code='PERMISSION_TEST_CUSTOM',defaults={'name':'نقش سفارشی آزمایشی','permissions_provisioned':True})
        for role in ('GENERAL_MANAGER','INTERNAL_MANAGER','RANGE_MANAGER','AGENT','FINANCE','PERMISSION_TEST_CUSTOM'):
            user=User.objects.create_user(username=f'read-{role} آزمایشی')
            group,_=Group.objects.get_or_create(name=group_name_for_role(role));user.groups.set([group])
            for view,code in routes:
                with self.subTest(role=role,view=view.__name__):
                    self.grant(role,[])
                    self.assertEqual(self.call(view,'list',user).status_code,403)
                    self.grant(role,[code])
                    response=self.call(view,'list',user)
                    self.assertEqual(response.status_code,200,response.data)

    def test_supply_upsert_and_status_and_assignment_require_separate_grants(self):
        self.grant('RANGE_MANAGER',['listing.view','listing.create'])
        payload={'property':self.prop.pk,'deal_type':self.listing.deal_type_id,'dealType':self.listing.deal_type_id,'publishChannel':'WEBSITE','title':'دور زدن آزمایشی'}
        for view in (PropertyFileViewSet,PropertyFileCrmViewSet):
            response=self.call(view,'create',self.manager,'post',payload)
            self.assertEqual(response.status_code,400 if view is PropertyFileViewSet else 403,response.data)
            if view is PropertyFileViewSet:
                self.assertIn('dealType',response.data)
        self.grant('RANGE_MANAGER',['listing.view','listing.edit'])
        for payload in ({'status':'ACTIVE'}, {'assigned_to':self.other.pk}):
            for view in (PropertyFileViewSet,PropertyFileCrmViewSet):
                response=self.call(view,'partial_update',self.manager,'patch',payload,self.listing.pk)
                # Legacy PATCH exposes status as read-only (ignored), and validates
                # assignment before save. CRM commands reject either missing grant.
                expected = (200 if 'status' in payload else 400) if view is PropertyFileViewSet else 403
                self.assertEqual(response.status_code,expected,response.data)
        response=self.call(PropertyFileViewSet,'transition',self.manager,'post',{'status':'ACTIVE'},self.listing.pk)
        self.assertEqual(response.status_code,403,response.data)
        self.listing.refresh_from_db()
        self.assertEqual(self.listing.status,'DRAFT')
        self.assertEqual(self.listing.assigned_to_id,self.agent.pk)

    def test_write_grant_without_view_does_not_silently_hide_owned_supply(self):
        self.grant('RANGE_MANAGER',['listing.edit'])
        for view in (PropertyFileViewSet,PropertyFileCrmViewSet):
            response=self.call(view,'partial_update',self.manager,'patch',{'title':'ویرایش مستقل آزمایشی'},self.listing.pk)
            self.assertEqual(response.status_code,200,response.data)
            response=self.call(view,'retrieve',self.manager,pk=self.listing.pk)
            self.assertEqual(response.status_code,403,response.data)

    def contract(self, actor):
        inquiry=models.Inquiry.objects.create(contact=self.case.contact,created_by=actor,assigned_to=actor,sales_range=self.range)
        introduction=models.Introduction.objects.create(inquiry=inquiry,property_file=self.listing,introduced_by=actor,buyer_consultant=actor,seller_consultant=self.agent)
        deal=models.Deal.objects.create(inquiry=inquiry,introduction=introduction,property_file=self.listing,assigned_to=actor,deal_type_version=self.listing.deal_type_version)
        return models.Contract.objects.create(deal=deal,deal_type_version=self.listing.deal_type_version,created_by=actor)

    def test_delegated_contract_management_uses_grant_and_scope_instead_of_role_title(self):
        from apps.crm.services.inquiry_workflow import save_contract_content
        from apps.crm.views import ContractViewSet
        from django.core.exceptions import PermissionDenied
        for role in ('RANGE_MANAGER','AGENT','INTERNAL_MANAGER','FINANCE'):
            actor=User.objects.create_user(username=f'contract-{role} آزمایشی',role=role)
            contract=self.contract(actor)
            self.grant(role,['contract.view','contract.manage'])
            response=self.call(ContractViewSet,'retrieve',actor,pk=contract.pk)
            self.assertEqual(response.status_code,200,response.data)
            self.assertIn('content_documents',response.data)
            save_contract_content(contract.pk,actor,{'version':contract.version,'subject_text':'موضوع آزمایشی'})
            contract.refresh_from_db();self.assertEqual(contract.subject_text,'موضوع آزمایشی')
            self.grant(role,['contract.view'])
            with self.assertRaises(PermissionDenied):
                save_contract_content(contract.pk,actor,{'version':contract.version,'subject_text':'ممنوع آزمایشی'})
        self.grant('AGENT',['contract.manage'])
        with self.assertRaises(PermissionDenied):
            save_contract_content(contract.pk,self.other,{'version':contract.version,'subject_text':'خارج قلمرو آزمایشی'})

    def test_internal_reports_respect_delegated_finance_and_contract_read_grants(self):
        from apps.crm.services.pipeline_board import reports_bundle, dashboard_summary
        actor=User.objects.create_user(username='reports-internal آزمایشی',role='INTERNAL_MANAGER')
        self.grant('INTERNAL_MANAGER',['analytics.view','finance.view','contract.view'])
        params={'from':'2026-11-01','to':'2026-11-20'}
        report=reports_bundle(actor,params)
        self.assertIn('contracts',report)
        self.assertIn('finance',report)
        self.assertIn('contracts',report['funnel'])
        self.grant('INTERNAL_MANAGER',['analytics.view'])
        report=reports_bundle(actor,params)
        self.assertNotIn('contracts',report)
        self.assertNotIn('finance',report)

    def test_notification_recipients_use_canonical_effective_grants_and_scope(self):
        from apps.notifications.services import permission_recipients
        self.grant('RANGE_MANAGER',['property.review_decide'])
        self.assertIn(self.manager,permission_recipients('property.review',actor=self.agent))
        self.grant('RANGE_MANAGER',[])
        self.assertNotIn(self.manager,permission_recipients('property.review',actor=self.agent))
        # Extra auth groups also count, even without a Role catalog row.
        extra=Group.objects.create(name='review-extra آزمایشی')
        extra.permissions.add(Permission.objects.get(codename='property.review_decide'))
        self.manager.groups.add(extra)
        self.assertIn(self.manager,permission_recipients('property.review',actor=self.agent))
        self.assertNotIn(self.manager,permission_recipients('property.review',actor=self.other))

    def test_metadata_edit_preserves_unset_historical_channel(self):
        from apps.crm.services.supply_workflow import save_listing
        self.grant('RANGE_MANAGER',['listing.edit'])
        self.listing.publish_channel='';self.listing.save(update_fields=['publish_channel'])
        saved=save_listing(self.manager,{'description':'ویرایش تاریخی آزمایشی'},listing_instance=self.listing)
        self.assertEqual(saved.publish_channel,'')
        self.assertEqual(saved.description,'ویرایش تاریخی آزمایشی')

    def test_signed_or_finalized_contract_blocks_manager_property_edit(self):
        self.grant('RANGE_MANAGER',['property.view','property.edit'])
        contract=self.contract(self.agent)
        for status in ('SIGNING','FINALIZED'):
            contract.status=status;contract.save(update_fields=['status'])
            response=self.call(PropertyViewSet,'partial_update',self.manager,'patch',{'title':'ممنوع آزمایشی'},self.prop.pk)
            self.assertEqual(response.status_code,400,response.data)
            self.prop.refresh_from_db();self.assertEqual(self.prop.title,'ملک مجوز آزمایشی')
            self.assertEqual(self.prop.consultant_id,self.agent.pk)

    def test_staff_directory_and_mutations_have_independent_grants_and_hierarchy(self):
        from apps.accounts.models import StaffProfile
        from apps.accounts.views import ConsultantProfileViewSet
        from apps.crm.foundation_api import StaffViewSet
        internal = User.objects.create_user(username='staff-internal آزمایشی',role='INTERNAL_MANAGER')
        higher = User.objects.create_user(username='staff-general آزمایشی',role='GENERAL_MANAGER')
        lower_profile,_ = StaffProfile.objects.get_or_create(user=self.agent,defaults={'full_name':'کارمند آزمایشی'})
        higher_profile,_ = StaffProfile.objects.get_or_create(user=higher,defaults={'full_name':'مدیر آزمایشی'})
        for view in (ConsultantProfileViewSet,StaffViewSet):
            self.grant('INTERNAL_MANAGER',['staff.manage'])
            response=self.call(view,'retrieve',internal,pk=lower_profile.pk)
            self.assertEqual(response.status_code,200,response.data)
            response=self.call(view,'retrieve',internal,pk=higher_profile.pk)
            self.assertEqual(response.status_code,404,response.data)
            response=self.call(view,'partial_update',internal,'patch',{'notes':'نباید تغییر کند آزمایشی','version':lower_profile.version},lower_profile.pk)
            self.assertEqual(response.status_code,403,response.data)
            self.grant('INTERNAL_MANAGER',['consultant.manage'])
            response=self.call(view,'retrieve',internal,pk=lower_profile.pk)
            self.assertEqual(response.status_code,403,response.data)
            response=self.call(view,'partial_update',internal,'patch',{'notes':'ویرایش مستقل آزمایشی','version':lower_profile.version},lower_profile.pk)
            self.assertEqual(response.status_code,200,response.data)
            lower_profile.refresh_from_db()
            self.assertEqual(lower_profile.notes,'ویرایش مستقل آزمایشی')
            response=self.call(view,'partial_update',internal,'patch',{'notes':'نباید تغییر کند آزمایشی','version':higher_profile.version},higher_profile.pk)
            self.assertEqual(response.status_code,404,response.data)
            self.grant('INTERNAL_MANAGER',[])
            response=self.call(view,'partial_update',internal,'patch',{'notes':'نباید تغییر کند آزمایشی','version':lower_profile.version},lower_profile.pk)
            self.assertEqual(response.status_code,403,response.data)
