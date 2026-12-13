from datetime import timedelta
from django.contrib import admin
from django.test import RequestFactory
from django.utils import timezone
from apps.crm import models
from apps.crm.admin import ContractTermsTemplateAdmin
from apps.crm.services.pipeline_board import _contract_queue
from .test_inquiry_workflow import InquiryFlowBase


class ContractTemplateTests(InquiryFlowBase):
    def ready_deal(self):
        inquiry = self.create_accepted_inquiry()
        self.save_needs(inquiry)
        intro = self.introduced(inquiry)
        viewing = self.completed_viewing(intro)
        return self.agreed_deal(inquiry, intro, viewing)

    def make_contract(self):
        deal = self.ready_deal()
        self.auth(self.gm)
        response = self.client.post('/crm/api/contracts/', {'deal':deal.pk}, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        return models.Contract.objects.get(pk=response.data['id'])

    def test_snapshot_remains_fixed_after_template_edit_or_delete(self):
        template = models.ContractTermsTemplate.objects.create(deal_type=self.deal_type, title='فروش آزمایشی', body='بند اول آزمایشی')
        contract = self.make_contract()
        self.assertEqual(contract.general_terms_snapshot['body'], 'بند اول آزمایشی')
        template.body='بند جدید آزمایشی'
        template.save()
        contract.refresh_from_db()
        self.assertEqual(contract.general_terms_snapshot['body'], 'بند اول آزمایشی')
        template.delete()
        contract.refresh_from_db()
        self.assertEqual(contract.general_terms_snapshot['title'], 'فروش آزمایشی')
        self.auth(self.gm)
        repeated=self.client.post('/crm/api/contracts/',{'deal':contract.deal_id},format='json')
        self.assertEqual(repeated.status_code,200,repeated.content)
        self.assertEqual(repeated.data['general_terms_snapshot']['body'],'بند اول آزمایشی')

    def test_inactive_template_is_not_applied(self):
        models.ContractTermsTemplate.objects.create(deal_type=self.deal_type,title='غیرفعال',body='متن',is_active=False)
        self.assertEqual(self.make_contract().general_terms_snapshot,{})

    def test_only_general_manager_can_manage_templates_in_admin(self):
        model_admin=ContractTermsTemplateAdmin(models.ContractTermsTemplate,admin.site)
        request=RequestFactory().get('/admin/')
        for user,allowed in [(self.gm,True),(self.manager,False),(self.agent,False),(self.finance,False)]:
            request.user=user
            self.assertEqual(model_admin.has_view_permission(request),allowed)
            self.assertEqual(model_admin.has_add_permission(request),allowed)
            self.assertEqual(model_admin.has_change_permission(request),allowed)
            self.assertEqual(model_admin.has_delete_permission(request),allowed)

    def test_pending_signatures_are_counted_and_date_range_is_applied(self):
        contract=self.make_contract()
        count=contract.parties.count()
        self.assertGreater(count,0)
        for party in contract.parties.all():
            models.ContractSignature.objects.get_or_create(contract_party=party)
        row=next(row for row in _contract_queue(self.gm)['rows'] if row['id']==contract.pk)
        self.assertEqual(row['missing_signatures'],count)
        today=timezone.localdate().isoformat()
        self.auth(self.gm)
        included=self.client.get(f'/crm/api/contracts/?from={today}&to={today}')
        self.assertEqual(included.status_code,200,included.content)
        self.assertEqual(included.data['count'],1)
        models.Contract.objects.filter(pk=contract.pk).update(created_at=timezone.now()-timedelta(days=10))
        excluded=self.client.get(f'/crm/api/contracts/?from={today}&to={today}')
        self.assertEqual(excluded.data['count'],0)

    def test_section_templates_catalog_validation_and_contract_snapshot(self):
        from apps.basics.models import DealTypeVersion
        from apps.listings.models import PropertyFile

        # Dynamic versions have no implicit delivery section. Define the actual
        # form before publishing the fixture, without editing a consumed version.
        version = DealTypeVersion.objects.create(
            deal_type=self.deal_type, status='PUBLISHED',
            behavior_revision=self.sale_version.behavior_revision,
            terms_schema=self.sale_version.terms_schema,
            rules={'contract_layout': {
                'financial_title': 'شرایط مالی',
                'sections': [{
                    'key': 'delivery', 'title': 'تحویل آزمایشی',
                    'fields': [
                        {'key': 'handover_date', 'label': 'تاریخ تحویل', 'type': 'date'},
                        {'key': 'notary_number', 'label': 'شماره دفترخانه', 'type': 'text'},
                    ],
                    'template': 'تحویل در {{handover_date}}',
                }],
            }},
        )
        self.listing.delete()
        self.listing = PropertyFile.objects.create(
            property=self.property, deal_type=self.deal_type, deal_type_version=version,
            title='عرضه آزمایشی با بخش تحویل', created_by=self.agent2,
            assigned_to=self.agent2, status=PropertyFile.Status.ACTIVE,
            publish_channel=PropertyFile.PublishChannel.WEBSITE,
            sale_price=1000000, terms={'sale_price': 1000000},
        )
        self.auth(self.gm)
        created = self.client.post('/crm/api/contract-templates/', {
            'deal_type':self.deal_type.pk, 'title':'عمومی آزمایشی', 'body':'بند عمومی',
            'section_templates':{'delivery':'تحویل در {{handover_date}}؛ دفترخانه {{notary_number}}'},
        }, format='json')
        self.assertEqual(created.status_code, 201, created.content)
        template_id = created.data['id']
        contract = self.make_contract()
        section = contract.details_schema_snapshot['layout']['sections'][0]
        self.assertEqual(section['template'], 'تحویل در {{handover_date}}؛ دفترخانه {{notary_number}}')
        changed = self.client.patch(f'/crm/api/contract-templates/{template_id}/', {'section_templates':{'delivery':'متن جدید {{handover_date}}'}}, format='json')
        self.assertEqual(changed.status_code, 200, changed.content)
        contract.refresh_from_db()
        self.assertEqual(contract.details_schema_snapshot['layout']['sections'][0]['template'], section['template'])
        bad = self.client.patch(f'/crm/api/contract-templates/{template_id}/', {'section_templates':{'delivery':'{{private_data}}'}}, format='json')
        self.assertEqual(bad.status_code, 400)
        unknown = self.client.patch(f'/crm/api/contract-templates/{template_id}/', {
            'section_templates': {'undefined_section': 'متن آزمایشی'},
        }, format='json')
        self.assertEqual(unknown.status_code, 400, unknown.content)
        template = models.ContractTermsTemplate.objects.get(pk=template_id)
        self.assertEqual(template.section_templates, {'delivery': 'متن جدید {{handover_date}}'})
        contract.refresh_from_db()
        self.assertEqual(contract.details_schema_snapshot['layout']['sections'][0]['template'], section['template'])
        catalog = self.client.get('/crm/api/contract-templates/catalog/')
        row = next(item for item in catalog.data if item['deal_type'] == self.deal_type.pk)
        self.assertEqual(row['section_templates']['delivery'], 'متن جدید {{handover_date}}')
        self.assertEqual(row['layout']['sections'][0]['key'], 'delivery')
        self.auth(self.agent)
        denied = self.client.patch(f'/crm/api/contract-templates/{template_id}/', {'section_templates':{}}, format='json')
        self.assertEqual(denied.status_code, 403)

    def test_version_configuration_is_editable_for_published_versions_and_snapshot_isolated(self):
        self.auth(self.gm)
        version = self.listing.deal_type_version
        layout = self.contract_layout_fixture()
        layout['sections'][0]['title'] = 'عنوان مخصوص نسخه'
        payload = {'version_id':version.pk,'revision':0,'layout':layout,'general_terms':{'title':'عمومی نسخه','body':'بند نسخه','body_document':{}}}
        saved = self.client.post('/crm/api/contract-templates/configuration/', payload, format='json')
        self.assertEqual(saved.status_code, 200, saved.content)
        self.assertEqual(saved.data['revision'], 1)
        stale = self.client.post('/crm/api/contract-templates/configuration/', payload, format='json')
        self.assertEqual(stale.status_code, 409)
        contract = self.make_contract()
        self.assertEqual(contract.general_terms_snapshot['body'], 'بند نسخه')
        self.assertEqual(contract.details_schema_snapshot['layout']['sections'][0]['title'], 'عنوان مخصوص نسخه')
        payload['revision'] = 1
        payload['general_terms']['body'] = 'متن تازه'
        saved = self.client.post('/crm/api/contract-templates/configuration/', payload, format='json')
        self.assertEqual(saved.status_code, 200, saved.content)
        contract.refresh_from_db()
        self.assertEqual(contract.general_terms_snapshot['body'], 'بند نسخه')
        self.auth(self.agent)
        denied = self.client.post('/crm/api/contract-templates/configuration/', payload, format='json')
        self.assertEqual(denied.status_code, 403)

    def test_version_configuration_rejects_invalid_select_and_is_independent_per_version(self):
        self.auth(self.gm)
        from apps.basics.models import DealTypeVersion
        first=self.listing.deal_type_version
        second=DealTypeVersion.objects.create(deal_type=first.deal_type,version_number=first.version_number+1,behavior_revision=first.behavior_revision,terms_schema=first.terms_schema,status='PUBLISHED')
        original_terms=second.terms_schema
        layout=self.contract_layout_fixture()
        layout['sections'][0]['fields'].append({'key':'custom_choice','label':'انتخاب آزمون','type':'select','options':{'الف':'الف','ب':'ب'}})
        payload={'version_id':first.pk,'revision':0,'layout':layout,'general_terms':{'title':'نسخه اول','body':'متن نسخه اول'}}
        saved=self.client.post('/crm/api/contract-templates/configuration/',payload,format='json')
        self.assertEqual(saved.status_code,200,saved.content)
        self.assertFalse(models.ContractVersionConfiguration.objects.filter(deal_type_version=second).exists())
        second.refresh_from_db();self.assertEqual(second.terms_schema,original_terms)
        payload['version_id']=second.pk
        payload['layout']['sections'][0]['fields'][-1]['options']={}
        bad=self.client.post('/crm/api/contract-templates/configuration/',payload,format='json')
        self.assertEqual(bad.status_code,400,bad.content)
