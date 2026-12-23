from rest_framework import permissions, viewsets

from accounts.models import User
from .models import Product, Store
from .serializers import ProductSerializer, StoreSerializer


class IsVendorOrAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role in (
            User.Role.VENDOR,
            User.Role.ADMIN,
        )


class StoreViewSet(viewsets.ModelViewSet):
    serializer_class = StoreSerializer
    permission_classes = (IsVendorOrAdmin,)

    def get_queryset(self):
        stores = Store.objects.select_related("owner")
        if self.request.user.role == User.Role.ADMIN:
            return stores
        return stores.filter(owner=self.request.user)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer

    def get_queryset(self):
        products = Product.objects.select_related("store", "store__owner")
        user = self.request.user
        if not user.is_authenticated:
            return products.none()
        if user.role == User.Role.ADMIN:
            return products
        if user.role == User.Role.VENDOR:
            return products.filter(store__owner=user)
        return products.filter(is_active=True)

    def get_permissions(self):
        if self.action in ("list", "retrieve") and self.request.user.is_authenticated:
            return (permissions.IsAuthenticated(),)
        return (IsVendorOrAdmin(),)

    def perform_create(self, serializer):
        serializer.save()
