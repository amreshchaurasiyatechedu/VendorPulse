from django.conf import settings
from django.core.validators import RegexValidator
from django.db import models

from catalog.constants import STATE_CODES
from catalog.models import Product, Store


class Order(models.Model):
    class Status(models.TextChoices):
        PLACED = "PLACED", "Placed"
        PAID = "PAID", "Paid"
        PROCESSING = "PROCESSING", "Processing"
        SHIPPED = "SHIPPED", "Shipped"
        DELIVERED = "DELIVERED", "Delivered"
        COD_PENDING = "COD_PENDING", "Cash on delivery"
        CANCELLED = "CANCELLED", "Cancelled"

    class PaymentMethod(models.TextChoices):
        UPI = "UPI", "UPI"
        NETBANKING = "NETBANKING", "NetBanking"
        CARD = "CARD", "Card"
        COD = "COD", "Cash on delivery"

    class PaymentStatus(models.TextChoices):
        PENDING = "PENDING", "Payment pending"
        PAID = "PAID", "Paid"
        COD_PENDING = "COD_PENDING", "Cash due on delivery"
        COD_COLLECTED = "COD_COLLECTED", "Cash collected"

    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="orders"
    )
    store = models.ForeignKey(Store, on_delete=models.PROTECT, related_name="orders")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PLACED)
    payment_method = models.CharField(
        max_length=12, choices=PaymentMethod.choices, default=PaymentMethod.UPI
    )
    payment_status = models.CharField(
        max_length=14, choices=PaymentStatus.choices, default=PaymentStatus.PAID
    )
    payment_provider = models.CharField(max_length=32, default="demo")
    payment_reference = models.CharField(max_length=100, blank=True)
    payment_intent_url = models.CharField(max_length=500, blank=True)
    full_name = models.CharField(max_length=150, blank=True)
    phone = models.CharField(max_length=13, blank=True)
    address_line1 = models.CharField(max_length=250, blank=True)
    address_line2 = models.CharField(max_length=250, blank=True)
    city = models.CharField(max_length=100, blank=True)
    state_code = models.CharField(max_length=2, choices=STATE_CODES, blank=True)
    pincode = models.CharField(
        max_length=6,
        blank=True,
        validators=[RegexValidator(r"^[1-9]\d{5}$", "Enter a valid 6-digit Indian PIN code.")],
    )
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    gst_total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    cgst_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    sgst_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    igst_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    gst_breakdown = models.JSONField(default=list, blank=True)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    commission_percent = models.DecimalField(max_digits=5, decimal_places=2, default=10)
    commission_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    vendor_payout = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)

    @property
    def currency(self):
        return "INR"


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="order_items")
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    hsn_sac = models.CharField(max_length=8, blank=True)
    gst_rate = models.DecimalField(max_digits=4, decimal_places=2, default=0)
    gst_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    @property
    def currency(self):
        return "INR"
