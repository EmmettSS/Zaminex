"""Exercise guarded retirement operations and their reverse on the test database.
This works with PostgreSQL's normal runner; SQLite fallback is explicitly labeled.
"""
from importlib import import_module
from django.apps import apps
from django.db import connection
from django.db.migrations.loader import MigrationLoader
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from apps.accounts.models import User
from apps.basics.models import DealType
from apps.crm.models import Contact, PropertyRegistrationRequest
from apps.properties.models import Property


class RegistrationContractMigrationTests(TransactionTestCase):
    targets=(
        ('crm','0056_delete_registrationrequestdealtype','RegistrationRequestDealType',None),
        ('listings','0017_remove_propertyfile_review_requested_at','PropertyFile','review_requested_at'),
        ('properties','0034_remove_property_is_shared_alter_property_consultant','Property','is_shared'),
    )

    def states(self,app,name):
        with override_settings(MIGRATION_MODULES={}):
            loader=MigrationLoader(None)
            migration=loader.get_migration(app,name)
            state=loader.project_state([node.key for node in loader.graph.node_map[(app,name)].parents])
        chain=[]
        for operation in migration.operations:
            after=state.clone();operation.state_forwards(app,after)
            chain.append((operation,state,after));state=after
        return chain

    def forward(self,app,chain):
        for operation,before,after in chain:
            with connection.schema_editor() as editor:
                operation.database_forwards(app,editor,before,after)

    def backward(self,app,chain):
        for operation,before,after in reversed(chain):
            with connection.schema_editor() as editor:
                operation.database_backwards(app,editor,after,before)

    def field_names(self,table):
        with connection.cursor() as cursor:
            return {column.name for column in connection.introspection.get_table_description(cursor,table)}

    def seed_old(self,old,app,field,nondefault):
        user=User.objects.create_user(username=f'migration-{app}-{nondefault}')
        if app=='properties':
            return old.objects.create(consultant_id=user.pk,title='ملک آزمایشی مهاجرت',internal_code=f'OLD-{nondefault}',property_type='APARTMENT',area=80,address='آزمایشی',is_shared=nondefault)
        prop=Property.objects.create(consultant=user,title='ملک آزمایشی مهاجرت',property_type='APARTMENT',area=80,address='آزمایشی')
        if app=='listings':
            return old.objects.create(property_id=prop.pk,created_by_id=user.pk,title='عرضه آزمایشی مهاجرت',review_requested_at=timezone.now() if nondefault else None)
        if not nondefault:return None
        case=PropertyRegistrationRequest.objects.create(contact=Contact.objects.create(full_name='مالک آزمایشی مهاجرت'),created_by=user,resulting_property=prop)
        deal=DealType.objects.create(name='نوع آزمایشی مهاجرت')
        return old.objects.create(registration_request_id=case.pk,deal_type_id=deal.pk)

    def exercise(self,nondefault):
        for app,name,model,field in self.targets:
            with self.subTest(app=app,nondefault=nondefault):
                chain=self.states(app,name)
                self.backward(app,chain)
                old=chain[0][1].apps.get_model(app,model)
                row=None
                try:
                    row=self.seed_old(old,app,field,nondefault)
                    if nondefault:
                        # Guard must run before the destructive operation, preserving data.
                        with connection.schema_editor() as editor,self.assertRaisesRegex(RuntimeError,'Archive it'):
                            chain[0][0].database_forwards(app,editor,chain[0][1],chain[0][2])
                        self.assertTrue(old.objects.filter(pk=row.pk).exists())
                        if field:self.assertIn(field,self.field_names(old._meta.db_table))
                    else:
                        self.forward(app,chain)
                        if field:self.assertNotIn(field,self.field_names(old._meta.db_table))
                        else:self.assertNotIn(old._meta.db_table,connection.introspection.table_names())
                        self.backward(app,chain)
                        if field:
                            self.assertIn(field,self.field_names(old._meta.db_table))
                            restored=old.objects.get(pk=row.pk)
                            self.assertEqual(getattr(restored,field),False if field=='is_shared' else None)
                        else:self.assertIn(old._meta.db_table,connection.introspection.table_names())
                finally:
                    # Remove only this test's retired values, then restore current schema.
                    if app=='crm':old.objects.all().delete()
                    elif field=='is_shared':old.objects.all().update(is_shared=False)
                    else:old.objects.all().update(review_requested_at=None)
                    self.forward(app,chain)
                    # Keep no fixture rows between independent subtests.
                    Property.objects.all().delete()
                    PropertyRegistrationRequest.objects.all().delete()
                    Contact.objects.all().delete()
                    User.objects.all().delete()
                    DealType.objects.all().delete()

    def test_default_only_data_contracts_and_reverses(self):
        self.exercise(False)

    def test_nondefault_historical_data_blocks_destructive_contract(self):
        self.exercise(True)
