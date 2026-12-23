from celery import shared_task

from catalog.models import Store
from .models import AnomalyAlert, DailyMetric
from .services import request_insights


@shared_task
def analyze_recent_metrics(store_id, horizon=14):
    store = Store.objects.get(pk=store_id)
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
    result = request_insights(store.id, series, horizon)
    if result["available"]:
        for anomaly in result["anomalies"]:
            AnomalyAlert.objects.update_or_create(
                store=store,
                date=anomaly["date"],
                reason=anomaly["reason"],
                defaults={
                    "severity": anomaly["severity"],
                    "value": anomaly.get("value"),
                    "is_resolved": False,
                },
            )
    return result
