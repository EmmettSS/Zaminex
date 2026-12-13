from django.core.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import CRMEntrySettings
from .permissions import has_permission
from .crm_entry import change_entry_path


class CRMEntrySettingsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not has_permission(request.user, "login.settings"):
            return Response({'detail': 'شما مجوز تنظیم امنیت ورود را ندارید.'}, status=403)
        config = CRMEntrySettings.get_solo()
        return Response({'path': '/' + config.path, 'updated_at': config.updated_at.isoformat()})

    def patch(self, request):
        if not has_permission(request.user, "login.settings"):
            return Response({'detail': 'شما مجوز تنظیم امنیت ورود را ندارید.'}, status=403)
        try:
            config = change_entry_path(request.data.get('path'), request.user, request)
        except ValidationError as exc:
            return Response(exc.message_dict, status=400)
        return Response({'path': '/' + config.path, 'updated_at': config.updated_at.isoformat()})
