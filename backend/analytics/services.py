import logging
import os

import requests

logger = logging.getLogger(__name__)
ANALYTICS_URL = os.getenv("ANALYTICS_URL", "http://localhost:8001")


def request_insights(store_id, series, horizon=14):
    """Fetch analytics insights without making commerce flows depend on R availability."""
    try:
        forecast_response = requests.post(
            f"{ANALYTICS_URL}/forecast",
            json={"series": series, "horizon": horizon, "currency": "INR"},
            timeout=5,
        )
        forecast_response.raise_for_status()
        anomaly_response = requests.post(
            f"{ANALYTICS_URL}/anomalies",
            json={"series": series, "currency": "INR"},
            timeout=5,
        )
        anomaly_response.raise_for_status()
        return {
            "store_id": store_id,
            "currency": "INR",
            "forecast": forecast_response.json(),
            "anomalies": anomaly_response.json(),
            "available": True,
        }
    except requests.RequestException:
        logger.warning("Analytics service unavailable for store %s", store_id, exc_info=True)
        return {
            "store_id": store_id,
            "currency": "INR",
            "forecast": [],
            "anomalies": [],
            "available": False,
        }
