"""The dashboard must use the read-only resource visibility policy."""
from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import SimpleTestCase

from apps.crm import models
from apps.crm.services.dashboard_actions import _queryset
from apps.crm.views import CaseMixin


class DashboardRequestContextTests(SimpleTestCase):
    def test_case_queryset_uses_read_visibility(self):
        user = SimpleNamespace(pk=7)
        queryset = Mock(model=models.Inquiry)
        queryset.annotate.return_value = queryset

        class CaseView(CaseMixin):
            def get_queryset(self):
                return self.scoped_queryset(queryset, 'inquiry.view')

        with patch('apps.crm.views.models.PersonalCaseName.objects.filter') as names, patch(
            'apps.crm.services.access.scoped_case_queryset', return_value=queryset,
        ) as scope:
            names.return_value.values.return_value.__getitem__.return_value = models.PersonalCaseName.objects.none().values('name')
            result = _queryset(CaseView, user)

        scope.assert_called_once_with(
            user, queryset, 'inquiry.view', include_range_operations=False,
        )
        queryset.prefetch_related.assert_called_once_with(None)
        self.assertIs(result, queryset.prefetch_related.return_value)

    def test_request_is_get_with_no_caller_filters(self):
        queryset = Mock()
        seen = []

        class ResourceView:
            def get_queryset(self):
                seen.append((self.request.method, self.request.query_params, self.action, self.kwargs))
                return queryset

        _queryset(ResourceView, SimpleNamespace(pk=7))
        self.assertEqual(seen, [('GET', {}, 'list', {})])
