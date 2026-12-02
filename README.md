# Roman Empire – Fleet Manager

Track vehicles, drivers, partners (co-owners), income and expenses per vehicle, profit / loss with
partner splits, and reports.

- **frontend/** – React (Vite) app
- **backend/** – Node.js + Express REST API, MongoDB (Mongoose), owner login with JWT
- **docker-compose.yml** – local MongoDB

## Run it locally

Needs Node.js 18+ and Docker (for MongoDB). You can use MongoDB Atlas instead of Docker: put its
connection string in `backend/.env` as `MONGODB_URI`.

```bash
npm run install:all      # install backend + frontend packages (first time only)
npm run db               # start MongoDB in Docker
npm run dev:backend      # terminal 1 – API on http://localhost:4000
npm run dev:frontend     # terminal 2 – app on http://localhost:5173
```

Open http://localhost:5173. The first time, you create the **owner account** (business name,
your name, email, password). After that the app asks you to log in.

There is no demo data – the app starts empty.

### Backend settings (`backend/.env`)

Copy `backend/.env.example` to `backend/.env`:

| Variable | What it is |
|---|---|
| `PORT` | API port (default 4000) |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Long random secret used to sign login tokens – **required in production** |
| `JWT_EXPIRES_IN` | How long a login lasts (default `7d`) |
| `CORS_ORIGIN` | Frontend URL(s) allowed to call the API, comma separated |

### Tests

```bash
npm test                 # backend API tests (needs MongoDB running; uses database roman_empire_test)
```

## Production (one server)

```bash
npm run build            # builds the React app into frontend/dist
NODE_ENV=production npm start
```

The backend serves the built React app and the API from the same port. Set a real `JWT_SECRET`.
To host the frontend separately (e.g. Netlify/Vercel), build it with `VITE_API_URL=https://your-api.example.com`
and add that site's URL to `CORS_ORIGIN`.

## How the money works

- **Profit / loss** of a vehicle = its income − its expenses (for the chosen period).
- If a vehicle has a **partner**, profit *and* loss are split by the partner share (default 50 / 50).
- **Partner balance** = partner's share of profit + expenses the partner paid from their own pocket
  − payments you already made to them. Positive = you owe them.

## Trips & Care Of

- A **trip** is one job: date, driver, vehicle, guest, trip type (Full Day, Half Day, Hourly, Transfer, Point to Point), the amount billed,
  any trip expense, and whether you have been **paid** yet. The amount is suggested from the **rate card** in Settings,
  but you can type your own.
- A **Care Of** is the person or hotel a job came through. Each has commission terms (a percentage or a fixed amount per trip).
  The commission is worked out per trip and can be overridden. Record what you pay them as a **Care Of payout**;
  balance = commission earned − payouts, and positive means you owe them.
- Trips count as income (and trip expenses as expenses) in the dashboard, profit & loss and reports.
  **Pending** trips are shown as "Unpaid" on the dashboard until you mark them paid.
- Each driver page has a **monthly trip sheet** (total trips, amount, expense, net, unpaid) you can print or export to CSV.
  Reports has **Driver summary** and **Care Of** tabs.

## API

All routes except `/api/health` and `/api/auth/*` need `Authorization: Bearer <token>`.
Dates are `YYYY-MM-DD` strings. List routes accept `?from=&to=` where it makes sense.

| Method & path | Purpose |
|---|---|
| `GET /api/auth/status` | `{ needsSetup }` – true until the owner account exists |
| `POST /api/auth/setup` | First run: `{ name, email, password, company? }` → `{ token, user }` |
| `POST /api/auth/login` | `{ email, password }` → `{ token, user }` |
| `GET / PUT /api/auth/me` | Read / update owner name and email |
| `PUT /api/auth/password` | `{ currentPassword, newPassword }` |
| `GET / POST /api/vehicles` | List (with `pl` profit/loss for `?from&to`; filters `type, status, driverId, partnerId, q`) / create |
| `GET / PUT / DELETE /api/vehicles/:id` | Read / update / delete (also deletes its income + expenses) |
| `GET /api/vehicles/:id/summary` | P&L, monthly chart data, expense categories |
| `GET / POST /api/drivers`, `GET / PUT / DELETE /api/drivers/:id`, `GET /api/drivers/:id/summary` | Drivers (delete un-assigns them from vehicles) |
| `GET / POST /api/partners`, `GET / PUT / DELETE /api/partners/:id`, `GET /api/partners/:id/summary` | Partners with share + balance (delete makes their vehicles company-owned) |
| `GET / POST /api/income`, `GET / PUT / DELETE /api/income/:id` | Income entries (filters `from, to, vehicleId, driverId, type, q`) |
| `GET / POST /api/expenses`, `GET / PUT / DELETE /api/expenses/:id` | Expenses (filters `from, to, vehicleId, category, paidBy, q`) |
| `GET / POST /api/payouts`, `GET / PUT / DELETE /api/payouts/:id` | Payments to partners (filters `from, to, partnerId`) |
| `GET /api/reports/dashboard` | Dashboard figures, alerts, recent entries |
| `GET /api/reports/profit` | Profit & loss for all vehicles + monthly series |
| `GET /api/reports/:type` | `summary`, `vehicles`, `partners`, `drivers`, `categories`, `monthly`, `driverSummary` (trips per driver by trip type), `careOf` (commission per Care Of) |
| `GET / POST /api/trips`, `GET / PUT / DELETE /api/trips/:id` | Trips (filters `from, to, driverId, vehicleId, careOfId, tripType, status, q`) |
| `POST /api/trips/:id/paid` | `{ paid, date? }` – mark a trip Paid (with a date) or back to Pending |
| `GET / POST /api/careofs`, `GET / PUT / DELETE /api/careofs/:id`, `GET /api/careofs/:id/summary` | Care Of people with commission terms; summary shows trips, commission, payouts and balance |
| `GET / POST /api/careof-payouts`, `GET / PUT / DELETE /api/careof-payouts/:id` | Commission paid out to a Care Of (filters `from, to, careOfId`) |
| `GET / PUT /api/settings` | Business name, tagline, currency, and `rates` (the rate card: default price per trip type and per extra hour, used to suggest trip amounts) |
| `GET /api/meta` | Dropdown lists (vehicle types, expense categories, …) |
| `GET /api/data/backup` | Download everything as JSON |
| `POST /api/data/restore` | Replace all data with a backup (validated before anything is deleted) |
| `DELETE /api/data` | Body `{ "confirm": "DELETE" }` – delete all business data |

## Deploy to Render (free plan)

1. Create a free MongoDB Atlas cluster, add a database user, allow access from `0.0.0.0/0`, and copy the connection string (`mongodb+srv://…/roman_empire`).
2. Push this repository to GitHub (private is fine).
3. In Render choose **New → Blueprint**, pick the repository — `render.yaml` creates the `roman-empire` web service.
4. When asked, paste the Atlas string into `MONGODB_URI`. `JWT_SECRET` is generated automatically.
5. Open the `https://roman-empire.onrender.com` link, create the owner account, then (optionally) restore a backup from Settings.

The free plan sleeps after ~15 minutes idle; the first visit after that takes 30–50 seconds.
