from django.shortcuts import render
from django.contrib.auth.decorators import login_required
from django.views.decorators.csrf import ensure_csrf_cookie

from apps.accounts.presentation import build_initial_data


@ensure_csrf_cookie
@login_required
def dashboard(request, app_path=""):
    return render(
        request,
        "dashboard.html",
        {"initial_data": build_initial_data(request)},
    )
