/* CRUD APIs: vehicles, drivers, partners, income, expenses, payouts. */
import { Vehicle, Driver, Partner, Income, Expense, Payout, Trip } from '../models/index.js';
import { crudRouter, queryId, escapeRegex } from '../utils/crud.js';
import { rangeFromQuery, dateQuery, todayFromQuery } from '../utils/dates.js';
import * as finance from '../services/finance.js';
import { badRequest, HttpError } from '../utils/httpError.js';

const textSearch = (q, paths) => {
  const s = String(q || '').trim();
  if (!s) return {};
  const re = new RegExp(escapeRegex(s), 'i');
  return { $or: paths.map((p) => ({ [p]: re })) };
};
const pick = (q, name, allowed) => {
  const v = q[name];
  if (v == null || v === '') return undefined;
  if (allowed && !allowed.includes(String(v))) throw badRequest(`${name} is not valid`);
  return String(v);
};
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

async function guardTrips(field, label, doc) {
  const n = await Trip.countDocuments({ [field]: doc._id });
  if (n) throw new HttpError(409, `This ${label} has ${n} trip${n === 1 ? '' : 's'} � set it Inactive instead`);
}

/* ---------------- vehicles ---------------- */
export const vehicles = crudRouter({
  model: Vehicle,
  sort: { createdAt: 1 },
  fields: ['name', 'plate', 'type', 'year', 'status', 'driverId', 'partnerId', 'partnerShare', 'purchaseDate', 'notes'],
  refs: { driverId: Driver, partnerId: Partner },
  numbers: ['year', 'partnerShare'],
  normalise: (o) => { if (o.partnerShare === null) o.partnerShare = 50; },
  filter: (q) => clean({
    type: pick(q, 'type'), status: pick(q, 'status'),
    driverId: queryId(q, 'driverId'), partnerId: queryId(q, 'partnerId'),
    ...textSearch(q.q, ['name', 'plate']),
  }),
  // every list item gets its profit / loss for ?from=&to=
  afterList: async (items, req) => {
    const p = rangeFromQuery(req.query);
    const db = await finance.snapshot();
    return items.map((v) => ({ ...v, pl: finance.vehiclePL(db, db.byId.vehicles.get(v.id), p) }));
  },
  extend: (router, { load }) => {
    // GET /api/vehicles/:id/summary?from=&to=  → P&L, monthly chart, expense categories
    router.get('/:id/summary', async (req, res) => {
      const v = await load(req.params.id);
      const db = await finance.snapshot();
      res.json(finance.vehicleDetail(db, db.byId.vehicles.get(String(v._id)), rangeFromQuery(req.query), todayFromQuery(req.query)));
    });
  },
  beforeDelete: async (doc) => {
    await guardTrips('vehicleId', 'vehicle', doc);
    const [inc, exp] = await Promise.all([Income.deleteMany({ vehicleId: doc._id }), Expense.deleteMany({ vehicleId: doc._id })]);
    return { deletedIncome: inc.deletedCount, deletedExpenses: exp.deletedCount };
  },
});

/* ---------------- drivers ---------------- */
export const drivers = crudRouter({
  model: Driver,
  sort: { name: 1 },
  fields: ['name', 'phone', 'licenseNo', 'licenseExpiry', 'joinDate', 'status', 'address', 'notes'],
  filter: (q) => clean({ status: pick(q, 'status'), ...textSearch(q.q, ['name', 'phone', 'licenseNo']) }),
  afterList: async (items, req) => {
    const p = rangeFromQuery(req.query);
    const today = todayFromQuery(req.query);
    const db = await finance.snapshot();
    return items.map((d) => ({
      ...d,
      vehicles: db.vehicles.filter((v) => v.driverId === d.id).map((v) => ({ id: v.id, name: v.name, plate: v.plate })),
      stats: finance.driverStats(db, d, p),
      licence: finance.licenceState(d, today),
    }));
  },
  extend: (router, { load }) => {
    router.get('/:id/summary', async (req, res) => {
      const d = (await load(req.params.id)).toJSON();
      const db = await finance.snapshot();
      const p = rangeFromQuery(req.query);
      res.json({
        stats: finance.driverStats(db, d, p),
        licence: finance.licenceState(d, todayFromQuery(req.query)),
        vehicles: db.vehicles.filter((v) => v.driverId === d.id).map((v) => ({ id: v.id, name: v.name, plate: v.plate })),
      });
    });
  },
  beforeDelete: async (doc) => {
    await guardTrips('driverId', 'driver', doc);
    const r = await Vehicle.updateMany({ driverId: doc._id }, { $set: { driverId: null } });
    return { unassignedVehicles: r.modifiedCount };
  },
});

/* ---------------- partners ---------------- */
export const partners = crudRouter({
  model: Partner,
  sort: { name: 1 },
  fields: ['name', 'phone', 'email', 'idNumber', 'joinDate', 'address', 'notes'],
  filter: (q) => clean({ ...textSearch(q.q, ['name', 'phone', 'email']) }),
  afterList: async (items, req) => {
    const p = rangeFromQuery(req.query);
    const db = await finance.snapshot();
    return items.map((x) => {
      const pl = finance.partnerPL(db, x, p);
      return {
        ...x,
        vehicles: pl.vehicles.map((v) => ({ id: v.vehicleId, name: v.name, plate: v.plate, share: v.share })),
        share: pl.share,
        balance: finance.partnerPL(db, x, null).balance,
      };
    });
  },
  extend: (router, { load }) => {
    // GET /api/partners/:id/summary?from=&to=  → period figures + all-time balance
    router.get('/:id/summary', async (req, res) => {
      const x = (await load(req.params.id)).toJSON();
      const db = await finance.snapshot();
      res.json(finance.partnerDetail(db, x, rangeFromQuery(req.query)));
    });
  },
  beforeDelete: async (doc) => {
    const [v, pay] = await Promise.all([
      Vehicle.updateMany({ partnerId: doc._id }, { $set: { partnerId: null } }),
      Payout.deleteMany({ partnerId: doc._id }),
    ]);
    return { vehiclesNowCompanyOwned: v.modifiedCount, deletedPayouts: pay.deletedCount };
  },
});

/* ---------------- income ---------------- */
export const income = crudRouter({
  model: Income,
  sort: { date: -1, createdAt: -1 },
  fields: ['vehicleId', 'driverId', 'date', 'type', 'amount', 'note'],
  refs: { vehicleId: Vehicle, driverId: Driver },
  numbers: ['amount'],
  filter: (q) => clean({
    ...dateQuery(rangeFromQuery(q)),
    vehicleId: queryId(q, 'vehicleId'), driverId: queryId(q, 'driverId'), type: pick(q, 'type'),
    ...textSearch(q.q, ['note']),
  }),
});

/* ---------------- expenses ---------------- */
export const expenses = crudRouter({
  model: Expense,
  sort: { date: -1, createdAt: -1 },
  fields: ['vehicleId', 'date', 'category', 'amount', 'paidBy', 'note'],
  refs: { vehicleId: Vehicle },
  numbers: ['amount'],
  filter: (q) => clean({
    ...dateQuery(rangeFromQuery(q)),
    vehicleId: queryId(q, 'vehicleId'), category: pick(q, 'category'), paidBy: pick(q, 'paidBy', ['Company', 'Partner']),
    ...textSearch(q.q, ['note', 'category']),
  }),
});

/* ---------------- payouts (payments to partners) ---------------- */
export const payouts = crudRouter({
  model: Payout,
  sort: { date: -1, createdAt: -1 },
  fields: ['partnerId', 'date', 'amount', 'method', 'note'],
  refs: { partnerId: Partner },
  numbers: ['amount'],
  filter: (q) => clean({ ...dateQuery(rangeFromQuery(q)), partnerId: queryId(q, 'partnerId') }),
});
