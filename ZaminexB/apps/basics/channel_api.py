from uuid import uuid4
from rest_framework import serializers
from .models import MarketingChannel
from .views import BasicsViewSet


class MarketingChannelSerializer(serializers.ModelSerializer):
    code = serializers.CharField(read_only=True)

    retired = serializers.SerializerMethodField()

    def get_retired(self, obj):
        return obj.deleted_at is not None

    class Meta:
        model = MarketingChannel
        fields = ["id", "kind", "code", "label", "is_active", "retired"]

    def validate_kind(self, value):
        if self.instance and value != self.instance.kind:
            raise serializers.ValidationError("نوع کانال پس از ایجاد قابل تغییر نیست.")
        return value

    def validate(self, attrs):
        kind = attrs.get("kind", getattr(self.instance, "kind", None))
        label = attrs.get("label", getattr(self.instance, "label", "")).strip()
        matches = MarketingChannel.objects.filter(kind=kind, label__iexact=label)
        if self.instance:
            matches = matches.exclude(pk=self.instance.pk)
        if matches.exists():
            raise serializers.ValidationError({"label": "این نام قبلاً ثبت شده است."})
        attrs["label"] = label
        return attrs

    def create(self, validated_data):
        return MarketingChannel.objects.create(code="CH_" + uuid4().hex[:24].upper(), **validated_data)


class MarketingChannelViewSet(BasicsViewSet):
    queryset = MarketingChannel.objects.all()
    serializer_class = MarketingChannelSerializer
    pagination_class = None

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            from apps.accounts.permissions import require_permission, has_permission
            if not any(has_permission(request.user, code) for code in ("channels.publish", "channels.incoming")):
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("مجوز مدیریت نوع کانال لازم است.")
            # Object kind is authoritative; payload cannot switch the required grant.
            if self.action == "create":
                kind = request.data.get("kind")
            else:
                obj = MarketingChannel.all_objects.filter(pk=kwargs.get("pk")).first()
                kind = obj.kind if obj else None
            if kind not in {"publish", "incoming"}:
                raise serializers.ValidationError({"kind": "نوع کانال معتبر نیست."})
            require_permission(request.user, "channels." + kind)

    def get_permissions(self):
        from rest_framework.permissions import IsAuthenticated
        return [IsAuthenticated()]

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.query_params.get("include_retired") == "1":
            queryset = MarketingChannel.all_objects.all()
        kind = self.request.query_params.get("kind")
        return queryset.filter(kind=kind) if kind else queryset
