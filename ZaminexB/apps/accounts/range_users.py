"""User eligibility shared by range settings reads and writes."""
from django.contrib.auth import get_user_model


def range_manager_candidates():
    # Internal management is not a range assignment, even with a second group.
    return get_user_model().objects.filter(
        is_active=True, groups__name="RANGE_MANAGER",
    ).exclude(groups__name="INTERNAL_MANAGER").distinct()
