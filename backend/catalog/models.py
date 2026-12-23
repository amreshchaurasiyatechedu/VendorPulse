from django.conf import settings
from django.core.validators import MinValueValidator, RegexValidator
from django.db import models

from .constants import GST_RATES, STATE_CODES


class Store(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="stores"
    )
    name = models.CharField(max_length=120)
    slug = models.SlugField(unique=True)
    description = models.TextField(blank=True)
    gstin = models.CharField(
        max_length=15,
        blank=True,
        validators=[
            RegexValidator(
                regex=r"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$",
                message="Enter a valid 15-character GSTIN.",
            )
        ],
    )
    state_code = models.CharField(max_length=2, choices=STATE_CODES, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Product(models.Model):
    store = models.ForeignKey(Store, on_delete=models.CASCADE, related_name="products")
    sku = models.CharField(max_length=64)
    name = models.CharField(max_length=180)
    category = models.CharField(max_length=100, blank=True)
    hsn_sac = models.CharField(
        "HSN/SAC code",
        max_length=8,
        blank=True,
        validators=[RegexValidator(r"^\d{4,8}$", "Enter a 4 to 8 digit HSN/SAC code.")],
    )
    gst_rate = models.DecimalField(
        max_digits=4, decimal_places=2, choices=GST_RATES, default=0
    )
    price = models.DecimalField(
        max_digits=10, decimal_places=2, validators=(MinValueValidator(0),)
    )
    image = models.ImageField(upload_to="products/", blank=True, null=True)
    image_url = models.URLField(max_length=500, blank=True)
    stock_qty = models.PositiveIntegerField(default=0)
    reorder_threshold = models.PositiveIntegerField(default=5)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=("store", "sku"), name="unique_store_sku")
        ]
        ordering = ("name",)

    def __str__(self):
        return self.name

    @property
    def currency(self):
        return "INR"
