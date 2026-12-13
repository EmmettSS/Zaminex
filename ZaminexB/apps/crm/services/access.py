from django.db.models import Q

from apps.accounts.models import UserRole
from apps.accounts.permissions import has_permission, user_is_general_manager, user_is_internal_manager
from apps.listings.models import PropertyFile
from apps.properties.models import Property
from apps.tasks.models import Task

from .. import models
from . import managed_sales_range_ids, scope_team_ids, user_sales_range_ids


def scoped_deal_queryset(user):
    qs = models.Deal.objects.all()
    if user_is_general_manager(user):
        return qs
    ids = scope_team_ids(user)
    if ids is None:
        return qs
    return qs.filter(
        Q(assigned_to_id__in=ids)
        | Q(introduction__buyer_consultant_id__in=ids)
        | Q(introduction__seller_consultant_id__in=ids)
    ).distinct()


def active_scope_listings_queryset(user):
    qs = PropertyFile.objects.filter(
        status=PropertyFile.Status.ACTIVE,
        property__review_status=Property.ReviewStatus.APPROVED,
    )
    if user_is_general_manager(user):
        return qs
    ids = scope_team_ids(user)
    if ids is None:
        return qs
    sales_range_ids = user_sales_range_ids(user) or set()
    scope = Q(assigned_to_id__in=ids) | Q(property__consultant_id__in=ids)
    if sales_range_ids:
        scope |= Q(property__registration_case__sales_range_id__in=sales_range_ids)
    return qs.filter(scope).distinct()


def scoped_property_file_queryset(user):
    from .supply_access import supply_scope_queryset
    return supply_scope_queryset(user)


scoped_listing_queryset = scoped_property_file_queryset


def scoped_property_queryset(user):
    from .supply_access import active_actor, managed_property_scope, supply_scope_queryset, appraiser_supply_properties
    qs = Property.objects.all()
    if not active_actor(user):
        return qs.none()
    if user_is_general_manager(user):
        return qs
    # Physical work is available only while its case is active. Completed
    # appraisal ownership is historical, not an everlasting commercial grant.
    physical = Q(registration_case__status='ACTIVE') & (
        Q(registration_case__assigned_to=user) | Q(registration_case__case_owner=user)
        | Q(registration_case__created_by=user))
    managed_ids = managed_sales_range_ids(user) or set()
    physical |= Q(registration_case__status='ACTIVE', registration_case__sales_range_id__in=managed_ids)
    return qs.filter(physical | Q(pk__in=appraiser_supply_properties(user).values('pk')) | Q(pk__in=managed_property_scope(user).values('pk')) |
        Q(pk__in=supply_scope_queryset(user).values('property_id'))).distinct()


def user_has_company_finance(user):
    return (user_is_general_manager(user) or getattr(user, "role", "") == UserRole.FINANCE) and any(has_permission(user, code) for code in ("finance.view", "finance.manage"))


def scoped_commission_queryset(user):
    qs = models.Commission.objects.all()
    if user_is_internal_manager(user) and not any(has_permission(user, code) for code in ("finance.view", "finance.manage")):
        return qs.none()
    if user_has_company_finance(user):
        return qs
    return qs.filter(Q(contract__deal__in=scoped_deal_queryset(user)) | Q(result_deal__in=scoped_deal_queryset(user))).distinct()


def scoped_payment_queryset(user):
    qs = models.Payment.objects.all()
    if user_is_internal_manager(user) and not any(has_permission(user, code) for code in ("finance.view", "finance.manage")):
        return qs.none()
    if user_has_company_finance(user):
        return qs
    commissions = scoped_commission_queryset(user)
    return qs.filter(
        Q(allocations__commission__in=commissions)
        | Q(allocations__commission_share__commission__in=commissions)
    ).distinct()


def scoped_contract_queryset(user):
    qs = models.Contract.objects.all()
    if not any(has_permission(user, code) for code in ("contract.view", "contract.manage", "finance.view", "finance.manage")):
        return qs.none()
    if user_is_general_manager(user):
        return qs
    managed_ids = managed_sales_range_ids(user) or set()
    scope = Q(deal__in=scoped_deal_queryset(user))
    if managed_ids:
        scope |= Q(deal__inquiry__sales_range_id__in=managed_ids)
    if getattr(user, "role", "") == UserRole.FINANCE:
        # Finance retains company-wide finalized reads. Delegated contract writes
        # additionally operate on deals within the employee's own scope.
        scope |= Q(status=models.Contract.Status.FINALIZED)
    return qs.filter(scope)


def require_contract_management(user, subject):
    deal = getattr(subject, "deal", subject)
    from apps.accounts.permissions import require_permission
    from django.core.exceptions import PermissionDenied
    from . import can_manage_sales_range
    require_permission(user, "contract.manage")
    if not (scoped_deal_queryset(user).filter(pk=deal.pk).exists()
            or can_manage_sales_range(user, deal.inquiry.sales_range_id)):
        raise PermissionDenied("این قرارداد در محدوده دسترسی شما نیست.")


def scoped_case_queryset(user, queryset, permission_code="case.view", *, include_range_operations=True):
    if not has_permission(user, permission_code):
        return queryset.none()
    if user_is_general_manager(user):
        return queryset
    if queryset.model is models.Inquiry:
        from .range_routing import inquiry_route_scope
        return queryset.filter(Q(created_by=user) | inquiry_route_scope(user)).distinct()
    ids = scope_team_ids(user)
    if ids is None:
        return queryset
    scope = Q(created_by=user) | Q(assigned_to=user)
    if queryset.model is models.PropertyRegistrationRequest:
        scope |= Q(case_owner=user)
    if include_range_operations and queryset.model is models.PropertyRegistrationRequest and any(has_permission(user, code) for code in ("case.reopen", "case.assign_owner", "case.assign_appraiser", "case.assign")):
        from apps.accounts.models import SalesRange
        scope |= Q(sales_range_id__in=SalesRange.objects.filter(is_active=True, members=user).values("pk"))
    managed_ids = managed_sales_range_ids(user) or set()
    if managed_ids:
        scope |= Q(sales_range_id__in=managed_ids)
    if ids:
        team = Q(created_by_id__in=ids) | Q(assigned_to_id__in=ids)
        if queryset.model is models.PropertyRegistrationRequest:
            # An unranged commission was never delegated to the appraiser's range.
            team = (team | Q(case_owner_id__in=ids)) & Q(sales_range__isnull=False)
        scope |= team
    return queryset.filter(scope).distinct()


def scoped_task_queryset(user):
    from apps.tasks.access import scoped_task_queryset as authorized_tasks
    return authorized_tasks(user)


def scoped_contact_queryset(user, queryset=None):
    """Shared contact list/selection scope, preserving ContactViewSet policy."""
    qs = models.Contact.objects.all() if queryset is None else queryset
    if user_is_general_manager(user) or has_permission(user, "contact.view"):
        ids = scope_team_ids(user)
        if ids is None:
            return qs
        from .range_routing import inquiry_route_scope
        inquiry_contacts = models.Inquiry.objects.none()
        if has_permission(user, "inquiry.view"):
            inquiry_contacts = models.Inquiry.objects.filter(Q(created_by=user) | inquiry_route_scope(user))
        return qs.filter(
            Q(created_by_id__in=ids)
            | Q(property_cases__assigned_to_id__in=ids)
            | Q(inquiries__in=inquiry_contacts)
            | Q(property_links__property__consultant_id__in=ids)
        ).distinct()
    return qs.none()
