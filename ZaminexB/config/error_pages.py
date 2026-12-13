"""Database-independent document error pages; never rewrite API payloads."""
from django.conf import settings
from django.http import HttpResponse
from django.template.loader import render_to_string

ERRORS = {
    400: ('۴۰۰', 'این درخواست قابل انجام نیست', 'اطلاعات این درخواست کامل یا معتبر نیست. به خانه برگردید و دوباره از مسیر اصلی شروع کنید.'),
    403: ('۴۰۳', 'اجازه ورود به این بخش را ندارید', 'برای دسترسی به این بخش، با مسئول سامانه هماهنگ کنید یا به خانه برگردید.'),
    404: ('۴۰۴', 'صفحه پیدا نشد', 'شاید آدرس تغییر کرده یا این صفحه دیگر وجود ندارد. از خانه مسیرتان را دوباره پیدا کنید.'),
    500: ('۵۰۰', 'در انجام درخواست مشکلی پیش آمد', 'در حال حاضر امکان نمایش این صفحه نیست. کمی بعد دوباره تلاش کنید.'),
    502: ('۵۰۲', 'ارتباط با سرور کامل نشد', 'پاسخ مناسب از سرور دریافت نشد. کمی بعد دوباره تلاش کنید.'),
    503: ('۵۰۳', 'سرویس موقتاً در دسترس نیست', 'فعلاً امکان پاسخ‌گویی وجود ندارد. لطفاً چند لحظه دیگر دوباره تلاش کنید.'),
    504: ('۵۰۴', 'پاسخ سرور طول کشید', 'ارتباط در زمان مورد انتظار کامل نشد. کمی بعد دوباره تلاش کنید.'),
}


def error_response(status):
    code, title, description = ERRORS[status]
    # No request: company/auth context processors can themselves require a working DB.
    html = render_to_string('errors/page.html', {
        'error_code': code, 'error_title': title, 'error_description': description,
        'retry': status >= 500,
    })
    response = HttpResponse(html, status=status)
    response['Cache-Control'] = 'private, no-store'
    response['X-Robots-Tag'] = 'noindex, nofollow, noarchive'
    return response


def bad_request(request, exception=None):
    return error_response(400)


def permission_denied(request, exception=None):
    return error_response(403)


def not_found(request, exception=None):
    return error_response(404)


def server_error(request):
    return error_response(500)


class ErrorPageMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        path = request.path_info
        if (response.status_code not in ERRORS or response.streaming
                or 'text/html' not in response.get('Content-Type', '')
                or '/api/' in path or path.startswith(('/static/', '/media/', '/offers/'))
                or (settings.DEBUG and response.status_code == 500)):
            return response
        # Replace only the body: retain status, private-entry headers and cookies.
        response.content = error_response(response.status_code).content
        if 'Content-Length' in response:
            response['Content-Length'] = str(len(response.content))
        response['Cache-Control'] = 'private, no-store'
        response['X-Robots-Tag'] = 'noindex, nofollow, noarchive'
        return response
