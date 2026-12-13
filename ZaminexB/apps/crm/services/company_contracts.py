"""Optional reference document presets; template choice never controls deal behavior."""
from django.core.exceptions import ValidationError

SUPPORTED_TEMPLATE_KEYS = ('SALE', 'RENT', 'PRE_SALE', 'PARTNERSHIP')
SOURCE_NAMES = {'SALE': 'مبایعه نامه.docx', 'RENT': 'اجاره نامه.docx', 'PRE_SALE': 'پیش نویس پیش فروش - اصلی.docx', 'PARTNERSHIP': 'مشارکت در ساخت.docx'}


def company_contract_layout(template_key):
    if template_key not in SUPPORTED_TEMPLATE_KEYS:
        raise ValidationError({'template': 'قالب مرجع انتخاب‌شده وجود ندارد.'})
    if template_key == 'SALE':
        from .sale_source_contract import sale_source_layout
        return sale_source_layout()
    from .other_source_contracts import source_layout
    return source_layout(template_key)
