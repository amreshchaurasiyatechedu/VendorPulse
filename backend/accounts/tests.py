import pytest
from django.urls import reverse
from rest_framework.test import APIClient

from accounts.models import User
from catalog.models import Product, Store


@pytest.mark.django_db
def test_registration_and_jwt_authentication():
    client = APIClient()
    response = client.post(
        reverse("register"),
        {"username": "shopper", "email": "shopper@example.com", "password": "safe-pass-123"},
        format="json",
    )
    assert response.status_code == 201
    assert response.data["role"] == User.Role.CUSTOMER

    token = client.post(
        reverse("token_obtain_pair"),
        {"username": "shopper", "password": "safe-pass-123"},
        format="json",
    )
    assert token.status_code == 200
    assert "access" in token.data


@pytest.mark.django_db
def test_vendor_product_list_is_limited_to_owned_store():
    vendor = User.objects.create_user("vendor", password="safe-pass-123", role=User.Role.VENDOR)
    other_vendor = User.objects.create_user(
        "other", password="safe-pass-123", role=User.Role.VENDOR
    )
    own_store = Store.objects.create(owner=vendor, name="Own", slug="own")
    other_store = Store.objects.create(owner=other_vendor, name="Other", slug="other")
    Product.objects.create(store=own_store, sku="A", name="Own product", price=10)
    Product.objects.create(store=other_store, sku="B", name="Other product", price=20)

    client = APIClient()
    client.force_authenticate(vendor)
    response = client.get("/api/products/")
    assert response.status_code == 200
    assert [row["name"] for row in response.data] == ["Own product"]
