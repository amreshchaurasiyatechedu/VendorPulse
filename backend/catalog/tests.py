from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework.test import APIClient

from accounts.models import User
from catalog.models import Product, Store


@pytest.mark.django_db
def test_vendor_can_upload_product_image_and_use_external_image_url(tmp_path):
    vendor = User.objects.create_user(
        "image-vendor", password="safe-pass-123", role=User.Role.VENDOR
    )
    store = Store.objects.create(
        owner=vendor, name="Image Store", slug="image-store", state_code="29"
    )
    image_data = BytesIO()
    Image.new("RGB", (2, 2), color=(15, 159, 143)).save(image_data, format="PNG")
    client = APIClient()
    client.force_authenticate(vendor)

    with override_settings(MEDIA_ROOT=tmp_path):
        uploaded = SimpleUploadedFile(
            "sample.png", image_data.getvalue(), content_type="image/png"
        )
        response = client.post(
            "/api/products/",
            {
                "store": store.id,
                "sku": "IMAGE-1",
                "name": "Uploaded image",
                "price": "250.00",
                "image": uploaded,
            },
            format="multipart",
        )

    assert response.status_code == 201, response.data
    assert response.data["image"].startswith("http://testserver/media/products/")
    assert response.data["currency"] == "INR"
    assert (
        Product.objects.get(pk=response.data["id"])
        .image.name.startswith("products/")
    )

    linked = client.post(
        "/api/products/",
        {
            "store": store.id,
            "sku": "IMAGE-2",
            "name": "Linked image",
            "price": "300.00",
            "image_url": "https://images.example.test/product.png",
        },
        format="multipart",
    )

    assert linked.status_code == 201, linked.data
    assert linked.data["image"] is None
    assert linked.data["image_url"] == "https://images.example.test/product.png"
