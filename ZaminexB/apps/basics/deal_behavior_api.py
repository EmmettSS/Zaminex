"""Administrative versioned behavior endpoints; no free-form executable rules."""
from copy import deepcopy
from django.db import transaction, IntegrityError
from django.db.models import Count
from django.core.exceptions import ValidationError as ModelValidationError
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from apps.accounts.permissions import require_permission, user_is_general_manager
from .models import DealBehavior, DealBehaviorRevision, DealPartyRole


class BehaviorSerializer(serializers.ModelSerializer):
    class Meta:
        model = DealBehavior
        fields = '__all__'
        read_only_fields = ['revision']


class RoleSerializer(serializers.ModelSerializer):
    code = serializers.CharField(required=False, max_length=64)
    identifier_editable = serializers.SerializerMethodField()

    def get_identifier_editable(self, obj):
        if obj._state.adding:
            return True
        from .identifiers import role_identifier_used
        return not role_identifier_used(obj)

    def validate_code(self, value):
        from .identifiers import english_identifier, role_identifier_used
        try:
            code = english_identifier(value)
        except ModelValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        if self.instance and code != self.instance.code and role_identifier_used(self.instance):
            raise serializers.ValidationError('نام انگلیسی نقش استفاده‌شده ثابت است؛ نقش تازه بسازید.')
        if DealPartyRole.objects.filter(code=code).exclude(pk=self.instance.pk if self.instance else None).exists():
            raise serializers.ValidationError('این نام انگلیسی قبلاً ثبت شده است.')
        return code

    class Meta:
        model = DealPartyRole
        fields = '__all__'
        read_only_fields = ['revision', 'identifier_editable']


class RevisionSerializer(serializers.ModelSerializer):
    usage_count = serializers.SerializerMethodField()
    is_editable = serializers.SerializerMethodField()

    def get_usage_count(self, obj):
        count = getattr(obj, 'usage_count', None)
        return count if count is not None else obj.deal_versions.count()

    def get_is_editable(self, obj):
        return obj.status == 'DRAFT' or (obj.status == 'PUBLISHED' and self.get_usage_count(obj) == 0)

    class Meta:
        model = DealBehaviorRevision
        fields = '__all__'
        read_only_fields = ['version_number', 'revision', 'published_at', 'created_at', 'status', 'usage_count', 'is_editable']


class DefinitionViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'post', 'patch', 'head', 'options']

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method not in ('GET', 'HEAD', 'OPTIONS'):
            require_permission(request.user, 'dealtype.manage')
            if not user_is_general_manager(request.user):
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied('تنظیم رفتار و نقش‌های معامله فقط برای مدیرکل مجاز است.')

    def perform_create(self, serializer):
        try:
            with transaction.atomic():
                from .identifiers import lock_identifier_graph
                lock_identifier_graph()
                serializer.save()
                from .definition_cache import bump_revision
                bump_revision()
        except ModelValidationError as exc:
            raise serializers.ValidationError(exc.message_dict if hasattr(exc, 'message_dict') else exc.messages)
        except IntegrityError:
            raise serializers.ValidationError({'code': 'این نام انگلیسی هم‌زمان ثبت شده است؛ نام دیگری انتخاب کنید.'})

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        from .identifiers import lock_identifier_graph
        lock_identifier_graph()
        instance = self.get_queryset().select_for_update().get(pk=self.get_object().pk)
        if request.data.get('revision') != instance.revision:
            return Response({'revision': 'این تعریف تغییر کرده است؛ تازه‌سازی و دوباره بررسی کنید.'}, status=409)
        if isinstance(instance, DealBehaviorRevision) and instance.status == 'PUBLISHED' and instance.deal_versions.exists():
            raise serializers.ValidationError({'status': 'این قواعد به فرم معامله وصل شده‌اند؛ نسخه تازه بسازید.'})
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            serializer.save(revision=instance.revision + 1)
        except ModelValidationError as exc:
            raise serializers.ValidationError(exc.message_dict if hasattr(exc, 'message_dict') else exc.messages)
        from .definition_cache import bump_revision
        bump_revision()
        return Response(serializer.data)


class DealBehaviorViewSet(DefinitionViewSet):
    queryset = DealBehavior.objects.all()
    serializer_class = BehaviorSerializer


class DealPartyRoleViewSet(DefinitionViewSet):
    queryset = DealPartyRole.objects.all()
    serializer_class = RoleSerializer


class DealBehaviorRevisionViewSet(DefinitionViewSet):
    queryset = DealBehaviorRevision.objects.select_related('behavior').all().order_by('-version_number')
    serializer_class = RevisionSerializer

    def get_queryset(self):
        rows = super().get_queryset()
        if self.action == 'list':
            rows = rows.annotate(usage_count=Count('deal_versions'))
        if self.request.query_params.get('behavior'):
            rows = rows.filter(behavior_id=self.request.query_params['behavior'])
        return rows

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def publish(self, request, pk=None):
        from .identifiers import lock_identifier_graph
        lock_identifier_graph()
        revision = DealBehaviorRevision.objects.select_for_update().get(pk=self.get_object().pk)
        if request.data.get('revision') != revision.revision:
            return Response({'revision': 'نسخه تغییر کرده است؛ دوباره بررسی کنید.'}, status=409)
        if revision.status == 'PUBLISHED':
            return Response(self.get_serializer(revision).data)
        revision.status = 'PUBLISHED'
        revision.revision += 1
        try:
            revision.save()
        except ModelValidationError as exc:
            raise serializers.ValidationError(exc.message_dict if hasattr(exc, 'message_dict') else exc.messages)
        from .definition_cache import bump_revision
        bump_revision()
        return Response(self.get_serializer(revision).data)

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def copy(self, request, pk=None):
        source = self.get_object()
        row = DealBehaviorRevision.objects.create(behavior=source.behavior, policy=deepcopy(source.policy))
        return Response(self.get_serializer(row).data, status=201)
