from rest_framework import serializers

from .models import Product, Store


class StoreSerializer(serializers.ModelSerializer):
    class Meta:
        model = Store
        fields = (
            "id",
            "name",
            "slug",
            "description",
            "gstin",
            "state_code",
            "created_at",
        )
        read_only_fields = ("id", "created_at")

    def validate_gstin(self, value):
        return value.strip().upper()

    def validate(self, attrs):
        gstin = attrs.get("gstin", getattr(self.instance, "gstin", ""))
        state_code = attrs.get("state_code", getattr(self.instance, "state_code", ""))
        if gstin and state_code and gstin[:2] != state_code:
            raise serializers.ValidationError(
                {"gstin": "The GSTIN prefix must match the store state code."}
            )
        if gstin and not state_code:
            raise serializers.ValidationError(
                {"state_code": "Set the state code when adding a GSTIN."}
            )
        return attrs


class ProductSerializer(serializers.ModelSerializer):
    store_name = serializers.CharField(source="store.name", read_only=True)
    currency = serializers.SerializerMethodField()
    image = serializers.ImageField(required=False, allow_null=True)
    image_url = serializers.URLField(max_length=500, required=False, allow_blank=True)

    class Meta:
        model = Product
        fields = (
            "id",
            "store",
            "store_name",
            "sku",
            "name",
            "category",
            "hsn_sac",
            "gst_rate",
            "price",
            "image",
            "image_url",
            "stock_qty",
            "reorder_threshold",
            "is_active",
            "currency",
            "created_at",
        )
        read_only_fields = ("id", "created_at", "store_name")

    def validate_image(self, image):
        if image and image.size > 5 * 1024 * 1024:
            raise serializers.ValidationError("Product images must be 5 MB or smaller.")
        return image

    def validate(self, attrs):
        if attrs.get("image") and attrs.get("image_url"):
            raise serializers.ValidationError(
                {"image": "Choose either an uploaded image or an image URL, not both."}
            )
        return attrs

    def create(self, validated_data):
        if validated_data.get("image"):
            validated_data["image_url"] = ""
        return super().create(validated_data)

    def update(self, instance, validated_data):
        if validated_data.get("image"):
            validated_data["image_url"] = ""
        elif validated_data.get("image_url"):
            validated_data["image"] = None
        return super().update(instance, validated_data)

    def get_currency(self, obj):
        return "INR"

    def validate_store(self, store):
        user = self.context["request"].user
        if user.role != user.Role.ADMIN and store.owner_id != user.id:
            raise serializers.ValidationError("You can only use your own store.")
        return store
