# UI refresh – design

**Date:** 2026-12-02 · **Status:** awaiting approval

## Why
The owner feels the app "looks AI-made". The cause is the stock admin-template pattern: icon-in-pastel-square stat cards everywhere, tiny UPPERCASE labels, rounded cards with shadows on every block, a gradient sidebar, greeting and explainer lines under every heading, blue accents fighting the red brand, and a Trips table that wraps names onto three lines. Goal: look like a serious, well-made operations tool, keeping the red-and-white Roman Empire identity.

## Goals / non-goals
- Goals: calm, dense, confident look; laptop-first (main use), fully usable on a phone; Trips usable like the Excel sheet it replaces; nothing about data or behaviour changes.
- Non-goals: new features, changes to APIs, money rules or page routes.
- Anti-goals: swapping to a ready-made UI kit (that is where the generic look comes from); adding decoration (gradients, glows, icon tiles, emoji).

## Approaches
- A. Restyle only (CSS) – quick, but the template layouts remain.
- **B. Restyle + rework the main screens – chosen by the owner.**
- Ready-made design kit – rejected (generic look).

## Design (my calls, open to correction)
**Type:** IBM Plex Sans (replaces Montserrat) – businesslike, very readable; tabular numbers everywhere money appears. Sizes: 13px tables, 14px body, 20px page titles, 28px headline figures. Sentence-case labels, no letter-spaced caps.

**Colour:** white pages, near-black ink, warm-grey hairlines. One brand red used only for primary buttons, the active menu item and losses/overdue. Green only for profit figures. Charts: income deep navy `#24649e`, expenses red `#b91c1c` (charcoal was tried and failed the colour-blind/chroma validator; this pair passes all checks).

**Shape:** 6px radius, 1px borders, no shadows except dialogs. Sections separated by space and thin rules, not boxed cards.

**Menu:** light sidebar with a thin border; active item marked by a red bar and bold text; logo kept. On phones: a top bar with a menu button that opens the sidebar as a drawer.

**Dashboard:** one row of plain figures (Income, Expenses, Profit, Unpaid trips, Commission due) – label above, big number, small comparison below, no icons. Then the 6-month chart in brand colours, then "Needs attention" and "Recent trips" as simple lists. No greeting.

**Trips:** sheet-style table – compact 36px rows, no wrapping (vehicle plate shown under name in small grey, text truncated with full value on hover), header and totals row stay visible while scrolling, filters in one bar (month · search · driver · vehicle · Care Of · type · status). Status shown as a small dot + word, click to toggle. On phones each trip becomes a compact card (date, guest, route, amount, status).

**Trip form:** grouped in trip order with small section headings – When (date, type, hours / extra hours) → Who (vehicle, driver, Care Of) → Where (guest, pickup, drop-off) → Money (amount, commission, expense, expense details, payment status) → Notes. Two columns on laptop, one on phone.

**Everything else** (vehicles, drivers, partners, Care Of, income, expenses, profit, reports, settings, login) inherits the new look through the shared styles and components; login page simplified to a plain centred form with the logo.

**Badges:** small dot + text instead of coloured pills.

## Left to the builder
Exact spacing values, hover/focus states (must stay visible for keyboard use), print styles kept working.

## Done means
Screenshots at 1440px and 390px for dashboard, trips, trip form, a detail page and login look clean with no wrapping or overflow; all 25 backend tests pass; frontend builds; every existing feature still works.
