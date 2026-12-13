"""Subject-specific inbox copy, without changing stored history or event keys."""

ROUTE_TITLES = {
    'PROPERTY_FILE': {
        'no_match': 'رنج مناسب عرضه پیدا نشد',
        'choose_range': 'رنج مسئول عرضه را انتخاب کنید',
        'range_selected': 'مسئول عرضه را تعیین کنید',
        'assigned': 'مسئول عرضه تعیین شد',
        'reassigned': 'مسئول عرضه تغییر کرد',
        'review': 'ارجاع عرضه نیاز به بررسی دارد',
    },
    'INQUIRY': {
        'no_match': 'رنج مناسب نیاز متقاضی پیدا نشد',
        'choose_range': 'رنج مسئول نیاز متقاضی را انتخاب کنید',
        'range_selected': 'مسئول درخواست متقاضی را تعیین کنید',
        'assigned': 'مسئول درخواست متقاضی تعیین شد',
        'reassigned': 'مسئول درخواست متقاضی تغییر کرد',
        'review': 'ارجاع درخواست متقاضی نیاز به بررسی دارد',
    },
}

LEGACY_ROUTE_TITLES = {
    'no_match': {'ارجاع بدون رنج منطبق', 'نیاز بدون رنج منطبق'},
    'choose_range': {'انتخاب رنج در هم‌پوشانی', 'انتخاب رنج نیاز'},
    'range_selected': {'ارجاع به مدیر رنج', 'ارجاع نیاز به مدیر رنج'},
    'assigned': {'تعیین کارشناس ارجاع', 'تعیین کارشناس نیاز'},
    'reassigned': {'تغییر کارشناس ارجاع', 'تغییر کارشناس نیاز'},
    'review': {'بازبینی ارجاع', 'بازبینی مسئولیت نیاز'},
}


def route_notification_title(kind, subject_type):
    return ROUTE_TITLES[subject_type][kind]


def notification_title(notification):
    metadata = notification.metadata
    if not isinstance(metadata, dict):
        return notification.title
    subject = metadata.get('subject_type')
    event = metadata.get('event_kind')
    if not isinstance(subject, str) or not isinstance(event, str):
        return notification.title
    kind = event.removeprefix('range_route_') if event.startswith('range_route_') else ''
    if subject in ROUTE_TITLES and notification.title in LEGACY_ROUTE_TITLES.get(kind, set()):
        return route_notification_title(kind, subject)
    return notification.title
