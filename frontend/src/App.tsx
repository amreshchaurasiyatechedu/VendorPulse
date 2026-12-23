import { FormEvent, Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { api, setTokens } from "./api";
import type {
  AnomalyAlert,
  DailyMetric,
  ForecastPoint,
  Order,
  PaymentMethod,
  Product,
  Store,
  User,
} from "./types";

type Section = "Overview" | "Inventory" | "Orders" | "Storefront";

const money = (value: string | number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(value) || 0);

const indiaDateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
const indiaDate = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});

function formatDate(value: string, withTime = false) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00+05:30`)
    : new Date(value);
  return (withTime ? indiaDateTime : indiaDate).format(date);
}

const stateCodes = [
  ["01", "Jammu and Kashmir"], ["02", "Himachal Pradesh"], ["03", "Punjab"],
  ["04", "Chandigarh"], ["05", "Uttarakhand"], ["06", "Haryana"], ["07", "Delhi"],
  ["08", "Rajasthan"], ["09", "Uttar Pradesh"], ["10", "Bihar"], ["11", "Sikkim"],
  ["12", "Arunachal Pradesh"], ["13", "Nagaland"], ["14", "Manipur"], ["15", "Mizoram"],
  ["16", "Tripura"], ["17", "Meghalaya"], ["18", "Assam"], ["19", "West Bengal"],
  ["20", "Jharkhand"], ["21", "Odisha"], ["22", "Chhattisgarh"], ["23", "Madhya Pradesh"],
  ["24", "Gujarat"], ["25", "Daman and Diu"], ["26", "Dadra and Nagar Haveli"],
  ["27", "Maharashtra"], ["28", "Andhra Pradesh (legacy)"], ["29", "Karnataka"],
  ["30", "Goa"], ["31", "Lakshadweep"], ["32", "Kerala"], ["33", "Tamil Nadu"],
  ["34", "Puducherry"], ["35", "Andaman and Nicobar Islands"], ["36", "Telangana"],
  ["37", "Andhra Pradesh"], ["38", "Ladakh"],
] as const;
const alphabeticalStateCodes = [...stateCodes].sort((left, right) =>
  left[1].localeCompare(right[1], "en-IN"),
);

function Icon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    grid: "M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z",
    box: "M4 7 12 3l8 4v10l-8 4-8-4z M4 7l8 4 8-4 M12 11v10",
    orders: "M5 4h14v17H5z M8 8h8 M8 12h8 M8 16h5",
    shop: "M3 10h18l-2-6H5z M5 10v10h14V10 M9 20v-6h6v6",
    arrow: "M5 12h14 M13 6l6 6-6 6",
  };
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name] ?? paths.grid} />
    </svg>
  );
}

function AuthScreen({ onAuth }: { onAuth: (user: User) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const username = String(form.get("username"));
    const password = String(form.get("password"));
    try {
      if (mode === "register") {
        await api.register({
          username,
          password,
          email: String(form.get("email")),
          role: String(form.get("role")) as "VENDOR" | "CUSTOMER",
        });
      }
      const tokens = await api.login(username, password);
      setTokens(tokens.access, tokens.refresh);
      const user = await api.me();
      onAuth(user);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-5">
      <form onSubmit={submit} className="w-full max-w-[410px] rounded-2xl border border-line bg-white p-8 shadow-card">
        <Brand />
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        <p className="mt-2 text-sm text-muted">{mode === "login" ? "Sign in to your VendorPulse workspace." : "Start selling or shop with VendorPulse."}</p>
        <div className="mt-6 space-y-4">
          <label className="field-label">Username<input name="username" required autoComplete="username" className="input-control" /></label>
          {mode === "register" && <>
            <label className="field-label">Email<input name="email" type="email" required className="input-control" /></label>
            <label className="field-label">Account type<select name="role" className="input-control"><option value="VENDOR">Vendor</option><option value="CUSTOMER">Customer</option></select></label>
          </>}
          <label className="field-label">Password<input name="password" type="password" minLength={8} required autoComplete={mode === "login" ? "current-password" : "new-password"} className="input-control" /></label>
        </div>
        {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
        <button disabled={busy} className="mt-6 w-full rounded-lg bg-ink px-4 py-3 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60">{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        <p className="mt-5 text-center text-sm text-muted">{mode === "login" ? "New here?" : "Already have an account?"}{" "}
          <button type="button" className="font-semibold text-teal" onClick={() => setMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "Create an account" : "Sign in"}</button>
        </p>
      </form>
    </main>
  );
}

function Brand() {
  return <img src="/vendorpulse-logo.svg" alt="VendorPulse" className="h-10 w-auto" />;
}

function ImageArtwork({ src, alt, className }: { src: string | null; alt: string; className: string }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  if (!src || failed) {
    return <div role="img" aria-label={alt} className={`grid place-items-center bg-gradient-to-br from-teal/10 to-indigo-50 text-3xl text-teal ${className}`}>◈</div>;
  }
  return <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`object-cover ${className}`} />;
}

function StatCard({ label, value, note, accent }: { label: string; value: string; note: string; accent: string }) {
  return <article className="rounded-xl border border-line bg-white p-5 shadow-card"><div className="flex items-start justify-between"><p className="text-sm font-medium text-muted">{label}</p><span className={`rounded-md px-2 py-1 text-[11px] font-semibold ${accent}`}>{note}</span></div><p className="mt-4 text-[26px] font-semibold tracking-tight">{value}</p></article>;
}

function SalesChart({ metrics, forecast }: { metrics: DailyMetric[]; forecast: ForecastPoint[] }) {
  const historical = metrics.slice(-14);
  const future = forecast.slice(0, 7);
  const values = [...historical.map((metric) => Number(metric.revenue)), ...future.map((point) => point.estimate)];
  const max = Math.max(1, ...values, ...future.map((point) => point.upper));
  const pointAt = (index: number, value: number) =>
    `${(index / Math.max(1, values.length - 1)) * 100},${94 - (Math.max(0, value) / max) * 78}`;
  const historicalLine = historical
    .map((metric, index) => pointAt(index, Number(metric.revenue)))
    .join(" ");
  const forecastValues = [
    ...(historical.length ? [pointAt(historical.length - 1, Number(historical[historical.length - 1].revenue))] : []),
    ...future.map((point, index) => pointAt(historical.length + index, point.estimate)),
  ];
  const forecastLine = forecastValues.join(" ");
  const confidenceArea = future.length
    ? [
        ...future.map((point, index) => pointAt(historical.length + index, point.upper)),
      ...future.map((point, index) => pointAt(historical.length + index, point.lower)).reverse(),
      ].join(" ")
    : "";
  return <section className="rounded-xl border border-line bg-white p-5 shadow-card">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Revenue performance</h2><p className="mt-1 text-xs text-muted">Daily sales and 7-day forecast · INR</p></div><div className="text-right text-xs"><p className="font-semibold">{historical.length ? money(historical[historical.length - 1].revenue) : "—"}</p><p className="mt-1 text-[10px] text-muted">{historical.length ? `Latest · ${formatDate(historical[historical.length - 1].date)}` : "No recorded sales"}</p></div></div>
    <div className="mt-7 h-52 w-full">
      {values.length ? <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible">
        {[20, 45, 70, 95].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="#edf0f5" strokeDasharray="1.4 1.4" />)}
        {confidenceArea && <polygon points={confidenceArea} fill="#7c83df" fillOpacity=".12" />}
        {historicalLine && <polyline fill="none" stroke="#0f9f8f" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" points={historicalLine} />}
        {future.length > 0 && <polyline fill="none" stroke="#777fd2" strokeWidth="1.5" strokeDasharray="5 3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" points={forecastLine} />}
      </svg> : <div className="grid h-full place-items-center rounded-lg bg-slate-50 text-sm text-muted">Sales history will appear after your first orders.</div>}
    </div>
    <div className="mt-3 flex justify-between text-[10px] text-muted"><span>{historical[0] ? formatDate(historical[0].date) : "No data"}</span><span>{indiaDate.format(new Date())} · IST</span><span>Forecast →</span></div>
  </section>;
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [section, setSection] = useState<Section>("Overview");
  const [stores, setStores] = useState<Store[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [metrics, setMetrics] = useState<DailyMetric[]>([]);
  const [alerts, setAlerts] = useState<AnomalyAlert[]>([]);
  const [forecast, setForecast] = useState<ForecastPoint[]>([]);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [checkoutResult, setCheckoutResult] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const [nextStores, nextProducts, nextOrders, nextMetrics, nextAlerts] = await Promise.all([
        api.stores(), api.products(), api.orders(), api.metrics(), api.alerts(),
      ]);
      setStores(nextStores);
      setProducts(nextProducts);
      setOrders(nextOrders);
      setMetrics(nextMetrics);
      setAlerts(nextAlerts);
      if (nextStores[0] && (user.role === "VENDOR" || user.role === "ADMIN")) {
        const result = await api.forecast(nextStores[0].id);
        const payload = result.forecast;
        setForecast(Array.isArray(payload) ? payload : payload.forecast ?? []);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load workspace data.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!localStorage.getItem("vp_access")) return;
    api.me().then(setUser).catch(() => setTokens(null, null));
  }, []);
  useEffect(() => {
    if (!imagePreview?.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);
  useEffect(() => { void loadData(); }, [loadData]);

  const revenue = useMemo(() => metrics.reduce((sum, metric) => sum + Number(metric.revenue), 0), [metrics]);
  const vendorPayouts = useMemo(
    () => orders.reduce((sum, order) => sum + Number(order.vendor_payout ?? 0), 0),
    [orders],
  );
  const openAlerts = alerts.filter((alert) => !alert.is_resolved);
  const lowStock = products.filter((product) => product.stock_qty <= product.reorder_threshold).length;
  const cartSubtotal = Object.entries(cart).reduce((sum, [id, quantity]) => {
    const product = products.find((item) => item.id === Number(id));
    return sum + Number(product?.price ?? 0) * quantity;
  }, 0);
  const cartGst = Object.entries(cart).reduce((sum, [id, quantity]) => {
    const product = products.find((item) => item.id === Number(id));
    const taxable = Number(product?.price ?? 0) * quantity;
    return sum + Math.round(taxable * Number(product?.gst_rate ?? 0)) / 100;
  }, 0);
  const cartTotal = Math.round((cartSubtotal + cartGst) * 100) / 100;

  if (!user) return <AuthScreen onAuth={setUser} />;

  async function refresh() { await loadData(); }
  async function createStore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api.createStore({
        name: String(form.get("name")),
        slug: String(form.get("slug")),
        description: String(form.get("description")),
        gstin: String(form.get("gstin")).trim().toUpperCase(),
        state_code: String(form.get("state_code")),
      });
      setNotice("Store created."); await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Store creation failed."); }
  }
  async function updateStore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stores[0]) return;
    const form = new FormData(event.currentTarget);
    try {
      await api.updateStore(stores[0].id, {
        gstin: String(form.get("gstin")).trim().toUpperCase(),
        state_code: String(form.get("state_code")),
      });
      setNotice("Business tax details saved.");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update business details.");
    }
  }
  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stores[0]) { setError("Create a store before adding inventory."); return; }
    const formElement = event.currentTarget;
    const form = new FormData(event.currentTarget);
    const imageFile = form.get("image");
    const imageUrl = String(form.get("image_url") ?? "").trim();
    if (imageFile instanceof File && imageFile.size > 5 * 1024 * 1024) {
      setError("Product images must be 5 MB or smaller.");
      return;
    }
    if (imageFile instanceof File && imageFile.size > 0 && imageUrl) {
      setError("Choose either an image file or an image URL, not both.");
      return;
    }
    try {
      await api.saveProduct({
        name: String(form.get("name")), sku: String(form.get("sku")),
        category: String(form.get("category")), hsn_sac: String(form.get("hsn_sac")),
        gst_rate: String(form.get("gst_rate")), price: String(form.get("price")),
        stock_qty: Number(form.get("stock_qty")), reorder_threshold: Number(form.get("reorder_threshold")),
        store: stores[0].id, is_active: true,
        image_file: imageFile instanceof File && imageFile.size > 0 ? imageFile : null,
        image_url: imageUrl,
      });
      formElement.reset(); setImagePreview(null); setNotice("Product saved."); await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Product save failed."); }
  }
  function addToCart(product: Product) {
    if ((cart[product.id] ?? 0) >= product.stock_qty) {
      setError("Your cart already has all available stock for this product.");
      return;
    }
    const hasOtherStore = Object.entries(cart).some(([id, quantity]) =>
      quantity > 0 && products.find((item) => item.id === Number(id))?.store !== product.store
    );
    if (hasOtherStore) {
      setError("A checkout can include products from one store at a time.");
      return;
    }
    setError("");
    setCart((current) => ({ ...current, [product.id]: (current[product.id] ?? 0) + 1 }));
  }
  function changeCart(productId: number, amount: number) {
    setCart((current) => {
      const quantity = (current[productId] ?? 0) + amount;
      if (quantity <= 0) {
        const next = { ...current };
        delete next[productId];
        return next;
      }
      return { ...current, [productId]: quantity };
    });
  }
  async function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const items = Object.entries(cart).filter(([, quantity]) => quantity > 0).map(([product_id, quantity]) => ({ product_id: Number(product_id), quantity }));
      if (!items.length) return;
      const order = await api.checkout({
        items,
        payment_method: String(form.get("payment_method")) as PaymentMethod,
        full_name: String(form.get("full_name")).trim(),
        phone: String(form.get("phone")).trim(),
        address_line1: String(form.get("address_line1")).trim(),
        address_line2: String(form.get("address_line2")).trim(),
        city: String(form.get("city")).trim(),
        state_code: String(form.get("state_code")),
        pincode: String(form.get("pincode")).trim(),
      });
      setCart({});
      setCheckoutResult(order);
      setNotice(`Order #${order.id} placed. ${order.payment_status === "COD_PENDING" ? "Pay cash on delivery." : "Payment is pending demo confirmation."}`);
      await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Checkout failed."); }
  }
  function signOut() { setTokens(null, null); setUser(null); }

  const nav: { name: Section; icon: string }[] = [
    { name: "Overview", icon: "grid" }, { name: "Inventory", icon: "box" },
    { name: "Orders", icon: "orders" }, { name: "Storefront", icon: "shop" },
  ];

  return <div className="min-h-screen bg-canvas text-ink">
    <aside className="fixed inset-y-0 left-0 z-10 hidden w-[238px] border-r border-line bg-white px-4 py-6 lg:block">
      <Brand />
      <p className="mb-3 mt-10 px-3 text-[10px] font-semibold uppercase tracking-[.13em] text-slate-400">Workspace</p>
      <nav className="space-y-1">{nav.map((item) => <button key={item.name} onClick={() => setSection(item.name)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium transition ${section === item.name ? "bg-teal/10 text-teal" : "text-slate-500 hover:bg-slate-50 hover:text-ink"}`}><Icon name={item.icon} />{item.name}{item.name === "Orders" && <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[10px]">{orders.length}</span>}</button>)}</nav>
      <div className="absolute bottom-5 left-4 right-4 rounded-xl bg-slate-50 p-3"><p className="truncate text-sm font-semibold">{stores[0]?.name ?? user.username}</p><p className="mt-1 text-[11px] text-muted">{user.role.toLowerCase()} account</p><button className="mt-3 text-xs font-medium text-muted hover:text-ink" onClick={signOut}>Sign out</button></div>
    </aside>
    <div className="lg:pl-[238px]">
      <header className="sticky top-0 z-[5] flex h-[68px] items-center justify-between border-b border-line bg-white/90 px-5 backdrop-blur md:px-8">
        <div><p className="text-sm font-semibold">{section}</p><p className="mt-0.5 hidden text-[11px] text-muted sm:block">Good to see you, {user.username}</p></div>
        <div className="flex items-center gap-3"><button onClick={refresh} className="rounded-lg border border-line px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50">{loading ? "Refreshing…" : "Refresh"}</button><div className="grid h-8 w-8 place-items-center rounded-full bg-teal/10 text-xs font-semibold text-teal">{user.username.slice(0, 1).toUpperCase()}</div></div>
      </header>
      <main className="mx-auto max-w-[1400px] px-5 py-7 md:px-8">
        {error && <div role="alert" className="mb-5 flex items-center justify-between rounded-lg border border-rose-100 bg-rose-50 px-4 py-3 text-xs text-rose-700">{error}<button onClick={() => setError("")}>×</button></div>}
        {notice && <div className="mb-5 flex items-center justify-between rounded-lg border border-emerald-100 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">{notice}<button onClick={() => setNotice("")}>×</button></div>}
        {section === "Overview" && <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-[22px] font-semibold tracking-tight">Business overview</h1><p className="mt-1 text-sm text-muted">Your commerce performance at a glance.</p></div><span className="rounded-lg border border-line bg-white px-3 py-2 text-xs text-slate-500">Last 90 days</span></div>
          {(user.role === "VENDOR" || user.role === "ADMIN") && stores.length === 0 && <form onSubmit={createStore} className="grid gap-3 rounded-xl border border-line bg-white p-5 sm:grid-cols-2 xl:grid-cols-3"><div className="sm:col-span-2 xl:col-span-3"><h2 className="font-semibold">Set up your store</h2><p className="mt-1 text-xs text-muted">Add your business state and optional GSTIN before listing products.</p></div><input name="name" required placeholder="Store name" className="input-control" /><input name="slug" required placeholder="unique-store-slug" className="input-control" /><select name="state_code" required defaultValue="" className="input-control"><option value="" disabled>Business state / UT</option>{alphabeticalStateCodes.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select><input name="gstin" maxLength={15} pattern="[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z]Z[0-9A-Za-z]" placeholder="GSTIN (optional)" className="input-control uppercase" /><input name="description" placeholder="Store description" className="input-control" /><button className="rounded-lg bg-ink px-4 py-2 text-sm text-white">Create store</button></form>}
          {user.role === "VENDOR" && stores[0] && <form key={stores[0].id} onSubmit={updateStore} className="grid gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end"><div><p className="text-xs font-semibold">Business tax details</p><p className="mt-1 text-[10px] text-muted">Used for estimated GST invoices</p></div><select name="state_code" required defaultValue={stores[0].state_code} className="input-control sm:mt-0"><option value="" disabled>Business state / UT</option>{alphabeticalStateCodes.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select><div className="flex items-end gap-3"><input name="gstin" maxLength={15} pattern="[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z]Z[0-9A-Za-z]" defaultValue={stores[0].gstin} placeholder="GSTIN (optional)" className="input-control uppercase sm:mt-0" /><button className="shrink-0 rounded-lg bg-ink px-4 py-3 text-xs text-white">Save tax details</button></div></form>}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"><StatCard label="Total revenue" value={money(revenue)} note="Gross · INR" accent="bg-emerald-50 text-emerald-700" /><StatCard label="Vendor payout" value={money(vendorPayouts)} note="Excl. GST" accent="bg-teal/10 text-teal" /><StatCard label="Orders" value={String(orders.length)} note="All time" accent="bg-indigo-50 text-indigo-600" /><StatCard label="Active products" value={String(products.filter((product) => product.is_active).length)} note={`${lowStock} low stock`} accent="bg-amber-50 text-amber-700" /><StatCard label="Open alerts" value={String(openAlerts.length)} note="Needs review" accent="bg-rose-50 text-rose-600" /></div>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(290px,1fr)]"><SalesChart metrics={metrics} forecast={forecast} /><section className="rounded-xl border border-line bg-white p-5 shadow-card"><div className="flex items-start justify-between"><div><h2 className="font-semibold">Anomaly alerts</h2><p className="mt-1 text-xs text-muted">Signals that may need attention</p></div><span className="rounded-md bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-600">{openAlerts.length} open</span></div><AlertList alerts={openAlerts.slice(0, 4)} onResolve={async (alert) => { try { await api.resolveAlert(alert.id, true); await refresh(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not resolve alert."); } }} /><button onClick={() => setSection("Orders")} className="mt-4 flex items-center gap-1 text-xs font-semibold text-teal">View order activity <Icon name="arrow" /></button></section></div>
        </div>}
        {section === "Inventory" && <div className="space-y-5">
          <div><h1 className="text-[22px] font-semibold tracking-tight">Inventory</h1><p className="mt-1 text-sm text-muted">Manage product details, HSN/SAC codes, GST rates and stock.</p></div>
          {user.role === "CUSTOMER" ? <p className="rounded-xl border border-line bg-white p-5 text-sm text-muted">Inventory management is available to vendor accounts. Browse products in the Storefront.</p> : user.role === "VENDOR" && stores.length === 0 ? <p className="rounded-xl border border-line bg-white p-5 text-sm text-muted">Create a store from the Overview page to manage products.</p> : stores.length === 0 ? <p className="rounded-xl border border-line bg-white p-5 text-sm text-muted">Create a store before adding inventory.</p> : <>
            <form onSubmit={saveProduct} className="grid gap-3 rounded-xl border border-line bg-white p-5 sm:grid-cols-2 xl:grid-cols-4">
              <input name="name" required placeholder="Product name" className="input-control" />
              <input name="sku" required placeholder="SKU" className="input-control" />
              <input name="category" placeholder="Category" className="input-control" />
              <input name="price" type="number" step="0.01" min="0" required placeholder="Base price (₹)" className="input-control" />
              <input name="hsn_sac" pattern="[0-9]{4,8}" maxLength={8} placeholder="HSN/SAC (4–8 digits)" className="input-control" />
              <select name="gst_rate" defaultValue="0.00" className="input-control"><option value="0.00">GST 0%</option><option value="5.00">GST 5%</option><option value="12.00">GST 12%</option><option value="18.00">GST 18%</option><option value="28.00">GST 28%</option></select>
              <input name="stock_qty" type="number" min="0" defaultValue="0" placeholder="Quantity" className="input-control" />
              <input name="reorder_threshold" type="number" min="0" defaultValue="5" placeholder="Reorder threshold" className="input-control" />
              <label className="field-label">Upload image from device
                <input name="image" type="file" accept="image/png,image/jpeg,image/webp" className="input-control file:mr-3 file:rounded file:border-0 file:bg-teal/10 file:px-2 file:py-1 file:text-xs file:font-medium file:text-teal" onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  setImagePreview(file ? URL.createObjectURL(file) : null);
                }} />
              </label>
              <label className="field-label">Or add an image URL
                <input name="image_url" type="url" maxLength={500} placeholder="https://example.com/product.jpg" className="input-control" onChange={(event) => {
                  const fileInput = event.currentTarget.form?.elements.namedItem("image");
                  if (!(fileInput instanceof HTMLInputElement) || !fileInput.files?.length) {
                    setImagePreview(event.currentTarget.value || null);
                  }
                }} />
              </label>
              {imagePreview && <ImageArtwork src={imagePreview} alt="Product image preview" className="h-20 w-20 rounded-lg" />}
              <button className="self-end rounded-lg bg-ink px-4 py-3 text-sm text-white">Add product</button>
              <p className="text-[11px] leading-5 text-muted sm:col-span-2 xl:col-span-4">Choose a PNG, JPEG or WebP up to 5 MB, or provide a direct image URL. Choose one image source. GST rates should follow your tax advisor's HSN classification.</p>
            </form>
            <ProductTable products={products} onDelete={async (id) => { try { await api.deleteProduct(id); await refresh(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not delete product."); } }} onStockChange={async (product, quantity) => { try { await api.saveProduct({ id: product.id, store: product.store, name: product.name, sku: product.sku, price: product.price, category: product.category, hsn_sac: product.hsn_sac, gst_rate: product.gst_rate, stock_qty: quantity, reorder_threshold: product.reorder_threshold, is_active: product.is_active }); await refresh(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update stock."); } }} />
          </>}
        </div>}
        {section === "Orders" && <div className="space-y-5"><div><h1 className="text-[22px] font-semibold tracking-tight">Orders</h1><p className="mt-1 text-sm text-muted">View invoices, payment state and vendor fulfilment.</p></div><div className="overflow-x-auto rounded-xl border border-line bg-white shadow-card"><OrderTable orders={orders} role={user.role} onRefresh={refresh} onError={setError} onPaymentConfirmed={(order) => { setCheckoutResult((current) => current?.id === order.id ? order : current); setNotice(`Demo payment confirmed for order #${order.id}.`); }} /></div></div>}
        {section === "Storefront" && <div className="space-y-5">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight">Storefront</h1>
            <p className="mt-1 text-sm text-muted">Shop in INR with GST estimates and Indian delivery details.</p>
          </div>
          {checkoutResult && <section className="rounded-xl border border-teal/20 bg-teal/5 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Order #{checkoutResult.id} · {checkoutResult.payment_status.replace(/_/g, " ")}</h2>
                <p className="mt-1 text-xs text-muted">Demo payment reference: {checkoutResult.payment_reference}</p>
                {checkoutResult.payment_intent_url && <a className="mt-2 inline-block text-xs font-semibold text-teal underline" href={checkoutResult.payment_intent_url}>Open simulated UPI intent</a>}
              </div>
              <button onClick={() => setCheckoutResult(null)} className="text-xs text-muted">Dismiss</button>
            </div>
            <p className="mt-2 text-xs text-muted">Demo only: no money was collected. Use Orders to simulate payment confirmation.</p>
          </section>}
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="grid content-start gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {products.filter((product) => product.is_active && product.stock_qty > 0).map((product) => <article key={product.id} className="rounded-xl border border-line bg-white p-4 shadow-card">
                <ImageArtwork src={product.image || product.image_url} alt={product.name} className="h-32 w-full rounded-lg" />
                <p className="mt-4 text-[10px] font-semibold uppercase tracking-wider text-teal">{product.category || "Featured"}</p>
                <h2 className="mt-1 font-semibold">{product.name}</h2>
                <p className="mt-1 text-xs text-muted">{product.store_name} · {product.stock_qty} in stock</p>
                <div className="mt-4 flex items-center justify-between gap-2">
                  <div><span className="font-semibold">{money(product.price)}</span><p className="mt-0.5 text-[10px] text-muted">Base · GST {Number(product.gst_rate)}% extra</p></div>
                  <button onClick={() => addToCart(product)} className="rounded-lg bg-ink px-3 py-2 text-xs font-medium text-white">Add to cart</button>
                </div>
              </article>)}
              {products.every((product) => !product.is_active || product.stock_qty === 0) && <p className="rounded-xl border border-line bg-white p-8 text-sm text-muted sm:col-span-2">No products are available right now. Please check back soon.</p>}
            </div>
            <form onSubmit={checkout} className="h-fit space-y-4 rounded-xl border border-line bg-white p-5 shadow-card">
              <div><h2 className="font-semibold">Cart & checkout</h2><p className="mt-1 text-xs text-muted">One store per order · Indian delivery address</p></div>
              <div className="space-y-3">
                {Object.entries(cart).filter(([, quantity]) => quantity > 0).map(([id, quantity]) => {
                  const product = products.find((item) => item.id === Number(id));
                  return product ? <div key={id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 flex-1 truncate">{product.name}<span className="block text-[10px] text-muted">{quantity} × {money(product.price)}</span></span>
                    <div className="flex items-center gap-2">
                      <button type="button" aria-label={`Remove one ${product.name}`} onClick={() => changeCart(product.id, -1)} className="grid h-6 w-6 place-items-center rounded border border-line">−</button>
                      <span>{quantity}</span>
                      <button type="button" aria-label={`Add one ${product.name}`} onClick={() => addToCart(product)} className="grid h-6 w-6 place-items-center rounded border border-line">+</button>
                    </div>
                  </div> : null;
                })}
                {!Object.values(cart).some(Boolean) && <p className="text-xs text-muted">Your cart is empty.</p>}
              </div>
              <div className="space-y-2 border-t border-line pt-3 text-xs">
                <div className="flex justify-between"><span className="text-muted">Subtotal</span><span>{money(cartSubtotal)}</span></div>
                <div className="flex justify-between"><span className="text-muted">Estimated GST</span><span>{money(cartGst)}</span></div>
                <div className="flex justify-between border-t border-line pt-2 text-sm font-semibold"><span>Estimated total</span><span>{money(cartTotal)}</span></div>
              </div>
              {user.role === "CUSTOMER" ? <>
                <div className="space-y-3 border-t border-line pt-4">
                  <p className="text-xs font-semibold">Delivery details</p>
                  <input name="full_name" required maxLength={150} autoComplete="name" placeholder="Full name" className="input-control" />
                  <input name="phone" required type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" pattern="(\+91[\s-]?)?[6-9][0-9]{9}" className="input-control" />
                  <input name="address_line1" required maxLength={250} autoComplete="address-line1" placeholder="Address line 1" className="input-control" />
                  <input name="address_line2" maxLength={250} autoComplete="address-line2" placeholder="Address line 2 (optional)" className="input-control" />
                  <div className="grid grid-cols-2 gap-3">
                    <input name="city" required maxLength={100} autoComplete="address-level2" placeholder="City" className="input-control" />
                    <input name="pincode" required inputMode="numeric" autoComplete="postal-code" placeholder="6-digit PIN" pattern="[1-9][0-9]{5}" maxLength={6} className="input-control" />
                  </div>
                  <select name="state_code" required defaultValue="" autoComplete="address-level1" className="input-control"><option value="" disabled>Delivery state / UT</option>{alphabeticalStateCodes.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select>
                </div>
                <label className="field-label">Payment option
                  <select name="payment_method" defaultValue="UPI" className="input-control">
                    <option value="UPI">UPI · demo intent</option>
                    <option value="NETBANKING">NetBanking · demo</option>
                    <option value="CARD">Card · demo (no card data)</option>
                    <option value="COD">Cash on delivery</option>
                  </select>
                </label>
                <p className="text-[10px] leading-4 text-muted">Payments are simulated. No card details are requested or stored; COD is marked due until delivery.</p>
                <button type="submit" disabled={!Object.values(cart).some(Boolean)} className="w-full rounded-lg bg-teal px-4 py-3 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40">Place demo order · {money(cartTotal)}</button>
              </> : <div className="rounded-lg bg-slate-50 p-3 text-xs leading-5 text-muted">Sign in with a customer account to enter delivery details and place an order. Payment is demo-only.</div>}
            </form>
          </div>
        </div>}
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-line bg-white px-2 py-2 lg:hidden">{nav.map((item) => <button key={item.name} onClick={() => setSection(item.name)} className={`grid justify-items-center gap-1 py-1 text-[9px] ${section === item.name ? "text-teal" : "text-muted"}`}><Icon name={item.icon} />{item.name}</button>)}</nav>
    </div>
  </div>;
}

function AlertList({ alerts, onResolve }: { alerts: AnomalyAlert[]; onResolve: (alert: AnomalyAlert) => void }) {
  if (!alerts.length) return <p className="mt-7 rounded-lg bg-slate-50 px-3 py-5 text-center text-xs text-muted">You're all caught up. No open alerts.</p>;
  return <div className="mt-4 divide-y divide-line">{alerts.map((alert) => <div key={alert.id} className="flex items-start gap-3 py-3"><span className={`mt-0.5 rounded px-1.5 py-1 text-[9px] font-bold ${alert.severity === "HIGH" ? "bg-rose-50 text-rose-600" : alert.severity === "MEDIUM" ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-600"}`}>{alert.severity}</span><div className="min-w-0 flex-1"><p className="text-xs leading-5 text-slate-700">{alert.reason}</p><p className="mt-1 text-[10px] text-muted">{formatDate(alert.date)}</p></div><button title="Resolve alert" onClick={() => void onResolve(alert)} className="text-xs text-muted hover:text-teal">✓</button></div>)}</div>;
}

function ProductTable({ products, onDelete, onStockChange }: { products: Product[]; onDelete: (id: number) => void; onStockChange: (product: Product, quantity: number) => void }) {
  return <div className="overflow-x-auto rounded-xl border border-line bg-white shadow-card"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-muted"><tr>{["Product", "SKU", "HSN/SAC", "GST", "Price", "Stock", "Status", ""].map((head) => <th key={head} className="px-4 py-3 font-semibold">{head}</th>)}</tr></thead><tbody className="divide-y divide-line">{products.map((product) => <tr key={product.id}><td className="px-4 py-3 font-medium"><div className="flex items-center gap-3"><ImageArtwork src={product.image || product.image_url} alt={product.name} className="h-10 w-10 shrink-0 rounded-md" /><span>{product.name}<span className="block text-[10px] text-muted">{product.category || "—"}</span></span></div></td><td className="px-4 py-3 text-xs text-muted">{product.sku}</td><td className="px-4 py-3 text-xs text-muted">{product.hsn_sac || "—"}</td><td className="px-4 py-3 text-xs">{Number(product.gst_rate)}%</td><td className="px-4 py-3">{money(product.price)}</td><td className="px-4 py-3"><input aria-label={`${product.name} stock`} type="number" min="0" defaultValue={product.stock_qty} onBlur={(event) => { const quantity = Number(event.currentTarget.value); if (quantity !== product.stock_qty) void onStockChange(product, quantity); }} className="w-16 rounded border border-line px-2 py-1 text-xs" /><span className="ml-2 text-[10px] text-muted">threshold {product.reorder_threshold}</span></td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-medium ${product.stock_qty <= product.reorder_threshold ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{product.stock_qty <= product.reorder_threshold ? "Low stock" : "In stock"}</span></td><td className="px-4 py-3"><button onClick={() => void onDelete(product.id)} className="text-xs text-rose-500 hover:text-rose-700">Delete</button></td></tr>)}</tbody></table>{products.length === 0 && <p className="p-8 text-center text-sm text-muted">No products yet. Add your first product above.</p>}</div>;
}

const statusTransitions: Record<string, string> = {
  PLACED: "PROCESSING",
  PAID: "PROCESSING",
  PROCESSING: "SHIPPED",
  SHIPPED: "DELIVERED",
};

function OrderTable({
  orders,
  role,
  onRefresh,
  onError,
  onPaymentConfirmed,
}: {
  orders: Order[];
  role: User["role"];
  onRefresh: () => Promise<void>;
  onError: (message: string) => void;
  onPaymentConfirmed: (order: Order) => void;
}) {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const isOperator = role === "VENDOR" || role === "ADMIN";

  async function confirmDemoPayment(order: Order) {
    try {
      const confirmed = await api.confirmDemoPayment(order.id);
      onPaymentConfirmed(confirmed);
      await onRefresh();
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : "Could not confirm demo payment.");
    }
  }

  async function advanceOrder(order: Order) {
    const nextStatus = statusTransitions[order.status];
    if (!nextStatus) return;
    try {
      await api.updateOrderStatus(order.id, nextStatus);
      await onRefresh();
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : "Could not update order status.");
    }
  }

  return <table className="w-full min-w-[860px] text-left text-sm">
    <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-muted">
      <tr>{["Order", "Store", "Items", "Created (IST)", "Payment", "Fulfilment", "Total", ""].map((head) => <th key={head} className="px-4 py-3 font-semibold">{head}</th>)}</tr>
    </thead>
    <tbody className="divide-y divide-line">
      {orders.map((order) => <Fragment key={order.id}>
        <tr>
          <td className="px-4 py-4 font-medium">#{order.id}</td>
          <td className="px-4 py-4">{order.store_name}</td>
          <td className="max-w-48 truncate px-4 py-4 text-xs text-muted">{order.items.map((item) => `${item.product_name} ×${item.quantity}`).join(", ")}</td>
          <td className="px-4 py-4 text-xs text-muted">{formatDate(order.created_at, true)}</td>
          <td className="px-4 py-4"><span className={`rounded-full px-2 py-1 text-[10px] font-medium ${order.payment_status === "PAID" || order.payment_status === "COD_COLLECTED" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{order.payment_status.replace(/_/g, " ")}</span></td>
          <td className="px-4 py-4 text-xs">{order.status.replace(/_/g, " ")}</td>
          <td className="px-4 py-4 font-semibold">{money(order.total)}</td>
          <td className="px-4 py-4">
            <div className="flex items-center gap-2">
              <button onClick={() => setExpandedId(expandedId === order.id ? null : order.id)} className="text-xs font-medium text-teal">{expandedId === order.id ? "Close invoice" : "Invoice"}</button>
              {role === "CUSTOMER" && order.payment_status === "PENDING" && <button onClick={() => void confirmDemoPayment(order)} className="rounded bg-teal/10 px-2 py-1 text-[10px] font-semibold text-teal">Simulate payment</button>}
              {isOperator && statusTransitions[order.status] && (order.payment_status !== "PENDING" || statusTransitions[order.status] !== "PROCESSING") && <button onClick={() => void advanceOrder(order)} className="rounded bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">Mark {statusTransitions[order.status].toLowerCase()}</button>}
            </div>
          </td>
        </tr>
        {expandedId === order.id && <tr>
          <td colSpan={8} className="bg-slate-50/70 px-5 py-5">
            <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
              <div>
                <h3 className="text-sm font-semibold">Invoice · #{order.id}</h3>
                <p className="mt-1 text-xs text-muted">{order.store_name}{order.store_gstin ? ` · GSTIN ${order.store_gstin}` : ""}</p>
                <p className="mt-3 text-xs font-medium">{order.full_name} · {order.phone}</p>
                <p className="mt-1 text-xs leading-5 text-muted">{order.address_line1}{order.address_line2 ? `, ${order.address_line2}` : ""}<br />{order.city}, {stateCodes.find(([code]) => code === order.state_code)?.[1] ?? order.state_code} {order.pincode}</p>
                <p className="mt-3 text-[10px] text-muted">Payment: {order.payment_method.replace(/_/g, " ")} · {order.payment_status.replace(/_/g, " ")}{order.payment_reference ? ` · ${order.payment_reference}` : ""}</p>
                {order.payment_intent_url && <a className="mt-1 inline-block text-[10px] text-teal underline" href={order.payment_intent_url}>Open demo UPI intent</a>}
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[400px] text-xs">
                    <thead><tr className="text-left text-[10px] uppercase text-muted"><th className="py-2">Item / HSN</th><th className="py-2">Qty</th><th className="py-2">Rate</th><th className="py-2 text-right">Taxable</th><th className="py-2 text-right">GST</th></tr></thead>
                    <tbody className="divide-y divide-line">{order.items.map((item) => <tr key={item.id}><td className="py-2">{item.product_name}<span className="block text-[10px] text-muted">{item.hsn_sac || "HSN/SAC —"}</span></td><td className="py-2">{item.quantity}</td><td className="py-2">{Number(item.gst_rate)}%</td><td className="py-2 text-right">{money(Number(item.unit_price) * item.quantity)}</td><td className="py-2 text-right">{money(item.gst_amount)}</td></tr>)}</tbody>
                  </table>
                </div>
              </div>
              <div className="rounded-lg border border-line bg-white p-4">
                <h4 className="text-xs font-semibold">Tax & settlement summary · INR</h4>
                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between"><span className="text-muted">Subtotal</span><span>{money(order.subtotal)}</span></div>
                  {order.gst_breakdown.map((slab) => <div key={slab.rate} className="rounded bg-slate-50 px-2 py-2"><p className="mb-1 font-medium">GST {Number(slab.rate)}% on {money(slab.taxable_value)}</p><p className="text-[10px] text-muted">{Number(slab.cgst) > 0 ? `CGST ${money(slab.cgst)} · SGST ${money(slab.sgst)}` : `IGST ${money(slab.igst)}`}</p></div>)}
                  <div className="flex justify-between"><span className="text-muted">Total estimated GST</span><span>{money(order.gst_total)}</span></div>
                  <div className="flex justify-between border-t border-line pt-2 font-semibold"><span>Order total</span><span>{money(order.total)}</span></div>
                  {isOperator && order.vendor_payout !== null && <div className="mt-2 border-t border-dashed border-line pt-2 text-[10px] text-muted"><p className="flex justify-between"><span>Platform commission ({order.commission_percent}%)</span><span>{money(order.platform_commission ?? 0)}</span></p><p className="mt-1 flex justify-between font-semibold text-ink"><span>Estimated vendor payout · excl. GST</span><span>{money(order.vendor_payout)}</span></p></div>}
                </div>
                <p className="mt-3 text-[10px] leading-4 text-muted">Tax and settlement amounts are estimates for demonstration, not a tax invoice or accounting record.</p>
              </div>
            </div>
          </td>
        </tr>}
      </Fragment>)}
    </tbody>
    {orders.length === 0 && <tfoot><tr><td colSpan={8} className="p-8 text-center text-sm text-muted">Orders will appear here as soon as a customer checks out.</td></tr></tfoot>}
  </table>;
}

export default App;
