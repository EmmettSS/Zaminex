"""Location selection shared by property and supply-file searches."""
from django.db.models import Q


def apply_district_selection(queryset, raw, *, prefix="", lookup="iexact"):
    """OR selected districts, keeping the caller's city and permission filters."""
    values = list(dict.fromkeys(value.strip() for value in (raw or "").split(",") if value.strip()))
    if not values:
        return queryset
    condition = Q()
    for value in values:
        if value.isdigit():
            condition |= Q(**{f"{prefix}district_id": value})
        else:
            for field in ("neighborhood", "district__display_name", "district__name"):
                condition |= Q(**{f"{prefix}{field}__{lookup}": value})
    return queryset.filter(condition)
