from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase


class LiveConflictMigrationTests(TransactionTestCase):
    def test_seeds_union_of_published_groups_without_changing_snapshots(self):
        executor = MigrationExecutor(connection)
        latest = executor.loader.graph.leaf_nodes()
        # Restore the current schema even if a historical migration fails.
        self.addCleanup(lambda: MigrationExecutor(connection).migrate(latest))
        executor.migrate([('basics', '0015_dealtypeversion_has_been_used')])
        state = executor.loader.project_state([('basics', '0015_dealtypeversion_has_been_used')]).apps
        Base = state.get_model('basics', 'DealBehavior')
        Revision = state.get_model('basics', 'DealBehaviorRevision')
        base = Base.objects.create(display_name='آزمایشی انتقال دسته')
        for i, (status, groups) in enumerate([('PUBLISHED', ['property_transfer']), ('PUBLISHED', ['آزمایشی دسته']), ('DRAFT', ['پیش‌نویس'])], 1):
            Revision.objects.create(behavior=base, version_number=i, status=status, policy={'conflict_groups': groups})
        executor = MigrationExecutor(connection)
        executor.migrate([('basics', '0016_dealbehavior_conflict_groups')])
        current = executor.loader.project_state([('basics', '0016_dealbehavior_conflict_groups')]).apps
        self.assertEqual(current.get_model('basics', 'DealBehavior').objects.get(pk=base.pk).conflict_groups, ['property_transfer', 'آزمایشی دسته'])
        self.assertEqual(Revision.objects.filter(behavior_id=base.pk).count(), 3)
        self.assertEqual(Revision.objects.get(behavior_id=base.pk, version_number=1).policy, {'conflict_groups': ['property_transfer']})
