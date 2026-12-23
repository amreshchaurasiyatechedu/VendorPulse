from rest_framework import serializers

from .models import AnomalyAlert, DailyMetric


class DailyMetricSerializer(serializers.ModelSerializer):
    currency = serializers.SerializerMethodField()

    class Meta:
        model = DailyMetric
        fields = ("id", "store", "date", "revenue", "orders_count", "currency")

    def get_currency(self, obj):
        return "INR"


class AnomalyAlertSerializer(serializers.ModelSerializer):
    currency = serializers.SerializerMethodField()

    class Meta:
        model = AnomalyAlert
        fields = (
            "id",
            "store",
            "date",
            "severity",
            "reason",
            "value",
            "is_resolved",
            "currency",
        )

    def get_currency(self, obj):
        return "INR"
