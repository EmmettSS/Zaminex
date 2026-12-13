"""Actionable CRM stages that need no standalone Task to be visible.

Every source starts with the owning view's scoped queryset. Command permissions
and responsibility narrow that scope further; visibility alone is not a command.
"""
from django.db.models import Exists, OuterRef, Q
from apps.accounts.permissions import has_permission, user_is_general_manager
from .. import models
from . import managed_sales_range_ids


def _responsible(user):
    if user_is_general_manager(user):
        return Q()
    return Q(assigned_to=user) | Q(sales_range_id__in=managed_sales_range_ids(user))


def inquiry_responsibility(user, *, mine_only=False):
    from .range_routing import eligible_assigned_routes
    from apps.accounts.scope_memberships import active_memberships
    routes = eligible_assigned_routes(models.RangeRoute.objects.filter(inquiry__isnull=False))
    route_scope = Q(assigned_to=user)
    if not mine_only:
        managed = active_memberships().filter(user=user, membership_role='MANAGER').values('sales_range_id')
        route_scope |= Q(sales_range_id__in=managed)
    routed = Q(pk__in=routes.filter(route_scope).values('inquiry_id'))
    if not mine_only and user_is_general_manager(user):
        routed = Q(pk__in=routes.values('inquiry_id'))
    return routed


def inquiry_is_mine(inquiry, user):
    from .range_routing import assigned_inquiry_routes
    return assigned_inquiry_routes(inquiry).filter(assigned_to=user).exists()


def actionable_inquiries(qs, user):
    return qs.filter(inquiry_responsibility(user)).distinct() if has_permission(user, 'introduction.manage') else qs.none()



def actionable_appraisals(cases, user):
    """Use the identical predicate for a replacement row and its task exclusion."""
    if not has_permission(user, 'case.appraise'):
        return cases.none()
    scope = Q(assigned_to=user)
    if has_permission(user, 'case.assign'):
        # An empty Q is neutral when OR-ed, not SQL TRUE: choose company
        # scope explicitly, otherwise managers remain filtered to themselves.
        if user_is_general_manager(user):
            scope = Q()
        else:
            scope |= Q(sales_range_id__in=managed_sales_range_ids(user))
    return cases.filter(status='ACTIVE', lead_status='ACCEPTED',
        acceptance_status__in=['ACCEPTED', 'PENDING'], assigned_to__isnull=False).filter(scope).filter(
        Q(resulting_property__isnull=True) | ~Q(resulting_property__review_status__in=['APPROVED', 'PENDING']))


def stage_task_exclusions(qs, user, scoped):
    from ..views import InquiryViewSet, DealViewSet, PropertyCaseViewSet
    visible = scoped(InquiryViewSet, user).filter(status='ACTIVE').filter(inquiry_responsibility(user))
    if has_permission(user, 'inquiry.manage'):
        qs = qs.exclude(source='workflow', workflow_purpose='MAIN_INQUIRY', inquiry_id__in=visible.values('pk'))
    if has_permission(user, 'case.appraise'):
        cases = actionable_appraisals(scoped(PropertyCaseViewSet, user), user)
        qs = qs.exclude(source='workflow', task_type='SITE_VISIT', property_case_id__in=cases.values('pk'))
    if has_permission(user, 'deal.manage'):
        deals = scoped(DealViewSet, user).filter(stage__in=['NEGOTIATION', 'AGREED', 'CONTRACT'], closed_at__isnull=True,
                                               inquiry__status='ACTIVE')
        qs = qs.exclude(source='workflow', workflow_purpose__in=['NEGOTIATION', 'CONTRACT_PREP'], workflow_deal_id__in=deals.values('pk'))
    return qs


def append_stage_actions(user, append, scoped, *, mine_only=False):
    from ..views import (InquiryViewSet, PropertyCaseViewSet, DealViewSet, ContractViewSet,
                        IntroductionViewSet, WithdrawalViewSet, RescheduleViewSet, CommissionViewSet)
    from apps.followups.views import FollowUpViewSet
    gm = user_is_general_manager(user)
    ranges = managed_sales_range_ids(user)
    own = lambda obj: obj.assigned_to_id == user.pk
    def add(qs, kind, due, title, reason, label, mine=own, action_key=None, personal=None):
        append(qs, 'today', kind, due, reason, title, mine, action_label=label, action_key=action_key, personal=personal)

    inquiries = scoped(InquiryViewSet, user).filter(status='ACTIVE')
    cases = scoped(PropertyCaseViewSet, user).filter(status='ACTIVE')
    manager = Q() if gm else Q(sales_range_id__in=ranges)
    if mine_only:
        inquiries = inquiries.filter(inquiry_responsibility(user, mine_only=True)).distinct()
        cases = cases.filter(assigned_to=user)
    # Stage predicates are disjoint: reception -> assignment -> needs/appraisal.
    for source, kind in ((cases, 'PROPERTY_CASE'),):
        if has_permission(user, 'case.accept_lead'):
            add(source.filter(manager, lead_status='PENDING'), kind, None,
                lambda o: f'بررسی سرنخ {o.code}', 'سرنخ منتظر پذیرش اولیه است', 'بررسی سرنخ', personal=Q())
        unassigned = Q(assigned_to__isnull=True) | Q(acceptance_status__in=['UNASSIGNED', 'REJECTED'])
        if has_permission(user, 'case.assign'):
            add(source.filter(manager, unassigned, lead_status='ACCEPTED'), kind, None,
                lambda o: f'تعیین مسئول {o.code}', 'پرونده منتظر تعیین مسئول است', 'تعیین مسئول', personal=Q())
    if has_permission(user, 'inquiry.manage'):
        add(inquiries.filter(inquiry_responsibility(user), lead_status='ACCEPTED', needs_confirmed_at__isnull=True).distinct(),
            'INQUIRY', 'due_at', lambda o: f'تکمیل نیاز متقاضی {o.code}',
            'نیاز و بودجه متقاضی هنوز کامل نشده است', 'تکمیل نیاز', lambda o: inquiry_is_mine(o, user))

    assigned = cases.filter(lead_status='ACCEPTED', assigned_to__isnull=False,
                            acceptance_status__in=['PENDING', 'ACCEPTED'])
    if has_permission(user, 'case.appraise'):
        appraisal = actionable_appraisals(cases, user)
        add(appraisal, 'PROPERTY_CASE', 'due_at',
            lambda o: f'{"تکمیل" if o.assigned_to_id == user.pk else "تعیین تکلیف"} کارشناسی {o.code}',
            'کارشناسی پرونده باز است؛ در صورت پایان مهلت، تمدید یا تعیین تکلیف لازم است',
            lambda o: 'تکمیل کارشناسی' if o.assigned_to_id == user.pk else 'بررسی مسئول و مهلت')
    if (gm or ranges) and has_permission(user, 'property.review_decide'):
        add(assigned.filter(manager, resulting_property__review_status='PENDING'), 'PROPERTY_CASE', None,
            lambda o: f'بررسی کارشناسی {o.code}', 'کارشناسی ارسال شده و منتظر بررسی است', 'بررسی کارشناسی', personal=Q())
    if has_permission(user, 'listing.create'):
        # Approved property with no live offer is actionable; an active offer is not.
        from apps.listings.models import PropertyFile
        live_offer = PropertyFile.objects.filter(property_id=OuterRef('resulting_property_id'), status='ACTIVE')
        add(assigned.filter((_responsible(user) | Q(case_owner=user)) if not gm else Q(), resulting_property__review_status='APPROVED')
            .annotate(_live_offer=Exists(live_offer)).filter(_live_offer=False), 'PROPERTY_CASE', None,
            lambda o: f'آماده‌سازی عرضه {o.code}', 'کارشناسی تأیید شده ولی فایل عرضه فعال ندارد', 'آماده‌سازی عرضه')

    # A pending feedback with a scheduled FollowUp is already represented by that
    # exact row. No title/notes matching is used for the new timeline.
    if has_permission(user, 'introduction.manage'):
        feedback = scoped(IntroductionViewSet, user).filter(status='OPEN', customer_interest='UNKNOWN',
            inquiry__status='ACTIVE', _superseded=False, _own_contract=False, _own_negotiation=False)
        visible_followups = scoped(FollowUpViewSet, user).filter(status='scheduled', is_archived=False,
            completed_at__isnull=True, introduction_id=OuterRef('pk'))
        if has_permission(user, 'followup.manage'):
            feedback = feedback.annotate(_has_followup=Exists(visible_followups)).filter(_has_followup=False)
        if mine_only:
            feedback = feedback.filter(Q(introduced_by=user) | Q(buyer_consultant=user) | Q(seller_consultant=user))
        add(feedback, 'INTRODUCTION', None, lambda o: f'دریافت نظر معرفی {o.inquiry.code}',
            'معرفی منتظر پاسخ مشتری است و پیگیری زمان‌بندی‌شده ندارد', 'ثبت نظر مشتری',
            lambda o: user.pk in (o.introduced_by_id, o.buyer_consultant_id, o.seller_consultant_id))

    if has_permission(user, 'deal.manage'):
        deals = scoped(DealViewSet, user).filter(stage__in=['NEGOTIATION', 'AGREED'], closed_at__isnull=True,
                                               inquiry__status='ACTIVE')
        if mine_only:
            deals = deals.filter(Q(assigned_to=user) | Q(introduction__buyer_consultant=user) | Q(introduction__seller_consultant=user))
        active_contract = models.Contract.objects.filter(deal_id=OuterRef('pk')).exclude(status='CANCELLED')
        deals = deals.annotate(_has_contract=Exists(active_contract)).filter(_has_contract=False)
        add(deals.filter(stage='NEGOTIATION', meeting_at__isnull=True), 'DEAL', None,
            lambda o: f'ادامه مذاکره {o.inquiry.code}', 'مذاکره باز است؛ جلسه بعدی را برنامه‌ریزی کنید', 'تنظیم جلسه')
        owner_scope = Q(inquiry_id__in=models.Inquiry.objects.filter(inquiry_responsibility(user)).values('pk'))
        add(deals.filter(owner_scope, stage='AGREED', meeting_at__isnull=True), 'DEAL', None,
            lambda o: f'ثبت نتیجه توافق {o.inquiry.code}', 'توافق ثبت شده است؛ قرارداد یا نتیجه نهایی را ثبت کنید', 'ثبت قرارداد یا نتیجه')
        # Past AGREED meetings are not included in the legacy overdue source.
        from django.utils import timezone
        add(deals.filter(owner_scope, stage='AGREED', meeting_at__lt=timezone.now()), 'DEAL', 'meeting_at',
            lambda o: f'ثبت نتیجه توافق {o.inquiry.code}', 'توافق منتظر ثبت قرارداد یا نتیجه نهایی است', 'ثبت قرارداد یا نتیجه')
        if not gm:
            add(deals.exclude(owner_scope).filter(stage='AGREED').filter(
                Q(meeting_at__isnull=True) | Q(meeting_at__lt=timezone.now())), 'DEAL', 'meeting_at',
                lambda o: f'پیگیری جلسه توافق {o.inquiry.code}', 'زمان‌بندی جلسه توافق را بررسی کنید', 'تنظیم جلسه')
    # Contract commands follow delegated permission and the owning scoped view.
    if has_permission(user, 'contract.manage') and has_permission(user, 'contract.view'):
        contracts = scoped(ContractViewSet, user).filter(status__in=['DRAFT', 'SIGNING'], deal__inquiry__status='ACTIVE')
        if mine_only:
            contracts = contracts.filter(created_by=user)
        for status, title, reason, label in (
            ('DRAFT', 'تکمیل پیش‌نویس قرارداد', 'پیش‌نویس هنوز قطعی نشده است', 'تکمیل قرارداد'),
            ('SIGNING', 'پیگیری امضای قرارداد', 'امضاها و شرایط قطعی‌سازی را بررسی کنید', 'بررسی امضا و قطعی‌سازی'),
        ):
            add(contracts.filter(status=status), 'CONTRACT', None,
                lambda o, title=title: f'{title} {o.contract_number}', reason, label, lambda o: o.created_by_id == user.pk)

    if gm or ranges:
        for view, label in ((WithdrawalViewSet, 'درخواست انصراف'), (RescheduleViewSet, 'درخواست تمدید')):
            requests = scoped(view, user).filter(status='PENDING').filter(
                Q(property_case__status='ACTIVE') | Q(inquiry__status='ACTIVE'))
            if not gm:
                requests = requests.filter(Q(property_case__sales_range_id__in=ranges) | Q(inquiry__sales_range_id__in=ranges))
            # Link to the existing decision controls on its subject page.
            for kind, field, base in (('PROPERTY_CASE', 'property_case', cases), ('INQUIRY', 'inquiry', inquiries)):
                subjects = base.filter(pk__in=requests.values(f'{field}_id'))
                # Requests of different types are distinct decisions on one case.
                add(subjects, kind, None, lambda o, label=label: f'بررسی {label} {o.code}',
                    f'{label} منتظر تصمیم مدیر است', f'بررسی {label}', action_key=view.__name__.lower(), personal=Q())

    if has_permission(user, 'finance.view') and has_permission(user, 'finance.manage'):
        commissions = scoped(CommissionViewSet, user).filter(status__in=['PENDING', 'APPROVED', 'PARTIALLY_PAID'])
        add(commissions.filter(status='PENDING'), 'COMMISSION', None,
            lambda o: f'تعیین تکلیف کمیسیون {o.pk}', 'کمیسیون منتظر تکمیل محاسبه یا تأیید است', 'بررسی کمیسیون', lambda o: gm)
        add(commissions.filter(status__in=['APPROVED', 'PARTIALLY_PAID']), 'COMMISSION', 'due_at',
            lambda o: f'پیگیری وصول کمیسیون {o.pk}', 'مطالبه هنوز تسویه نشده است', 'ثبت وصول', lambda o: gm)
