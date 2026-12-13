"""Invalidate routing after definition/account changes, after the writer commits."""
from django.contrib.auth.models import Group, Permission
from django.db import connection, transaction
from django.db.models.signals import m2m_changed, post_save, pre_save
from django.dispatch import receiver
from apps.accounts.models import User
from apps.basics.models import City, DealType, District, Province
from apps.properties.models import Property
from apps.listings.models import PropertyFile

WATCHED = {PropertyFile: ('status', 'deal_type_id', 'property_id'), Property: ('district_id', 'status'), User: ('is_active',), Province: ('is_active', 'deleted_at'), City: ('is_active', 'deleted_at', 'province_id'), District: ('is_active', 'deleted_at', 'city_id'), DealType: ('is_active', 'deleted_at')}


@receiver(pre_save, sender=PropertyFile)
@receiver(pre_save, sender=Property)
@receiver(pre_save, sender=User)
@receiver(pre_save, sender=Province)
@receiver(pre_save, sender=City)
@receiver(pre_save, sender=District)
@receiver(pre_save, sender=DealType)
def remember_routing_change(sender, instance, raw=False, **kwargs):
    if raw or not instance.pk:
        instance._routing_changed = False
        return
    fields = WATCHED[sender]
    old = sender._base_manager.filter(pk=instance.pk).values(*fields).first()
    instance._routing_changed = old is not None and any(old[field] != getattr(instance, field) for field in fields)


@receiver(post_save, sender=PropertyFile)
@receiver(post_save, sender=Property)
@receiver(post_save, sender=User)
@receiver(post_save, sender=Province)
@receiver(post_save, sender=City)
@receiver(post_save, sender=District)
@receiver(post_save, sender=DealType)
def refresh_routing(sender, instance, raw=False, **kwargs):
    if raw or not getattr(instance, '_routing_changed', False):
        return
    def refresh():
        from .models import RangeRoute
        # Data migrations may update reference rows before this feature's table exists.
        if RangeRoute._meta.db_table not in connection.introspection.table_names():
            return
        from .services.range_routing import revalidate_existing_routes, sync_listing_routes
        if sender is PropertyFile:
            sync_listing_routes(instance.pk)
        elif sender is Property:
            listing_ids = RangeRoute.objects.filter(listing__property_id=instance.pk).values_list('listing_id', flat=True).distinct()
            for listing_id in list(listing_ids):
                sync_listing_routes(listing_id)
        else:
            revalidate_existing_routes()
    transaction.on_commit(refresh)


@receiver(m2m_changed, sender=Group.permissions.through)
@receiver(m2m_changed, sender=User.groups.through)
def refresh_private_supply_after_grant_loss(sender, instance, action, reverse, pk_set, **kwargs):
    if action not in {'post_remove', 'post_clear'}:
        return
    if sender is Group.permissions.through:
        relevant = Permission.objects.filter(codename__in=('listing.create', 'property_file.assign'))
        if reverse:
            if not relevant.filter(pk=instance.pk).exists():
                return
            users = User.objects.filter(groups__pk__in=pk_set) if pk_set is not None else User.objects.all()
        else:
            if pk_set is not None and not relevant.filter(pk__in=pk_set).exists():
                return
            users = User.objects.filter(groups=instance)
    elif reverse:
        users = User.objects.filter(pk__in=pk_set) if pk_set is not None else User.objects.all()
    else:
        users = User.objects.filter(pk=instance.pk)
    owner_ids = list(users.values_list('pk', flat=True))

    def refresh():
        from .models import RangeRoute
        from .services.range_routing import _reconcile
        if RangeRoute._meta.db_table not in connection.introspection.table_names():
            return
        with transaction.atomic():
            from apps.basics.identifiers import lock_identifier_graph
            lock_identifier_graph()
            routes = RangeRoute.objects.select_for_update().filter(
                listing__property__registration_case__unranged_instruction__owner_id__in=owner_ids)
            for route in routes.order_by('pk'):
                _reconcile(route, active=route.criteria_active)

    transaction.on_commit(refresh)


@receiver(m2m_changed, sender=Group.permissions.through)
@receiver(m2m_changed, sender=User.groups.through)
def refresh_inquiry_routes_after_permission_loss(sender, instance, action, reverse, pk_set, **kwargs):
    if action not in {"post_remove", "post_clear"}:
        return
    if sender is Group.permissions.through:
        relevant = Permission.objects.filter(codename__in=("inquiry.view", "inquiry.manage"))
        if reverse:
            if not relevant.filter(pk=instance.pk).exists():
                return
            assignees = User.objects.filter(groups__pk__in=pk_set) if pk_set is not None else User.objects.all()
        else:
            if pk_set is not None and not relevant.filter(pk__in=pk_set).exists():
                return
            assignees = User.objects.filter(groups=instance)
    elif reverse:
        assignees = User.objects.filter(pk__in=pk_set) if pk_set is not None else User.objects.all()
    else:
        assignees = User.objects.filter(pk=instance.pk)

    def refresh():
        from .models import RangeRoute
        from .services.range_routing import revalidate_existing_routes
        if RangeRoute._meta.db_table in connection.introspection.table_names():
            revalidate_existing_routes(inquiry_assignees=assignees.values("pk"))

    transaction.on_commit(refresh)
