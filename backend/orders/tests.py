import pytest
from decimal import Decimal
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from accounts.models import User
from catalog.models import Product, Store
from orders.models import Order
from orders.services import checkout
from orders.views import CheckoutSerializer


def delivery_address(state_code="29"):
    return {
        "full_name": "Asha Rao",
        "phone": "+919876543210",
        "address_line1": "12 MG Road",
        "address_line2": "",
        "city": "Bengaluru",
        "state_code": state_code,
        "pincode": "560001",
    }


@pytest.mark.django_db
def test_checkout_deducts_stock_and_records_order():
    customer = User.objects.create_user("buyer", password="safe-pass-123")
    vendor = User.objects.create_user("seller", password="safe-pass-123", role=User.Role.VENDOR)
    store = Store.objects.create(owner=vendor, name="Store", slug="store")
    product = Product.objects.create(
        store=store, sku="SKU-1", name="Widget", price="12.50", stock_qty=4
    )

    order = checkout(
        customer=customer,
        items=[{"product_id": product.id, "quantity": 2}],
        address=delivery_address(),
        payment_method=Order.PaymentMethod.UPI,
    )
    product.refresh_from_db()
    assert product.stock_qty == 2
    assert order.subtotal == Decimal("25.00")
    assert order.gst_total == Decimal("0.00")
    assert order.total == Decimal("25.00")
    assert order.payment_status == Order.PaymentStatus.PENDING
    assert order.currency == "INR"
    assert order.vendor_payout == Decimal("22.50")
    assert Order.objects.filter(pk=order.pk, items__quantity=2).exists()


@pytest.mark.django_db
def test_failed_checkout_does_not_change_stock_or_create_order():
    customer = User.objects.create_user("buyer", password="safe-pass-123")
    vendor = User.objects.create_user("seller", password="safe-pass-123", role=User.Role.VENDOR)
    store = Store.objects.create(owner=vendor, name="Store", slug="store")
    product = Product.objects.create(
        store=store, sku="SKU-1", name="Widget", price="12.50", stock_qty=1
    )

    with pytest.raises(ValidationError):
        checkout(
            customer=customer,
            items=[{"product_id": product.id, "quantity": 2}],
            address=delivery_address(),
            payment_method=Order.PaymentMethod.UPI,
        )
    product.refresh_from_db()
    assert product.stock_qty == 1
    assert not Order.objects.exists()


@pytest.mark.django_db
def test_intra_state_gst_is_split_and_vendor_payout_excludes_tax():
    customer = User.objects.create_user("buyer", password="safe-pass-123")
    vendor = User.objects.create_user("seller", password="safe-pass-123", role=User.Role.VENDOR)
    store = Store.objects.create(
        owner=vendor,
        name="Karnataka Store",
        slug="karnataka-store",
        state_code="29",
        gstin="29ABCDE1234F1Z5",
    )
    product = Product.objects.create(
        store=store,
        sku="GST-18",
        name="Taxable item",
        price="100.00",
        stock_qty=3,
        hsn_sac="847130",
        gst_rate="18.00",
    )

    order = checkout(
        customer=customer,
        items=[{"product_id": product.id, "quantity": 1}],
        address=delivery_address("29"),
        payment_method=Order.PaymentMethod.UPI,
    )

    assert order.subtotal == Decimal("100.00")
    assert order.cgst_amount == Decimal("9.00")
    assert order.sgst_amount == Decimal("9.00")
    assert order.igst_amount == Decimal("0.00")
    assert order.total == Decimal("118.00")
    assert order.commission_amount == Decimal("10.00")
    assert order.vendor_payout == Decimal("90.00")
    assert order.gst_breakdown == [
        {
            "rate": "18.00",
            "taxable_value": "100.00",
            "cgst": "9.00",
            "sgst": "9.00",
            "igst": "0.00",
        }
    ]
    assert order.items.get().gst_amount == Decimal("18.00")


@pytest.mark.django_db
def test_inter_state_gst_uses_igst_and_cod_is_due_on_delivery():
    customer = User.objects.create_user("buyer", password="safe-pass-123")
    vendor = User.objects.create_user("seller", password="safe-pass-123", role=User.Role.VENDOR)
    store = Store.objects.create(owner=vendor, name="Karnataka Store", slug="gst-store", state_code="29")
    product = Product.objects.create(
        store=store,
        sku="GST-5",
        name="Interstate item",
        price="200.00",
        stock_qty=2,
        gst_rate="5.00",
    )

    order = checkout(
        customer=customer,
        items=[{"product_id": product.id, "quantity": 1}],
        address=delivery_address("07"),
        payment_method=Order.PaymentMethod.COD,
    )

    assert order.igst_amount == Decimal("10.00")
    assert order.cgst_amount == Decimal("0.00")
    assert order.payment_status == Order.PaymentStatus.COD_PENDING
    assert order.payment_intent_url == ""


def test_checkout_serializer_formats_phone_and_validates_pin():
    payload = {
        "items": [{"product_id": 1, "quantity": 1}],
        "payment_method": "UPI",
        **{**delivery_address(), "phone": "98765 43210"},
    }
    serializer = CheckoutSerializer(data=payload)
    assert serializer.is_valid(), serializer.errors
    assert serializer.validated_data["phone"] == "+919876543210"

    payload["pincode"] = "1234"
    invalid = CheckoutSerializer(data=payload)
    assert not invalid.is_valid()
    assert "pincode" in invalid.errors
    payload["pincode"] = "560001"
    payload["phone"] = "1234567890"
    invalid_phone = CheckoutSerializer(data=payload)
    assert not invalid_phone.is_valid()
    assert "phone" in invalid_phone.errors


@pytest.mark.django_db
def test_checkout_api_returns_inr_upi_demo_intent():
    customer = User.objects.create_user("buyer", password="safe-pass-123")
    vendor = User.objects.create_user("seller", password="safe-pass-123", role=User.Role.VENDOR)
    store = Store.objects.create(owner=vendor, name="Store", slug="api-store", state_code="29")
    product = Product.objects.create(
        store=store, sku="API-1", name="API item", price="100.00", stock_qty=1, gst_rate="5.00"
    )
    client = APIClient()
    client.force_authenticate(customer)

    response = client.post(
        "/api/checkout/",
        {
            "items": [{"product_id": product.id, "quantity": 1}],
            "payment_method": "UPI",
            **delivery_address(),
        },
        format="json",
    )

    assert response.status_code == 201
    assert response.data["currency"] == "INR"
    assert response.data["total"] == "105.00"
    assert response.data["payment_status"] == "PENDING"
    assert response.data["payment_reference"].startswith("VP-DEMO-")
    assert "cu=INR" in response.data["payment_intent_url"]
    assert response.data["vendor_payout"] is None
    confirmed = client.post(f"/api/orders/{response.data['id']}/confirm-demo-payment/")
    assert confirmed.status_code == 200
    assert confirmed.data["payment_status"] == "PAID"
    assert product.stock_qty == 1
    product.refresh_from_db()
    assert product.stock_qty == 0


@pytest.mark.django_db
def test_gst_product_requires_store_state_before_checkout():
    customer = User.objects.create_user("buyer", password="safe-pass-123")
    vendor = User.objects.create_user("seller", password="safe-pass-123", role=User.Role.VENDOR)
    store = Store.objects.create(owner=vendor, name="No state", slug="no-state")
    product = Product.objects.create(
        store=store, sku="GST-1", name="Taxable", price="10.00", stock_qty=1, gst_rate="5.00"
    )

    with pytest.raises(ValidationError):
        checkout(
            customer=customer,
            items=[{"product_id": product.id, "quantity": 1}],
            address=delivery_address(),
            payment_method=Order.PaymentMethod.UPI,
        )

    product.refresh_from_db()
    assert product.stock_qty == 1
    assert not Order.objects.exists()


@pytest.mark.django_db
def test_only_store_vendor_can_advance_order_status():
    customer = User.objects.create_user("buyer", password="safe-pass-123")
    vendor = User.objects.create_user("seller", password="safe-pass-123", role=User.Role.VENDOR)
    other_vendor = User.objects.create_user(
        "other-seller", password="safe-pass-123", role=User.Role.VENDOR
    )
    store = Store.objects.create(owner=vendor, name="Vendor store", slug="vendor-store")
    product = Product.objects.create(
        store=store, sku="COD-1", name="COD item", price="50.00", stock_qty=1
    )
    order = checkout(
        customer=customer,
        items=[{"product_id": product.id, "quantity": 1}],
        address=delivery_address(),
        payment_method=Order.PaymentMethod.COD,
    )

    client = APIClient()
    client.force_authenticate(other_vendor)
    forbidden_order = client.post(f"/api/orders/{order.id}/status/", {"status": "PROCESSING"})
    assert forbidden_order.status_code == 404

    client.force_authenticate(vendor)
    advanced = client.post(f"/api/orders/{order.id}/status/", {"status": "PROCESSING"})
    assert advanced.status_code == 200
    assert advanced.data["status"] == "PROCESSING"
    assert advanced.data["payment_status"] == "COD_PENDING"
    shipped = client.post(f"/api/orders/{order.id}/status/", {"status": "SHIPPED"})
    assert shipped.status_code == 200
    delivered = client.post(f"/api/orders/{order.id}/status/", {"status": "DELIVERED"})
    assert delivered.status_code == 200
    assert delivered.data["payment_status"] == "COD_COLLECTED"
