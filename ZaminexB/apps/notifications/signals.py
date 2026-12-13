from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from .models import Notification
from .realtime import inbox_changed
from .services import invalidate_notification_cache


@receiver(post_save, sender=Notification, dispatch_uid='inbox_notification_save')
@receiver(post_delete, sender=Notification, dispatch_uid='inbox_notification_delete')
def notification_changed(sender, instance, **kwargs):
    invalidate_notification_cache([instance.user_id])


@receiver(post_save, sender='tickets.TicketParticipant', dispatch_uid='inbox_ticket_save')
@receiver(post_delete, sender='tickets.TicketParticipant', dispatch_uid='inbox_ticket_delete')
def ticket_changed(sender, instance, using, **kwargs):
    from apps.common import cache_utils
    cache_utils.cache_delete(cache_utils.make_key('poll', 'ticket-unread', instance.user_id))
    inbox_changed([instance.user_id], using=using)
