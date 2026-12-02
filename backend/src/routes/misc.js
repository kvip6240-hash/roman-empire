/* Settings, lookup lists, reports, dashboard, backup / restore and wipe. */
import { Router } from 'express';
import mongoose from 'mongoose';
import { Settings, DEFAULT_SETTINGS, Vehicle, Driver, Partner, Income, Expense, Payout, Trip, CareOf, CareOfPayout } from '../models/index.js';
import * as C from '../models/constants.js';
import * as finance from '../services/finance.js';
import { rangeFromQuery, todayFromQuery } from '../utils/dates.js';
import { badRequest, notFound } from '../utils/httpError.js';
import { isId } from '../utils/crud.js';

/* ---------------- settings ---------------- */
export const settings = Router();
const RATE_KEYS = ['fullDay', 'halfDay', 'hourly', 'transfer', 'pointToPoint', 'extraHour'];

async function getSettings() {
  return Settings.findOneAndUpdate({ key: 'main' }, { $setOnInsert: { key: 'main', ...DEFAULT_SETTINGS } }, { upsert: true, returnDocument: 'after', runValidators: true });
}
settings.get('/', async (_req, res) => res.json((await getSettings()).toJSON()));
settings.put('/', async (req, res) => {
  const s = await getSettings();
  for (const k of ['company', 'tagline', 'currency']) if (req.body && req.body[k] !== undefined) s[k] = String(req.body[k]).trim();
  if (req.body && req.body.rates !== undefined) {
    const r = req.body.rates;
    if (!r || typeof r !== 'object' || Array.isArray(r)) throw badRequest('rates must be an object');
    for (const k of RATE_KEYS) {
      if (r[k] === undefined) continue;
      const n = typeof r[k] === 'number' ? r[k] : (typeof r[k] === 'string' && r[k].trim() !== '' ? Number(r[k]) : NaN);
      if (!Number.isFinite(n) || n < 0) throw badRequest(`${k} rate must be a number, 0 or more`);
      s.set(`rates.${k}`, n);
    }
  }
  await s.save();
  res.json(s.toJSON());
});

/* ---------------- lookup lists for dropdowns ---------------- */
export const meta = Router();
meta.get('/', (_req, res) => res.json({
  vehicleTypes: C.VEHICLE_TYPES, vehicleStatus: C.VEHICLE_STATUS, driverStatus: C.DRIVER_STATUS,
  expenseCategories: C.EXPENSE_CATEGORIES, incomeTypes: C.INCOME_TYPES, payMethods: C.PAY_METHODS, paidBy: C.PAID_BY,
  tripTypes: C.TRIP_TYPES, paymentStatus: C.PAYMENT_STATUS, commissionTypes: C.COMMISSION_TYPES,
  reportTypes: finance.REPORT_TYPES,
}));

/* ---------------- dashboard, profit & loss, reports ---------------- */
export const reports = Router();
reports.get('/dashboard', async (req, res) => {
  res.json(finance.dashboard(await finance.snapshot(), todayFromQuery(req.query)));
});
reports.get('/profit', async (req, res) => {
  res.json(finance.profitPage(await finance.snapshot(), rangeFromQuery(req.query), todayFromQuery(req.query)));
});
reports.get('/:type', async (req, res) => {
  if (!finance.REPORT_TYPES.includes(req.params.type)) throw notFound(`Unknown report. Use one of: ${finance.REPORT_TYPES.join(', ')}`);
  const p = rangeFromQuery(req.query);
  res.json({ type: req.params.type, period: p, ...finance.report(await finance.snapshot(), req.params.type, p, todayFromQuery(req.query)) });
});

/* ---------------- backup / restore / wipe ---------------- */
export const data = Router();
const REQUIRED = { vehicles: Vehicle, drivers: Driver, partners: Partner, income: Income, expenses: Expense, payouts: Payout };
const COLLECTIONS = { ...REQUIRED, trips: Trip, careofs: CareOf, careofPayouts: CareOfPayout };

data.get('/backup', async (_req, res) => {
  const out = { app: 'roman-empire', version: 1, exportedAt: new Date().toISOString(), settings: (await getSettings()).toJSON() };
  for (const [k, M] of Object.entries(COLLECTIONS)) out[k] = (await M.find().sort({ createdAt: 1 })).map((d) => d.toJSON());
  res.json(out);
});

data.post('/restore', async (req, res) => {
  const b = req.body || {};
  if (b.app !== 'roman-empire' || !Object.keys(REQUIRED).every((k) => Array.isArray(b[k]))) throw badRequest('This is not a valid Roman Empire backup file');
  // 1. build + validate every document first, so a bad file never wipes your data
  const docs = {};
  for (const [k, M] of Object.entries(COLLECTIONS)) {
    docs[k] = [];
    if (b[k] !== undefined && !Array.isArray(b[k])) throw badRequest(`${k} must be a list`);
    for (const [i, raw] of (b[k] ?? []).entries()) {
      const { id, _id, ...rest } = raw || {};
      const realId = id || _id;
      if (!isId(String(realId || ''))) throw badRequest(`${k}[${i}] has an invalid id`);
      const doc = new M({ ...rest, _id: new mongoose.Types.ObjectId(String(realId)) });
      try {
        await doc.validate();
      } catch (err) {
        throw badRequest(`${k}[${i}]: ${err.errors ? Object.values(err.errors)[0].message : err.message}`);
      }
      docs[k].push(doc);
    }
  }
  // 2. replace
  for (const [k, M] of Object.entries(COLLECTIONS)) {
    await M.deleteMany({});
    if (docs[k].length) await M.insertMany(docs[k].map((d) => d.toObject()), { ordered: true });
  }
  if (b.settings) {
    const s = await getSettings();
    for (const k of ['company', 'tagline', 'currency']) if (b.settings[k] !== undefined) s[k] = b.settings[k];
    for (const k of RATE_KEYS) {
      const n = b.settings.rates?.[k];
      if (typeof n === 'number' && Number.isFinite(n) && n >= 0) s.set(`rates.${k}`, n);
    }
    await s.save();
  }
  res.json({ ok: true, counts: Object.fromEntries(Object.keys(COLLECTIONS).map((k) => [k, docs[k].length])) });
});

/** DELETE /api/data  body: { "confirm": "DELETE" } – removes all business data (keeps login + settings). */
data.delete('/', async (req, res) => {
  if (!req.body || req.body.confirm !== 'DELETE') throw badRequest('Send { "confirm": "DELETE" } to delete all data');
  for (const M of Object.values(COLLECTIONS)) await M.deleteMany({});
  res.json({ ok: true });
});
