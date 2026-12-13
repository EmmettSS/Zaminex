"""Small, literal-only template for the owner's listing SMS TITLE parameter."""
import re

from django.core.exceptions import ValidationError

DEFAULT_TEMPLATE = '#deal_type#'


def validate_listing_sms_template(value):
    if not isinstance(value, str) or not value.strip() or len(value) > 500:
        raise ValidationError('قالب پیامک باید بین ۱ تا ۵۰۰ نویسه باشد.')
    remainder = re.sub(r'#(deal_type|property_type|area|region)#', '', value)
    if '#' in remainder:
        raise ValidationError('فقط تگ‌های نوع معامله، نوع ملک، متراژ و محله مجاز هستند.')


def render_listing_sms_title(listing, template):
    validate_listing_sms_template(template)
    prop = listing.property
    values = {
        'deal_type': listing.deal_type.display_name if listing.deal_type else '',
        'property_type': prop.property_type_ref.display_name if prop.property_type_ref else prop.get_property_type_display(),
        'area': str(prop.area).translate(str.maketrans('0123456789', '۰۱۲۳۴۵۶۷۸۹')),
        'region': prop.district.display_name if prop.district else prop.neighborhood,
    }
    return re.sub(r'#(deal_type|property_type|area|region)#', lambda match: values[match[1]] or '', template).strip()
