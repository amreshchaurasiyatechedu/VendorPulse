import type {
  AnomalyAlert,
  DailyMetric,
  ForecastResponse,
  Order,
  PaymentMethod,
  Product,
  ProductInput,
  Store,
  User,
} from "./types";

const API_BASE = import.meta.env.VITE_API_URL ?? "";
let accessToken = localStorage.getItem("vp_access");
let refreshToken = localStorage.getItem("vp_refresh");
let refreshPromise: Promise<string | null> | null = null;

export function setTokens(access: string | null, refresh?: string | null) {
  accessToken = access;
  if (refresh !== undefined) refreshToken = refresh;
  if (access) localStorage.setItem("vp_access", access);
  else localStorage.removeItem("vp_access");
  if (refresh !== undefined) {
    if (refresh) localStorage.setItem("vp_refresh", refresh);
    else localStorage.removeItem("vp_refresh");
  }
}

async function refreshAccess(): Promise<string | null> {
  if (!refreshToken) return null;
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/api/auth/token/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh: refreshToken }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Session expired. Please sign in again.");
        const data = (await response.json()) as { access: string };
        setTokens(data.access);
        return data.access;
      })
      .catch(() => {
        setTokens(null, null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

async function request<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (response.status === 401 && !retried && refreshToken) {
    const refreshed = await refreshAccess();
    if (refreshed) return request<T>(path, init, true);
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const message = payload ? JSON.stringify(payload) : `${response.status} ${response.statusText}`;
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const api = {
  login: (username: string, password: string) =>
    request<{ access: string; refresh: string }>("/api/auth/token/", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  me: () => request<User>("/api/auth/me/"),
  register: (data: { username: string; email: string; password: string; role: "VENDOR" | "CUSTOMER" }) =>
    request<User>("/api/auth/register/", { method: "POST", body: JSON.stringify(data) }),
  stores: () => request<Store[]>("/api/stores/"),
  createStore: (data: Pick<Store, "name" | "slug" | "description" | "gstin" | "state_code">) =>
    request<Store>("/api/stores/", { method: "POST", body: JSON.stringify(data) }),
  updateStore: (id: number, data: Pick<Store, "gstin" | "state_code">) =>
    request<Store>(`/api/stores/${id}/`, { method: "PATCH", body: JSON.stringify(data) }),
  products: () => request<Product[]>("/api/products/"),
  saveProduct: (data: ProductInput) => {
    const body = new FormData();
    const fields: (keyof ProductInput)[] = [
      "store",
      "name",
      "sku",
      "price",
      "category",
      "hsn_sac",
      "gst_rate",
      "stock_qty",
      "reorder_threshold",
      "is_active",
      "image_file",
      "image_url",
    ];
    for (const key of fields) {
      const value = data[key];
      if (value === undefined || value === null) continue;
      if (key === "image_file") {
        if (value instanceof File) body.set("image", value);
        continue;
      }
      body.set(key, String(value));
    }
    return request<Product>(data.id ? `/api/products/${data.id}/` : "/api/products/", {
      method: data.id ? "PATCH" : "POST",
      body,
    });
  },
  deleteProduct: (id: number) => request<void>(`/api/products/${id}/`, { method: "DELETE" }),
  orders: () => request<Order[]>("/api/orders/"),
  metrics: () => request<DailyMetric[]>("/api/metrics/"),
  forecast: (storeId: number) =>
    request<ForecastResponse>(`/api/metrics/forecast/?store=${storeId}`),
  alerts: () => request<AnomalyAlert[]>("/api/alerts/"),
  resolveAlert: (id: number, is_resolved: boolean) =>
    request<AnomalyAlert>(`/api/alerts/${id}/`, {
      method: "PATCH",
      body: JSON.stringify({ is_resolved }),
    }),
  checkout: (data: {
    items: { product_id: number; quantity: number }[];
    payment_method: PaymentMethod;
    full_name: string;
    phone: string;
    address_line1: string;
    address_line2: string;
    city: string;
    state_code: string;
    pincode: string;
  }) => request<Order>("/api/checkout/", { method: "POST", body: JSON.stringify(data) }),
  confirmDemoPayment: (id: number) =>
    request<Order>(`/api/orders/${id}/confirm-demo-payment/`, { method: "POST" }),
  updateOrderStatus: (id: number, status: string) =>
    request<Order>(`/api/orders/${id}/status/`, {
      method: "POST",
      body: JSON.stringify({ status }),
    }),
};
