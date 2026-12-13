from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from apps.accounts.models import SmsProviderSettings
from . import models
from .views import CrmListPagination
from apps.accounts.permissions import require_permission, user_is_general_manager
from .services import sms_notifications as sms
LOGIN_FIELDS = ['smsir_template_id', 'smsir_line_number', 'kavenegar_template_name', 'kavenegar_sender', 'kavenegar_message']
SECRET_FIELDS = ['smsir_api_key', 'kavenegar_api_key']
SETTINGS_FIELDS = SECRET_FIELDS + LOGIN_FIELDS + ['notification_enabled', 'notification_public_base_url'] + [f"{provider}_{kind}_template_{('id' if provider == 'smsir' else 'name')}" for kind in ['assignment', 'expert', 'reception', 'share', 'listing', 'negotiation'] for provider in ['smsir', 'kavenegar']]

class NotificationSettingsSerializer(serializers.ModelSerializer):

    class Meta:
        model = SmsProviderSettings
        fields = SETTINGS_FIELDS
        extra_kwargs = {key: {'write_only': True, 'required': False} for key in SECRET_FIELDS}

    def validate_notification_public_base_url(self, value):
        if value:
            try:
                sms.public_url(value, '/')
            except ValueError:
                raise serializers.ValidationError('دامنه کامل سایت را بدون مسیر، پارامتر یا اطلاعات ورود وارد کنید.')
        return value.rstrip('/')

    def validate(self, attrs):
        if attrs.get('notification_enabled', self.instance.notification_enabled):
            if not attrs.get('notification_public_base_url', self.instance.notification_public_base_url):
                raise serializers.ValidationError({'notification_public_base_url': 'برای فعال\u200cسازی، نشانی سایت لازم است.'})
        for key in SECRET_FIELDS:
            if key in attrs and not attrs[key].strip():
                attrs.pop(key)
        for key, value in attrs.items():
            if key not in SECRET_FIELDS and key.startswith('smsir_') and value and (not value.isascii() or not value.isdigit()):
                raise serializers.ValidationError({key: 'کد قالب باید عدد انگلیسی باشد.'})
        return attrs

class SmsSettingsViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response['Cache-Control'] = 'private, no-store'
        return response

    @action(detail=False, methods=['get'], url_path='reveal-key')
    def reveal_key(self, request):
        require_permission(request.user, "sms.manage")
        provider = request.query_params.get('provider')
        if provider not in ('smsir', 'kavenegar'):
            return Response({'detail': 'سرویس پیامک معتبر نیست.'}, status=400)
        obj = SmsProviderSettings.get_solo()
        return Response({'key': getattr(obj, f'{provider}_api_key_plain')})

    @action(detail=False, methods=['get'])
    def status(self, request):
        require_permission(request.user, "system.status")
        obj = SmsProviderSettings.get_solo()
        return Response({'notification_enabled': obj.notification_enabled,
                         'smsir_configured': bool(obj.smsir_api_key),
                         'kavenegar_configured': bool(obj.kavenegar_api_key)})

    @action(detail=False, methods=['get', 'patch'])
    def current(self, request):
        require_permission(request.user, "sms.manage")
        obj = SmsProviderSettings.get_solo()
        serializer = NotificationSettingsSerializer(obj, data=request.data, partial=True) if request.method == 'PATCH' else NotificationSettingsSerializer(obj)
        if request.method == 'PATCH':
            serializer.is_valid(raise_exception=True)
            serializer.save()
        return Response({**serializer.data, 'smsir_configured': bool(obj.smsir_api_key), 'kavenegar_configured': bool(obj.kavenegar_api_key)})

class SmsArchiveSerializer(serializers.ModelSerializer):
    text = serializers.SerializerMethodField()
    error = serializers.SerializerMethodField()
    kind_label = serializers.CharField(source='get_kind_display')
    status_label = serializers.CharField(source='get_status_display')

    class Meta:
        model = models.SmsNotification
        fields = ['id', 'kind', 'kind_label', 'recipient', 'text', 'status', 'status_label', 'provider', 'error', 'created_at', 'started_at', 'completed_at']

    def get_text(self, obj):
        try:
            return sms.message(obj)
        except Exception:
            return 'متن پیام قابل بازیابی نیست.'

    def get_error(self, obj):
        return sms.ERRORS.get(obj.error_code, '')

class SmsArchiveViewSet(viewsets.ReadOnlyModelViewSet):

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "private, no-store"
        return response

    permission_classes = [IsAuthenticated]
    serializer_class = SmsArchiveSerializer
    pagination_class = CrmListPagination

    def get_queryset(self):
        require_permission(self.request.user, "sms.archive")
        queryset = models.SmsNotification.objects.all()
        user = self.request.user
        if not user_is_general_manager(user):
            # Immutable event scope; old/unlinked records remain hidden from scoped roles.
            from apps.accounts.scope_memberships import active_memberships
            ranges = active_memberships().filter(user=user, membership_role='MANAGER').values_list('sales_range_id', flat=True)
            queryset = queryset.filter(sales_range_id_snapshot__in=ranges)
        for key in ('status', 'kind'):
            if self.request.query_params.get(key):
                queryset = queryset.filter(**{key: self.request.query_params[key]})
        q = self.request.query_params.get('q', '').strip()[:32]
        if q:
            queryset = queryset.filter(recipient__icontains=sms.normalize_phone(q) or q)
        return queryset
