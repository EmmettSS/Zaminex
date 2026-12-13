"""Public availability contains no provider details; management uses its own grant."""
from django.db import transaction
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import has_permission
from apps.analytics.ai_service import is_ai_enabled
from apps.crm.models import WorkflowSettings
from apps.crm.workflow_policy import locked_settings
from .models import CompanySettings


class StrictBooleanField(serializers.BooleanField):
    def to_internal_value(self, data):
        if type(data) is not bool:
            self.fail('invalid')
        return data


class AISettingsSerializer(serializers.Serializer):
    ai_property_enabled = StrictBooleanField(required=False)
    ai_staff_enabled = StrictBooleanField(required=False)
    staff_ai_refresh_hours = serializers.IntegerField(min_value=1, max_value=720, required=False)

    def to_internal_value(self, data):
        if not isinstance(data, dict) or not data or set(data) - set(self.fields):
            raise serializers.ValidationError({'detail': 'فقط محل‌های تحلیل و فاصله تحلیل کارمندان قابل تغییرند.'})
        return super().to_internal_value(data)


def settings_payload(config, workflow):
    return {
        'ai_property_enabled': config.ai_property_enabled,
        'ai_staff_enabled': config.ai_staff_enabled,
        'staff_ai_refresh_hours': workflow.staff_ai_refresh_hours,
        'service_enabled': config.ai_enabled,
        'service_configured': bool(config.ai_api_base_url and config.ai_model),
    }


class AISettingsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not has_permission(request.user, 'ai.manage'):
            return Response({'detail': 'مجوز مدیریت تنظیمات هوش مصنوعی را ندارید.'}, status=403)
        return Response(settings_payload(CompanySettings.get_solo(), WorkflowSettings.load()))

    def patch(self, request):
        if not has_permission(request.user, 'ai.manage'):
            return Response({'detail': 'مجوز مدیریت تنظیمات هوش مصنوعی را ندارید.'}, status=403)
        serializer = AISettingsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        changes = dict(serializer.validated_data)
        with transaction.atomic():
            CompanySettings.get_solo()
            config = CompanySettings.objects.select_for_update().get(pk=1)
            workflow = locked_settings()
            if 'staff_ai_refresh_hours' in changes:
                workflow.staff_ai_refresh_hours = changes.pop('staff_ai_refresh_hours')
                workflow.updated_by = request.user
                workflow.save(update_fields=['staff_ai_refresh_hours', 'updated_by'])
            if changes:
                for field, value in changes.items():
                    setattr(config, field, value)
                config.save(update_fields=[*changes, 'updated_at'])
            return Response(settings_payload(config, workflow))


class AIAvailabilityView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from apps.analytics.views import _full_staff_analysis_allowed

        property_allowed = has_permission(request.user, 'property.view')
        staff_allowed = _full_staff_analysis_allowed(request.user)
        if not (property_allowed or staff_allowed):
            return Response({'detail': 'مجوز مشاهده تحلیل را ندارید.'}, status=403)
        return Response({
            'property': property_allowed and is_ai_enabled('property'),
            'staff': staff_allowed and is_ai_enabled('consultant'),
        }, headers={'Cache-Control': 'no-store'})
