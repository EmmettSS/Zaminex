"""Keep capability URLs out of Django access/error log messages."""
import copy
import logging
import re

_entry_path = None
_OFFERS = re.compile(r'/offers/[^\s/?\"\'<>]+')


def register_entry_path(path):
    global _entry_path
    _entry_path = '/' + path


def redact_url(value):
    value = _OFFERS.sub('/offers/[redacted]', str(value))
    if _entry_path:
        value = re.sub(re.escape(_entry_path) + r'(?=[/\s?\"\'<>]|$)', '/[private-entry]', value)
    return value


class PrivateURLFilter(logging.Filter):
    def filter(self, record):
        record.msg = redact_url(record.getMessage())
        record.args = ()
        request = getattr(record, 'request', None)
        if request is not None and hasattr(request, 'path'):
            safe = copy.copy(request)
            safe.path = redact_url(request.path)
            safe.path_info = redact_url(request.path_info)
            safe.META = request.META.copy()
            for key in ('PATH_INFO', 'RAW_URI', 'REQUEST_URI', 'HTTP_REFERER'):
                if key in safe.META:
                    safe.META[key] = redact_url(safe.META[key])
            record.request = safe
        return True
