# Shopkeeper Management System

A complete, full-stack retail Shopkeeper Management System built with **React + Vite**, **Node.js + Express**, and **Prisma ORM + SQLite**.

Designed for zero-hassle local setup: the backend automatically creates the SQLite database file, runs Prisma migrations to initialize all tables and foreign keys, and safely seeds the initial administrator account and default product categories on startup without overwriting existing data.

---

## Features

- **Dashboard & Live Analytics**: Real-time SQLite KPIs (Sales Today, Monthly Sales, Products, Customers, Low Stock, Purchases, Expenses, Net Profit), 14-day sales/profit chart, 6-month cashflow chart, top-selling products, low-stock alerts, recent transactions, and customer activity.
- **Product & Category Management**: Add, edit, archive/delete products, search by name/SKU/barcode, expiry tracking, low-stock and out-of-stock indicators, and category management.
- **POS Billing & Invoices**: Fast product search & barcode Enter-to-add, multi-item cart, quantity/stock validation (prevents overselling), discounts, GST/tax calculation, payment methods (Cash, UPI, Card), partial/credit sales for registered customers, printable invoices, and returns/cancellations with automatic stock restoration.
- **Customer & Supplier Management**: Full CRUD, purchase histories, total spend/purchases, and outstanding balance/payable settlement ledger.
- **Purchase Management**: Record multi-item supplier purchases, auto-increment product stock, update cost prices, and track payment status (Paid, Partial, Pending).
- **Inventory Control**: Real-time stock valuation, purchased vs. sold totals, low-stock/out-of-stock filtering, manual stock adjustments, and complete `StockMovement` audit history.
- **Expense Tracking**: Log and categorize operating expenses with date/category filters.
- **Reports & CSV Exports**: Daily, Weekly, Monthly, and Yearly sales reports, Purchase reports, Expense reports, Profit & Loss statement (COGS + returns + expenses), Best-selling products, Inventory valuation, and Customer purchase reports — all exportable as CSV.
- **Authentication & Role-Based Access**: JWT authentication, `bcrypt` password hashing, protected frontend/backend routes, and role-based permissions (`ADMIN`, `MANAGER`, `CASHIER`).

---

## Technology Stack

- **Frontend**: React 18, Vite, JavaScript, HTML5, Plain CSS, React Router, Axios, Recharts
- **Backend**: Node.js, Express.js, REST API, Prisma ORM, SQLite, JWT (`jsonwebtoken`), `bcrypt`

---

## Project Structure

```text
DIKSHA_PROJECT/
├── backend/
│   ├── prisma/
│   │   ├── migrations/              # Prisma SQLite migrations
│   │   ├── schema.prisma            # 12 SQL models (User, Product, Category, Sale, etc.)
│   │   └── seed.js                  # Idempotent admin & default category seeding
│   ├── src/
│   │   ├── config/                  # Environment config & automatic DB initialization
│   │   ├── controllers/             # HTTP request handlers
│   │   ├── middleware/              # JWT auth, role checks, validation, error handler
│   │   ├── routes/                  # Modular REST API route definitions
│   │   ├── services/                # Business logic & atomic Prisma transactions
│   │   ├── utils/                   # Money rounding, CSV builder, date helpers
│   │   ├── app.js                   # Express application setup
│   │   └── server.js                # Startup: DB init + HTTP server
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/              # Modal, StatCard, InvoiceModal, Icons, etc.
│   │   ├── context/                 # AuthContext & NotificationContext
│   │   ├── hooks/                   # Reusable hooks (useDebounce)
│   │   ├── layouts/                 # Sidebar + Topbar responsive layout
│   │   ├── pages/                   # All application pages
│   │   ├── services/                # Axios client & API endpoints
│   │   ├── styles/                  # Organized plain CSS files
│   │   ├── utils/                   # Currency, date, error formatters
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── .gitignore
├── package.json                     # Convenience root scripts
└── README.md
```

---

## Prerequisites

- **Node.js** (v18 LTS or newer) and **npm**

---

## Quick Setup & Startup

### 1. Configure Environment Variables

Copy the example environment files for both backend and frontend (or run `npm run setup:env` from the root):

```bash
npm run setup:env
```

Or manually:
- Copy `backend/.env.example` to `backend/.env`
- Copy `frontend/.env.example` to `frontend/.env`

Review `backend/.env`:
- `DATABASE_URL="file:./shopkeeper.db"` — SQLite file created automatically at `backend/prisma/shopkeeper.db`.
- `JWT_SECRET` — Change this to a long random secret string.
- `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` — Credentials for the initial administrator account created automatically on first startup (if no `ADMIN` user exists yet).

### 2. Install Dependencies

From the project root:

```bash
npm run install:all
```

Or individually:

```bash
cd backend && npm install
cd ../frontend && npm install
```

### 3. Start the Backend (Auto-Initializes SQLite Database)

```bash
npm run start:backend
# or for development auto-reload:
npm run dev:backend
```

On startup, the backend automatically:
1. Creates `backend/prisma/shopkeeper.db` if it does not already exist.
2. Executes `prisma migrate deploy` to create or update all SQLite tables without erasing existing data.
3. Seeds the initial administrator account (from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `backend/.env`) and default product categories if the database is empty.

### 4. Start the Frontend

In a separate terminal:

```bash
npm run dev:frontend
```

Or run both backend and frontend together from the root:

```bash
npm run dev
```

### 5. Open in Browser

Navigate to `http://localhost:5173` and sign in using the administrator credentials configured in `backend/.env` (default in `.env.example`: `admin@shopkeeper.local` / `Admin@12345`). Change the password or create new accounts after signing in for production use.

---

## Database & Migrations

- **Database Engine**: SQLite (local file at `backend/prisma/shopkeeper.db`)
- **ORM**: Prisma (`backend/prisma/schema.prisma`)
- **Manual Studio Inspection (Optional)**:
  ```bash
  cd backend
  npx prisma studio
  ```
- Existing data is always preserved across restarts.
- Optional starter sample dataset: set `SEED_SAMPLE_DATA=true` in `backend/.env` before first startup (or run `npm --prefix backend run prisma:seed` when no products exist).

---

## Troubleshooting

- **PowerShell `npm.ps1 cannot be loaded` on Windows**: Use `npm.cmd` instead of `npm` (e.g., `npm.cmd run dev`), or run in Command Prompt (`cmd.exe`).
- **`PrismaClient` not generated**: Run `npm --prefix backend run prisma:generate`.
- **Port 5000 or 5173 already in use**: Update `PORT` in `backend/.env` and `VITE_API_URL` / `vite.config.js` proxy target accordingly.
- **CORS error in browser**: Ensure `CORS_ORIGIN` in `backend/.env` matches your frontend URL (e.g., `http://localhost:5173`).
- **Insufficient stock error during billing**: Check available stock on the Products or Inventory page; record a Purchase or Stock Adjustment to replenish stock.
