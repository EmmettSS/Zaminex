"""Group membership must stay fresh across property list requests."""
from unittest.mock import patch

from django.contrib.auth.models import Group
from django.test import TestCase


class PropertyListGroupFreshnessTests(TestCase):
    def setUp(self):
        from apps.accounts.models import User
        from apps.common.testing import CRMAPIClient
        from apps.properties.models import Property
        self.user = User.objects.create_user(username="آزمایشی-proposal-manager", role="GENERAL_MANAGER")
        owner = User.objects.create_user(username="آزمایشی-proposal-owner", role="AGENT")
        self.property = Property.objects.create(consultant=owner, title="آزمایشی نقش", area=100,
                                                address="نشانی آزمایشی")
        self.client = CRMAPIClient()
        self.client.force_authenticate(self.user)

    def test_external_revoke_and_regrant_are_visible_with_reused_authenticated_user(self):
        from apps.accounts.models import User
        url = "/properties/api/properties/"
        first = self.client.get(url)
        self.assertEqual(first.status_code, 200, first.data)
        self.assertEqual([row["id"] for row in first.data["results"]], [self.property.pk])
        self.assertNotIn("groups", getattr(self.user, "_prefetched_objects_cache", {}))
        external = User.objects.get(pk=self.user.pk)
        external.groups.clear()
        revoked = self.client.get(url)
        self.assertIn(revoked.status_code, (200, 403))
        if revoked.status_code == 200:
            self.assertEqual(revoked.data["results"], [])
        external.groups.add(Group.objects.get(name="GENERAL_MANAGER"))
        restored = self.client.get(url)
        self.assertEqual(restored.status_code, 200, restored.data)
        self.assertEqual([row["id"] for row in restored.data["results"]], [self.property.pk])
        self.assertNotIn("groups", getattr(self.user, "_prefetched_objects_cache", {}))

    def test_serializer_failure_cleans_only_the_temporary_groups_cache(self):
        from apps.properties.views import PropertyViewSet
        self.user._prefetched_objects_cache = {"unrelated_test_relation": ["preserve"]}
        with patch.object(PropertyViewSet, "get_queryset", side_effect=RuntimeError("test-only failure")):
            with self.assertRaisesRegex(RuntimeError, "test-only failure"):
                self.client.get("/properties/api/properties/")
        self.assertNotIn("groups", self.user._prefetched_objects_cache)
        self.assertEqual(self.user._prefetched_objects_cache["unrelated_test_relation"], ["preserve"])
