"""Shared, transactional public numbering. Internal primary keys never change."""
import re

from django.apps import apps
from django.db import router, transaction
from django.db.models import DecimalField, Max
from django.db.models.functions import Cast, Substr


NUMBERED_MODELS = (
    ("properties.Property", "internal_code"),
    ("crm.PropertyRegistrationRequest", "code"),
    ("crm.Inquiry", "code"),
    ("crm.Contract", "contract_number"),
    ("tickets.Ticket", "ticket_number"),
)


def initial_high_water(using):
    """Restored ZF numbers must not collide with the first issued number."""
    highest = 1110
    for label, field in NUMBERED_MODELS:
        model = apps.get_model(label)
        value = (model._base_manager.using(using)
                 .filter(**{f"{field}__regex": r"^ZF-[0-9]{1,19}$"})
                 .annotate(number_value=Cast(Substr(field, 4), DecimalField(max_digits=30, decimal_places=0)))
                 .aggregate(value=Max("number_value"))["value"])
        highest = max(highest, int(value or 0))
    return highest


def locked_rule(using="default"):
    from .models import NumberingRule
    rule, _ = NumberingRule.objects.using(using).select_for_update().get_or_create(
        pk=1, defaults={"last_value": lambda: initial_high_water(using)},
    )
    return rule


def next_number(rule, using="default"):
    if rule.last_value >= 9223372036854775807:
        raise ValueError("ظرفیت شماره‌گذاری به پایان رسیده است.")
    rule.last_value += 1
    rule.save(using=using, update_fields=["last_value"])
    return rule.format_number(rule.last_value)


class NumberedModelMixin:
    business_number_field = "code"

    def save(self, *args, **kwargs):
        field = self.business_number_field
        if not self._state.adding or (kwargs.get("update_fields") is not None and not kwargs["update_fields"]):
            return super().save(*args, **kwargs)
        previous = getattr(self, field)
        # Explicit historical numbers remain available to controlled imports/fixtures.
        if previous and not re.fullmatch(r"[A-Z][A-Z0-9]{0,11}-[0-9]+", previous):
            return super().save(*args, **kwargs)
        from .models import BusinessNumber
        using = kwargs.get("using") or router.db_for_write(type(self), instance=self)
        try:
            with transaction.atomic(using=using):
                rule = locked_rule(using)
                if previous:
                    prefix, digits = previous.rsplit("-", 1)
                    if prefix != rule.prefix:
                        return super().save(*args, **kwargs)
                    value = int(digits)
                    rule.last_value = max(rule.last_value, value)
                    rule.save(using=using, update_fields=["last_value"])
                else:
                    setattr(self, field, next_number(rule, using))
                    value = rule.last_value
                result = super().save(*args, **kwargs)
                BusinessNumber.objects.using(using).create(
                    number=getattr(self, field), sequence_value=value,
                    target_model=self._meta.label_lower, target_id=self.pk,
                )
                return result
        except Exception:
            setattr(self, field, previous)
            raise


def preview_next_number(using="default"):
    """A preview is informational; only saving a record reserves its number."""
    from .models import NumberingRule
    rule = NumberingRule.objects.using(using).filter(pk=1).first()
    if rule is None:
        rule = NumberingRule(last_value=initial_high_water(using))
    return rule.format_number(rule.last_value + 1)
