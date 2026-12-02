# UI Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the generic admin-template look with a calm, dense, businesslike red-and-white design, rework the Dashboard, Trips page and trip form, laptop-first and phone-usable, with no behaviour change.

**Architecture:** Visual-only change in `frontend/`. A new token set and component styles in `src/styles.css` plus small changes to the shared components (`ui.jsx`, `Layout.jsx`, `Charts.jsx`, `Dialogs.jsx`) carry the look to every page; three screens get reworked markup (Dashboard, Trips, trip form). No backend, API, route or money-logic change.

**Tech Stack:** React 19, Vite 8, plain CSS, IBM Plex Sans (Google Fonts).

**Spec:** `docs/superpowers/specs/2026-12-02-ui-refresh-design.md`

## Global Constraints
- **FINAL (owner-approved): design "D · Warm cards" — the spec's FINAL decision block is binding and OVERRIDES every visual line below (font → Montserrat; tokens/radii/shadows → the D values; icon tiles with corner circles ARE wanted on figure cards; a "Welcome back, <name>" greeting IS wanted on the dashboard; red sidebar marker → solid red active nav item). The non-visual lines (no backend/behaviour change, breakpoints, focus, print, safety, harness) still apply.** Reference mockup source: `C:/Users/admin/AppData/Local/Temp/claude/5acc6259bd938790/1b7a20de-70db-4d6a-a607-0b44293cfca2/scratchpad/dirs/project/Warm.dc.html`.
- **WITHDRAWN — owner chose the Step 1 clean-white look (c7e47cd); ignore this line.** Direction C · Executive (chosen 2026-12-02) — the spec section "Chosen direction" is binding and overrides the font/token/radius/sidebar lines below where they differ** (ivory ground, burgundy `#8f1d2c` brand, deep burgundy `#3a0d14` sidebar, Newsreader serif titles + headline figures, Instrument Sans body, pill buttons, 12px white panels for tables/lists; dense Ledger-style tables).
- No changes under `backend/`; no changes to API calls, routes, form field names, validation rules, money calculations or CSV/print output contents.
- Font: IBM Plex Sans 400/500/600/700 (replaces Montserrat); `font-variant-numeric: tabular-nums` on all money/number cells and figures.
- Tokens (exact): page `#ffffff`, subtle surface `#fafaf9`, ink `#1c1917`, muted text `#78716c`, hairline `#e7e5e4`, brand red `#b91c1c` (hover `#991b1b`, tint `#fef2f2`), profit green `#15803d`, warning amber `#b45309`. Radius 6px (inputs, buttons, tables); no box-shadows except dialogs/drawer.
- Chart colours exact: income `#24649e`, expenses `#b91c1c` (validated). Legends stay.
- Red is used only for: primary buttons, active nav item marker, losses/negative values, overdue/unpaid emphasis, destructive actions.
- Labels in sentence case — no `text-transform: uppercase` / letter-spaced caps anywhere.
- No icon tiles on figures, no gradients, no greeting line; page subtitles removed unless they carry data (e.g. a period).
- Breakpoints: laptop ≥ 1024px is the design target; ≤ 768px phone layout (sidebar as drawer, single-column forms, trip cards). Nothing may overflow the viewport horizontally on a 390px phone except inside a deliberately scrollable table container.
- Keyboard focus must stay visible (2px red outline/ring on focus-visible).
- Print styles keep working (driver sheet, Care Of statement): keep `.no-print`, `.print-head` classes.
- UTF-8, LF line endings. Commit on branch `feature/trips-careof`; never push. Never touch the `roman_empire` DB or the :4000/:5173 servers.
- Visual check harness: disposable stack UI http://localhost:5174 → API http://localhost:4001 (DB `roman_empire_e2e`, seeded), login owner@test.local / Password123. Screenshot script: `C:\Users\admin\AppData\Local\Temp\claude\5acc6259bd938790\1b7a20de-70db-4d6a-a607-0b44293cfca2\scratchpad\t\ui-shots.js` (extend it; puppeteer-core there; Chrome `C:/Program Files/Google/Chrome/Application/chrome.exe`; output to `...\scratchpad\shots`).

## Review Focus
1. Long names (vehicle "Toyota Land Cruiser GXR 2024", guest names) must not wrap the Trips row into multiple lines nor push columns off-screen at 1440px — truncate with full text in `title`.
2. 390px phone: every page usable — no horizontal page scroll, menu drawer opens/closes and closes after navigating, dialogs fit the screen and scroll internally.
3. Empty states (no trips this month, no vehicles) still read clearly in the new style.
4. Existing behaviour intact: paid toggle, row edit/delete, filters, CSV, print, trip form touched/auto-fill logic and "Use rate card" link (now brand-red, not blue).
5. Focus visibility and contrast: muted text on white ≥ 4.5:1 for body copy.

---

### Task 1: Design foundation (tokens, type, shared components, menu)

**Files:**
- Modify: `frontend/index.html` (font link), `frontend/src/styles.css` (rewrite tokens + all shared component styles), `frontend/src/components/ui.jsx`, `frontend/src/components/Layout.jsx`, `frontend/src/components/Charts.jsx`, `frontend/src/components/Dialogs.jsx` (styles only in this task)

**Interfaces:**
- Produces: `Tile({label, value, sub, tone})` renders a plain figure (label above, value, sub below; `icon` prop accepted but ignored so callers needn't change); new `Figures({children})` wrapper renders a single row of figures separated by hairlines (wraps to 2 columns on phones); `Badge` renders dot + text (tones: gray, green, amber, red, blue → mapped to the token palette); `Card` renders a flat section (title row + hairline, no shadow); `PageHead` unchanged API, `sub` shown in muted small text only if passed.
- Later tasks use `Figures`/`Tile`, `Badge`, `Card`, CSS classes `.sheet` (dense table) and `.trip-cards` (phone list) defined here.

- [ ] **Step 1:** Swap Montserrat for IBM Plex Sans in `index.html`; rewrite `styles.css` to the Global Constraints tokens: light sidebar (white, right hairline, group labels sentence-case muted, active item = 3px red left bar + bold ink + tint background), topbar 56px with hairline, flat buttons (primary red solid, secondary white with hairline), inputs 36px high with hairline and red focus ring, tables 13px with 36px rows and sticky header (`.sheet` variant: no wrap, `text-overflow: ellipsis`), badges dot+text, dialogs white with 6px radius and soft shadow, `.link-btn` brand red.
- [ ] **Step 2:** Update `ui.jsx` (`Tile`, `Figures`, `Badge`, `Card`), `Charts.jsx` colours to `#24649e` / `#b91c1c` and gridlines to hairline grey, `Layout.jsx` markup only as needed for the new sidebar (keep the existing drawer behaviour on ≤ 768px).
- [ ] **Step 3:** `cd frontend && npx vite build` → succeeds.
- [ ] **Step 4:** Extend `ui-shots.js` to also capture at 390×844 (phone) and to cover every route (dashboard, vehicles, a vehicle detail, drivers, a driver detail, partners, care of + detail, trips, income, expenses, profit, reports, settings, login, add-trip dialog). Run it; open the screenshots; fix anything broken or overflowing. Every page must look coherent even before Tasks 2–3.
- [ ] **Step 5:** Commit `UI refresh: design tokens, type, shared components, menu`.

### Task 2: Dashboard, Trips page and trip form rework

**Files:**
- Modify: `frontend/src/pages/Dashboard.jsx`, `frontend/src/pages/Trips.jsx`, `frontend/src/components/TripBits.jsx`, `frontend/src/forms.js` (trip form field order + section headings only), `frontend/src/components/Dialogs.jsx` (support `{ type: 'section', label }` heading entries in `fields`, rendered full-width, skipped by validation and submit), `frontend/src/styles.css`

**Interfaces:**
- Consumes: Task 1 `Figures`, `Tile`, `Badge`, `Card`, `.sheet`, `.trip-cards`.

- [ ] **Step 1: Dashboard** — remove greeting; page title "Dashboard" with the period text; one `Figures` row: Income, Expenses, Profit (your share as sub), Unpaid trips (count as sub, red value if > 0), Commission due; fleet count moves to a small muted line or into "Needs attention". Then the 6-month chart (full width), then two columns: "Needs attention" list and "Recent trips" list (date · guest · vehicle · amount · status dot) — recent trips from existing dashboard data if available, otherwise `GET /api/trips` limited client-side to 6 newest; keep "Add income/expense" actions as secondary buttons plus "Add trip" primary.
- [ ] **Step 2: Trips page** — `Figures` row (Trips, Billed, Pending, Commission) without icons; one filter bar row (month · search · driver · vehicle · Care Of · type · status) that wraps neatly; table uses `.sheet`: no wrapping, vehicle name with plate in small muted text on the same line or truncated, sticky header and sticky totals row inside a scroll container, numeric columns right-aligned tabular; status = `Badge` dot (click toggles as before). At ≤ 768px render `.trip-cards` instead of the table: each card shows Trip No + date, guest, pickup → drop-off, driver · vehicle, amount, status badge (tap toggles), and the row actions.
- [ ] **Step 3: Trip form** — reorder fields with section headings: When (date, trip type, hours, extra hours) → Who (vehicle, driver, Care Of) → Where (guest name, pickup, drop-off) → Money (amount, commission, trip expense, expense details, payment status) → Notes. Keep every field name, rule, `hidden`, `reset`, touched and onChange behaviour exactly as now. Two columns ≥ 769px, one column below.
- [ ] **Step 4:** `npx vite build` → succeeds; run `ui-shots.js`, review dashboard/trips/trip form at 1440 and 390 plus a long-name trip (add one via the API with vehicle "Toyota Land Cruiser GXR 2024" and guest "Mohammed Abdullah Al Mansoori"); browser-check that paid toggle, edit, delete, filters, CSV and the trip form auto-fill / "Use rate card" still work.
- [ ] **Step 5:** Commit `UI refresh: dashboard, trips sheet, trip form`.

### Task 3: Remaining screens, login, and full visual QA

**Files:**
- Modify: `frontend/src/pages/Auth.jsx` and auth styles, page files whose `PageHead` subtitles are pure explanation (remove those; keep data subtitles), detail pages (`Vehicles.jsx`, `Drivers.jsx`, `Partners.jsx`, `CareOf.jsx`, `Money.jsx`, `Reports.jsx`, `Settings.jsx`) only where they use old patterns (icon tiles → `Figures`, boxed info blocks → flat definition lists), `frontend/src/styles.css`

- [ ] **Step 1:** Login/setup (owner request, overrides the older "no marketing panel" idea): two panels — LEFT = only the image `/login-art.png` (already in `frontend/public/`) covering the panel (`object-fit: cover; object-position: center top` or whatever keeps both the tree and the baked-in text visible), every old text/list in that panel removed; RIGHT = the D-style form (logo + company, title, fields, red button). ≤ 768px: hide the image panel so the form shows first.
- [ ] **Step 2:** Apply `Figures` to every remaining tile row; remove explainer subtitles; make detail-page info blocks flat label/value lists; Reports tabs as underlined text tabs; Settings sections as flat sections with hairlines.
- [ ] **Step 3:** `npx vite build` → succeeds; `cd backend && npm test` → all pass (sanity, nothing changed there); run `ui-shots.js` for every route at 1440 and 390, open and inspect every screenshot against the Review Focus list; print-preview the driver sheet and a Care Of statement (puppeteer `page.pdf`) and check they print just the sheet.
- [ ] **Step 4:** Commit `UI refresh: remaining screens and login`.
