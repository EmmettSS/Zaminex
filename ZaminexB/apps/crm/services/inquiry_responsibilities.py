"""Canonical need/range assignments. Callers hold the inquiry lock first.

RangeRoute assignment columns are compatibility projections for existing scope
queries, written only here after the canonical assignment has been validated.
"""
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from apps.followups.models import FollowUp, FollowUpStatus
from apps.tasks.models import Task
from ..models import InquiryResponsibility, InquiryResponsibilityEvent, RangeRoute


def need_label(preference):
    label = str(preference.deal_type)
    siblings = list(preference.inquiry.preferences.order_by('pk').values_list('pk', 'deal_type_id'))
    if sum(deal_id == preference.deal_type_id for _, deal_id in siblings) > 1:
        number = next(index+1 for index, (pk, _) in enumerate(siblings) if pk == preference.pk)
        label = f'{label} · نیاز {number}'
    return label


def snapshot(responsibility):
    return {key: getattr(responsibility, key) for key in ('state', 'assigned_to_id', 'sales_range_id', 'active', 'accepted', 'version')}


def _valid_owner(responsibility):
    from .range_routing import inquiry_referral_candidates
    return bool(responsibility.assigned_to_id and inquiry_referral_candidates(
        responsibility.sales_range_id).filter(pk=responsibility.assigned_to_id).exists())


def settle_responsibility_work(responsibility, actor=None):
    from .range_work import settle_work_pair
    followups = FollowUp.objects.select_for_update().filter(responsibility=responsibility,
        origin=FollowUp.Origin.AUTOMATIC, purpose=FollowUp.Purpose.RANGE_ROUTE,
        status=FollowUpStatus.SCHEDULED)
    task = Task.objects.select_for_update().filter(pk=responsibility.task_id).first()
    for followup in followups:
        settle_work_pair(followup, task, actor)
    if not followups.exists():
        settle_work_pair(None, task, actor)


@transaction.atomic
def sync_responsibility_work(responsibility, actor=None):
    from ..models import Inquiry
    inquiry = Inquiry.objects.select_for_update().get(pk=responsibility.inquiry_id)
    responsibility = InquiryResponsibility.objects.select_for_update().get(pk=responsibility.pk)
    responsibility.inquiry = inquiry
    from . import make_task, workflow_settings
    from .range_work import inquiry_assignment_managers, OPEN
    from .range_routing import subject_allows_routing
    from ..automation import work_spec
    inquiry = responsibility.inquiry
    coverage = responsibility.routes.filter(criteria_active=True)
    pending = inquiry.lead_status != 'ACCEPTED'
    waiting = pending or responsibility.state == 'AWAITING_AGENT'
    # The canonical responsibility exposes the same range identity as a route.
    managers = inquiry_assignment_managers(responsibility) if waiting else []
    owner = (managers[0] if managers else None) if waiting else responsibility.assigned_to
    valid = bool(responsibility.active and responsibility.preference_id and coverage.exists()
        and responsibility.state in ('ASSIGNED', 'AWAITING_AGENT') and owner
        and subject_allows_routing(inquiry))
    if responsibility.state == 'ASSIGNED' and not _valid_owner(responsibility):
        valid = False
    task = Task.objects.select_for_update().filter(pk=responsibility.task_id).first()
    had_work = task is not None or responsibility.followups.exists()
    followup = responsibility.followups.select_for_update().filter(origin=FollowUp.Origin.AUTOMATIC, purpose=FollowUp.Purpose.RANGE_ROUTE, status=FollowUpStatus.SCHEDULED).order_by('-pk').first()
    # Acceptance is a real milestone even when the same manager handles both
    # review and assignment. Use the recorded event time, never editable titles.
    accepted_at = inquiry.lead_accepted_at
    prior_created = task.created_at if task else followup.created_at if followup else None
    if not pending and accepted_at and prior_created and prior_created < accepted_at and (followup or task and task.status in OPEN):
        from .range_work import settle_work_pair
        settle_work_pair(followup, task, actor, success=True, reason='درخواست پذیرفته شد؛ مرحله بررسی انجام شد.')
        task = followup = None
        responsibility.task = None
        responsibility.save(update_fields=['task'])
    if not valid or (task and task.assigned_to_id != owner.pk) or (followup and followup.consultant_id != owner.pk):
        settle_responsibility_work(responsibility, actor)
        if not valid:
            return None
        task = followup = None
        responsibility.task = None
        responsibility.save(update_fields=['task'])
    if task and task.status not in OPEN:
        from .range_work import route_has_active_introduction
        resume = bool(task.status == Task.Status.COMPLETED and task.workflow_introduction_id
            and not any(route_has_active_introduction(route) for route in coverage))
        if not resume:
            return task
        task = followup = None
        responsibility.task = None
        responsibility.save(update_fields=['task'])
    policy = workflow_settings()
    event = 'inquiry_review' if pending else 'inquiry_assignment' if waiting else 'inquiry_search'
    names = list(coverage.select_related('district').order_by('pk').values_list('district__display_name', 'district__name'))
    district = '، '.join(display or name or 'محله تعیین نشده' for display, name in names[:3])
    if len(names) > 3:
        district += f' و {len(names)-3} محله دیگر'
    context = {'code': inquiry.code, 'district': district, 'deal_type': need_label(responsibility.preference),
        'range': str(responsibility.sales_range), 'listing': ''}
    copy = work_spec(event, 'followup', context, policy)
    due = (followup.scheduled_at if followup else None) or (task.due_at if task else None) or (inquiry.due_at if not had_work else None) or timezone.now()+timezone.timedelta(days=policy.default_assignment_due_days)
    creator = actor or inquiry.created_by or owner
    if followup is None and copy['enabled']:
        followup = FollowUp.objects.create(responsibility=responsibility, inquiry=inquiry,
            consultant=owner, created_by=creator, contact=inquiry.contact, contact_name=str(inquiry.contact),
            title=copy['title'], notes=copy['description'], scheduled_at=due,
            origin=FollowUp.Origin.AUTOMATIC, purpose=FollowUp.Purpose.RANGE_ROUTE)
    if task is None:
        task = make_task(copy['title'], owner, creator, due, inquiry=inquiry,
            description=copy['description'], _settings=policy, automation_key=event, automation_context=context)
        if task:
            task.workflow_purpose = Task.WorkflowPurpose.INQUIRY_ROUTE
            task.save(update_fields=['workflow_purpose', 'updated_at'])
            responsibility.task = task
            responsibility.save(update_fields=['task'])
    if followup and task and followup.linked_task_id != task.pk:
        followup.linked_task = task
        followup.save(update_fields=['linked_task', 'updated_at'])
    responsibility.routes.update(task=task)
    return task


@transaction.atomic
def reconcile_responsibilities(inquiry, actor=None, *, explicit=None, defer_work=False):
    """Reconcile a whole parent, never decide one district's agent independently."""
    from .range_routing import matching_ranges_by_criteria
    from .range_notifications import notify_responsibility_change
    explicit = explicit or {}
    preferences = {pref.pk: pref for pref in inquiry.preferences.all()}
    routes = list(inquiry.range_routes.select_for_update().order_by('pk'))
    matching = matching_ranges_by_criteria((r.deal_type_id, r.district_id) for r in routes if r.criteria_active)
    groups = {}
    for route in routes:
        pref = preferences.get(route.preference_id)
        pref_id = pref.pk if pref else None
        if route.criteria_active and pref and route.sales_range_id:
            groups.setdefault((pref.pk, route.sales_range_id), []).append(route)
        # Inactive coverage retains its responsibility FK as historical identity.
    seen = set()
    changed_districts = set()
    for (preference_id, range_id), covered in groups.items():
        responsibility, created = InquiryResponsibility.objects.select_for_update().get_or_create(
            preference_id=preference_id, sales_range_id=range_id,
            defaults={'inquiry': inquiry, 'preference_id_snapshot': preference_id})
        responsibility.inquiry = inquiry  # Fresh acceptance status from the locked parent.
        before = {} if created else snapshot(responsibility)
        responsibility.active = True
        responsibility.accepted = inquiry.lead_status == 'ACCEPTED'
        invalid = any(not any(scope.pk == range_id for scope in matching.get((r.deal_type_id, r.district_id), [])) for r in covered)
        if (preference_id, range_id) in explicit:
            responsibility.assigned_to_id = explicit[(preference_id, range_id)]
        elif created:
            owners = {r.assigned_to_id for r in covered if r.assigned_to_id}
            if len(owners) == 1:
                responsibility.assigned_to_id = owners.pop()
            elif len(owners) > 1:
                invalid = True
        responsibility.state = 'REVIEW' if invalid or (responsibility.assigned_to_id and not _valid_owner(responsibility)) else 'ASSIGNED' if responsibility.assigned_to_id else 'AWAITING_AGENT'
        changed = before != snapshot(responsibility)
        if changed and not created:
            settle_responsibility_work(responsibility, actor)
            responsibility.task = None
            responsibility.version += 1
        responsibility.save()
        # Settle legacy per-district automatic work without touching independent work.
        from .range_work import settle_work_pair
        for route in covered:
            if route.task_id and route.task_id != responsibility.task_id:
                legacy_task = Task.objects.filter(pk=route.task_id, source=Task.Source.WORKFLOW,
                    workflow_purpose=Task.WorkflowPurpose.INQUIRY_ROUTE).first()
                for legacy in route.followups.filter(origin=FollowUp.Origin.AUTOMATIC, purpose=FollowUp.Purpose.RANGE_ROUTE, status=FollowUpStatus.SCHEDULED):
                    settle_work_pair(legacy, legacy_task, actor)
                settle_work_pair(None, legacy_task, actor)
        ids = [r.pk for r in covered]
        # Removed coverage keeps its past responsibility identity and event history;
        # only active members carry current projections.
        RangeRoute.objects.filter(pk__in=ids).update(responsibility=responsibility,
            assigned_to_id=responsibility.assigned_to_id, state=responsibility.state,
            task_id=responsibility.task_id)
        if changed:
            changed_districts.update((r.preference_id, r.deal_type_id, r.district_id) for r in covered)
            InquiryResponsibilityEvent.objects.create(responsibility=responsibility, actor=actor,
                before=before, after=snapshot(responsibility), reason='تعیین یا بازبینی مسئولیت نیاز و رنج')
            # Invalidate every coverage row's optimistic token on a real reassignment.
            if not created:
                from django.db.models import F
                RangeRoute.objects.filter(pk__in=ids).update(version=F('version')+1)
        if not defer_work:
            sync_responsibility_work(responsibility, actor)
            if changed:
                notify_responsibility_change(responsibility, {**before, 'state': 'AWAITING_AGENT'} if responsibility.accepted and not before.get('accepted') else before, actor)
        seen.add(responsibility.pk)
    for responsibility in inquiry.responsibilities.select_for_update().exclude(pk__in=seen).filter(active=True):
        before = snapshot(responsibility)
        changed_districts.update((responsibility.preference_id_snapshot, deal_id, district_id) for deal_id, district_id in responsibility.routes.values_list('deal_type_id', 'district_id'))
        settle_responsibility_work(responsibility, actor)
        responsibility.active = False
        responsibility.state = 'REVIEW'
        responsibility.version += 1
        responsibility.save()
        InquiryResponsibilityEvent.objects.create(responsibility=responsibility, actor=actor,
            before=before, after=snapshot(responsibility), reason='حذف آخرین محله یا نیاز')
    if not defer_work:
        from .range_notifications import notify_unresolved_needs
        notify_unresolved_needs(inquiry, actor)
        if changed_districts:
            from django.db.models import Q
            from .introduction_steps import sync_introduction_steps
            affected = Q(pk__in=[])
            for preference_id, deal_id, district_id in changed_districts:
                affected |= Q(preference_id_snapshot=preference_id, property_file__deal_type_id=deal_id, property_file__property__district_id=district_id)
            for introduction in inquiry.introductions.filter(affected).order_by('pk'):
                sync_introduction_steps(introduction, actor)
    return inquiry.responsibilities.all()


@transaction.atomic
def decide_responsibility(route, actor, *, sales_range_id=None, assigned_to_id=None, responsibility_version=None):
    """The route URL addresses its entire current need/range responsibility."""
    from django.core.exceptions import PermissionDenied
    from apps.accounts.permissions import require_permission, user_is_general_manager
    from apps.accounts.scope_memberships import active_memberships
    from .range_routing import matching_ranges_by_criteria, inquiry_referral_candidates, subject_allows_routing, _snapshot, _record
    from .supply_workflow import CaseVersionConflict
    require_permission(actor, 'case.assign')
    require_permission(actor, 'inquiry.view')
    inquiry = route.inquiry
    if not subject_allows_routing(inquiry) or not route.criteria_active:
        raise ValidationError('این بخش درخواست فعال نیست.')
    responsibility = InquiryResponsibility.objects.select_for_update().filter(pk=route.responsibility_id).first()
    if responsibility_version is not None and (isinstance(responsibility_version, bool)
            or not str(responsibility_version).isdigit() or responsibility is None
            or int(responsibility_version) != responsibility.version):
        raise CaseVersionConflict()
    covered = list(responsibility.routes.select_for_update().filter(criteria_active=True).order_by('pk')) if responsibility else [route]
    managed = set(active_memberships().filter(user=actor, membership_role='MANAGER').values_list('sales_range_id', flat=True))
    company = user_is_general_manager(actor)
    if not company and (not route.sales_range_id or route.sales_range_id not in managed):
        raise PermissionDenied('تعیین مسئول فقط در محدوده مدیریت مجاز است.')
    target = sales_range_id if sales_range_id is not None else route.sales_range_id
    if not target or (not company and target not in managed):
        raise ValidationError({'sales_range': 'رنج مقصد در محدوده مدیریت شما نیست.'})
    matching = matching_ranges_by_criteria((member.deal_type_id, member.district_id) for member in covered)
    for member in covered:
        if not any(scope.pk == target for scope in matching.get((member.deal_type_id, member.district_id), [])):
            raise ValidationError({'sales_range': 'رنج منتخب باید همه محله‌های همین بخش را پوشش دهد؛ محله‌ها را جدا بازبینی کنید.'})
    if sales_range_id is None and assigned_to_id is None:
        raise ValidationError('رنج یا کارشناس را انتخاب کنید.')
    old_owner = responsibility.assigned_to_id if responsibility else route.assigned_to_id
    owner = assigned_to_id if assigned_to_id is not None else old_owner if target == route.sales_range_id else None
    destination = InquiryResponsibility.objects.filter(preference_id=route.preference_id, sales_range_id=target).first()
    if destination and responsibility and destination.pk != responsibility.pk and destination.active:
        if owner is not None and destination.assigned_to_id != owner:
            raise ValidationError({'assigned_to': 'بخش مقصد مسئول دیگری دارد؛ مسئولیت مقصد را ابتدا بازبینی کنید.'})
        owner = destination.assigned_to_id
    if owner is not None and not inquiry_referral_candidates(target).filter(pk=owner).exists():
        raise ValidationError({'assigned_to': 'کارشناس باید عضو فعال و دارای مجوز رنج منتخب باشد.'})
    pending = inquiry.lead_status != 'ACCEPTED'
    if owner is not None and pending:
        inquiry.lead_status = 'ACCEPTED'
        inquiry.acceptance_status = 'ACCEPTED'
        inquiry.lead_accepted_by = actor
        inquiry.lead_accepted_at = inquiry.lead_accepted_at or timezone.now()
        inquiry.version += 1
        inquiry.save(update_fields=['lead_status', 'acceptance_status', 'lead_accepted_by', 'lead_accepted_at', 'version', 'updated_at'])
    for member in covered:
        before = _snapshot(member)
        member.sales_range_id = target
        member.assigned_to_id = owner
        member.state = 'ASSIGNED' if owner else 'AWAITING_AGENT'
        _record(member, before, actor, 'انتخاب رنج' if sales_range_id is not None else 'انتخاب کارشناس', defer_work=True)
    reconcile_responsibilities(inquiry, actor, explicit={(route.preference_id, target): owner})
    if not pending or owner is None:
        inquiry.version += 1
        inquiry.save(update_fields=['version', 'updated_at'])
    route.refresh_from_db()
    return route


@transaction.atomic
def complete_single_district_search(introduction, actor):
    """An introduction completes search for its exact need/range, across districts."""
    from ..models import Inquiry, Introduction
    from .range_work import settle_work_pair
    Inquiry.objects.select_for_update().get(pk=introduction.inquiry_id)
    listing = introduction.property_file
    candidates = InquiryResponsibility.objects.select_for_update().filter(inquiry_id=introduction.inquiry_id,
        active=True, state='ASSIGNED', assigned_to_id=introduction.buyer_consultant_id,
        preference_id=introduction.preference_id_snapshot, preference__deal_type_id=listing.deal_type_id)
    for responsibility in candidates:
        coverage = list(responsibility.routes.filter(criteria_active=True))
        if not any(route.district_id == listing.property.district_id for route in coverage):
            continue
        sync_responsibility_work(responsibility, actor)
        responsibility.refresh_from_db()
        task = Task.objects.select_for_update().filter(pk=responsibility.task_id,
            source=Task.Source.WORKFLOW, workflow_purpose=Task.WorkflowPurpose.INQUIRY_ROUTE,
            assigned_to_id=responsibility.assigned_to_id).first()
        followup = responsibility.followups.select_for_update().filter(origin=FollowUp.Origin.AUTOMATIC,
            purpose=FollowUp.Purpose.RANGE_ROUTE, linked_task_id=responsibility.task_id,
            status__in=[FollowUpStatus.SCHEDULED, FollowUpStatus.COMPLETED]).order_by('-pk').first()
        count = Introduction.objects.filter(inquiry_id=introduction.inquiry_id,
            preference_id_snapshot=introduction.preference_id_snapshot,
            property_file__deal_type_id=listing.deal_type_id,
            property_file__property__district_id=listing.property.district_id,
            buyer_consultant_id=responsibility.assigned_to_id).values('property_file_id').distinct().count()
        # A failed negotiation may have started a separately linked search.
        # Finish only work for this same need, owner and range coverage.
        continuation_tasks = list(Task.objects.select_for_update(of=('self',)).filter(
            inquiry_id=introduction.inquiry_id, source=Task.Source.WORKFLOW,
            workflow_purpose=Task.WorkflowPurpose.CONTINUE_SEARCH,
            status__in=[Task.Status.PENDING, Task.Status.IN_PROGRESS],
            assigned_to_id=responsibility.assigned_to_id,
            workflow_deal__introduction__preference_id_snapshot=introduction.preference_id_snapshot,
            workflow_deal__property_file__property__district_id__in=[route.district_id for route in coverage]))
        tasks_by_id = {task.pk: task for task in continuation_tasks}
        paired = set()
        for follow in FollowUp.objects.select_for_update().filter(
                inquiry_id=introduction.inquiry_id, origin=FollowUp.Origin.AUTOMATIC,
                purpose=FollowUp.Purpose.CONTINUE_SEARCH, status=FollowUpStatus.SCHEDULED,
                range_route__responsibility=responsibility,
                consultant_id=responsibility.assigned_to_id):
            linked = tasks_by_id.get(follow.linked_task_id)
            settle_work_pair(follow, linked, actor, success=True, reason='ملک دیگری معرفی شد؛ مرحله جست‌وجو انجام شد.')
            if linked:
                paired.add(linked.pk)
        for continuation in continuation_tasks:
            if continuation.pk not in paired:
                settle_work_pair(None, continuation, actor, success=True, reason='ملک دیگری معرفی شد؛ مرحله جست‌وجو انجام شد.')
        outcome = f'{count} ملک معرفی شد؛ پیگیری نظر متقاضی جداگانه ادامه دارد.'
        settle_work_pair(followup, task, actor, success=True, reason=outcome)
        if task:
            task.workflow_introduction = introduction
            task.save(update_fields=['workflow_introduction', 'updated_at'])
        if followup:
            followup.outcome, followup.result_source = outcome, 'introduction'
            followup.save(update_fields=['outcome', 'result_source', 'updated_at'])
