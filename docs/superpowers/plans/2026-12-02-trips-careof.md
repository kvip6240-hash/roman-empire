# Trips, Care Of & Rate Card Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the client's Excel trip workbook: trips per driver, Care Of commission + statement, rate card, driver monthly sheet and driver summary.

**Architecture:** New Mongoose models (Trip, CareOf, CareOfPayout) + rate card in Settings. Trips feed the existing finance engine directly (amount = vehicle income, expense + commission = vehicle costs). React gets a Trips page, Care Of pages, a driver monthly sheet and a Driver Summary report.

**Tech Stack:** Node 18+, Express 5, Mongoose 9, node:test + supertest; React 19 + Vite, react-router 7.

**Spec:** `docs/superpowers/specs/2026-12-02-trips-careof-design.md`

## Global Constraints
- Trip types exactly: `Full Day`, `Half Day`, `Hourly`, `Transfer`, `Point to Point`.
- Payment status exactly: `Pending`, `Paid`. Commission type: `percent` | `fixed`.
- Trip net = amount − expense. Company P&L subtracts commission too.
- Amount and commission are always editable; auto values are suggestions only.
- Default currency `AED` for new installs; existing settings untouched.
- Dates are `YYYY-MM-DD` strings (existing convention). Money rounded to 2 decimals.
- The project folder is not its own git repo (the repo root is the user's home). **Do not commit**; verification = tests + browser run.

## Review Focus
1. Deleting a driver / vehicle / Care Of that has trips → must not orphan trips: API returns 409 with a clear message ("has N trips – set it Inactive instead").
2. Changing trip type away from Hourly → `hours` cleared; Transfer / Point to Point → `extraHours` cleared (server-side normalise).
3. Editing an amount by hand, then changing a non-pricing field (guest, notes) → amount must NOT be recalculated.
4. Trip with no Care Of → commission forced to 0.
5. Month filter at month edges (31st, 1st) and the "Unpaid" total only counting `Pending` trips.

---

### Task 1: Backend models, constants, rate card

**Files:**
- Modify: `backend/src/models/constants.js`, `backend/src/models/index.js`
- Create: `backend/src/services/trips.js`
- Test: `backend/tests/trips.unit.test.js`

**Interfaces:**
- Produces constants `TRIP_TYPES`, `PAYMENT_STATUS`, `COMMISSION_TYPES`.
- Produces models `Trip`, `CareOf`, `CareOfPayout` (fields per spec "Data"); `Settings.rates {fullDay, halfDay, hourly, transfer, pointToPoint, extraHour}` (Numbers ≥0, defaults 0); `DEFAULT_SETTINGS.currency = 'AED'`.
- Produces in `services/trips.js`:
  - `suggestAmount(trip: {tripType, hours, extraHours}, rates) -> number`
  - `suggestCommission(amount: number, careOf: {commissionType, commissionValue} | null) -> number`
  - `normaliseTrip(t) -> t` (clears hours unless Hourly; clears extraHours for Transfer/Point to Point; commission 0 when no careOfId; paidDate '' when Pending)
  - `nextTripNo(lastNo: string|undefined) -> 'Trip-001'…`

- [ ] **Step 1: Write failing unit tests** – `suggestAmount({tripType:'Full Day', extraHours:2}, {fullDay:900, extraHour:80}) === 1060`; Hourly `{hours:8, extraHours:1}` with `hourly:100` → 900; Transfer → `rates.transfer`; `suggestCommission(900,{commissionType:'percent',commissionValue:10}) === 90`; fixed 50 → 50; null → 0; `normaliseTrip({tripType:'Transfer',hours:3,extraHours:2,careOfId:null,commission:40})` → hours null, extraHours 0, commission 0; `nextTripNo('Trip-009') === 'Trip-010'`, `nextTripNo(undefined) === 'Trip-001'`.
- [ ] **Step 2:** `cd backend && node --test tests/trips.unit.test.js` → FAIL (module missing).
- [ ] **Step 3:** Implement constants, models (Trip indexes `{date:-1}`, `{driverId:1,date:-1}`, `{careOfId:1}`; `tripNo` unique), service.
- [ ] **Step 4:** Re-run → PASS. Run `npm test` → existing 10 tests still PASS.

### Task 2: Trips, Care Of, Care Of payouts APIs

**Files:**
- Create: `backend/src/routes/trips.js`
- Modify: `backend/src/app.js` (mount `/trips`, `/careofs`, `/careof-payouts`), `backend/src/routes/resources.js` (block driver/vehicle delete when trips exist), `backend/src/routes/misc.js` (meta lists, rates in settings PUT, backup/restore/wipe include `trips, careofs, careofPayouts`)
- Test: `backend/tests/trips.api.test.js`

**Interfaces:**
- Consumes Task 1 service + models; `crudRouter` from `utils/crud.js` (add optional async `prepare(out, req, doc)` hook run after `clean`).
- Produces endpoints:
  - `GET/POST /api/trips`, `GET/PUT/DELETE /api/trips/:id`; filters `from,to,driverId,vehicleId,careOfId,status,tripType,q` (q: guest/pickup/dropoff/notes/tripNo). POST: if `amount` missing/'' → `suggestAmount`; if `commission` missing/'' → `suggestCommission`; assigns `tripNo`.
  - `POST /api/trips/:id/paid` body `{paid:boolean, date?}` → sets status + paidDate.
  - `GET/POST /api/careofs`, `GET/PUT/DELETE /api/careofs/:id` (list items include `stats {trips, amount, commission, paid, balance}` for `?from&to`, balance all-time); `GET /api/careofs/:id/summary?from&to` → `{period, allTime, trips}`.
  - `GET/POST /api/careof-payouts`, `GET/PUT/DELETE /api/careof-payouts/:id` (filter `careOfId, from, to`).
  - `GET /api/meta` adds `tripTypes, paymentStatus, commissionTypes`.

- [ ] **Step 1: Failing API tests** – create driver/vehicle/careOf(percent 10) and rates `{fullDay:900, extraHour:80}`; POST trip Full Day extraHours 2 without amount → 201, amount 1060, commission 106, tripNo `Trip-001`; POST with amount 1100 commission 50 → kept; PUT changing guestName keeps amount 1100; PUT tripType Transfer → hours null, extraHours 0; `/paid` → status Paid, paidDate today; filter `status=Pending` count; careOf summary balance 156 then after payout 100 → 56; DELETE driver with trips → 409; DELETE careOf with trips → 409; backup contains `trips` and restore round-trips.
- [ ] **Step 2:** `node --test tests/trips.api.test.js` → FAIL.
- [ ] **Step 3:** Implement routes + hooks.
- [ ] **Step 4:** `npm test` → all PASS.

### Task 3: Finance engine + reports use trips

**Files:**
- Modify: `backend/src/services/finance.js`, `backend/src/routes/misc.js`
- Test: extend `backend/tests/trips.api.test.js`

**Interfaces:**
- `snapshot()` also loads `trips`, `careofs`, `careofPayouts`.
- `vehiclePL` adds trip amounts to `income`, trip expense + commission to `expense`; adds fields `tripCount, tripIncome, tripExpense, commission`.
- `driverStats` adds trips: `{income, count, average, trips, tripAmount, tripExpense, tripNet, unpaid}`.
- `careOfPL(db, careOf, p) -> {trips, amount, commission, paidOut, balance}`.
- `dashboard` adds `month.tripCount`, `unpaid` (all Pending trip amounts), `commissionDue` (sum of Care Of balances > 0); alerts kind `unpaid-trips` when unpaid > 0.
- New report types `driverSummary` (cols: Driver, Trips, Full Day, Half Day, Hourly, Transfer, Point to Point, Expense, Total, Net; TOTAL row) and `careOf` (Care Of, Trips, Amount, Commission, Paid, Balance). Category totals include "Trip expense" and "Care Of commission".

- [ ] **Step 1: Failing tests** – after Task 2 data: `/reports/profit` income includes trip amounts and expense includes trip expense + commission; `/reports/driverSummary?from&to` row for driver = `[name, 2, 2160, 0, 0, 0, 0, expense, 2160, 2160−expense]`; dashboard `unpaid` equals sum of Pending amounts.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** `npm test` → PASS.

### Task 4: Frontend – trip form, Trips page, Care Of pages, rate card

**Files:**
- Create: `frontend/src/lib/tripCalc.js` (same `suggestAmount`, `suggestCommission` as backend), `frontend/src/pages/Trips.jsx`, `frontend/src/pages/CareOf.jsx`
- Modify: `frontend/src/forms.js` (`trip`, `careOf`, `careOfPayout`), `frontend/src/components/Layout.jsx` (nav: Trips under Operations; Care Of under Fleet), `frontend/src/App.jsx` (routes `/trips`, `/careof`, `/careof/:id`), `frontend/src/pages/Settings.jsx` (Rate card form), `frontend/src/components/Dialogs.jsx` (support `field.hidden(values)` and `field.disabled(values)`)

**Interfaces:**
- Trip form: changing tripType/hours/extraHours/careOfId recalculates amount & commission **only while the user has not typed in that field** (track `touched.amount`, `touched.commission`); hours shown only for Hourly; extraHours hidden for Transfer/Point to Point.
- Trips page: month picker (`<input type="month">`, default current month) + filters; table columns: Trip No, Date, Day, Driver, Guest, Vehicle, Pickup, Drop off, Type, Hours, Extra hr, Amount, Expense, Net, Care Of, Commission, Status (click badge to toggle Paid), actions; totals row; CSV export.
- Care Of list + detail (C-O Statement with trips table, payouts table, Pay button, print).

- [ ] **Step 1:** `npx vite build` → succeeds.
- [ ] **Step 2:** Browser check (puppeteer script in scratchpad): set rates, add Care Of, add Full Day trip → amount auto 1060, edit to 1100, change guest → stays 1100; mark paid; Care Of balance correct.

### Task 5: Frontend – driver monthly sheet, Driver Summary report, dashboard tiles, AED

**Files:**
- Modify: `frontend/src/pages/Drivers.jsx` (detail: month picker + trip sheet with Total Trips, Total Amount, Total Expense, Net, Unpaid; print/CSV), `frontend/src/pages/Reports.jsx` (tabs `Driver summary`, `Care Of`; month reports use current period), `frontend/src/pages/Dashboard.jsx` (Unpaid trips, Commission due tiles, unpaid alert), `frontend/src/pages/Auth.jsx` (no change needed – currency from settings)

- [ ] **Step 1:** `npx vite build` → succeeds.
- [ ] **Step 2:** Browser run: driver sheet totals equal Trips page totals for the same month; Driver Summary TOTAL row equals sum of rows; dashboard Unpaid tile = Pending sum.
- [ ] **Step 3:** Wipe dev DB (`docker exec roman-empire-mongo mongosh --quiet roman_empire --eval 'db.dropDatabase()'`); update README API table with new routes.
