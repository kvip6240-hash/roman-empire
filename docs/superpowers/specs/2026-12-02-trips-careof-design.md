# Trips, Care Of & rate card – design

**Status:** approved by the owner on 2026-12-02.

## Why
The client (UAE chauffeur / limo business, AED) runs everything in an Excel workbook: a Summary sheet, one
sheet per driver per month listing trips, plus "Care Of" and "C-O Statement" tabs. The app must replace
that workbook so they stop using Excel.

## Goals
- Record every **trip** in the app with the same information the Excel driver sheets hold.
- Show each **driver's monthly trip sheet** with totals and unpaid amount (the Excel driver tab).
- Show the **Driver Summary** per month split by trip type (the Excel Summary sheet).
- Track **Care Of** people, their commission and a **C-O Statement** (earned, paid, balance).
- Fill amounts in automatically from a **rate card**, while keeping every amount editable.

## Non-goals
- MongoDB Atlas setup (later).
- Partner logins, customer accounts, invoicing.

## Domain rules (from the owner)
- **Care Of** = the person a job came through (e.g. the job came to Kabeer, who handed it over).
  Care Of is a separate thing from partners (vehicle co-owners). Partners stay as built.
- Care Of earns a **commission** per trip: either a percentage or a fixed amount (a default per Care Of
  person), **editable on each trip**.
- **Payment status** per trip: Pending until the customer pays, then Paid. "Unpaid" = sum of
  pending trip amounts.
- **Amount** comes from the rate card and is **editable**.
- **Trip expense** (petrol, parking…) is spent from the trip cash. It reduces the trip net and counts as the
  vehicle's expense in profit / loss.

## Approaches considered
1. **Trips feed the finance engine directly (chosen).** Trip amount = vehicle income; trip expense and
   commission = vehicle costs. One record, no duplicates to keep in sync.
2. Auto-create Income/Expense records per trip. Rejected: two copies of the same money, edits and deletes
   must cascade, easy to drift.

## Design
### Data
- `CareOf`: name, phone, notes, commissionType (`percent` | `fixed`), commissionValue.
- `Trip`: tripNo (auto, `Trip-001`), date, driverId (required), vehicleId (required), guestName, pickup,
  dropoff, tripType (`Full Day` | `Half Day` | `Hourly` | `Transfer` | `Point to Point`), hours (Hourly only),
  extraHours (Full Day / Half Day / Hourly only), amount, expense, expenseDetails, careOfId (optional),
  commission, paymentStatus (`Pending` | `Paid`), paidDate, notes.
- `CareOfPayout`: careOfId, date, amount, method, note (commission paid to the Care Of person).
- `Settings.rates`: fullDay, halfDay, hourly (per hour), transfer, pointToPoint, extraHour. Currency default → `AED`.

### Calculations
- Suggested amount: Full Day = fullDay + extraHours×extraHour; Half Day = halfDay + extraHours×extraHour;
  Hourly = (hours + extraHours)×hourly; Transfer = transfer; Point to Point = pointToPoint.
- Suggested commission: percent → amount × value / 100; fixed → value.
- Trip net (sheet column, as in Excel) = amount − expense.
- Vehicle P&L: income += trip amounts; expense += trip expenses + commissions (commission shown as its own
  line "Care Of commission"). Partner split applies to the result as today.
- Care Of balance = commission on their trips − payouts to them.

### Screens
- **Trips** page: month picker + filters (driver, Care Of, status, trip type), Excel-like table, add / edit /
  delete, one-click "Mark paid", totals row.
- **Driver detail**: monthly trip sheet (Total trips, Total amount, Total expense, Net, Unpaid) with
  print / CSV.
- **Reports → Driver summary** (month): per driver Trips, Full Day, Half Day, Hourly, Transfer, Point to Point,
  Expense, Total, Net + TOTAL row.
- **Care Of** page + detail (C-O Statement): trips through them, commission, payouts, balance, print.
- **Settings → Rate card**.
- **Dashboard**: Unpaid trips and Commission due tiles.

## Left to the builder
Exact layout, column order details, validation messages.
