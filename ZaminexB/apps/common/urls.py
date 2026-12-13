from django.urls import path

from apps.activity.views import ActivityLogListView, ActivityLogUserListView
from apps.activity.navigation_views import NavigationUsageView
from apps.analytics.views import (
    AIInsightView,
    AnalyticsDashboardView,
    ConsultantAnalyticsView,
    ConsultantDetailAnalyticsView,
    PropertyFileAnalyticsView,
    PropertyAnalyticsView,
)
from apps.notifications.stream import inbox_stream
from apps.notifications.views import NotificationListView, NotificationMarkAllReadView, NotificationMarkReadView
from .views import (
    CompanySettingsView,
    NumberingSettingsView,
    DocumentSearchView,
    DistrictListView,
    DistrictManageView,
    GeocodeView,
    LoginStatsView,
    PasswordResetRequestView,
    AdminPasswordChangeView,
)

from .ai_settings import AISettingsView, AIAvailabilityView

urlpatterns = [
    path("ai-settings/", AISettingsView.as_view(), name="ai-settings"),
    path("ai-availability/", AIAvailabilityView.as_view(), name="ai-availability"),
    path("numbering-settings/", NumberingSettingsView.as_view(), name="numbering-settings"),
    path("navigation-usage/", NavigationUsageView.as_view(), name="navigation-usage"),
    path("document-search/", DocumentSearchView.as_view(), name="document-search"),
    path("company-settings/", CompanySettingsView.as_view(), name="company-settings"),
    path("districts/", DistrictListView.as_view(), name="districts-list"),
    path("districts/manage/", DistrictManageView.as_view(), name="districts-manage"),
    path("districts/manage/<int:pk>/", DistrictManageView.as_view(), name="districts-manage-detail"),
    path("geocode/", GeocodeView.as_view(), name="geocode"),
    path("analytics/staff/", ConsultantAnalyticsView.as_view(), name="analytics-staff"),
    path("analytics/staff/<int:pk>/", ConsultantDetailAnalyticsView.as_view(), name="analytics-staff-detail"),
    path("analytics/consultants/", ConsultantAnalyticsView.as_view(), name="analytics-consultants"),
    path("analytics/consultants/<int:pk>/", ConsultantDetailAnalyticsView.as_view(), name="analytics-consultant-detail"),
    path("analytics/properties/", PropertyAnalyticsView.as_view(), name="analytics-properties"),
    path("analytics/listings/", PropertyFileAnalyticsView.as_view(), name="analytics-listings"),
    path("analytics/dashboard/", AnalyticsDashboardView.as_view(), name="analytics-dashboard"),
    path("ai/<str:entity>/<int:pk>/", AIInsightView.as_view(), name="ai-insight"),
    path("activity-log/users/", ActivityLogUserListView.as_view(), name="activity-log-users"),
    path("activity-log/", ActivityLogListView.as_view(), name="activity-log"),
    path("notifications/stream/", inbox_stream, name="notifications-stream"),
    path("notifications/", NotificationListView.as_view(), name="notifications-list"),
    path("notifications/read-all/", NotificationMarkAllReadView.as_view(), name="notification-mark-all-read"),
    path("notifications/<int:pk>/read/", NotificationMarkReadView.as_view(), name="notification-mark-read"),
    path("login-stats/", LoginStatsView.as_view(), name="login-stats"),
    path("password-reset-request/", PasswordResetRequestView.as_view(), name="password-reset-request"),
    path("admin-password-change/<int:user_id>/", AdminPasswordChangeView.as_view(), name="admin-password-change"),
]
