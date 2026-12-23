from rest_framework.exceptions import PermissionDenied
from rest_framework import generics, permissions, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.models import User
from .models import Order
from .payments import get_payment_provider
from .serializers import OrderSerializer
from .services import checkout


class CheckoutItemSerializer(serializers.Serializer):
    product_id = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1)


class CheckoutSerializer(serializers.Serializer):
    items = CheckoutItemSerializer(many=True, allow_empty=False)
    payment_method = serializers.ChoiceField(choices=Order.PaymentMethod.choices)
    full_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=20)
    address_line1 = serializers.CharField(max_length=250)
    address_line2 = serializers.CharField(max_length=250, required=False, allow_blank=True)
    city = serializers.CharField(max_length=100)
    state_code = serializers.ChoiceField(choices=Order._meta.get_field("state_code").choices)
    pincode = serializers.RegexField(r"^[1-9]\d{5}$")

    def validate_phone(self, value):
        compact = "".join(value.split()).replace("-", "")
        if compact.isdigit() and len(compact) == 10 and compact[0] in "6789":
            compact = f"+91{compact}"
        if (
            not compact.startswith("+91")
            or len(compact) != 13
            or not compact[3:].isdigit()
            or compact[3] not in "6789"
        ):
            raise serializers.ValidationError(
                "Enter a 10-digit Indian mobile number, optionally prefixed with +91."
            )
        return compact


class CheckoutView(generics.GenericAPIView):
    permission_classes = (permissions.IsAuthenticated,)
    serializer_class = CheckoutSerializer

    def post(self, request, *args, **kwargs):
        if request.user.role != User.Role.CUSTOMER:
            raise PermissionDenied("Only customer accounts can place orders.")
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data.copy()
        items = values.pop("items")
        payment_method = values.pop("payment_method")
        order = checkout(
            customer=request.user,
            items=items,
            address=values,
            payment_method=payment_method,
        )
        order = Order.objects.select_related("store").prefetch_related(
            "items", "items__product"
        ).get(pk=order.pk)
        return Response(OrderSerializer(order, context={"request": request}).data, status=201)


class OrderViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = OrderSerializer

    def get_queryset(self):
        user = self.request.user
        orders = Order.objects.select_related("store", "customer").prefetch_related(
            "items", "items__product"
        )
        if user.role == User.Role.ADMIN:
            return orders
        if user.role == User.Role.VENDOR:
            return orders.filter(store__owner=user)
        return orders.filter(customer=user)

    @action(detail=True, methods=("post",), url_path="confirm-demo-payment")
    def confirm_demo_payment(self, request, pk=None):
        order = self.get_object()
        if request.user.role != User.Role.CUSTOMER:
            raise PermissionDenied("Demo payment confirmation is available to the customer.")
        if order.payment_method == Order.PaymentMethod.COD:
            return Response(
                {"detail": "Cash on delivery is collected when the order is delivered."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not get_payment_provider().confirm_demo_payment(order):
            return Response(
                {"detail": "This order is not awaiting a demo payment."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        order.payment_status = Order.PaymentStatus.PAID
        order.save(update_fields=("payment_status",))
        return Response(OrderSerializer(order, context={"request": request}).data)

    @action(detail=True, methods=("post",), url_path="status")
    def update_status(self, request, pk=None):
        order = self.get_object()
        if request.user.role not in (User.Role.VENDOR, User.Role.ADMIN):
            raise PermissionDenied("Only the store vendor or an admin can update order status.")
        target = request.data.get("status")
        transitions = {
            Order.Status.PLACED: {Order.Status.PROCESSING},
            Order.Status.PAID: {Order.Status.PROCESSING},
            Order.Status.PROCESSING: {Order.Status.SHIPPED},
            Order.Status.SHIPPED: {Order.Status.DELIVERED},
        }
        if not isinstance(target, str) or target not in transitions.get(order.status, set()):
            return Response(
                {"detail": "That order status transition is not allowed."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if (
            target == Order.Status.PROCESSING
            and order.payment_status == Order.PaymentStatus.PENDING
        ):
            return Response(
                {"detail": "Confirm payment before processing this order."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        order.status = target
        fields = ["status"]
        if (
            target == Order.Status.DELIVERED
            and order.payment_status == Order.PaymentStatus.COD_PENDING
        ):
            order.payment_status = Order.PaymentStatus.COD_COLLECTED
            fields.append("payment_status")
        order.save(update_fields=fields)
        return Response(OrderSerializer(order, context={"request": request}).data)
