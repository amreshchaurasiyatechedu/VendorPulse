from dataclasses import dataclass
from typing import Protocol
from urllib.parse import urlencode

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.utils.module_loading import import_string

from .models import Order


@dataclass(frozen=True)
class PaymentIntent:
    provider: str
    status: str
    reference: str
    intent_url: str = ""


class PaymentProvider(Protocol):
    def create_payment(self, order: Order) -> PaymentIntent: ...

    def confirm_demo_payment(self, order: Order) -> bool: ...


class DemoPaymentProvider:
    """Local-only payment simulator. It never contacts a gateway or accepts card data."""

    def create_payment(self, order: Order) -> PaymentIntent:
        if settings.PAYMENT_MODE.lower() != "test":
            raise ImproperlyConfigured(
                "The built-in demo payment provider only supports PAYMENT_MODE=test."
            )
        reference = f"VP-DEMO-{order.pk:08d}"
        if order.payment_method == Order.PaymentMethod.COD:
            return PaymentIntent(
                provider="demo",
                status=Order.PaymentStatus.COD_PENDING,
                reference=reference,
            )
        intent_url = ""
        if order.payment_method == Order.PaymentMethod.UPI:
            intent_url = "upi://pay?" + urlencode(
                {
                    "pa": "vendorpulse@demo",
                    "pn": "VendorPulse Demo",
                    "am": f"{order.total:.2f}",
                    "cu": "INR",
                    "tn": f"Demo order {order.pk}",
                }
            )
        return PaymentIntent(
            provider="demo",
            status=Order.PaymentStatus.PENDING,
            reference=reference,
            intent_url=intent_url,
        )

    def confirm_demo_payment(self, order: Order) -> bool:
        return (
            settings.PAYMENT_MODE.lower() == "test"
            and order.payment_provider == "demo"
            and order.payment_status == Order.PaymentStatus.PENDING
        )


def get_payment_provider() -> PaymentProvider:
    provider_class = import_string(
        getattr(settings, "PAYMENT_PROVIDER_CLASS", "orders.payments.DemoPaymentProvider")
    )
    return provider_class()
