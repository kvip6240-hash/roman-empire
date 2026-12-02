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
  const old = { ...b };
  delete old.trips; delete old.careofs; delete old.careofPayouts;
  assert.equal((await api.post('/api/data/restore', old)).status, 200);
  assert.equal((await api.get('/api/trips')).body.length, 0);
  assert.equal((await api.get('/api/drivers')).body.length, 1);
});
