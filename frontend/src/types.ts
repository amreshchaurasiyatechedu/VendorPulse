export type Role = "ADMIN" | "VENDOR" | "CUSTOMER";

export interface User {
  id: number;
  username: string;
  email: string;
  role: Role;
}

export interface Store {
  id: number;
  name: string;
  slug: string;
  description: string;
  gstin: string;
  state_code: string;
}

export interface Product {
  id: number;
  store: number;
  store_name: string;
  sku: string;
  name: string;
  category: string;
  hsn_sac: string;
  gst_rate: string;
  price: string;
  image: string | null;
  image_url: string;
  stock_qty: number;
  reorder_threshold: number;
  is_active: boolean;
  currency: "INR";
}

export interface ProductInput {
  id?: number;
  store: number;
  name: string;
  sku: string;
  price: string;
  category?: string;
  hsn_sac?: string;
  gst_rate?: string;
  image_file?: File | null;
  image_url?: string;
  stock_qty?: number;
  reorder_threshold?: number;
  is_active?: boolean;
}

export interface OrderItem {
  id: number;
  product: number;
  product_name: string;
  quantity: number;
  unit_price: string;
  hsn_sac: string;
  gst_rate: string;
  gst_amount: string;
  currency: "INR";
}

export type PaymentMethod = "UPI" | "NETBANKING" | "CARD" | "COD";
export type PaymentStatus = "PENDING" | "PAID" | "COD_PENDING" | "COD_COLLECTED";

export interface GstBreakdown {
  rate: string;
  taxable_value: string;
  cgst: string;
  sgst: string;
  igst: string;
}

export interface Order {
  id: number;
  store: number;
  store_name: string;
  store_gstin: string;
  store_state_code: string;
  status: string;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_provider: string;
  payment_reference: string;
  payment_intent_url: string;
  full_name: string;
  phone: string;
  address_line1: string;
  address_line2: string;
  city: string;
  state_code: string;
  pincode: string;
  subtotal: string;
  gst_total: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  gst_breakdown: GstBreakdown[];
  platform_commission: string | null;
  commission_percent: string | null;
  vendor_payout: string | null;
  total: string;
  currency: "INR";
  created_at: string;
  items: OrderItem[];
}

export interface DailyMetric {
  id: number;
  store: number;
  date: string;
  revenue: string;
  orders_count: number;
  currency: "INR";
}

export interface AnomalyAlert {
  id: number;
  store: number;
  date: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
  reason: string;
  value: string | null;
  is_resolved: boolean;
  currency: "INR";
}

export interface ForecastPoint {
  date: string;
  estimate: number;
  lower: number;
  upper: number;
}

export interface ForecastResponse {
  store_id: number;
  currency: "INR";
  forecast: { forecast: ForecastPoint[] } | ForecastPoint[];
  anomalies: unknown;
  available: boolean;
}
