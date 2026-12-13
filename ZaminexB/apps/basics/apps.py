from django.apps import AppConfig


class BasicsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.basics"
    verbose_name = "اطلاعات پایه"

    def ready(self):
        from django.db.models.signals import post_delete, post_save

        from .definition_cache import definition_changed
        from .models import (
            Attribute,
            AttributeCategory,
            AttributeOption,
            City,
            DealType,
            DealTypeAttribute,
            DealTypeSearchAttribute,
            District,
            Province,
            PropertyType,
            PropertyTypeAttribute,
            PropertyTypeSearchAttribute,
            PropertyUsage,
        )

        for model in (
            PropertyUsage,
            PropertyType,
            PropertyTypeAttribute,
            PropertyTypeSearchAttribute,
            DealType,
            DealTypeAttribute,
            DealTypeSearchAttribute,
            Attribute,
            AttributeCategory,
            AttributeOption,
            Province,
            City,
            District,
        ):
            post_save.connect(
                definition_changed,
                sender=model,
                dispatch_uid=f"phase5_{model.__name__}_save",
            )
            post_delete.connect(
                definition_changed,
                sender=model,
                dispatch_uid=f"phase5_{model.__name__}_delete",
            )

        from .models import DealTypeVersion, DealBehavior, DealBehaviorRevision, DealPartyRole
        for model in (DealTypeVersion, DealBehavior, DealBehaviorRevision, DealPartyRole):
            post_save.connect(definition_changed, sender=model, dispatch_uid=f"commercial_{model.__name__}_save")
            post_delete.connect(definition_changed, sender=model, dispatch_uid=f"commercial_{model.__name__}_delete")
