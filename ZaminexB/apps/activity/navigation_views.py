from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.exceptions import ValidationError

from .navigation_usage import ranked_pages, record_visit


class NavigationUsageView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        response = Response({'pages': ranked_pages(request.user)})
        response['Cache-Control'] = 'no-store, private'
        return response

    def post(self, request):
        if not isinstance(request.data, dict) or set(request.data) != {'page'}:
            raise ValidationError('فقط مقصد صفحه را ارسال کنید.')
        record_visit(request.user, request.data['page'])
        return Response(status=204)
