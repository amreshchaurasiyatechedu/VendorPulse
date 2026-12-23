from rest_framework import serializers

from .models import Order, OrderItem


class OrderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    currency = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = (
            "id",
            "product",
            "product_name",
            "quantity",
            "unit_price",
            "hsn_sac",
            "gst_rate",
            "gst_amount",
            "currency",
        )

    def get_currency(self, obj):
        return "INR"


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    store_name = serializers.CharField(source="store.name", read_only=True)
    store_gstin = serializers.CharField(source="store.gstin", read_only=True)
    store_state_code = serializers.CharField(source="store.state_code", read_only=True)
    currency = serializers.SerializerMethodField()
    platform_commission = serializers.DecimalField(
        source="commission_amount", max_digits=12, decimal_places=2, read_only=True
    )

    class Meta:
        model = Order
        fields = (
            "id",
            "store",
            "store_name",
            "store_gstin",
            "store_state_code",
            "status",
            "payment_method",
            "payment_status",
            "payment_provider",
            "payment_reference",
            "payment_intent_url",
            "full_name",
            "phone",
            "address_line1",
            "address_line2",
            "city",
            "state_code",
            "pincode",
            "subtotal",
            "gst_total",
            "cgst_amount",
            "sgst_amount",
            "igst_amount",
            "gst_breakdown",
            "platform_commission",
            "commission_percent",
            "vendor_payout",
            "total",
            "currency",
            "created_at",
            "items",
        )
        read_only_fields = fields

    def get_currency(self, obj):
        return "INR"

    def to_representation(self, instance):
        representation = super().to_representation(instance)
        request = self.context.get("request")
        if request and request.user.role == "CUSTOMER":
            representation["platform_commission"] = None
            representation["commission_percent"] = None
            representation["vendor_payout"] = None
        return representation
