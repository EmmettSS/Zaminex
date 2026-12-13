from django.test import Client
from django.utils import timezone
from django.core.exceptions import ValidationError, PermissionDenied
from apps.accounts.models import StaffProfile
from apps.crm import models
from apps.crm.services import range_routing
from apps.crm.services.inquiry_shares import create_share, link_path, resolve_share
from .test_inquiry_workflow import InquiryFlowBase


class NeedScopedShareTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        self.inquiry=models.Inquiry.objects.create(contact=self.buyer,created_by=self.agent2,
            lead_status='ACCEPTED',acceptance_status='ACCEPTED',needs_confirmed_at=timezone.now())
        self.route_inquiry(self.inquiry,self.agent2)
        self.first=self.inquiry.preferences.get()
        self.second=models.InquiryPreference.objects.create(inquiry=self.inquiry,deal_type=self.deal_type,deal_type_version=self.sale_version)
        self.second.districts.add(self.district)
        range_routing.sync_inquiry_routes(self.inquiry.pk,self.gm)
        route=self.inquiry.range_routes.get(preference=self.second)
        range_routing.decide_route(route.pk,self.gm,version=route.version,responsibility_version=route.responsibility.version,assigned_to_id=self.agent.pk)
        self.intros=[]
        for pref,owner in [(self.first,self.agent2),(self.second,self.agent)]:
            self.intros.append(models.Introduction.objects.create(inquiry=self.inquiry,preference=pref,property_file=self.listing,
                introduced_by=self.agent2,buyer_consultant=owner,seller_consultant=self.agent2))
        for index,user in enumerate([self.agent,self.agent2]):StaffProfile.objects.update_or_create(user=user,defaults={'mobile':f'0912123456{index}','full_name':'مشاور آزمایشی'})
        self.url=f'/crm/api/inquiries/{self.inquiry.pk}/share-link/'

    def test_expert_creator_seller_cannot_list_or_retrieve_other_need(self):
        self.auth(self.agent2)
        response=self.client.get('/crm/api/introductions/',{'inquiry':self.inquiry.pk})
        self.assertEqual(response.status_code,200)
        rows=response.data.get('results',[]) if isinstance(response.data,dict) else response.data
        self.assertEqual({row['id'] for row in rows},{self.intros[0].pk})
        self.assertEqual(self.client.get(f'/crm/api/introductions/{self.intros[1].pk}/').status_code,404)

    def test_manager_creates_independent_links_and_revokes_only_selected_need(self):
        self.auth(self.gm)
        links=[]
        for pref,intro in zip([self.first,self.second],self.intros):
            response=self.client.post(self.url+f'?preference={pref.pk}',{},format='json',HTTP_IDEMPOTENCY_KEY='same-key')
            self.assertEqual(response.status_code,200,response.data)
            links.append(response.data['url'])
            data=Client().get(links[-1]+'data/')
            self.assertEqual(data.status_code,200)
            self.assertEqual({row['id'] for row in data.json()['results']},{intro.pk})
        self.assertNotEqual(*links)
        self.assertEqual(Client().get(links[0]+'data/').status_code,200)
        self.client.delete(self.url+f'?preference={self.first.pk}')
        self.assertEqual(Client().get(links[0]+'data/').status_code,404)
        self.assertEqual(Client().get(links[1]+'data/').status_code,200)

    def test_expert_cannot_select_other_need_for_get_create_or_revoke(self):
        self.auth(self.agent2)
        for method in [self.client.get,self.client.post,self.client.delete]:
            response=method(self.url+f'?preference={self.second.pk}')
            self.assertIn(response.status_code,[403,404],response.data)

    def test_manager_must_select_need_when_two_authorized_needs_exist(self):
        self.auth(self.gm)
        for method in [self.client.get,self.client.post,self.client.delete]:
            self.assertEqual(method(self.url).status_code,400)

    def test_legacy_mixed_link_fails_closed_even_when_other_intro_is_inactive(self):
        link=models.InquiryShareLink.objects.create(inquiry=self.inquiry,created_by=self.gm,request_key='legacy-mixed',expires_at=timezone.now()+timezone.timedelta(days=1))
        link.introductions.set(self.intros)
        self.intros[1].status='CLOSED';self.intros[1].save(update_fields=['status'])
        self.assertEqual(Client().get(link_path(link)+'data/').status_code,404)

    def test_same_idempotency_key_is_namespaced_by_need_and_expert(self):
        first=create_share(self.inquiry.pk,self.agent2,'same-key')
        second=create_share(self.inquiry.pk,self.agent,'same-key')
        self.assertNotEqual(link_path(first),link_path(second))
        for link,intro in [(first,self.intros[0]),(second,self.intros[1])]:
            data=Client().get(link_path(link)+'data/').json()
            self.assertEqual({row['id'] for row in data['results']},{intro.pk})
            self.assertEqual(len(data['advisors']),1)

    def test_new_tokens_are_strictly_ascii_alphanumeric_and_resolve(self):
        link=create_share(self.inquiry.pk,self.agent2,'alphanumeric')
        import uuid
        link.public_id=uuid.UUID('ffffffff-ffff-4fff-bfff-ffffffffffff');link.save(update_fields=['public_id'])
        token=link_path(link).split('/')[2]
        self.assertRegex(token,r'^[A-Za-z0-9]+$')
        self.assertEqual(resolve_share(token).pk,link.pk)

    def test_manager_get_returns_selected_link_and_regeneration_keeps_other_need(self):
        self.auth(self.gm)
        first=self.client.post(self.url+f'?preference={self.first.pk}',{},format='json').data['url']
        second=self.client.post(self.url+f'?preference={self.second.pk}',{},format='json').data['url']
        self.assertEqual(self.client.get(self.url+f'?preference={self.first.pk}').data['url'],first)
        self.assertEqual(self.client.get(self.url+f'?preference={self.second.pk}').data['url'],second)
        self.client.post(self.url+f'?preference={self.first.pk}',{},format='json')
        self.assertEqual(Client().get(first+'data/').status_code,404)
        self.assertEqual(Client().get(second+'data/').status_code,200)

    def test_reassignment_revokes_old_expert_access_and_public_advisor_is_current(self):
        link=create_share(self.inquiry.pk,self.agent2,'reassigned')
        route=self.inquiry.range_routes.get(preference=self.first)
        range_routing.decide_route(route.pk,self.gm,version=route.version,responsibility_version=route.responsibility.version,assigned_to_id=self.agent.pk)
        self.auth(self.agent2)
        self.assertEqual(self.client.get(f'/crm/api/introductions/{self.intros[0].pk}/').status_code,404)
        for method in [self.client.get,self.client.post,self.client.delete]:
            self.assertIn(method(self.url+f'?preference={self.first.pk}').status_code,[403,404])
        data=Client().get(link_path(link)+'data/').json()
        self.assertEqual(data['advisor']['phone'],'09121234560')
        self.auth(self.agent)
        self.assertEqual(self.client.get(f'/crm/api/introductions/{self.intros[0].pk}/').status_code,200)

    def test_legacy_single_need_base64_link_still_works(self):
        from django.utils.http import urlsafe_base64_encode
        link=create_share(self.inquiry.pk,self.agent2,'old-single')
        old='/offers/'+urlsafe_base64_encode(link.public_id.bytes[5:])+'/'
        self.assertEqual(Client().get(old+'data/').status_code,200)

    def test_mixed_link_cannot_be_used_for_feedback_or_media(self):
        link=models.InquiryShareLink.objects.create(inquiry=self.inquiry,created_by=self.gm,request_key='mixed-media',expires_at=timezone.now()+timezone.timedelta(days=1))
        link.introductions.set(self.intros)
        path=link_path(link)
        self.assertEqual(Client().post(path+f'feedback/{self.intros[0].pk}/',{'customer_interest':'INTERESTED','version':self.intros[0].version},content_type='application/json').status_code,404)
        for suffix in ['advisor-photo/','image/1/','video/1/']:
            self.assertEqual(Client().get(path+suffix).status_code,404)
        from apps.crm.services.inquiry_shares import share_is_active
        self.assertFalse(share_is_active(link))

    def test_manager_role_without_effective_read_or_share_permission_is_denied(self):
        from django.contrib.auth.models import Group,Permission
        group=Group.objects.get(name='RANGE_MANAGER')
        read=Permission.objects.get(content_type__app_label='accounts',codename='introduction.view')
        group.permissions.remove(read)
        self.auth(self.manager)
        self.assertEqual(self.client.get('/crm/api/introductions/',{'inquiry':self.inquiry.pk}).status_code,403)
        share=Permission.objects.get(content_type__app_label='accounts',codename='inquiry.share')
        group.permissions.remove(share)
        self.auth(self.manager)
        for method in [self.client.get,self.client.post,self.client.delete]:
            self.assertEqual(method(self.url+f'?preference={self.first.pk}').status_code,403)
