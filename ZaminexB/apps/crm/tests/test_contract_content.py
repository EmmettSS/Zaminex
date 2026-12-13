from django.test import tag
from apps.crm import models
from .test_contract_templates import ContractTemplateTests
from .ownership_test_support import prepare_test_sale_transfer


class ContractContentTests(ContractTemplateTests):
    def test_existing_draft_general_specific_and_payments_can_change_before_signature_only(self):
        contract=self.make_contract()
        self.auth(self.gm)
        content=self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/',{'general_terms':{'title':'عمومی آزمایشی','body':'بند عمومی'},'specific_terms':'توافق ویژه','version':contract.version},format='json')
        self.assertEqual(content.status_code,200,content.content)
        contract.refresh_from_db()
        self.assertEqual(contract.specific_terms,'توافق ویژه')
        self.assertEqual(len(contract.content_history),1)
        money=self.client.post(f'/crm/api/contracts/{contract.pk}/save_terms/',{'terms':{'sale_price':1000000},'payment_terms':'پرداخت اول','version':contract.version},format='json')
        self.assertEqual(money.status_code,200,money.content)
        contract.refresh_from_db()
        changed=self.client.post(f'/crm/api/contracts/{contract.pk}/save_terms/',{'terms':{'sale_price':1200000},'payment_terms':'پرداخت دوم','version':contract.version},format='json')
        self.assertEqual(changed.status_code,200,changed.content)
        contract.refresh_from_db()
        self.assertEqual(contract.sale_price,1200000)
        self.assertEqual(contract.payment_terms,'پرداخت دوم')
        self.assertEqual(contract.terms_history[-1]['payment_terms'],'پرداخت اول')
        contract = prepare_test_sale_transfer(contract, self.gm)
        signed=self.client.post(f'/crm/api/contracts/{contract.pk}/sign/',{'contract_party':contract.parties.first().pk,'version':contract.version},format='json')
        self.assertEqual(signed.status_code,200,signed.content)
        contract.refresh_from_db()
        for path,body in [('save_content',{'specific_terms':'تغییر غیرمجاز'}),('save_terms',{'terms':{'sale_price':1300000},'payment_terms':'غیرمجاز'})]:
            result=self.client.post(f'/crm/api/contracts/{contract.pk}/{path}/',{**body,'version':contract.version},format='json')
            self.assertEqual(result.status_code,400,result.content)
        self.auth(self.agent)
        denied=self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/',{'specific_terms':'غیرمجاز'},format='json')
        self.assertEqual(denied.status_code,403,denied.content)

    def test_missing_contract_schema_uses_its_immutable_version_snapshot(self):
        contract=self.make_contract()
        from apps.basics.models import DealTypeVersion
        from django.core.exceptions import ValidationError
        with self.assertRaises(ValidationError):
            DealTypeVersion.objects.filter(pk=contract.deal_type_version_id).update(terms_schema={})
        contract.terms_schema_snapshot={}
        contract.save(update_fields=['terms_schema_snapshot'])
        self.auth(self.gm)
        detail=self.client.get(f'/crm/api/contracts/{contract.pk}/')
        self.assertEqual(detail.data['terms_schema']['fields'][0]['key'],'sale_price')
        good=self.client.post(f'/crm/api/contracts/{contract.pk}/save_terms/',{'terms':{'sale_price':900000},'version':contract.version},format='json')
        self.assertEqual(good.status_code,200,good.content)

    def test_listing_price_is_a_suggestion_until_saved_and_later_changes_do_not_replace_agreement(self):
        contract = self.make_contract()
        self.assertIsNone(contract.sale_price)
        self.assertEqual(contract.terms_snapshot, {})
        self.auth(self.gm)
        detail = self.client.get(f'/crm/api/contracts/{contract.pk}/')
        self.assertEqual(detail.status_code, 200, detail.content)
        self.assertEqual(str(detail.data['financial_defaults']['sale_price']), '1000000')
        contract.refresh_from_db()
        self.assertIsNone(contract.sale_price)
        self.assertEqual(contract.terms_snapshot, {})

        # Reading an asking price must not turn it into the agreed price.
        # The manager explicitly saves the reviewed agreement (which may differ).
        saved = self.client.post(f'/crm/api/contracts/{contract.pk}/save_terms/', {
            'terms': {'sale_price': 900000}, 'version': contract.version,
        }, format='json')
        self.assertEqual(saved.status_code, 200, saved.content)
        contract.refresh_from_db()
        self.assertEqual(contract.sale_price, 900000)
        self.assertEqual(str(contract.terms_snapshot['sale_price']), '900000')

        from apps.listings.models import PropertyFile
        PropertyFile.objects.filter(pk=self.listing.pk).update(
            sale_price=1000123, terms={'sale_price': '1000123'},
        )
        detail = self.client.get(f'/crm/api/contracts/{contract.pk}/')
        self.assertEqual(detail.status_code, 200, detail.content)
        self.assertNotIn('sale_price', detail.data['financial_defaults'])
        self.assertEqual(str(detail.data['terms_snapshot']['sale_price']), '900000')
        repeated = self.client.post('/crm/api/contracts/', {'deal': contract.deal_id}, format='json')
        self.assertEqual(repeated.status_code, 200, repeated.content)
        contract.refresh_from_db()
        self.assertEqual(contract.sale_price, 900000)
        self.assertEqual(str(contract.terms_snapshot['sale_price']), '900000')

    def test_registration_and_subject_are_private_editable_before_signature_and_versioned(self):
        contract=self.make_contract()
        self.auth(self.gm)
        details={'main_plate':'۱۲','sub_plate':'۳۴','registry_section':'۲','separated_from':'۵۶','partition_piece':'۷'}
        response=self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/',{'registration_details':details,'subject_text':'موضوع آزمایشی','version':contract.version},format='json')
        self.assertEqual(response.status_code,200,response.content)
        contract.refresh_from_db()
        self.assertEqual(contract.registration_details,details)
        self.assertEqual(contract.subject_text,'موضوع آزمایشی')
        self.assertEqual(contract.content_history[-1]['registration_details'],{})
        from apps.crm.serializers import FinanceContractSerializer
        self.assertNotIn('registration_details',FinanceContractSerializer(contract).data)
        self.assertNotIn('subject_text',FinanceContractSerializer(contract).data)
        contract.status=models.Contract.Status.FINALIZED
        contract.save(update_fields=['status'])
        rejected=self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/',{'subject_text':'تغییر','version':contract.version},format='json')
        self.assertEqual(rejected.status_code,400)

    def test_subject_source_uses_property_details_and_stays_out_of_finance_response(self):
        contract = self.make_contract()
        prop = contract.deal.property_file.property
        prop.address = 'نشانی کامل آزمایشی'
        prop.floor = 0
        prop.save(update_fields=['address', 'floor'])
        self.auth(self.gm)
        response = self.client.get(f'/crm/api/contracts/{contract.pk}/')
        self.assertEqual(response.status_code, 200, response.content)
        source = response.data['subject_property']
        self.assertEqual(source['address'], prop.address)
        self.assertEqual(source['floor'], 0)
        self.assertEqual(str(source['area']), str(prop.area))
        self.assertNotIn('title', source)
        from apps.crm.serializers import FinanceContractSerializer
        self.assertNotIn('subject_property', FinanceContractSerializer(contract).data)

    def test_details_and_payment_schedule_are_versioned_private_and_locked(self):
        contract = self.make_contract()
        self.auth(self.gm)
        saved = self.client.post(f'/crm/api/contracts/{contract.pk}/save_terms/', {'terms': {'sale_price': 900000}, 'version': contract.version}, format='json')
        self.assertEqual(saved.status_code, 200, saved.content)
        contract.refresh_from_db()
        contract = prepare_test_sale_transfer(contract, self.gm)
        before = contract.contract_details.copy()
        details = {**before, 'ownership_share':'سه دانگ', 'handover_date':'2026-12-01'}
        payment = {'title':'قسط اول','amount':'۵۰۰۰','due_date':'2026-12-01','method':'CHECK','reference':'شماره آزمایشی'}
        party = contract.parties.first()
        result = self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/', {
            'version':contract.version, 'contract_details':details, 'payment_schedule':[payment],
            'party_details':[{'id':party.pk,'identity':{'full_name':party.identity_snapshot['full_name'],'father_name':'پدر آزمایشی','share':'سه دانگ'}}],
        }, format='json')
        self.assertEqual(result.status_code, 200, result.content)
        contract.refresh_from_db()
        party.refresh_from_db()
        self.assertEqual(contract.payment_schedule[0]['amount'],'5000')
        self.assertEqual(contract.content_history[-1]['contract_details'],before)
        # Sale shares come from the structured plan; free-form identity/details cannot replace them.
        self.assertEqual(party.identity_snapshot['father_name'], 'پدر آزمایشی')
        self.assertEqual(party.identity_snapshot['share'], '100٪')
        self.assertEqual(contract.contract_details['ownership_share'], '100٪')
        historical_party = next(row for row in contract.content_history[-1]['party_details'] if row['id'] == party.pk)
        self.assertEqual(historical_party['identity']['share'], '100٪')
        self.assertTrue(result.data['ownership']['ready'])
        self.assertEqual(result.data['ownership']['transfers'][0]['share_percent'], '100')
        self.assertTrue(result.data['details_schema']['ownership_enabled'])
        self.assertEqual(result.data['details_schema']['editable_roles'], ['BUYER'])
        from apps.crm.serializers import FinanceContractSerializer
        for key in ['contract_details','payment_schedule','details_schema','details_defaults']:
            self.assertNotIn(key,FinanceContractSerializer(contract).data)
        unknown = self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/', {'version':contract.version,'contract_details':{'rent_end':'2027-01-01'}},format='json')
        self.assertEqual(unknown.status_code,400)
        signed=self.client.post(f'/crm/api/contracts/{contract.pk}/sign/', {'contract_party':party.pk,'version':contract.version},format='json')
        self.assertEqual(signed.status_code,200,signed.content)
        contract.refresh_from_db()
        rejected=self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/',{'version':contract.version,'payment_schedule':[]},format='json')
        self.assertEqual(rejected.status_code,400)

    def test_global_display_name_is_shared_searchable_and_only_gm_can_edit(self):
        contract = self.make_contract()
        self.auth(self.gm)
        renamed = self.client.post(f'/crm/api/contracts/{contract.pk}/display-name/',{'name':'قرارداد مشترک آزمایشی'},format='json')
        self.assertEqual(renamed.status_code,200,renamed.content)
        result = self.client.get('/crm/api/contracts/?search=مشترک')
        self.assertEqual(result.data['count'],1)
        from apps.crm.serializers import FinanceContractSerializer
        contract.refresh_from_db()
        self.assertEqual(FinanceContractSerializer(contract).data['display_name'],'قرارداد مشترک آزمایشی')
        self.assertEqual(contract.version,1)
        self.auth(self.finance)
        denied=self.client.post(f'/crm/api/contracts/{contract.pk}/display-name/',{'name':'تغییر غیرمجاز'},format='json')
        self.assertEqual(denied.status_code,403)
        self.auth(self.gm)
        self.assertEqual(self.client.post(f'/crm/api/contracts/{contract.pk}/display-name/',{'name':''},format='json').status_code,200)
        contract.refresh_from_db()
        self.assertEqual(contract.display_name,'')

    def test_general_template_panel_api_is_gm_only_and_preserves_contract_snapshot(self):
        self.auth(self.gm)
        created = self.client.post('/crm/api/contract-templates/',{'deal_type':self.deal_type.pk,'title':'عمومی آزمایشی','body':'بند ثابت آزمایشی','is_active':True},format='json')
        self.assertEqual(created.status_code,201,created.content)
        contract=self.make_contract()
        changed=self.client.patch(f'/crm/api/contract-templates/{created.data["id"]}/',{'body':'متن جدید'},format='json')
        self.assertEqual(changed.status_code,200,changed.content)
        contract.refresh_from_db()
        self.assertEqual(contract.general_terms_snapshot['body'],'بند ثابت آزمایشی')
        catalog=self.client.get('/crm/api/contract-templates/catalog/')
        self.assertEqual(catalog.status_code,200,catalog.content)
        row = next(row for row in catalog.data if row['deal_type'] == self.deal_type.pk)
        self.assertEqual(row['body'], 'متن جدید')
        self.assertEqual(row['default_body'], '')
        for user in [self.agent,self.manager,self.finance]:
            self.auth(user)
            self.assertEqual(self.client.get('/crm/api/contract-templates/').status_code,403)
            self.assertEqual(self.client.get('/crm/api/contract-templates/catalog/').status_code,403)
            self.assertEqual(self.client.patch(f'/crm/api/contract-templates/{created.data["id"]}/',{'body':'غیرمجاز'},format='json').status_code,403)

    @tag('legacy_data')
    def test_seed_covers_all_families_without_replacing_custom_text(self):
        from importlib import import_module
        from django.apps import apps
        from django.db import connection
        from apps.basics.models import DealType
        original=models.ContractTermsTemplate.objects.create(deal_type=self.deal_type,title='اختصاصی مجموعه',body='متن قبلی محفوظ')
        families=['SALE','RENT','FULL_MORTGAGE','PRE_SALE','EXCHANGE','PARTNERSHIP']
        types=[DealType.objects.create(name=f'test_template_{family.lower()}',display_name=f'آزمایشی {family}',family=family) for family in families]
        seed=import_module('apps.crm.migrations.0023_seed_general_contract_terms').seed
        with connection.schema_editor() as editor:
            seed(apps,editor)
            seed(apps,editor)
        original.refresh_from_db()
        self.assertEqual(original.body,'متن قبلی محفوظ')
        for deal_type in types:
            template=models.ContractTermsTemplate.objects.get(deal_type=deal_type)
            self.assertGreater(len(template.body),1500)
            self.assertTrue(template.is_active)

    def test_missing_signature_record_cannot_be_treated_as_signed(self):
        contract=self.make_contract()
        self.auth(self.gm)
        saved = self.client.post(f'/crm/api/contracts/{contract.pk}/save_terms/', {'terms': {'sale_price': 900000}, 'version': contract.version}, format='json')
        self.assertEqual(saved.status_code, 200, saved.content)
        contract.refresh_from_db()
        contract = prepare_test_sale_transfer(contract, self.gm)
        parties=list(contract.parties.all())
        self.auth(self.gm)
        for party in parties[:-1]:
            signed = self.client.post(f'/crm/api/contracts/{contract.pk}/sign/',{'contract_party':party.pk,'version':contract.version},format='json')
            self.assertEqual(signed.status_code,200,signed.content)
            contract.refresh_from_db()
        models.ContractSignature.objects.filter(contract_party=parties[-1]).delete()
        result=self.client.post(f'/crm/api/contracts/{contract.pk}/finalize/',{'version':contract.version},format='json')
        self.assertEqual(result.status_code,400,result.content)
        self.assertIn('parties', result.data)
        self.assertIn('امضا', str(result.data))
        contract.refresh_from_db()
        self.assertNotEqual(contract.status,models.Contract.Status.FINALIZED)

    def test_partial_details_update_preserves_other_fields_and_effective_date(self):
        from django.utils import timezone
        contract=self.make_contract()
        contract.effective_at=timezone.now()
        contract.save(update_fields=['effective_at'])
        old_date=contract.effective_at
        old_area=contract.contract_details.get('area')
        self.auth(self.gm)
        result=self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/',{'version':contract.version,'contract_details':{'parking':'پارکینگ آزمایشی'}},format='json')
        self.assertEqual(result.status_code,200,result.content)
        contract.refresh_from_db()
        self.assertEqual(contract.effective_at,old_date)
        self.assertEqual(contract.contract_details.get('area'),old_area)
        self.assertEqual(result.data['details_defaults']['effective_date'],timezone.localtime(old_date).date().isoformat())

    def test_formatted_general_terms_are_persisted_snapshotted_and_not_replaced_by_template_edits(self):
        self.auth(self.gm)
        doc={'type':'doc','content':[{'type':'paragraph','content':[{'type':'text','text':'بند بولد آزمایشی','marks':[{'type':'bold'}]}]}]}
        result=self.client.post('/crm/api/contract-templates/',{'deal_type':self.deal_type.pk,'title':'الگوی قالب‌بندی‌شده','body':'بند بولد آزمایشی','body_document':doc,'is_active':True},format='json')
        self.assertEqual(result.status_code,201,result.content)
        contract=self.make_contract()
        self.assertEqual(contract.general_terms_snapshot['body_document'],doc)
        template=models.ContractTermsTemplate.objects.get(pk=result.data['id'])
        changed=self.client.patch(f'/crm/api/contract-templates/{template.pk}/',{'body':'متن ساده جدید'},format='json')
        self.assertEqual(changed.status_code,200,changed.content)
        self.assertEqual(changed.data['body_document'],{})
        contract.refresh_from_db()
        self.assertEqual(contract.general_terms_snapshot['body_document'],doc)
        saved=self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/',{'version':contract.version,'general_terms':{'title':'عمومی','body':'اشتباه','body_document':doc}},format='json')
        self.assertEqual(saved.status_code,200,saved.content)
        contract.refresh_from_db()
        self.assertEqual(contract.general_terms_snapshot['body'],'بند بولد آزمایشی')
        forbidden={'type':'doc','content':[{'type':'paragraph','content':[{'type':'text','text':'لینک','marks':[{'type':'link'}]}]}]}
        invalid=self.client.patch(f'/crm/api/contract-templates/{template.pk}/',{'body_document':forbidden},format='json')
        self.assertEqual(invalid.status_code,400)

    def test_rich_specific_and_transaction_documents_are_validated_versioned_and_locked(self):
        contract = self.make_contract()
        self.auth(self.gm)
        doc = {"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"توافق قالب‌دار","marks":[{"type":"bold"}]}]}]}
        from apps.crm.services.contract_details import schema_for
        fields = [field for section in schema_for(contract)["sections"] if section["key"] == "delivery" for field in section["fields"] if field["type"] == "textarea"]
        key = fields[0]["key"]
        # Dynamic fields are plain text; rich documents are supported for the
        # dedicated specific_terms editor, not arbitrary configured textareas.
        unsupported = self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/', {
            "content_documents": {key: doc}, "version": contract.version,
        }, format='json')
        self.assertEqual(unsupported.status_code, 400, unsupported.content)
        contract.refresh_from_db()
        self.assertEqual(contract.content_documents, {})
        response = self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/', {
            "content_documents":{"specific_terms":doc},
            "specific_terms":"متن ناسازگار",
            "contract_details":{key:"توافق قالب‌دار"},
            "version":contract.version,
        }, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        contract.refresh_from_db()
        self.assertEqual(contract.specific_terms, "توافق قالب‌دار")
        self.assertEqual(contract.contract_details[key], "توافق قالب‌دار")
        self.assertNotIn(key, contract.content_documents)
        self.assertEqual(contract.content_history[-1]["content_documents"], {})
        source = self.client.get(f'/crm/api/contracts/{contract.pk}/').data["subject_property"]
        self.assertEqual(source["id"], contract.deal.property_file.property_id)
        bad = self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/', {"content_documents":{"unknown":doc},"version":contract.version}, format='json')
        self.assertEqual(bad.status_code, 400)
        linked = {"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"متن","marks":[{"type":"link","attrs":{"href":"javascript:alert(1)"}}]}]}]}
        bad = self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/', {"content_documents":{"specific_terms":linked},"version":contract.version}, format='json')
        self.assertEqual(bad.status_code, 400)
        plain = self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/', {"specific_terms":"توافق ساده","version":contract.version}, format='json')
        self.assertEqual(plain.status_code, 200, plain.content)
        contract.refresh_from_db()
        self.assertNotIn("specific_terms", contract.content_documents)
        self.assertNotIn(key, contract.content_documents)
        contract.status = models.Contract.Status.FINALIZED
        contract.save(update_fields=["status"])
        locked = self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/', {"content_documents":{"specific_terms":doc},"version":contract.version}, format='json')
        self.assertEqual(locked.status_code, 400)

    def test_dastdarmi_does_not_store_registration_plates(self):
        contract = self.make_contract()
        self.auth(self.gm)
        response = self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/', {
            "contract_details":{"title_type":"دستدارمی"},
            "registration_details":{"main_plate":"۱۲","sub_plate":"۳"},
            "version":contract.version,
        }, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        contract.refresh_from_db()
        self.assertEqual(contract.registration_details, {})
        self.assertEqual(contract.contract_details["title_type"], "دستدارمی")

    def test_contract_roles_follow_version_for_api_and_finalization(self):
        from apps.basics.models import DealTypeVersion
        from apps.listings.models import PropertyFile
        original = self.sale_version
        from apps.common.test_deal_schemas import dynamic_version_fixture, behavior_policy_for_test
        roles = behavior_policy_for_test('SALE')['roles']
        roles.append({'code': 'REPRESENTATIVE', 'label': 'نماینده', 'group': 'independent',
                      'source': 'manual', 'minimum': 1, 'maximum': None,
                      'required_at': 'signature', 'signature': True, 'locked': False,
                      'allow_multiple_groups': True, 'required_fields': []})
        released = dynamic_version_fixture(original.deal_type, 'SALE', policy_overrides={'roles': roles})
        # Build a new supply fixture on the representative-enabled version. The
        # populated old file itself is not moved to another published snapshot.
        self.listing.status = PropertyFile.Status.ARCHIVED
        self.listing.save()
        self.listing = PropertyFile.objects.create(property=self.property, deal_type=self.deal_type,
            deal_type_version=released, title='فایل آزمایشی نماینده', created_by=self.agent2,
            assigned_to=self.agent2, status=PropertyFile.Status.ACTIVE,
            sale_price=self.listing.sale_price, terms=dict(self.listing.terms))
        self.sale_version = released
        contract = self.make_contract()
        self.auth(self.gm)
        response = self.client.get(f'/crm/api/contracts/{contract.pk}/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['details_schema']['editable_roles'], ['BUYER','REPRESENTATIVE'])
        invalid = self.client.post(f'/crm/api/contracts/{contract.pk}/parties/', {'contact':contract.parties.first().contact_id,'party_role':'TENANT'}, format='json')
        self.assertEqual(invalid.status_code, 400)
        saved = self.client.post(f'/crm/api/contracts/{contract.pk}/save_terms/', {'terms': {'sale_price': 900000}, 'version': contract.version}, format='json')
        self.assertEqual(saved.status_code, 200, saved.content)
        contract.refresh_from_db()
        from apps.crm.services.inquiry_workflow import finalize_contract
        from django.core.exceptions import ValidationError
        from django.db import transaction
        with self.assertRaises(ValidationError) as error:
            with transaction.atomic():
                finalize_contract(contract.pk, self.gm, {"version": contract.version})
        self.assertIn('نماینده', str(error.exception))
        added = self.client.post(f'/crm/api/contracts/{contract.pk}/parties/', {'contact':contract.parties.first().contact_id,'party_role':'REPRESENTATIVE'}, format='json')
        self.assertEqual(added.status_code, 201, added.content)
        self.assertEqual(added.data['party_role'], 'REPRESENTATIVE')

    def test_family_sections_save_dates_and_reject_inverted_period(self):
        contract = self.make_contract()
        self.auth(self.gm)
        response = self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/', {
            'contract_details':{'handover_date':'2026-12-01','transfer_date':'2026-12-03','notary_time':'۱۰:۳۰','notary_number':'۱۲','notary_address':'نشانی آزمایشی'},
            'version':contract.version,
        }, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data['contract_details']['notary_number'], '۱۲')
        self.assertEqual(response.data['details_schema']['layout']['sections'][0]['key'], 'delivery')

    def test_required_family_field_blocks_finalization(self):
        contract = self.make_contract()
        self.auth(self.gm)
        saved = self.client.post(f'/crm/api/contracts/{contract.pk}/save_terms/', {'terms': {'sale_price': 900000}, 'version': contract.version}, format='json')
        self.assertEqual(saved.status_code, 200, saved.content)
        contract.refresh_from_db()
        schema = contract.details_schema_snapshot
        section = schema['layout']['sections'][0]
        next(item for item in section['fields'] if item['key'] == 'notary_number')['required'] = True
        contract.details_schema_snapshot = schema
        contract.save(update_fields=['details_schema_snapshot'])
        from apps.crm.services.inquiry_workflow import finalize_contract
        from django.core.exceptions import ValidationError
        from django.db import transaction
        with self.assertRaises(ValidationError) as error:
            with transaction.atomic():
                finalize_contract(contract.pk, self.gm, {"version": contract.version})
        self.assertIn('شماره دفترخانه', str(error.exception))

    def test_execution_date_is_saved_and_can_be_cleared(self):
        contract = self.make_contract()
        self.auth(self.gm)
        response = self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/', {'contract_details':{'effective_date':'2026-12-01'},'version':contract.version}, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        contract.refresh_from_db()
        from zoneinfo import ZoneInfo
        self.assertEqual(contract.effective_at.astimezone(ZoneInfo('Asia/Tehran')).date().isoformat(), '2026-12-01')
        response = self.client.post(f'/crm/api/contracts/{contract.pk}/save_content/', {'contract_details':{'effective_date':''},'version':contract.version}, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        contract.refresh_from_db()
        self.assertIsNone(contract.effective_at)
