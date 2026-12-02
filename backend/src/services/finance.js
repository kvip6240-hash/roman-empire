/*
 * Profit / loss calculations and reports.
 *
 * A "snapshot" loads the business data once per request and the pure functions below work on it.
 * That keeps the maths in one readable place. For a small/medium fleet this is fast; if the data
 * ever grows to hundreds of thousands of entries, these can be swapped for MongoDB aggregations.
 */
import { Vehicle, Driver, Partner, Income, Expense, Payout, Trip, CareOf, CareOfPayout } from '../models/index.js';
import { TRIP_TYPES } from '../models/constants.js';
import { inRange, monthKey, lastMonths, monthsBetween, today as todayFn, monthStart, monthEnd, parse, daysBetween } from '../utils/dates.js';

const idOf = (v) => (v ? String(v) : '');
const num = (v) => Number(v) || 0;
const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + f(x), 0);
const round2 = (n) => Math.round(n * 100) / 100;

function normalise(doc) {
  const out = { ...doc, id: String(doc._id) };
  delete out._id;
  delete out.__v;
  delete out.plateKey;
  for (const k of ['vehicleId', 'driverId', 'partnerId', 'careOfId']) if (k in out) out[k] = idOf(out[k]);
  return out;
}

/** Load everything needed for calculations (lean, ids as strings). */
export async function snapshot() {
  const [vehicles, drivers, partners, income, expenses, payouts, trips, careofs, careofPayouts] = await Promise.all([
    Vehicle.find().sort({ createdAt: 1 }).lean(),
    Driver.find().sort({ name: 1 }).lean(),
    Partner.find().sort({ name: 1 }).lean(),
    Income.find().sort({ date: -1, createdAt: -1 }).lean(),
    Expense.find().sort({ date: -1, createdAt: -1 }).lean(),
    Payout.find().sort({ date: -1, createdAt: -1 }).lean(),
    Trip.find().sort({ date: -1, createdAt: -1 }).lean(),
    CareOf.find().sort({ name: 1 }).lean(),
    CareOfPayout.find().sort({ date: -1, createdAt: -1 }).lean(),
  ]);
  const db = {
    vehicles: vehicles.map(normalise), drivers: drivers.map(normalise), partners: partners.map(normalise),
    income: income.map(normalise), expenses: expenses.map(normalise), payouts: payouts.map(normalise),
    trips: trips.map(normalise), careofs: careofs.map(normalise), careofPayouts: careofPayouts.map(normalise),
  };
  db.byId = {
    vehicles: new Map(db.vehicles.map((x) => [x.id, x])),
    drivers: new Map(db.drivers.map((x) => [x.id, x])),
    partners: new Map(db.partners.map((x) => [x.id, x])),
    careofs: new Map(db.careofs.map((x) => [x.id, x])),
  };
  return db;
}

export const nameOf = (db, coll, id) => (id && db.byId[coll].get(id)?.name) || '';

/** Partner % for a vehicle (0 when it has no partner). */
export function partnerShareOf(db, v) {
  if (!v || !v.partnerId || !db.byId.partners.has(v.partnerId)) return 0;
  const s = Number(v.partnerShare);
  return Number.isNaN(s) ? 50 : Math.min(100, Math.max(0, s));
}

export const incomeIn = (db, p, f) => db.income.filter((x) => inRange(x.date, p) && (!f || f(x)));
export const expensesIn = (db, p, f) => db.expenses.filter((x) => inRange(x.date, p) && (!f || f(x)));

export const tripsIn = (db, p, f) => db.trips.filter((x) => inRange(x.date, p) && (!f || f(x)));

/** Trip expense and Care Of commission as expense-like entries (for category breakdowns). */
function tripCostItems(list) {
  const out = [];
  list.forEach((t) => {
    if (num(t.expense) > 0) out.push({ category: 'Trip expense', amount: t.expense, vehicleId: t.vehicleId });
    if (num(t.commission) > 0) out.push({ category: 'Care Of commission', amount: t.commission, vehicleId: t.vehicleId });
  });
  return out;
}

/** Profit / loss for one vehicle in a period, with the owner / partner split (applied after trip costs). */
export function vehiclePL(db, v, p) {
  const trips = tripsIn(db, p, (x) => x.vehicleId === v.id);
  const tripIncome = sum(trips, (x) => num(x.amount));
  const tripExpense = sum(trips, (x) => num(x.expense));
  const commission = sum(trips, (x) => num(x.commission));
  const inc = sum(incomeIn(db, p, (x) => x.vehicleId === v.id), (x) => num(x.amount)) + tripIncome;
  const exps = expensesIn(db, p, (x) => x.vehicleId === v.id);
  const exp = sum(exps, (x) => num(x.amount)) + tripExpense + commission;
  const share = partnerShareOf(db, v);
  const profit = inc - exp;
  const partnerAmt = (profit * share) / 100;
  const partnerPaid = share ? sum(exps.filter((x) => x.paidBy === 'Partner'), (x) => num(x.amount)) : 0;
  return {
    vehicleId: v.id, name: v.name, plate: v.plate, type: v.type, status: v.status,
    driverId: v.driverId, driverName: nameOf(db, 'drivers', v.driverId),
    partnerId: share ? v.partnerId : '', partnerName: share ? nameOf(db, 'partners', v.partnerId) : '',
    share, income: round2(inc), expense: round2(exp), profit: round2(profit),
    partnerAmt: round2(partnerAmt), ownerAmt: round2(profit - partnerAmt), partnerPaid: round2(partnerPaid),
    incomeCount: incomeIn(db, p, (x) => x.vehicleId === v.id).length, expenseCount: exps.length,
    tripCount: trips.length, tripIncome: round2(tripIncome), tripExpense: round2(tripExpense), commission: round2(commission),
  };
}

/** Care Of position. Period figures use p; balance is all-time commission minus all-time payouts. */
export function careOfPL(db, careOf, p) {
  const mine = (x) => x.careOfId === careOf.id;
  const pt = tripsIn(db, p, mine);
  const paidOut = sum(db.careofPayouts.filter((x) => mine(x) && inRange(x.date, p)), (x) => num(x.amount));
  const allCommission = sum(db.trips.filter(mine), (x) => num(x.commission));
  const allPaid = sum(db.careofPayouts.filter(mine), (x) => num(x.amount));
  return {
    careOfId: careOf.id, name: careOf.name, trips: pt.length,
    amount: round2(sum(pt, (x) => num(x.amount))), commission: round2(sum(pt, (x) => num(x.commission))),
    paidOut: round2(paidOut), balance: round2(allCommission - allPaid),
  };
}

/** Partner position: share of profit + expenses they paid themselves − payments already given. */
export function partnerPL(db, partner, p) {
  const rows = db.vehicles.filter((v) => v.partnerId === partner.id).map((v) => vehiclePL(db, v, p));
  const paidOut = sum(db.payouts.filter((x) => x.partnerId === partner.id && inRange(x.date, p)), (x) => num(x.amount));
  const share = sum(rows, (r) => r.partnerAmt);
  const expensesPaid = sum(rows, (r) => r.partnerPaid);
  return {
    partnerId: partner.id, name: partner.name, vehicles: rows,
    income: round2(sum(rows, (r) => r.income)), expense: round2(sum(rows, (r) => r.expense)), profit: round2(sum(rows, (r) => r.profit)),
    share: round2(share), expensesPaid: round2(expensesPaid), paidOut: round2(paidOut), balance: round2(share + expensesPaid - paidOut),
  };
}

export function totals(db, p) {
  const rows = db.vehicles.map((v) => vehiclePL(db, v, p));
  return {
    rows,
    income: round2(sum(rows, (r) => r.income)), expense: round2(sum(rows, (r) => r.expense)), profit: round2(sum(rows, (r) => r.profit)),
    ownerAmt: round2(sum(rows, (r) => r.ownerAmt)), partnerAmt: round2(sum(rows, (r) => r.partnerAmt)),
  };
}

/** income / expense / profit per month for the given month keys */
export function monthly(db, months, filter) {
  const inc = Object.fromEntries(months.map((m) => [m, 0]));
  const exp = Object.fromEntries(months.map((m) => [m, 0]));
  db.income.forEach((x) => { const m = monthKey(x.date); if (m in inc && (!filter || filter(x))) inc[m] += num(x.amount); });
  db.expenses.forEach((x) => { const m = monthKey(x.date); if (m in exp && (!filter || filter(x))) exp[m] += num(x.amount); });
  db.trips.forEach((x) => {
    const m = monthKey(x.date);
    if (m in inc && (!filter || filter(x))) { inc[m] += num(x.amount); exp[m] += num(x.expense) + num(x.commission); }
  });
  return months.map((m) => ({ month: m, income: round2(inc[m]), expense: round2(exp[m]), profit: round2(inc[m] - exp[m]) }));
}

/** month keys to chart for a period: 6–12 months */
export function chartMonths(db, p, today = todayFn()) {
  if (!p.from) {
    const dates = [...db.income.map((x) => x.date), ...db.expenses.map((x) => x.date), ...db.trips.map((x) => x.date)].sort();
    const ms = monthsBetween(dates[0] || today, today);
    return ms.length > 12 ? ms.slice(-12) : ms.length < 6 ? lastMonths(6, today) : ms;
  }
  let list = monthsBetween(p.from, p.to || today);
  if (list.length < 6) list = lastMonths(6, p.to || today);
  return list.slice(-12);
}

function categoryTotals(list) {
  const cats = {};
  list.forEach((x) => { cats[x.category] = (cats[x.category] || 0) + num(x.amount); });
  return Object.entries(cats).map(([label, value]) => ({ label, value: round2(value) })).sort((a, b) => b.value - a.value);
}

export function licenceState(d, today = todayFn()) {
  if (!d.licenseExpiry) return { state: 'none' };
  const days = daysBetween(today, d.licenseExpiry);
  return { state: days < 0 ? 'expired' : days <= 30 ? 'soon' : 'ok', days };
}

/* ---------------- endpoint payloads ---------------- */

export function dashboard(db, today = todayFn()) {
  const d = parse(today), y = d.getFullYear(), m = d.getMonth();
  const month = { from: monthStart(y, m), to: today };
  const last = { from: monthStart(y, m - 1), to: monthEnd(y, m - 1) };
  const t = totals(db, month), lt = totals(db, last);
  const months = lastMonths(6, today);

  const alerts = [];
  db.drivers.forEach((dr) => {
    if (dr.status === 'Inactive') return;
    const l = licenceState(dr, today);
    if (l.state === 'expired') alerts.push({ level: 'red', kind: 'licence-expired', driverId: dr.id, name: dr.name, date: dr.licenseExpiry });
    if (l.state === 'soon') alerts.push({ level: 'amber', kind: 'licence-soon', driverId: dr.id, name: dr.name, date: dr.licenseExpiry, days: l.days });
  });
  db.vehicles.forEach((v) => {
    if (v.status === 'In Repair') alerts.push({ level: 'amber', kind: 'in-repair', vehicleId: v.id, name: v.name });
    if (v.status === 'Active' && !v.driverId) alerts.push({ level: 'gray', kind: 'no-driver', vehicleId: v.id, name: v.name });
  });
  t.rows.forEach((r) => { if (r.profit < 0) alerts.push({ level: 'red', kind: 'loss', vehicleId: r.vehicleId, name: r.name, amount: r.profit }); });
  db.partners.forEach((x) => { const b = partnerPL(db, x, null).balance; if (b > 0) alerts.push({ level: 'blue', kind: 'owe-partner', partnerId: x.id, name: x.name, amount: b }); });

  const pending = db.trips.filter((x) => x.paymentStatus === 'Pending');
  const unpaid = round2(sum(pending, (x) => num(x.amount)));
  if (unpaid > 0) alerts.push({ level: 'amber', kind: 'unpaid-trips', amount: unpaid, count: pending.length });
  const commissionDue = round2(sum(db.careofs.map((c) => careOfPL(db, c, null).balance), (b) => Math.max(0, b)));

  const recent = [
    ...db.income.slice(0, 8).map((x) => ({ kind: 'income', id: x.id, date: x.date, vehicleId: x.vehicleId, vehicleName: nameOf(db, 'vehicles', x.vehicleId), label: x.type, amount: x.amount, createdAt: x.createdAt })),
    ...db.expenses.slice(0, 8).map((x) => ({ kind: 'expense', id: x.id, date: x.date, vehicleId: x.vehicleId, vehicleName: nameOf(db, 'vehicles', x.vehicleId), label: x.category, amount: x.amount, createdAt: x.createdAt })),
  ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : String(b.createdAt).localeCompare(String(a.createdAt)))).slice(0, 8);

  return {
    period: month,
    month: { income: t.income, expense: t.expense, profit: t.profit, ownerAmt: t.ownerAmt, partnerAmt: t.partnerAmt, tripCount: tripsIn(db, month).length },
    lastMonth: { income: lt.income, expense: lt.expense, profit: lt.profit },
    vehicles: t.rows.map(({ vehicleId, name, income, expense, profit }) => ({ vehicleId, name, income, expense, profit })),
    monthly: monthly(db, months),
    counts: {
      vehicles: db.vehicles.length, activeVehicles: db.vehicles.filter((v) => v.status === 'Active').length,
      drivers: db.drivers.length, partners: db.partners.length,
    },
    unpaid, commissionDue,
    alerts, recent,
  };
}

export function profitPage(db, p, today) {
  const t = totals(db, p);
  const months = chartMonths(db, p, today);
  return { period: p, ...t, monthly: monthly(db, months) };
}

export function vehicleDetail(db, v, p, today) {
  const pl = vehiclePL(db, v, p);
  const months = chartMonths(db, p, today);
  return {
    pl,
    monthly: monthly(db, months, (x) => x.vehicleId === v.id),
    categories: categoryTotals([...expensesIn(db, p, (x) => x.vehicleId === v.id), ...tripCostItems(tripsIn(db, p, (x) => x.vehicleId === v.id))]),
  };
}

export function partnerDetail(db, partner, p) {
  return { period: partnerPL(db, partner, p), allTime: partnerPL(db, partner, null) };
}

export function driverStats(db, driver, p) {
  const list = incomeIn(db, p, (x) => x.driverId === driver.id);
  const total = sum(list, (x) => num(x.amount));
  const tr = tripsIn(db, p, (x) => x.driverId === driver.id);
  const tripAmount = sum(tr, (x) => num(x.amount));
  const tripExpense = sum(tr, (x) => num(x.expense));
  return {
    income: round2(total), count: list.length, average: round2(list.length ? total / list.length : 0),
    trips: tr.length, tripAmount: round2(tripAmount), tripExpense: round2(tripExpense), tripNet: round2(tripAmount - tripExpense),
    unpaid: round2(sum(tr.filter((x) => x.paymentStatus === 'Pending'), (x) => num(x.amount))),
  };
}

/* ---------------- reports ---------------- */
// Column types: text | num | money | pl (money coloured by sign) | pct
export const REPORT_TYPES = ['summary', 'vehicles', 'partners', 'drivers', 'categories', 'monthly', 'driverSummary', 'careOf'];

export function report(db, type, p, today = todayFn()) {
  const t = totals(db, p);
  switch (type) {
    case 'summary': {
      const paid = sum(db.payouts.filter((x) => inRange(x.date, p)), (x) => num(x.amount));
      const owed = sum(db.partners.map((x) => partnerPL(db, x, null).balance));
      const months = chartMonths(db, p, today);
      const ser = monthly(db, months);
      return {
        title: 'Business summary',
        cols: [{ label: 'Item', type: 'text' }, { label: 'Value', type: 'raw', align: 'right' }],
        rows: [
          ['Total income', t.income, 'money'], ['Total expenses', t.expense, 'money'],
          [t.profit >= 0 ? 'Net profit' : 'Net loss', t.profit, 'pl'],
          ['Profit margin', t.income ? `${Math.round((t.profit / t.income) * 100)}%` : '—', 'text'],
          ['Your share (after partner splits)', t.ownerAmt, 'pl'], ['Partners’ share', t.partnerAmt, 'pl'],
          ['Paid to partners in this period', round2(paid), 'money'], ['Partner balances still due (all time)', round2(owed), 'pl'],
          ['Income entries', incomeIn(db, p).length, 'num'], ['Expense entries', expensesIn(db, p).length, 'num'], ['Trips', tripsIn(db, p).length, 'num'],
          ['Vehicles (active / total)', `${db.vehicles.filter((v) => v.status === 'Active').length} / ${db.vehicles.length}`, 'text'],
          ['Shared vehicles', db.vehicles.filter((v) => partnerShareOf(db, v)).length, 'num'],
          ['Drivers', db.drivers.length, 'num'], ['Partners', db.partners.length, 'num'],
        ],
        chart: {
          type: 'columns', labels: months,
          series: [{ name: 'Income', color: 'income', values: ser.map((x) => x.income) }, { name: 'Expenses', color: 'expense', values: ser.map((x) => x.expense) }],
        },
      };
    }
    case 'vehicles':
      return {
        title: 'Vehicle-wise profit & loss',
        cols: [
          { label: 'Vehicle', type: 'text' }, { label: 'Plate', type: 'text' }, { label: 'Type', type: 'text' }, { label: 'Status', type: 'text' },
          { label: 'Driver', type: 'text' }, { label: 'Partner', type: 'text' }, { label: 'Partner %', type: 'num' },
          { label: 'Income', type: 'money' }, { label: 'Expenses', type: 'money' }, { label: 'Profit / Loss', type: 'pl' },
          { label: 'Your share', type: 'pl' }, { label: 'Partner share', type: 'pl' },
        ],
        rows: t.rows.map((r) => [r.name, r.plate, r.type, r.status, r.driverName || '—', r.partnerName || '—', r.share, r.income, r.expense, r.profit, r.ownerAmt, r.partnerAmt]),
        total: ['Total', '', '', '', '', '', '', t.income, t.expense, t.profit, t.ownerAmt, t.partnerAmt],
        chart: { type: 'hbars', diverging: true, items: [...t.rows].sort((a, b) => b.profit - a.profit).map((r) => ({ label: r.name, value: r.profit })) },
      };
    case 'partners': {
      const pr = db.partners.map((x) => ({ x, pl: partnerPL(db, x, p), all: partnerPL(db, x, null) }));
      return {
        title: 'Partner-wise settlement',
        cols: [
          { label: 'Partner', type: 'text' }, { label: 'Phone', type: 'text' }, { label: 'Shared vehicles', type: 'text' },
          { label: 'Income', type: 'money' }, { label: 'Expenses', type: 'money' }, { label: 'Profit / Loss', type: 'pl' },
          { label: 'Their share', type: 'pl' }, { label: 'Expenses they paid', type: 'money' }, { label: 'Paid to them', type: 'money' },
          { label: 'Balance due (all time)', type: 'pl' },
        ],
        rows: pr.map((r) => [r.x.name, r.x.phone, r.pl.vehicles.map((v) => v.name).join(', ') || '—', r.pl.income, r.pl.expense, r.pl.profit, r.pl.share, r.pl.expensesPaid, r.pl.paidOut, r.all.balance]),
        total: ['Total', '', '', ...['income', 'expense', 'profit', 'share', 'expensesPaid', 'paidOut'].map((k) => round2(sum(pr, (r) => r.pl[k]))), round2(sum(pr, (r) => r.all.balance))],
        note: 'Balance due = their share of profit + expenses they paid − payments made to them. Positive = you owe them.',
      };
    }
    case 'drivers': {
      const dr = db.drivers.map((d) => {
        const s = driverStats(db, d, p);
        return [d.name, d.phone, db.vehicles.filter((v) => v.driverId === d.id).map((v) => v.name).join(', ') || '—', d.licenseExpiry || '—', d.status, s.count, s.income, s.average, s.trips, s.tripAmount, round2(s.income + s.tripAmount)];
      }).sort((a, b) => b[10] - a[10]);
      return {
        title: 'Driver-wise income',
        cols: [
          { label: 'Driver', type: 'text' }, { label: 'Phone', type: 'text' }, { label: 'Vehicle', type: 'text' }, { label: 'Licence expiry', type: 'date' },
          { label: 'Status', type: 'text' }, { label: 'Entries', type: 'num' }, { label: 'Income brought in', type: 'money' }, { label: 'Avg per entry', type: 'money' },
          { label: 'Trips', type: 'num' }, { label: 'Trip amount', type: 'money' }, { label: 'Total brought in', type: 'money' },
        ],
        rows: dr,
        total: ['Total', '', '', '', '', sum(dr, (r) => r[5]), round2(sum(dr, (r) => r[6])), '', sum(dr, (r) => r[8]), round2(sum(dr, (r) => r[9])), round2(sum(dr, (r) => r[10]))],
        chart: { type: 'hbars', items: dr.map((r) => ({ label: r[0], value: r[10] })) },
        note: 'Total brought in = income entries + trip amounts for the period.',
      };
    }
    case 'categories': {
      const list = [...expensesIn(db, p), ...tripCostItems(tripsIn(db, p))];
      const cats = categoryTotals(list);
      const tot = sum(list, (x) => num(x.amount));
      const count = (k) => list.filter((x) => x.category === k).length;
      const vehicleCols = db.vehicles.map((v) => ({ label: v.name, type: 'money' }));
      return {
        title: 'Expenses by category',
        cols: [{ label: 'Category', type: 'text' }, { label: 'Entries', type: 'num' }, ...vehicleCols, { label: 'Total', type: 'money' }, { label: '% of total', type: 'text' }],
        rows: cats.map((c) => [
          c.label, count(c.label),
          ...db.vehicles.map((v) => round2(sum(list.filter((x) => x.category === c.label && x.vehicleId === v.id), (x) => num(x.amount)))),
          c.value, tot ? `${Math.round((c.value / tot) * 100)}%` : '—',
        ]),
        total: ['Total', list.length, ...db.vehicles.map((v) => round2(sum(list.filter((x) => x.vehicleId === v.id), (x) => num(x.amount)))), round2(tot), tot ? '100%' : ''],
        chart: { type: 'hbars', color: 'expense', items: cats },
      };
    }
    case 'monthly': {
      let ms = chartMonths(db, p, today).filter((m) => !p.from || (m >= p.from.slice(0, 7) && m <= (p.to || today).slice(0, 7)));
      if (!ms.length) ms = chartMonths(db, p, today);
      let run = 0;
      const ser = monthly(db, ms);
      return {
        title: 'Month-wise profit & loss',
        cols: [{ label: 'Month', type: 'month' }, { label: 'Income', type: 'money' }, { label: 'Expenses', type: 'money' }, { label: 'Profit / Loss', type: 'pl' }, { label: 'Running total', type: 'pl' }],
        rows: ser.map((m) => { run += m.profit; return [m.month, m.income, m.expense, m.profit, round2(run)]; }),
        total: ['Total', round2(sum(ser, (m) => m.income)), round2(sum(ser, (m) => m.expense)), round2(sum(ser, (m) => m.profit)), ''],
        chart: { type: 'columns', labels: ms, series: [{ name: 'Profit / Loss', color: 'income', colorNeg: 'expense', values: ser.map((m) => m.profit) }] },
      };
    }
    case 'driverSummary': {
      const rows = db.drivers.map((d) => {
        const tr = tripsIn(db, p, (x) => x.driverId === d.id);
        const byType = TRIP_TYPES.map((ty) => round2(sum(tr.filter((x) => x.tripType === ty), (x) => num(x.amount))));
        const amount = round2(sum(tr, (x) => num(x.amount)));
        const exp = round2(sum(tr, (x) => num(x.expense)));
        return [d.name, tr.length, ...byType, exp, amount, round2(amount - exp)];
      });
      const col = (i) => round2(sum(rows, (r) => r[i]));
      const n = TRIP_TYPES.length;
      return {
        title: 'Driver-wise trip summary',
        cols: [{ label: 'Driver', type: 'text' }, { label: 'Trips', type: 'num' }, ...TRIP_TYPES.map((ty) => ({ label: ty, type: 'money' })),
          { label: 'Expense', type: 'money' }, { label: 'Total', type: 'money' }, { label: 'Net', type: 'pl' }],
        rows,
        total: ['Total', col(1), ...TRIP_TYPES.map((_, i) => col(2 + i)), col(2 + n), col(3 + n), col(4 + n)],
        chart: { type: 'hbars', items: rows.map((r) => ({ label: r[0], value: r[3 + n] })) },
        note: 'Net = trip total − trip expense (Care Of commission is not deducted here).',
      };
    }
    case 'careOf': {
      const rows = db.careofs.map((c) => careOfPL(db, c, p));
      return {
        title: 'Care Of commission',
        cols: [{ label: 'Care Of', type: 'text' }, { label: 'Trips', type: 'num' }, { label: 'Amount', type: 'money' }, { label: 'Commission', type: 'money' }, { label: 'Paid', type: 'money' }, { label: 'Balance', type: 'pl' }],
        rows: rows.map((r) => [r.name, r.trips, r.amount, r.commission, r.paidOut, r.balance]),
        total: ['Total', sum(rows, (r) => r.trips), ...['amount', 'commission', 'paidOut', 'balance'].map((k) => round2(sum(rows, (r) => r[k])))],
        chart: { type: 'hbars', items: rows.map((r) => ({ label: r.name, value: r.commission })) },
        note: 'Balance = all-time commission − all-time payouts. Positive = you owe them.',
      };
    }
    default:
      return null;
  }
}
