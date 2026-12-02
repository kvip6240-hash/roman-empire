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

> **FINAL decision (2026-12-02, approved by owner): design "D · Warm cards"** — the mockup https://claude.ai/artifact/GA3gexenf52iSc1tD5r7EL#artboard-Warm (source: scratchpad `dirs/project/Warm.dc.html`), matching the owner's reference screenshot. It overrides every other section below:
> - Ground warm beige `#f4f0eb`; white surfaces with 1px `#ece6df` border, 16px radius (12px for buttons/inputs/icon squares), soft shadow `0 1px 2px rgba(60,40,20,.04), 0 4px 14px rgba(60,40,20,.05)`; hairlines inside cards `#f1ece6`.
> - Ink `#2a1a12`; secondary `#4a3b33`; labels `#6b5d55`; muted `#7a6e66`.
> - Font Montserrat: page title 800 ~32px (dashboard "Welcome back, <name>" + "<company> · <month>" subtitle), section titles 700 18px, card labels 600 15px, figure values 800 28px, body 14px.
> - Brand red `#b8132b` (hover `#8f0f22`) for primary buttons, active nav item (solid red with white text), links, money owed/losses; profit green `#1f7a3f`.
> - Sidebar white with right border; logo mark in a rose-tint rounded square.
> - Figure cards: 52px rounded-12 tint square + strong icon, label/value/sub beside it, ~130px tint circle (opacity .75) bleeding off top-right (card `overflow:hidden`). Tints: blue `#e6eefc`/`#3b6fd8`, orange `#fde9de`/`#e0703a`, green `#e3f3e8`/`#2f8a4e`, amber `#fbf0da`/`#c58a1d`, rose `#fae4e6`/`#b4233a`. Dashboard: Income blue, Expenses orange, Profit green, Unpaid trips amber, Commission rose, Fleet blue; other pages reuse in that order.
> - Status: soft filled rounded-8 chips (Pending `#fbf0da`/`#8a5a0c`, Paid `#e3f3e8`/`#1f6b38`, other tones from the tint set).
> - Tables and lists live in white cards; data-heavy tables (Trips) stay compact and non-wrapping.
> - Charts: income `#24649e`, expenses `#b91c1c`.
> - Login/setup page (owner request): keep the two-panel layout; the LEFT panel shows only the owner's image `frontend/public/login-art.png` (794×1512 portrait: green hills and a lone tree, with its own "Stay rooted. Keep growing." text baked in) filling the panel (`object-fit: cover`, centred so the tree and the text stay visible); ALL old text/list in that panel removed. Right panel: the D-style login form. On phones the image panel is hidden (or a short banner) so the form comes first.
> Earlier sections (Step 1 clean white, Chosen direction C, colour pattern revisions) are history only.

## Chosen direction (2026-12-02, after research + 3 mockups) — WITHDRAWN
Owner asked for "premium and professional" and to pick the best of three mockups (canvas https://claude.ai/artifact/GA3gexenf52iSc1tD5r7EL: A Ledger, B Command, C Executive). Chosen: **C · Executive** for identity, with **A's dense tables** for data-heavy screens. This overrides the type/colour/shape/menu lines below where they differ:
- Ground ivory `#faf8f4`; content panels white `#ffffff` with `#ebe4de` 1px border and 12px radius (used sparingly: tables/lists, not every number); hairlines `#ebe4de` / `#f1ebe6`.
- Ink `#241a1b`, muted `#6f6264`, secondary text `#4b3f41`.
- Brand burgundy `#8f1d2c` (hover `#6d1420`) for primary buttons, links, money owed/losses; profit green `#166534`; warning `#b45309`.
- Sidebar solid deep burgundy `#3a0d14`, company name in the serif, nav text `#ecd7d9`, active item `#ffffff1a` background + white text.
- Type: **Newsreader** (serif) for page titles (≈34–38px), section titles (≈20px) and headline figures (≈34–36px, lining tabular numerals); **Instrument Sans** for everything else (14px body, 13px tables).
- Buttons: pill (999px radius); primary burgundy solid, secondary transparent with `#d8cfc9` border.
- Status: outlined pill (Pending burgundy text + `#e9c9cd` border; Paid green text + `#bfdcc8` border).
- Charts: income `#24649e`, expenses `#b91c1c` (validated).
- Trips sheet, reports and other wide tables: compact Ledger-style rows (13px, ~36px rows, no wrapping, tabular numbers) inside a white panel.

## Owner's colour pattern (2026-12-02, from a reference screenshot — overrides the above where they differ)
The owner supplied a reference (warm dashboard with "Active members / Check-ins today / Expiring in 7 days" cards) and asked for that colour pattern:
- Page ground warm beige `#f4f0eb`; cards white, 1px `#ece6df` border, 16px radius, soft shadow `0 1px 2px rgba(60,40,20,.04), 0 4px 14px rgba(60,40,20,.05)`.
- Ink dark brown `#2a1a12`; muted `#7a6e66`.
- Figure cards (dashboard + every page's stat row): 48px rounded-12px icon square in a pastel tint with the icon in the matching strong colour, label (15px, 600, muted-brown) and big value (28px, 800) to its right, optional sub line below; a soft decorative circle (~120px, same tint, ~70% opacity) bleeding off the card's top-right corner. Tints: blue `#e6eefc`/`#3b6fd8`, orange `#fde9de`/`#e0703a`, amber `#fbf0da`/`#c58a1d`, green `#e3f3e8`/`#2f8a4e`, rose `#fae4e6`/`#b4233a`. Mapping: Income blue, Expenses orange, Profit green, Unpaid/pending amber, Commission rose; other pages reuse the set in that order.
- Page title bold sans (Montserrat 800, ~30px) like the reference, subtitle muted; Newsreader is no longer used. Body font Montserrat 400–600 (as the reference) — Instrument Sans dropped.
- Kept from direction C: burgundy `#8f1d2c` primary buttons/links/money owed, deep burgundy `#3a0d14` sidebar, pill buttons, outlined status pills, compact Ledger-style data tables inside white cards, chart colours `#24649e` / `#b91c1c`.

### Revision 2 of the colour pattern (second reference screenshot — overrides the values above)
- Page ground olive-cream `#f3f2eb`; card border `#e9e7dd`; shadow tinted `rgba(50,45,20,…)`.
- Ink dark olive-brown `#2b2810`; muted `#76715f`; label text `#6b6650`.
- Tint set and order: gold `#fcf3d6`/`#c9971c` (first card), blue `#e6eefc`/`#3b6fd8`, amber-orange `#fbecd8`/`#c7781f`, green `#e4f1e6`/`#2f8a4e`, rose `#fae4e6`/`#b4233a`. Mapping: Income blue, Expenses amber-orange, Profit green, Unpaid trips gold, Commission rose; other pages reuse in the order gold, blue, amber-orange, green, rose.

## Design (original calls; superseded where the chosen direction differs)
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
