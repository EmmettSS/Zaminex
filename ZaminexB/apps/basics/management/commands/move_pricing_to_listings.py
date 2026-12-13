from decimal import Decimal

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.basics.models import DealTypeVersion
from apps.listings.models import PropertyFile, PropertyFilePriceHistory
from apps.properties.models import Property


class Command(BaseCommand):
    help = "انتقال صریح مبلغ فروش بایگانی‌شده به فایل عرضه بدون انتشار خودکار"

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")
        parser.add_argument("--deal-type-version", type=int, required=True)

    @transaction.atomic
    def handle(self, *args, **options):
        from apps.basics.identifiers import lock_identifier_graph
        lock_identifier_graph()
        from apps.basics.deal_behaviors import policy_for_version
        version = DealTypeVersion.objects.select_related('deal_type').filter(pk=options['deal_type_version'], status='PUBLISHED').first()
        if version is None:
            raise CommandError('نسخه منتشرشده مقصد را صریح انتخاب کنید.')
        key = policy_for_version(version)['financial_mapping'].get('sale_price')
        if not key:
            raise CommandError('نسخه مقصد به مبلغ اصلی وصل نشده است؛ ابتدا نگاشت مالی را در پنل تنظیم کنید.')
        deal_type = version.deal_type
        changed = skipped = 0
        for prop in Property.objects.select_for_update():
            snapshot = prop.legacy_data.get("pricing", {})
            raw = snapshot.get("price")
            if raw is None:
                continue
            if snapshot.get("deal_type") != "SALE":
                skipped += 1
                continue
            amount = Decimal(str(raw))
            supply = PropertyFile.objects.select_for_update().filter(property=prop, deal_type=deal_type).exclude(status="ARCHIVED").first()
            if supply and (supply.deal_type_version_id != version.pk or supply.sale_price is not None or supply.status == "SOLD"):
                skipped += 1
                continue
            if supply is None:
                supply = PropertyFile(property=prop, deal_type=deal_type, deal_type_version=version, title=prop.title, status="DRAFT", publish_channel="WEBSITE", created_by=prop.consultant, assigned_to=prop.consultant)
            if supply.deal_type_version_id:
                from apps.basics.terms import scope_terms_schema
                schema = scope_terms_schema(supply.deal_type_version.terms_schema, "listing")
                if key not in {field["key"] for field in schema["fields"]}:
                    skipped += 1
                    continue
                supply.terms = {**supply.terms, key: str(amount)}
            supply.sale_price = amount
            supply.version += 1 if supply.pk else 0
            supply.save()
            PropertyFilePriceHistory.objects.create(property_file=supply, sale_price=amount, deposit=supply.deposit, monthly_rent=supply.monthly_rent, price_details=supply.price_details)
            prop.legacy_data = {**prop.legacy_data, "pricing_review_required": False}
            prop.save(update_fields=["legacy_data"])
            changed += 1
        if options["dry_run"]:
            transaction.set_rollback(True)
        self.stdout.write(f"مبالغ فروش منتقل‌شده: {changed}؛ بدون تغییر یا نیازمند تعیین تکلیف: {skipped}")
