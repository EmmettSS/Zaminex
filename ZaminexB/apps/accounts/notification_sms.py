"""Bounded notification transport, independent of OTP configuration."""
import errno
import re
import json
import socket
import urllib.error
import urllib.parse
import urllib.request
from .sms import SmsSendError, _request_timeout


class SmsResultUnknown(SmsSendError):
    """The provider may have accepted a request; never send it again automatically."""


class SmsProviderRejected(SmsSendError):
    """Explicit rejection or failure before the connection was established."""


def _error(error_type, code, provider=''):
    error = error_type(code)
    error.provider = provider
    return error


def _http_post(url, body, headers, timeout):
    request = urllib.request.Request(url, data=body, headers=headers, method='POST')
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, response.read(1_000_000).decode('utf-8', errors='replace')
    except urllib.error.HTTPError as exc:
        error_type = SmsResultUnknown if exc.code >= 500 else SmsProviderRejected
        raise error_type('provider_rejected') from None
    except urllib.error.URLError as exc:
        reason = exc.reason
        if isinstance(reason, (socket.gaierror, ConnectionRefusedError)) or getattr(reason, 'errno', None) in {errno.ENETUNREACH, errno.EHOSTUNREACH}:
            raise SmsProviderRejected('provider_unavailable') from None
        raise SmsResultUnknown('provider_result_unknown') from None
    except (TimeoutError, OSError):
        raise SmsResultUnknown('provider_result_unknown') from None


def _post(url, body, headers, provider):
    try:
        status, response = _http_post(url, body, headers, max(1, min(30, _request_timeout())))
        if status >= 500:
            raise SmsResultUnknown('provider_result_unknown')
        if status >= 400:
            raise SmsProviderRejected('provider_rejected')
        try:
            return json.loads(response)
        except (ValueError, TypeError):
            raise SmsResultUnknown('provider_result_unknown') from None
    except SmsSendError as exc:
        # A raw provider error may contain credentials or message text; discard it.
        if isinstance(exc, SmsProviderRejected):
            raise _error(SmsProviderRejected, 'provider_rejected', provider) from None
        raise _error(SmsResultUnknown, 'provider_result_unknown', provider) from None


def send_notification(config, mobile, kind, parameters):
    if kind not in {'assignment', 'expert', 'reception', 'share', 'listing', 'negotiation'}:
        raise SmsSendError('unsupported_template')
    template_id = getattr(config, f'smsir_{kind}_template_id').strip()
    api_key = config.smsir_api_key_plain.strip()
    attempted = ''
    primary_error = None
    if api_key and template_id:
        fields = {
            'assignment': ('CODE', 'EXPERT', 'PHONE'),
            'expert': ('TYPE', 'CODE'),
            'reception': ('TYPE', 'CODE'),
            'share': ('CODE',),
            'listing': (),
            'negotiation': ('CODE', 'DATE', 'TIME'),
        }[kind]
        smsir_values = {key: parameters[key] for key in fields}
        if kind == 'listing':
            title = str(parameters['TITLE'])
            if len(title) > 255:
                raise _error(SmsSendError, 'template_value_too_long', 'smsir')
            smsir_values = {'TITLE': title}
        if kind == 'negotiation' and any(len(str(value)) > 25 for value in smsir_values.values()):
            raise _error(SmsSendError, 'template_value_too_long', 'smsir')
        if kind == 'share':
            value = parameters.get('URL', '')
            # Earlier queue entries may contain a complete link or a relative path.
            match = re.fullmatch(
                r'(?:(?:https?://[^/?#]+)?/offers/)?([A-Za-z0-9_-]{15}|[A-Za-z0-9_-]{11}|[A-Za-z0-9_-]{22})/?',
                value,
            )
            if not match:
                raise _error(SmsSendError, 'invalid_share_url', 'smsir')
            smsir_values['URL'] = match.group(1)
        attempted = 'smsir'
        try:
            request_body = {
                'mobile': mobile, 'templateId': int(template_id),
                'parameters': [{'name': key, 'value': str(value)} for key, value in smsir_values.items()],
            }
            data = _post(
                'https://api.sms.ir/v1/send/verify',
                json.dumps(request_body).encode(),
                {'Content-Type': 'application/json', 'x-api-key': api_key},
                'smsir',
            )
            if not isinstance(data, dict) or 'status' not in data:
                raise _error(SmsResultUnknown, 'provider_result_unknown', 'smsir')
            if data['status'] in (1, '1'):
                return 'smsir'
            raise _error(SmsProviderRejected, 'provider_rejected', 'smsir')
        except SmsResultUnknown:
            raise
        except SmsProviderRejected as exc:
            primary_error = exc
        except ValueError:
            primary_error = _error(SmsSendError, 'templates_or_provider_not_configured', 'smsir')
    template = getattr(config, f'kavenegar_{kind}_template_name').strip()
    api_key = config.kavenegar_api_key_plain.strip()
    if not api_key or not template:
        if primary_error is not None:
            raise primary_error
        raise _error(SmsSendError, 'templates_or_provider_not_configured', attempted)
    params = {'receptor': mobile, 'template': template, 'token': parameters['CODE']}
    if kind == 'assignment':
        params.update(token2=parameters['PHONE'], token20=parameters['EXPERT'])
    elif kind == 'listing':
        params['token20'] = parameters['TITLE']
    elif kind == 'negotiation':
        params.update(token2=parameters['DATE'], token3=parameters['TIME'])
    elif kind in {'expert', 'reception'}:
        params['token20'] = parameters['TYPE']
    if any(len(str(value)) > 100 for key, value in params.items() if key.startswith('token')):
        raise _error(SmsSendError, 'template_value_too_long', 'kavenegar')
    data = _post(
        f'https://api.kavenegar.com/v1/{api_key}/verify/lookup.json',
        urllib.parse.urlencode(params).encode(),
        {'Content-Type': 'application/x-www-form-urlencoded'},
        'kavenegar',
    )
    result = data.get('return') if isinstance(data, dict) else None
    if not isinstance(result, dict) or 'status' not in result:
        raise _error(SmsResultUnknown, 'provider_result_unknown', 'kavenegar')
    if result['status'] == 200:
        return 'kavenegar'
    raise _error(SmsProviderRejected, 'provider_rejected', 'kavenegar')
