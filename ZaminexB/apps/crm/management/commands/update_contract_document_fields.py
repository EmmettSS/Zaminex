import json,os
from pathlib import Path
from copy import deepcopy
from django.db import transaction
from apps.crm.models import Contract,ContractVersionConfiguration
from apps.crm.services.contract_details import PROPERTY
bindings={'presale_registry_area':'property_registry_area','presale_title_unique':'property_title_unique','presale_title_series':'property_title_series','presale_title_year':'property_title_year','rent_registry_area':'property_registry_area','rent_title_series':'property_title_series','partnership_coordinates':'property_coordinates'}
from django.core.management.base import BaseCommand, CommandError

class Command(BaseCommand):
    help = 'Install common document bindings, optionally refreshing user-authorized test subject snapshots.'
    def add_arguments(self, parser):
        parser.add_argument('--backup', required=True)
        parser.add_argument('--sync-test-contracts', action='store_true')
    def handle(self, *args, **options):
        backup=[]
        with transaction.atomic():
         from apps.basics.identifiers import lock_identifier_graph
         lock_identifier_graph()
         for c in ContractVersionConfiguration.objects.select_for_update().select_related('deal_type_version').all():
          layout=deepcopy(c.layout)
          for sec in layout.get('sections',[]):
           if sec.get('placement')=='subject':
            for field in sec['fields']:
             if field['key'] in bindings:field['value_source']=bindings[field['key']]
          if layout!=c.layout:
           backup.append({'configuration':c.pk,'layout':c.layout,'revision':c.revision});c.layout=layout;c.revision+=1;c.save(update_fields=['layout','revision','updated_at'])
         for c in (Contract.objects.select_for_update().all() if options['sync_test_contracts'] else []):
          schema=deepcopy(c.details_schema_snapshot);details=deepcopy(c.contract_details or {});docs=deepcopy(c.content_documents or {})
          for sec in schema.get('sections',[]):
           if sec.get('key')=='property':
            keys={f['key'] for f in sec['fields']}
            sec['fields'] += [deepcopy(f) for f in PROPERTY if f['key'] in ('title_unique','title_series','title_year','registry_area') and f['key'] not in keys]
          layout=schema.get('layout',{})
          for sec in layout.get('sections',[]):
           if sec.get('placement')=='subject':
            for field in sec['fields']:
             if field['key'] in bindings:
              field['value_source']=bindings[field['key']]
              target=bindings[field['key']].removeprefix('property_')
              if target!='coordinates' and not details.get(target) and details.get(field['key']):details[target]=details[field['key']]
          # All current records are user-declared test data. Refresh only generated subject text.
          docs.pop('subject_article',None)
          if schema == c.details_schema_snapshot and details == (c.contract_details or {}) and docs == (c.content_documents or {}):continue
          backup.append({'contract':c.pk,'schema':c.details_schema_snapshot,'details':c.contract_details,'documents':c.content_documents})
          c.details_schema_snapshot=schema;c.contract_details=details;c.content_documents=docs;c.version+=1;c.save(update_fields=['details_schema_snapshot','contract_details','content_documents','version'])
         p=Path(options['backup']);p.parent.mkdir(parents=True,exist_ok=True)
         with os.fdopen(os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:json.dump(backup,f,ensure_ascii=False,default=str)
        self.stdout.write(f'Updated {len(backup)} configuration/contract records')
