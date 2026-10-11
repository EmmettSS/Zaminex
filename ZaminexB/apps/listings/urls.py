from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

app_name = "listings"

router = DefaultRouter()
router.register(r'api/listings', views.ListingViewSet, basename='listing-api')

urlpatterns = [
    path("explore/", views.public_listing_explorer, name="public-explore"),
    path("<int:pk>/", views.public_listing_detail, name="public-detail"),
    path(
        "api/explore/",
        views.PublicListingExploreView.as_view(),
        name="public-explore-api",
    ),
    path(
        "api/public/<int:pk>/",
        views.PublicListingDetailView.as_view(),
        name="public-detail-api",
    ),
    path("", views.listing_list, name="listing-list"),
    path("", include(router.urls)),
]
