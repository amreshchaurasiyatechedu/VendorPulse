from django.db import models

from catalog.models import Store


class DailyMetric(models.Model):
    store = models.ForeignKey(Store, on_delete=models.CASCADE, related_name="daily_metrics")
    date = models.DateField()
    revenue = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    orders_count = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=("store", "date"), name="unique_store_metric_date")
        ]
        ordering = ("date",)

    @property
    def currency(self):
        return "INR"


class AnomalyAlert(models.Model):
    class Severity(models.TextChoices):
        LOW = "LOW", "Low"
        MEDIUM = "MEDIUM", "Medium"
        HIGH = "HIGH", "High"

    store = models.ForeignKey(Store, on_delete=models.CASCADE, related_name="alerts")
    date = models.DateField()
    severity = models.CharField(max_length=6, choices=Severity.choices)
    reason = models.TextField()
    value = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    is_resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-date", "-created_at")

    @property
    def currency(self):
        return "INR"
