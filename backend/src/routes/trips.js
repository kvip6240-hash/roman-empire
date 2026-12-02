/* Trips, Care Of (referrers who earn commission) and Care Of payouts. */
import { Trip, CareOf, CareOfPayout, Driver, Vehicle, Settings } from '../models/index.js';
import * as C from '../models/constants.js';
import { crudRouter, queryId, escapeRegex } from '../utils/crud.js';
import { rangeFromQuery, dateQuery, today, isValidDate } from '../utils/dates.js';
import { suggestAmount, suggestCommission, normaliseTrip, nextTripNo } from '../services/trips.js';
import { badRequest, conflict } from '../utils/httpError.js';

const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const empty = (v) => v === '' || v === null || v === undefined;
const pick = (q, name, allowed) => {
  const v = q[name];
  if (v == null || v === '') return undefined;
  if (allowed && !allowed.includes(String(v))) throw badRequest(`${name} is not valid`);
  return String(v);
};
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const sum = (rows, k) => round2(rows.reduce((a, r) => a + (Number(r[k]) || 0), 0));

/** Highest existing trip number, compared numerically ('Trip-1000' > 'Trip-999'). */
async function lastTripNo() {
  const rows = await Trip.find({ tripNo: { $exists: true, $ne: '' } }, { tripNo: 1 }).lean();
  let best = null, bestN = -1;
  for (const r of rows) {
    const m = /(\d+)\s*$/.exec(r.tripNo || '');
    const n = m ? parseInt(m[1], 10) : -1;
    if (n > bestN) { bestN = n; best = r.tripNo; }
  }
  return best;
}

/** Fills suggested amount / commission on create, normalises, sets the paid date. */
async function prepareTrip(out, _req, doc) {
  const base = doc ? doc.toObject() : {};
  if (!doc) {
    if (empty(out.amount)) {
      const s = await Settings.findOne({ key: 'main' }).lean();
      out.amount = suggestAmount({ ...out, extraHours: out.extraHours ?? 0 }, s?.rates || {});
    }
    if (empty(out.commission)) {
      const co = out.careOfId ? await CareOf.findById(out.careOfId).lean() : null;
      out.commission = suggestCommission(out.amount, co);
    }
  }
  if ('extraHours' in out && out.extraHours === null) out.extraHours = 0;
  if ('expense' in out && out.expense === null) out.expense = 0;
  if ('commission' in out && out.commission === null) out.commission = 0;
  const merged = normaliseTrip({ ...base, ...out });
  for (const k of ['hours', 'extraHours', 'commission', 'paidDate']) {
    if (!doc || k in out || merged[k] !== base[k]) out[k] = merged[k];
  }
  if (merged.paymentStatus === 'Paid' && !out.paidDate && !merged.paidDate) out.paidDate = today();
  if (!doc) out.tripNo = nextTripNo(await lastTripNo());
}

export const trips = crudRouter({
  model: Trip,
  sort: { date: -1, createdAt: -1 },
  fields: ['date', 'driverId', 'vehicleId', 'guestName', 'pickup', 'dropoff', 'tripType', 'hours', 'extraHours', 'amount', 'expense', 'expenseDetails', 'careOfId', 'commission', 'paymentStatus', 'paidDate', 'notes'],
  refs: { driverId: Driver, vehicleId: Vehicle, careOfId: CareOf },
  numbers: ['hours', 'extraHours', 'amount', 'expense', 'commission'],
  filter: (q) => {
    const s = String(q.q || '').trim();
    const re = s ? new RegExp(escapeRegex(s), 'i') : null;
    return clean({
      ...dateQuery(rangeFromQuery(q)),
      driverId: queryId(q, 'driverId'), vehicleId: queryId(q, 'vehicleId'), careOfId: queryId(q, 'careOfId'),
      paymentStatus: pick(q, 'status', C.PAYMENT_STATUS), tripType: pick(q, 'tripType', C.TRIP_TYPES),
      ...(re ? { $or: ['guestName', 'pickup', 'dropoff', 'notes', 'tripNo'].map((p) => ({ [p]: re })) } : {}),
    });
  },
  prepare: prepareTrip,
  extend: (router, { load }) => {
    // POST /api/trips/:id/paid  { paid: boolean, date?: 'YYYY-MM-DD' }
    router.post('/:id/paid', async (req, res) => {
      const t = await load(req.params.id);
      const { paid, date } = req.body || {};
      if (typeof paid !== 'boolean') throw badRequest('paid must be true or false');
      if (date !== undefined && date !== '' && !isValidDate(date)) throw badRequest('date must be a date like 2026-01-31');
      t.paymentStatus = paid ? 'Paid' : 'Pending';
      t.paidDate = paid ? (date || today()) : '';
      await t.save();
      res.json(t.toJSON());
    });
  },
});

/* ---------------- Care Of ---------------- */
/** Returns (id) => { period, allTime } for the given Care Of ids and date range. */
async function careOfFigures(ids, p) {
  const [periodTrips, allTrips, periodPays, allPays] = await Promise.all([
    Trip.find({ careOfId: { $in: ids }, ...dateQuery(p) }, { careOfId: 1, amount: 1, commission: 1 }).lean(),
    Trip.find({ careOfId: { $in: ids } }, { careOfId: 1, commission: 1 }).lean(),
    CareOfPayout.find({ careOfId: { $in: ids }, ...dateQuery(p) }, { careOfId: 1, amount: 1 }).lean(),
    CareOfPayout.find({ careOfId: { $in: ids } }, { careOfId: 1, amount: 1 }).lean(),
  ]);
  const of = (rows, id) => rows.filter((r) => String(r.careOfId) === id);
  return (id) => {
    const pt = of(periodTrips, id);
    const allCommission = sum(of(allTrips, id), 'commission');
    const allPaid = sum(of(allPays, id), 'amount');
    return {
      period: { trips: pt.length, amount: sum(pt, 'amount'), commission: sum(pt, 'commission'), paid: sum(of(periodPays, id), 'amount') },
      allTime: { commission: allCommission, paid: allPaid, balance: round2(allCommission - allPaid) },
    };
  };
}

export const careofs = crudRouter({
  model: CareOf,
  sort: { name: 1 },
  fields: ['name', 'phone', 'notes', 'commissionType', 'commissionValue'],
  numbers: ['commissionValue'],
  normalise: (o) => { if (o.commissionValue === null) o.commissionValue = 0; },
  filter: (q) => {
    const s = String(q.q || '').trim();
    if (!s) return {};
    const re = new RegExp(escapeRegex(s), 'i');
    return { $or: [{ name: re }, { phone: re }] };
  },
  afterList: async (items, req) => {
    const fig = await careOfFigures(items.map((i) => i.id), rangeFromQuery(req.query));
    return items.map((i) => {
      const f = fig(String(i.id));
      return { ...i, stats: { ...f.period, balance: f.allTime.balance } };
    });
  },
  beforeDelete: async (doc) => {
    const n = await Trip.countDocuments({ careOfId: doc._id });
    if (n) throw conflict(`This Care Of has ${n} trip${n === 1 ? '' : 's'} – remove it from those trips first`);
    const r = await CareOfPayout.deleteMany({ careOfId: doc._id });
    return { deletedPayouts: r.deletedCount };
  },
  extend: (router, { load }) => {
    router.get('/:id/summary', async (req, res) => {
      const c = await load(req.params.id);
      const p = rangeFromQuery(req.query);
      const fig = await careOfFigures([c._id], p);
      const list = await Trip.find({ careOfId: c._id, ...dateQuery(p) }).sort({ date: -1, createdAt: -1 });
      res.json({ ...fig(String(c._id)), trips: list.map((t) => t.toJSON()) });
    });
  },
});

/* ---------------- Care Of payouts ---------------- */
export const careofPayouts = crudRouter({
  model: CareOfPayout,
  sort: { date: -1, createdAt: -1 },
  fields: ['careOfId', 'date', 'amount', 'method', 'note'],
  refs: { careOfId: CareOf },
  numbers: ['amount'],
  filter: (q) => clean({ ...dateQuery(rangeFromQuery(q)), careOfId: queryId(q, 'careOfId') }),
});
