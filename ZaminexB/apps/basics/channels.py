from rest_framework import serializers
from .models import MarketingChannel


def channel_label(kind, code):
    # Deleted choices remain readable in historical records.
    return MarketingChannel.all_objects.filter(kind=kind, code=code).values_list("label", flat=True).first() or code


def validate_channel(kind, code, existing=None):
    code = str(code or "").strip().upper()
    if existing and code == existing:
        return code
    if not MarketingChannel.objects.filter(kind=kind, code=code, is_active=True).exists():
        raise serializers.ValidationError("این کانال فعال نیست؛ یک گزینه از فهرست انتخاب کنید.")
    return code


def default_channel(kind, preferred="WEBSITE"):
    choices = MarketingChannel.objects.filter(kind=kind, is_active=True)
    code = choices.filter(code=preferred).values_list("code", flat=True).first()
    code = code or choices.values_list("code", flat=True).first()
    if not code:
        raise serializers.ValidationError("ابتدا یک کانال فعال در اطلاعات پایه تعریف کنید.")
    return code
