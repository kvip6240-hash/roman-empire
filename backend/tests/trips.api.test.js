/* Trips / Care Of APIs. Uses its own database so it never clashes with api.test.js. */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-test-secret-test-secret-123456';

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { today } from '../src/utils/dates.js';

const uri = 'mongodb://127.0.0.1:27017/roman_empire_test_trips';
let app, token, driver, vehicle, careOf, trip1, trip2;
const auth = () => ({ Authorization: `Bearer ${token}` });
const api = {
  get: (u) => request(app).get(u).set(auth()),
  post: (u, b) => request(app).post(u).set(auth()).send(b),
  put: (u, b) => request(app).put(u).set(auth()).send(b),
  del: (u, b) => request(app).delete(u).set(auth()).send(b),
};

before(async () => {
  await connectDB(uri);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  app = createApp();
  const r = await request(app).post('/api/auth/setup').send({ name: 'O', email: 'o@x.com', password: 'secret123' });
  token = r.body.token;
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDB();
});

test('setup: driver, vehicle, care of, rates, meta', async () => {
  driver = (await api.post('/api/drivers', { name: 'Ali', phone: '1' })).body;
  vehicle = (await api.post('/api/vehicles', { name: 'Lexus', plate: 'A1', type: 'Car' })).body;
  const c = await api.post('/api/careofs', { name: 'Hotel X', commissionType: 'percent', commissionValue: 10 });
  assert.equal(c.status, 201);
  careOf = c.body;
  assert.equal((await api.post('/api/careofs', { name: 'Bad', commissionType: 'percent', commissionValue: 150 })).status, 400);
  const s = await api.put('/api/settings', { rates: { fullDay: 900, extraHour: 80 } });
  assert.equal(s.status, 200);
  assert.equal(s.body.rates.fullDay, 900);
  assert.equal((await api.put('/api/settings', { rates: { fullDay: -1 } })).status, 400);
  assert.equal((await api.put('/api/settings', { rates: { fullDay: 'abc' } })).status, 400);
  const m = (await api.get('/api/meta')).body;
  assert.ok(m.tripTypes.includes('Hourly') && m.paymentStatus.includes('Paid') && m.commissionTypes.includes('fixed'));
});

test('create trip suggests amount, commission and trip number', async () => {
  const r = await api.post('/api/trips', { date: '2026-03-01', driverId: driver.id, vehicleId: vehicle.id, tripType: 'Full Day', extraHours: 2, careOfId: careOf.id, amount: '', commission: '' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.amount, 1060);
  assert.equal(r.body.commission, 106);
  assert.equal(r.body.tripNo, 'Trip-001');
  trip1 = r.body;
  const r2 = await api.post('/api/trips', { date: '2026-03-02', driverId: driver.id, vehicleId: vehicle.id, tripType: 'Full Day', careOfId: careOf.id, amount: 1100, commission: 50 });
  assert.equal(r2.status, 201);
  assert.equal(r2.body.amount, 1100);
  assert.equal(r2.body.commission, 50);
  assert.equal(r2.body.tripNo, 'Trip-002');
  trip2 = r2.body;
  assert.equal((await api.post('/api/trips', { date: '2026-03-02', driverId: driver.id, tripType: 'Full Day' })).status, 400);
});

test('update keeps editable amount; type change clears hours/extraHours', async () => {
  const r = await api.put(`/api/trips/${trip2.id}`, { guestName: 'Mr Smith' });
  assert.equal(r.status, 200);
  assert.equal(r.body.amount, 1100);
  assert.equal(r.body.commission, 50);
  assert.equal(r.body.tripNo, 'Trip-002');
  const t = await api.put(`/api/trips/${trip1.id}`, { tripType: 'Transfer' });
  assert.equal(t.body.hours, null);
  assert.equal(t.body.extraHours, 0);
  assert.equal(t.body.amount, 1060);
});

test('mark paid, filters, q search', async () => {
  const p = await api.post(`/api/trips/${trip1.id}/paid`, { paid: true });
  assert.equal(p.status, 200);
  assert.equal(p.body.paymentStatus, 'Paid');
  assert.equal(p.body.paidDate, today());
  assert.equal((await api.get('/api/trips?status=Pending')).body.length, 1);
  assert.equal((await api.get('/api/trips?status=Paid')).body.length, 1);
  assert.equal((await api.get(`/api/trips?careOfId=${careOf.id}&from=2026-03-02&to=2026-03-31`)).body.length, 1);
  assert.equal((await api.get('/api/trips?q=smith')).body.length, 1);
  assert.equal((await api.get('/api/trips?q=Trip-001')).body.length, 1);
  const u = await api.post(`/api/trips/${trip1.id}/paid`, { paid: false });
  assert.equal(u.body.paymentStatus, 'Pending');
  assert.equal(u.body.paidDate, '');
  const put = await api.put(`/api/trips/${trip1.id}`, { paymentStatus: 'Paid' });
  assert.equal(put.body.paidDate, today());
  const d = await api.post(`/api/trips/${trip1.id}/paid`, { paid: true, date: '2026-03-10' });
  assert.equal(d.body.paidDate, '2026-03-10');
  assert.equal((await api.post(`/api/trips/${trip1.id}/paid`, { paid: 'yes' })).status, 400);
});

test('care of summary, payouts and balance', async () => {
  let s = (await api.get(`/api/careofs/${careOf.id}/summary?from=2026-03-01&to=2026-03-31`)).body;
  assert.equal(s.period.trips, 2);
  assert.equal(s.period.commission, 156);
  assert.equal(s.allTime.balance, 156);
  assert.equal(s.trips.length, 2);
  assert.equal(s.trips[0].date, '2026-03-02');
  const p = await api.post('/api/careof-payouts', { careOfId: careOf.id, date: '2026-03-15', amount: 100 });
  assert.equal(p.status, 201);
  s = (await api.get(`/api/careofs/${careOf.id}/summary?from=2026-03-01&to=2026-03-31`)).body;
  assert.equal(s.period.paid, 100);
  assert.equal(s.allTime.balance, 56);
  const list = (await api.get('/api/careofs?from=2026-04-01&to=2026-04-30')).body;
  assert.deepEqual(list[0].stats, { trips: 0, amount: 0, commission: 0, paid: 0, balance: 56 });
  assert.equal((await api.get(`/api/careof-payouts?careOfId=${careOf.id}`)).body.length, 1);
});

test('finance: profit, driverSummary, careOf report and dashboard count trips', async () => {
  // trip1 = Transfer 1060 (commission 106, Paid), trip2 = Full Day 1100 (commission 50, Pending)
  assert.equal((await api.put(`/api/trips/${trip1.id}`, { expense: 60, expenseDetails: 'Fuel' })).status, 200);
  const q = 'from=2026-03-01&to=2026-03-31';

  const profit = (await api.get(`/api/reports/profit?${q}`)).body;
  assert.equal(profit.income, 2160);
  assert.equal(profit.expense, 216); // 60 trip expense + 156 commission
  assert.equal(profit.profit, 1944);
  const row = profit.rows.find((r) => r.vehicleId === vehicle.id);
  assert.equal(row.tripCount, 2);
  assert.equal(row.tripIncome, 2160);
  assert.equal(row.tripExpense, 60);
  assert.equal(row.commission, 156);
  assert.ok(profit.monthly.some((m) => m.month === '2026-03' && m.income === 2160 && m.expense === 216));

  const ds = (await api.get(`/api/reports/driverSummary?${q}`)).body;
  assert.deepEqual(ds.cols.map((c) => c.label), ['Driver', 'Trips', 'Full Day', 'Half Day', 'Hourly', 'Transfer', 'Point to Point', 'Expense', 'Total', 'Net']);
  assert.deepEqual(ds.rows.find((r) => r[0] === 'Ali'), ['Ali', 2, 1100, 0, 0, 1060, 0, 60, 2160, 2100]);
  assert.deepEqual(ds.total, ['Total', 2, 1100, 0, 0, 1060, 0, 60, 2160, 2100]);

  const co = (await api.get(`/api/reports/careOf?${q}`)).body;
  assert.deepEqual(co.cols.map((c) => c.label), ['Care Of', 'Trips', 'Amount', 'Commission', 'Paid', 'Balance']);
  assert.deepEqual(co.rows[0], ['Hotel X', 2, 2160, 156, 100, 56]);
  // agrees with the Care Of API
  const s = (await api.get(`/api/careofs/${careOf.id}/summary?${q}`)).body;
  assert.equal(s.period.commission, co.rows[0][3]);
  assert.equal(s.allTime.balance, co.rows[0][5]);

  const cats = (await api.get(`/api/reports/categories?${q}`)).body;
  assert.equal(cats.rows.find((r) => r[0] === 'Trip expense')[1], 1);
  assert.equal(cats.rows.find((r) => r[0] === 'Care Of commission')[1], 2);
  assert.equal(cats.total.at(-2), 216);

  const dash = (await api.get('/api/reports/dashboard?today=2026-03-20')).body;
  assert.equal(dash.unpaid, 1100);
  assert.equal(dash.commissionDue, 56);
  assert.equal(dash.month.tripCount, 2);
  assert.equal(dash.month.income, 2160);
  assert.ok(dash.alerts.some((a) => a.kind === 'unpaid-trips' && a.amount === 1100));

  const dstats = (await api.get(`/api/drivers/${driver.id}/summary?${q}`)).body.stats;
  assert.equal(dstats.trips, 2);
  assert.equal(dstats.tripAmount, 2160);
  assert.equal(dstats.tripExpense, 60);
  assert.equal(dstats.tripNet, 2100);
  assert.equal(dstats.unpaid, 1100);
});

test('delete guards', async () => {
  const d = await api.del(`/api/drivers/${driver.id}`);
  assert.equal(d.status, 409);
  assert.equal(d.body.error, 'This driver has 2 trips - set it Inactive instead');
  const v = await api.del(`/api/vehicles/${vehicle.id}`);
  assert.equal(v.status, 409);
  assert.equal(v.body.error, 'This vehicle has 2 trips - set it Inactive instead');
  assert.equal((await api.del(`/api/careofs/${careOf.id}`)).status, 409);
});

test('backup includes trips and restore round-trips; old backups still restore', async () => {
  const b = (await api.get('/api/data/backup')).body;
  assert.equal(b.trips.length, 2);
  assert.equal(b.careofs.length, 1);
  assert.equal(b.careofPayouts.length, 1);
  const r = await api.post('/api/data/restore', b);
  assert.equal(r.status, 200);
  assert.equal((await api.get('/api/trips')).body.length, 2);
  assert.equal(b.settings.rates.fullDay, 900);
  await api.put('/api/settings', { rates: { fullDay: 1, extraHour: 2 } });
  assert.equal((await api.post('/api/data/restore', b)).status, 200);
  const rs = (await api.get('/api/settings')).body.rates;
  assert.equal(rs.fullDay, 900);
  assert.equal(rs.extraHour, 80);
  const old = { ...b };
  delete old.trips; delete old.careofs; delete old.careofPayouts;
  assert.equal((await api.post('/api/data/restore', old)).status, 200);
  assert.equal((await api.get('/api/trips')).body.length, 0);
  assert.equal((await api.get('/api/drivers')).body.length, 1);
});

test('normalisation: type change clears hours; commission needs a Care Of', async () => {
  const d = (await api.post('/api/drivers', { name: 'Bo', phone: '2' })).body;
  const v = (await api.post('/api/vehicles', { name: 'Van1', plate: 'B2', type: 'Van' })).body;
  const c = (await api.post('/api/careofs', { name: 'Agent', commissionType: 'fixed', commissionValue: 20 })).body;
  const h = await api.post('/api/trips', { date: '2026-04-01', driverId: d.id, vehicleId: v.id, tripType: 'Hourly', hours: 3 });
  assert.equal(h.status, 201, JSON.stringify(h.body));
  assert.equal(h.body.hours, 3);
  const f = await api.put(`/api/trips/${h.body.id}`, { tripType: 'Full Day' });
  assert.equal(f.body.hours, null);

  const nc = await api.post('/api/trips', { date: '2026-04-02', driverId: d.id, vehicleId: v.id, tripType: 'Full Day', amount: 500, commission: 50 });
  assert.equal(nc.status, 201);
  assert.equal(nc.body.commission, 0);

  const wc = await api.post('/api/trips', { date: '2026-04-03', driverId: d.id, vehicleId: v.id, tripType: 'Full Day', amount: 500, careOfId: c.id });
  assert.equal(wc.body.commission, 20);
  const cl = await api.put(`/api/trips/${wc.body.id}`, { careOfId: null });
  assert.equal(cl.status, 200);
  assert.equal(cl.body.commission, 0);
});

test('month edges: trips on the 31st and the 1st fall in the right month; drivers report counts trips', async () => {
  const d = (await api.post('/api/drivers', { name: 'Cy', phone: '3' })).body;
  const v = (await api.post('/api/vehicles', { name: 'Van2', plate: 'C3', type: 'Van' })).body;
  const mk = (date, amount) => api.post('/api/trips', { date, driverId: d.id, vehicleId: v.id, tripType: 'Full Day', amount });
  assert.equal((await mk('2026-03-31', 300)).status, 201);
  assert.equal((await mk('2026-04-01', 700)).status, 201);
  assert.equal((await api.post('/api/income', { vehicleId: v.id, driverId: d.id, date: '2026-03-15', type: 'Rent', amount: 100 })).status, 201);

  const mar = (await api.get(`/api/trips?driverId=${d.id}&from=2026-03-01&to=2026-03-31`)).body;
  assert.deepEqual(mar.map((x) => x.date), ['2026-03-31']);
  const apr = (await api.get(`/api/trips?driverId=${d.id}&from=2026-04-01&to=2026-04-30`)).body;
  assert.deepEqual(apr.map((x) => x.date), ['2026-04-01']);

  const ds = (await api.get('/api/reports/driverSummary?from=2026-03-01&to=2026-03-31')).body;
  const row = ds.rows.find((r) => r[0] === 'Cy');
  assert.equal(row[1], 1);
  assert.equal(row[row.length - 2], 300);

  const rep = (await api.get('/api/reports/drivers?from=2026-03-01&to=2026-03-31')).body;
  const cy = rep.rows.find((r) => r[0] === 'Cy');
  assert.deepEqual([cy[5], cy[6], cy[8], cy[9], cy[10]], [1, 100, 1, 300, 400]);
  assert.equal(rep.total[10], rep.rows.reduce((a, r) => a + r[10], 0));
});

test('concurrent trip creates both succeed with distinct numbers', async () => {
  const d = (await api.post('/api/drivers', { name: 'Race', phone: '9' })).body;
  const v = (await api.post('/api/vehicles', { name: 'RaceCar', plate: 'R1', type: 'Van' })).body;
  const mk = () => api.post('/api/trips', { date: '2026-05-01', driverId: d.id, vehicleId: v.id, tripType: 'Transfer' });
  const [a, b] = await Promise.all([mk(), mk()]);
  assert.equal(a.status, 201, JSON.stringify(a.body));
  assert.equal(b.status, 201, JSON.stringify(b.body));
  assert.notEqual(a.body.tripNo, b.body.tripNo);
});
