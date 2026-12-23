from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.models import User
from catalog.models import Store
from .models import AnomalyAlert, DailyMetric
from .serializers import AnomalyAlertSerializer, DailyMetricSerializer
from .services import request_insights


class StoreScopedReadViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = (permissions.IsAuthenticated,)

    def filter_store(self, queryset):
        user = self.request.user
        if user.role == User.Role.ADMIN:
            return queryset
        if user.role == User.Role.VENDOR:
            return queryset.filter(store__owner=user)
        return queryset.none()


class DailyMetricViewSet(StoreScopedReadViewSet):
    serializer_class = DailyMetricSerializer

    def get_queryset(self):
        return self.filter_store(DailyMetric.objects.select_related("store"))

    @action(detail=False, methods=("get",))
    def forecast(self, request):
        store_id = request.query_params.get("store")
        stores = Store.objects.all()
        if request.user.role == User.Role.VENDOR:
            stores = stores.filter(owner=request.user)
        elif request.user.role != User.Role.ADMIN:
            stores = stores.none()
        store = stores.filter(pk=store_id).first() if store_id else None
        if store is None:
            return Response({"detail": "A store you can access is required."}, status=400)
        metrics = list(DailyMetric.objects.filter(store=store).order_by("-date")[:90])
        metrics.reverse()
        series = [
            {
                "date": metric.date.isoformat(),
                "revenue": float(metric.revenue),
                "currency": "INR",
            }
            for metric in metrics
        ]
        result = request_insights(store.id, series)
        return Response(result)


class AnomalyAlertViewSet(viewsets.ModelViewSet):
    serializer_class = AnomalyAlertSerializer
    permission_classes = (permissions.IsAuthenticated,)
    http_method_names = ("get", "head", "options", "patch")

    def get_queryset(self):
        alerts = AnomalyAlert.objects.select_related("store")
        user = self.request.user
        if user.role == User.Role.ADMIN:
            return alerts
        if user.role == User.Role.VENDOR:
            return alerts.filter(store__owner=user)
        return alerts.none()

    def partial_update(self, request, *args, **kwargs):
        if set(request.data) - {"is_resolved"}:
            return Response(
                {"detail": "Only is_resolved can be updated."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().partial_update(request, *args, **kwargs)
