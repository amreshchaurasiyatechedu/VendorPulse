from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP

from django.conf import settings
from django.db import IntegrityError
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from analytics.models import DailyMetric
from analytics.tasks import analyze_recent_metrics
from catalog.models import Product
from .models import Order, OrderItem
from .payments import get_payment_provider

CENT = Decimal("0.01")


def _money(amount):
    return amount.quantize(CENT, rounding=ROUND_HALF_UP)


def _daily_metric_for(store, date):
    try:
        with transaction.atomic():
            return DailyMetric.objects.create(store=store, date=date)
    except IntegrityError:
        return DailyMetric.objects.get(store=store, date=date)


@transaction.atomic
def checkout(*, customer, items, address, payment_method):
    """Create one-store order and decrement stock under row locks."""
    product_ids = sorted({item["product_id"] for item in items})
    products = {
        product.id: product
        for product in Product.objects.select_for_update()
        .select_related("store")
        .filter(id__in=product_ids, is_active=True)
        .order_by("id")
    }
    if len(products) != len(product_ids):
        raise ValidationError({"items": "One or more products are unavailable."})

    store_ids = {product.store_id for product in products.values()}
    if len(store_ids) != 1:
        raise ValidationError({"items": "All items must be from the same store."})

    quantities = {}
    for item in items:
        quantity = item["quantity"]
        if quantity < 1:
            raise ValidationError({"items": "Quantities must be at least one."})
        product = products[item["product_id"]]
        quantities[product.id] = quantities.get(product.id, 0) + quantity
    for product_id, quantity in quantities.items():
        if products[product_id].stock_qty < quantity:
            raise ValidationError(
                {"items": f"Insufficient stock for {products[product_id].name}."}
            )

    store = next(iter(products.values())).store
    if any(product.gst_rate > 0 for product in products.values()) and not store.state_code:
        raise ValidationError(
            {"store": "Set the store state code before selling GST-rated products."}
        )

    commission_percent = settings.PLATFORM_COMMISSION_PERCENT
    if not Decimal("0") <= commission_percent <= Decimal("100"):
        raise ValidationError({"payment": "Platform commission must be between 0 and 100."})

    order = Order.objects.create(
        customer=customer,
        store=store,
        status=Order.Status.PLACED,
        payment_method=payment_method,
        payment_status=(
            Order.PaymentStatus.COD_PENDING
            if payment_method == Order.PaymentMethod.COD
            else Order.PaymentStatus.PENDING
        ),
        **address,
    )
    subtotal = Decimal("0.00")
    cgst_total = Decimal("0.00")
    sgst_total = Decimal("0.00")
    igst_total = Decimal("0.00")
    by_rate = defaultdict(
        lambda: {
            "taxable_value": Decimal("0.00"),
            "cgst": Decimal("0.00"),
            "sgst": Decimal("0.00"),
            "igst": Decimal("0.00"),
        }
    )
    intra_state = bool(store.state_code and address["state_code"] == store.state_code)
    for product_id, quantity in quantities.items():
        product = products[product_id]
        line_subtotal = _money(product.price * quantity)
        line_gst = _money(line_subtotal * product.gst_rate / Decimal("100"))
        if intra_state:
            line_cgst = _money(line_gst / Decimal("2"))
            line_sgst = line_gst - line_cgst
            line_igst = Decimal("0.00")
        else:
            line_cgst = Decimal("0.00")
            line_sgst = Decimal("0.00")
            line_igst = line_gst
        OrderItem.objects.create(
            order=order,
            product=product,
            quantity=quantity,
            unit_price=product.price,
            hsn_sac=product.hsn_sac,
            gst_rate=product.gst_rate,
            gst_amount=line_gst,
        )
        product.stock_qty -= quantity
        product.save(update_fields=("stock_qty",))
        subtotal += line_subtotal
        cgst_total += line_cgst
        sgst_total += line_sgst
        igst_total += line_igst
        rate_entry = by_rate[product.gst_rate]
        rate_entry["taxable_value"] += line_subtotal
        rate_entry["cgst"] += line_cgst
        rate_entry["sgst"] += line_sgst
        rate_entry["igst"] += line_igst

    subtotal = _money(subtotal)
    cgst_total = _money(cgst_total)
    sgst_total = _money(sgst_total)
    igst_total = _money(igst_total)
    gst_total = cgst_total + sgst_total + igst_total
    commission_amount = _money(subtotal * commission_percent / Decimal("100"))
    order.subtotal = subtotal
    order.cgst_amount = cgst_total
    order.sgst_amount = sgst_total
    order.igst_amount = igst_total
    order.gst_total = gst_total
    order.total = subtotal + gst_total
    order.commission_percent = commission_percent
    order.commission_amount = commission_amount
    order.vendor_payout = subtotal - commission_amount
    order.gst_breakdown = [
        {
            "rate": str(rate),
            "taxable_value": str(values["taxable_value"]),
            "cgst": str(values["cgst"]),
            "sgst": str(values["sgst"]),
            "igst": str(values["igst"]),
        }
        for rate, values in sorted(by_rate.items())
    ]

    payment_intent = get_payment_provider().create_payment(order)
    order.payment_provider = payment_intent.provider
    order.payment_status = payment_intent.status
    order.payment_reference = payment_intent.reference
    order.payment_intent_url = payment_intent.intent_url
    order.save()

    metric = _daily_metric_for(store, timezone.localdate())
    DailyMetric.objects.filter(pk=metric.pk).update(
        revenue=F("revenue") + order.total,
        orders_count=F("orders_count") + 1,
    )
    transaction.on_commit(
        lambda: analyze_recent_metrics.delay(store.id),
        robust=True,
    )
    return order
