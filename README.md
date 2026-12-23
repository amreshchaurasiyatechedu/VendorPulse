# VendorPulse

VendorPulse is a multi-vendor commerce starter tailored for Indian storefronts, with a Django REST API, React/Vite dashboard, and an R analytics service. Prices and analytics use INR, timestamps use Asia/Kolkata, and checkout includes estimated GST and Indian delivery details. The included checkout is a stock-reserving demo flow; it does not collect payment information or integrate a payment processor.

## Requirements

- Docker and Docker Compose (recommended), or Python 3.12+, Node.js 20+, and R 4.3+.
- PostgreSQL 16 and Redis 7 when running the services individually.

## Run with Docker Compose

1. Copy `.env.example` to `.env` and set a unique `DJANGO_SECRET_KEY` (keep `.env` private).
2. From the repository root, start the services:

   ```sh
   docker compose up --build
   ```

3. Open the Vite app at [http://localhost:5173](http://localhost:5173). The API is at [http://localhost:8000/api/](http://localhost:8000/api/); interactive API docs are at [http://localhost:8000/api/docs/](http://localhost:8000/api/docs/). The analytics service is available at [http://localhost:8001](http://localhost:8001).
4. Create an account in the UI. To create a vendor workspace, register as a Vendor, create a store from Overview, then add products in Inventory. Customers can register separately, browse active products, and check out.
5. Stop the stack with `Ctrl+C`; run `docker compose down` to stop and remove containers. Add `-v` only if you intend to delete the persisted database and Redis volumes.

Compose starts PostgreSQL, Redis, Django, Celery, the R Plumber service, and Vite. Health checks gate dependent services. The Django development server applies the included migrations on startup; use a production WSGI server for deployment.

## Run services individually

Start PostgreSQL 16 and Redis 7 first, then configure the environment:

```sh
cp .env.example .env
```

In PowerShell, use `Copy-Item .env.example .env` instead. Set `POSTGRES_HOST`, database credentials, Redis URLs, and `ANALYTICS_URL` for your local setup. The Django settings use SQLite if `POSTGRES_HOST` is unset, which is convenient for local tests; Redis is still needed for Celery.

The relevant Indian-commerce settings are:

| Variable | Default | Description |
| --- | --- | --- |
| `PLATFORM_COMMISSION_PERCENT` | `10.00` | Demonstration commission percentage on the pre-GST subtotal. |
| `PAYMENT_MODE` | `test` | Current built-in payment mode; use test mode only. |
| `PAYMENT_PROVIDER_CLASS` | `orders.payments.DemoPaymentProvider` | Dotted path for an implementation of the payment-provider interface. |

The rest of `.env.example` configures `DJANGO_SECRET_KEY`, debug/allowed hosts, PostgreSQL connection values, Celery Redis URLs, and the analytics-service URL. Compose overrides the database and Redis hostnames with its service names.

Vendors can upload a PNG/JPEG/WebP product image up to 5 MB from their device or provide a direct image URL (choose one source). Local uploads are stored under `backend/media/`; Compose persists them in the `backend_media` volume. For production, configure private, access-controlled object storage or a protected media origin rather than serving uploads through Django's development server.

Optional Razorpay/Cashfree credential names in `.env.example` are placeholders for a future gateway adapter. The included adapter does not read gateway keys, contact a gateway, or collect payment details.

### Backend

```sh
cd backend
python -m venv .venv
# Activate .venv using the command for your shell, then:
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

The initial migrations are included. Run `makemigrations` again only after changing models.

In another backend terminal, start the task worker:

```sh
celery -A config worker --loglevel=info
```

### Analytics service

Install R packages once, then launch Plumber:

```sh
cd analytics-service
R -e "install.packages(c('plumber', 'jsonlite'), repos='https://cloud.r-project.org')"
R -e "pr <- plumber::plumb('plumber.R'); pr$run(host='0.0.0.0', port=8001)"
```

The analytics service exposes `POST /forecast` and `POST /anomalies`. Forecast requests accept a daily `series`, `currency: "INR"`, and an optional horizon (1–90 days); response payloads retain the INR currency code. Anomaly responses include severity and a reason. The forecast uses a lightweight linear-trend model so the service does not require the optional `forecast` package.

### Frontend

```sh
cd frontend
npm install
npm run dev
```

Vite proxies `/api` to `http://localhost:8000`. Set `VITE_API_URL` in the frontend environment if you want to call a different API origin directly. Use `npm run typecheck` and `npm run build` to validate the app.

## API and implementation notes

- JWT endpoints: `POST /api/auth/register/`, `POST /api/auth/token/`, `POST /api/auth/token/refresh/`, and authenticated `GET /api/auth/me/`.
- Vendors can access and modify only their own stores and products. Customers see active products and their own orders; vendors see orders belonging to their stores.
- Prices are decimal INR amounts and are displayed with Indian grouping (for example `₹1,25,000.00`). Django stores timestamps in UTC and serializes timezone-aware values; the default timezone is `Asia/Kolkata`, and the frontend explicitly displays order timestamps in IST.
- Set a store state/UT code and optional GSTIN in Overview. Each product can have an HSN/SAC code and a configured GST slab (0%, 5%, 12%, 18%, or 28%). Existing products migrate with GST 0% and existing stores migrate with blank GSTIN/state values.
- Product imagery can be uploaded from the device or linked by URL. The API validates uploaded image content and enforces a 5 MB limit; only the store owner (or an admin) can manage product images.
- `POST /api/checkout/` accepts items, payment method, full name, Indian mobile, address lines, city, state/UT code, and 6-digit PIN code. For example:

  ```json
  {
    "items": [{ "product_id": 1, "quantity": 2 }],
    "payment_method": "UPI",
    "full_name": "Asha Rao",
    "phone": "+91 98765 43210",
    "address_line1": "12 MG Road",
    "address_line2": "",
    "city": "Bengaluru",
    "state_code": "29",
    "pincode": "560001"
  }
  ```

  Mobile values may be entered as ten digits or with `+91`; they are normalized to `+91` format. Checkout locks product rows, validates a single-store order and stock, snapshots GST and commission amounts, records an INR daily metric, and schedules analytics after commit.
- Product prices are treated as pre-GST taxable values. For a GST-rated order with a configured store state, the demo splits the configured tax into CGST/SGST for a same-state delivery and IGST otherwise. GSTIN/HSN validation and rate selection are pragmatic format checks, not a substitute for tax classification or place-of-supply rules.
- Checkout supports UPI demo intent, NetBanking demo, Card demo, and COD. The UPI URL and payment references are simulations; customer accounts can simulate prepaid confirmation from Orders. COD remains due until the vendor marks the order delivered. The UI never requests or stores raw card data. `PaymentProvider` is the extension interface; the default `DemoPaymentProvider` neither captures funds nor talks to a real provider. A Razorpay/Cashfree integration must be implemented and separately reviewed before use.
- Platform commission is calculated on the pre-GST subtotal. The displayed vendor payout is `subtotal - commission` and excludes GST; this is only an illustrative settlement calculation.
- Invoice/summary views expose delivery details, HSN, configured GST rates, estimated tax split, payment status, INR totals, and (for vendors/admins only) settlement estimates. These summaries are not statutory tax invoices.
- All tax slabs, GST calculations, commission and payout values are demonstration/configuration defaults. Obtain formal accounting, tax, payment-security and Indian regulatory/compliance review before live commercial use. Do not put live gateway keys in source control.
- Analytics transport failures are logged and reported as unavailable; they do not break checkout or forecast page requests.
- Django test suite: `cd backend && pytest`. Frontend CI runs the TypeScript check and production build. CI configuration is in `.github/workflows/ci.yml`.
