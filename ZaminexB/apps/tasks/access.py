"""One authorized task scope for task views and CRM report counts."""
from django.db.models import Q
from apps.accounts.scoping import team_user_ids
from .models import Task


def scoped_task_queryset(user, queryset=None):
    qs = Task.objects.all() if queryset is None else queryset
    if not user or not user.is_authenticated:
        return qs.none()
    ids = team_user_ids(user)
    if ids is not None:
        qs = qs.filter(Q(assigned_to_id__in=ids) | Q(created_by_id__in=ids))
    from apps.crm import services as crm_services
    return qs.filter(
        (Q(property_case__isnull=True) | crm_services.case_visibility_filter(user, "property_case"))
        & (Q(inquiry__isnull=True) | crm_services.case_visibility_filter(user, "inquiry"))
    )



GENERATED_TASK_TYPES = {
    Task.TaskType.VIEWING, Task.TaskType.INSPECTION, Task.TaskType.SITE_VISIT,
    Task.TaskType.CONTRACT, Task.TaskType.NEGOTIATION, Task.TaskType.FOLLOW_UP,
}


def is_workflow_task(task):
    """Explicit links/source establish provenance; ambiguous legacy types stay guarded."""
    return bool(task.source == Task.Source.WORKFLOW or task.property_case_id or task.inquiry_id
                or hasattr(task, "linked_followup") or task.viewings.exists()
                or (task.source is None and task.task_type in GENERATED_TASK_TYPES))


def can_reschedule_task(user, task, *, permissions=None):
    from apps.accounts.permissions import has_permission, user_is_general_manager
    if permissions is None:
        permissions = (has_permission(user, "task.manage"), user_is_general_manager(user))
    can_manage, general_manager = permissions
    return bool(user and can_manage
                and task.status in (Task.Status.PENDING, Task.Status.IN_PROGRESS)
                and not is_workflow_task(task)
                and (general_manager or
                     task.created_by_id == user.pk == task.assigned_to_id))
