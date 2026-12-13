from django.db.models import Max

from apps.activity.models import ActivityLog
from apps.activity.date_ranges import activity_date_bounds

from .. import models


def latest_stage_at(subject_type, subject_id):
    return (
        models.StageTransitionHistory.objects.filter(
            subject_type=subject_type, subject_id=subject_id
        )
        .order_by("-changed_at")
        .values_list("changed_at", flat=True)
        .first()
    )


def latest_stage_map(subject_type, subject_ids):
    if not subject_ids:
        return {}
    rows = (
        models.StageTransitionHistory.objects.filter(
            subject_type=subject_type, subject_id__in=subject_ids
        )
        .values("subject_id")
        .annotate(last=Max("changed_at"))
    )
    return {row["subject_id"]: row["last"] for row in rows}


def activity_count(user, day):
    start, end = activity_date_bounds(day, day)
    return ActivityLog.objects.filter(user=user, created_at__gte=start, created_at__lt=end).count()


def activity_timeline(queryset, limit=100):
    return list(
        queryset.select_related("user")
        .order_by("-created_at")[:limit]
        .values(
            "id",
            "action",
            "target_type",
            "target_id",
            "description",
            "created_at",
            "user__first_name",
            "user__last_name",
            "user__username",
        )
    )


AUTO_APPRAISAL_REASON = 'تأیید خودکار پس از تکمیل معتبر کارشناسی'


def is_automatic_appraisal_review(review):
    return (review.decision == 'APPROVED' and review.reviewed_at is not None
            and review.reviewed_by_id is None and review.reason == AUTO_APPRAISAL_REASON)


def automatic_appraisal_transition(transition, automatic_reviews):
    if (transition.from_stage != 'appraisal' or transition.to_stage != 'completed'
            or transition.reason != AUTO_APPRAISAL_REASON):
        return False
    if transition.operation_id:
        return any(transition.operation_id == f'appraisal-review:{review.pk}' for review in automatic_reviews)
    # Old records have no operation id. Collapse only an unambiguous machine
    # approval by the same actor within the same short transaction; never use
    # a shared title or timestamp alone to suppress independent history.
    candidates = [review for review in automatic_reviews
                  if review.submitted_by_id == transition.changed_by_id
                  and 0 <= (transition.changed_at - review.reviewed_at).total_seconds() <= 5]
    return len(candidates) == 1


def completed_appraisal_task_review(task, case, automatic_reviews):
    """Use a completion event only for a precisely matched generated task."""
    if (task.status != 'COMPLETED' or not task.completed_at or task.note
            or task.title not in (f'کارشناسی ملک {case.code}', f'کارشناسی مجدد {case.code}')
            or task.task_type not in ('SITE_VISIT', 'FOLLOW_UP')):
        return None
    matches = [review for review in automatic_reviews
               if task.assigned_to_id == review.submitted_by_id
               and task.assigned_to_id is not None
               and 0 <= (task.completed_at - review.reviewed_at).total_seconds() <= 5]
    return matches[0] if len(matches) == 1 else None
