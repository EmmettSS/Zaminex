"""One follow-up and its task per independent assignment; callers lock the route."""
from django.db import transaction
from django.utils import timezone
from apps.followups.models import FollowUp, FollowUpStatus
from apps.tasks.models import Task

OPEN = ('PENDING', 'IN_PROGRESS')


def supply_assignment_managers(route):
    from apps.accounts.models import User
    from apps.accounts.scope_memberships import active_memberships
    from apps.accounts.permissions import has_permission
    candidates = User.objects.filter(is_active=True, pk__in=active_memberships().filter(
        sales_range_id=route.sales_range_id, membership_role='MANAGER').values('user_id')).order_by('pk')
    from .supply_access import supply_in_scope
    return [user for user in candidates if has_permission(user, 'listing.view') and has_permission(user, 'property_file.assign') and (not route.listing_id or supply_in_scope(user, route.listing))]



def inquiry_assignment_managers(route):
    from apps.accounts.models import User
    from apps.accounts.scope_memberships import active_memberships
    from apps.accounts.permissions import has_permission
    candidates = User.objects.filter(is_active=True, pk__in=active_memberships().filter(
        sales_range_id=route.sales_range_id, membership_role='MANAGER').values('user_id')).order_by('pk')
    return [user for user in candidates if has_permission(user, 'inquiry.view') and has_permission(user, 'case.assign')]


def settle_work_pair(followup, task, actor, *, success=False, reason='تغییر یا بازبینی ارجاع رنج'):
    now = timezone.now()
    if followup and followup.status == FollowUpStatus.SCHEDULED:
        followup.status = FollowUpStatus.COMPLETED if success else FollowUpStatus.CANCELLED
        followup.resolved_at = now
        followup.resolved_by = actor
        followup.version += 1
        if success:
            followup.completed_at = now
        else:
            followup.cancelled_at = now
            followup.cancellation_reason = reason
        followup.save()
    if task and task.status in OPEN:
        task.status = Task.Status.COMPLETED if success else Task.Status.CANCELLED
        task.resolved_at = now
        task.resolved_by = actor
        task.resolution_reason = reason
        if success:
            task.completed_at = now
        task.save()


def complete_route_milestone(route, actor, *, outcome, introduction=None):
    """Caller holds the parent and route locks; settle only this assignment's work."""
    purpose = Task.WorkflowPurpose.INQUIRY_ROUTE if route.inquiry_id else Task.WorkflowPurpose.SUPPLY_ROUTE
    followup = FollowUp.objects.select_for_update().filter(
        range_route=route, origin=FollowUp.Origin.AUTOMATIC,
        purpose=FollowUp.Purpose.RANGE_ROUTE, consultant_id=route.assigned_to_id,
        linked_task_id=route.task_id,
        status__in=[FollowUpStatus.SCHEDULED, FollowUpStatus.COMPLETED]).order_by('-pk').first()
    task = Task.objects.select_for_update().filter(
        pk=route.task_id, source=Task.Source.WORKFLOW, workflow_purpose=purpose,
        assigned_to_id=route.assigned_to_id).first() if route.task_id else None
    source = 'introduction' if introduction else 'supply_registered'
    record_followup = bool(followup and (followup.status == FollowUpStatus.SCHEDULED or followup.result_source == source))
    record_task = bool(task and (task.status in OPEN or (introduction and task.status == Task.Status.COMPLETED and getattr(task, 'workflow_introduction_id', None))))
    settle_work_pair(followup, task, actor, success=True, reason=outcome)
    if record_followup:
        followup.outcome = outcome
        followup.result_source = source
        followup.save(update_fields=['outcome', 'result_source', 'updated_at'])
    if record_task and introduction:
        task.workflow_introduction = introduction
        task.resolution_reason = outcome
        task.save(update_fields=['workflow_introduction', 'resolution_reason', 'updated_at'])



def route_has_active_introduction(route):
    from ..models import Introduction, Viewing, Deal
    introductions = Introduction.objects.filter(inquiry_id=route.inquiry_id, preference_id_snapshot=route.preference_id,
        property_file__deal_type_id=route.deal_type_id,
        property_file__property__district_id=route.district_id)
    return (introductions.filter(status='OPEN').exclude(customer_interest='NOT_INTERESTED').exists()
        or Viewing.objects.filter(introduction__in=introductions, completed_at__isnull=True)
            .exclude(result='CANCELLED').exists()
        or Deal.objects.filter(introduction__in=introductions).exclude(stage='LOST').exists())


def complete_introduction_search(introduction, actor):
    from ..models import Introduction
    listing = introduction.property_file
    if introduction.inquiry.responsibilities.filter(active=True).exists():
        from .inquiry_responsibilities import complete_single_district_search
        complete_single_district_search(introduction, actor)
        return
    routes = introduction.inquiry.range_routes.select_for_update().filter(
        criteria_active=True, state='ASSIGNED', deal_type_id=listing.deal_type_id,
        district_id=listing.property.district_id, assigned_to_id=introduction.buyer_consultant_id)
    for route in routes.order_by('pk'):
        # A reset or previously disabled automation may leave no search work.
        # Materialize it before completion so the later main sync cannot reopen it.
        sync_route_work(route, actor)
        route.refresh_from_db(fields=['task'])
        count = Introduction.objects.filter(inquiry_id=route.inquiry_id, buyer_consultant_id=route.assigned_to_id,
            property_file__deal_type_id=route.deal_type_id,
            property_file__property__district_id=route.district_id).values('property_file_id').distinct().count()
        outcome = f'{count} ملک معرفی شد؛ پیگیری نظر متقاضی جداگانه ادامه دارد.'
        complete_route_milestone(route, actor, outcome=outcome, introduction=introduction)


def complete_supply_registration(listing, actor):
    # A local draft is not a completed supply registration.
    if listing.status != 'ACTIVE':
        return
    for route in listing.range_routes.select_for_update().filter(
        criteria_active=True, state='ASSIGNED', assigned_to_id=listing.assigned_to_id).order_by('pk'):
        complete_route_milestone(route, actor, outcome='ثبت و انتشار فایل عرضه انجام شد.')


@transaction.atomic
def sync_route_work(route, actor=None, *, before=None):
    from ..models import RangeRoute
    if route.inquiry_id and route.responsibility_id:
        from .inquiry_responsibilities import sync_responsibility_work
        responsibility = route.responsibility
        task = sync_responsibility_work(responsibility, actor)
        route.task = task
        return task
    from . import make_task, workflow_settings
    from .range_routing import inquiry_referral_candidates, subject_allows_routing
    # Also protect calls from the inquiry task synchronizer.
    locked = RangeRoute.objects.select_for_update().get(pk=route.pk)
    followup = FollowUp.objects.select_for_update().filter(range_route=locked).order_by('-pk').first()
    task = Task.objects.select_for_update().filter(pk=locked.task_id).first() if locked.task_id else None
    subject = locked.inquiry or locked.listing
    pending_intake = bool(locked.inquiry_id and subject.lead_status != 'ACCEPTED')
    waiting = bool(locked.sales_range_id and (locked.state == 'AWAITING_AGENT' or (pending_intake and locked.state == 'ASSIGNED')))
    managers = (supply_assignment_managers(locked) if locked.listing_id else inquiry_assignment_managers(locked)) if waiting else []
    owner = (managers[0] if managers else None) if waiting else locked.assigned_to
    active = bool(owner and locked.criteria_active and (locked.state == 'ASSIGNED' or waiting) and subject_allows_routing(subject))
    if active and locked.listing_id and locked.state == 'ASSIGNED':
        from .supply_assignment import eligible_supply_assignments
        active = eligible_supply_assignments(RangeRoute.objects.filter(pk=locked.pk)).exists()
    if active and locked.inquiry_id and locked.state == 'ASSIGNED':
        active = inquiry_referral_candidates(locked.sales_range_id).filter(pk=locked.assigned_to_id).exists()
    if pending_intake and not waiting:
        active = False
    activation = before is not None and (before.get('state') != locked.state or before.get('sales_range_id') != locked.sales_range_id or before.get('assigned_to_id') != locked.assigned_to_id)
    changed = (task and task.assigned_to_id != getattr(owner, 'pk', None)) or (followup and followup.consultant_id != getattr(owner, 'pk', None))
    if not active or changed or activation:
        assignment_finished = bool(locked.state == 'ASSIGNED' and not pending_intake and ((before and before.get('state') == 'AWAITING_AGENT' and before.get('sales_range_id') == locked.sales_range_id) or (locked.inquiry_id and before and before.get('assigned_to_id') == locked.assigned_to_id and task and task.assigned_to_id != locked.assigned_to_id)))
        settle_work_pair(followup, task, actor, success=assignment_finished, reason='تعیین کارشناس انجام شد' if assignment_finished else 'تغییر یا بازبینی ارجاع رنج')
        if not active:
            return None
        followup = task = None
        locked.task = None
        locked.save(update_fields=["task"])
    elif (followup and (followup.status != FollowUpStatus.SCHEDULED or followup.is_archived)) or (task and task.status not in OPEN):
        # A rejected introduction starts a new search cycle; preserve the completed one.
        finished_introduction = bool(
            (task and task.status == Task.Status.COMPLETED and task.workflow_introduction_id)
            or (not task and followup and followup.status == FollowUpStatus.COMPLETED
                and followup.result_source == 'introduction'))
        resume_search = bool(locked.inquiry_id and finished_introduction
            and not route_has_active_introduction(locked))
        if not resume_search:
            return task
        followup = task = None
        locked.task = None
        locked.save(update_fields=['task'])
    policy = workflow_settings()
    due = (followup.scheduled_at if followup else None) or (task.due_at if task else None) or getattr(subject, 'due_at', None) or timezone.now() + timezone.timedelta(days=policy.default_assignment_due_days)
    creator = actor or getattr(subject, 'created_by', None) or owner
    district = str(locked.district) if locked.district_id else 'محله تعیین نشده'
    from ..automation import work_spec
    event = ('supply_assignment' if waiting else 'supply_publish') if locked.listing_id else ('inquiry_review' if pending_intake else 'inquiry_assignment' if waiting else 'inquiry_search')
    context = {'code': getattr(subject, 'code', subject.pk), 'district': district,
               'deal_type': str(locked.deal_type), 'range': str(locked.sales_range or ''),
               'listing': getattr(subject, 'title', '')}
    followup_copy = work_spec(event, 'followup', context, policy)
    title, description = followup_copy['title'], followup_copy['description']
    if followup is None and followup_copy['enabled']:
        contact = locked.inquiry.contact if locked.inquiry_id else None
        if locked.listing_id:
            party = locked.listing.property.contact_links.filter(role="OWNER", ended_at__isnull=True).select_related("contact").order_by("-is_primary", "pk").first()
            contact = party.contact if party else None
        followup = FollowUp.objects.create(range_route=locked, title=title, contact=contact,
            contact_name=str(contact) if contact else title, consultant=owner,
            created_by=creator, scheduled_at=due, inquiry_id=locked.inquiry_id,
            property=locked.listing.property if locked.listing_id else None,
            origin=FollowUp.Origin.AUTOMATIC, purpose=FollowUp.Purpose.RANGE_ROUTE, notes=description)
    if task is None:
        task = make_task(title, owner, creator, due, inquiry=locked.inquiry,
            property_obj=locked.listing.property if locked.listing_id else None, description=description, _settings=policy, automation_key=event, automation_context=context)
        if task:
            task.workflow_purpose = Task.WorkflowPurpose.INQUIRY_ROUTE if locked.inquiry_id else Task.WorkflowPurpose.SUPPLY_ROUTE
            task.save(update_fields=['workflow_purpose', 'updated_at'])
            locked.task = task
            locked.save(update_fields=['task'])
    if followup and task and followup.linked_task_id != task.pk:
        followup.linked_task = task
        followup.save(update_fields=['linked_task', 'updated_at'])
    route.task = task
    if locked.listing_id and not waiting:
        complete_supply_registration(subject, actor)
        if task:
            task.refresh_from_db()
    return task


def settle_route_followups(inquiry, actor, *, success=False, reason='پایان درخواست'):
    from django.db.models import Q
    for followup in FollowUp.objects.select_for_update().filter(Q(range_route__isnull=False) | Q(responsibility__isnull=False), inquiry=inquiry, status=FollowUpStatus.SCHEDULED).order_by('pk'):
        task = Task.objects.select_for_update().filter(pk=followup.linked_task_id).first() if followup.linked_task_id else None
        settle_work_pair(followup, task, actor, success=success, reason=reason)
