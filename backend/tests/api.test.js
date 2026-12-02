/*
 * API tests. Needs MongoDB running (docker compose up -d).
 * Uses a separate database: MONGODB_URI_TEST or mongodb://127.0.0.1:27017/roman_empire_test
 * Run: npm test
 */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-test-secret-test-secret-123456';

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';

const uri = process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/roman_empire_test';
let app, token;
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
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDB();
});

test('first run: setup owner, then login', async () => {
  assert.equal((await request(app).get('/api/auth/status')).body.needsSetup, true);
  const weak = await request(app).post('/api/auth/setup').send({ name: 'Owner', email: 'o@x.com', password: '123' });
  assert.equal(weak.status, 400);
  const r = await request(app).post('/api/auth/setup').send({ name: 'Sanjay', email: 'Owner@Example.com', password: 'secret123', company: 'Roman Empire' });
  assert.equal(r.status, 201);
  assert.ok(r.body.token);
  assert.equal(r.body.user.passwordHash, undefined);
  assert.equal((await request(app).post('/api/auth/setup').send({ name: 'X', email: 'x@x.com', password: 'secret123' })).status, 403);
  assert.equal((await request(app).post('/api/auth/login').send({ email: 'owner@example.com', password: 'wrong-pass' })).status, 401);
  const login = await request(app).post('/api/auth/login').send({ email: 'owner@example.com', password: 'secret123' });
  assert.equal(login.status, 200);
  token = login.body.token;
});

test('APIs reject requests without a token', async () => {
  assert.equal((await request(app).get('/api/vehicles')).status, 401);
  assert.equal((await request(app).get('/api/vehicles').set('Authorization', 'Bearer nope')).status, 401);
});

test('starts empty – no fake data', async () => {
  for (const c of ['vehicles', 'drivers', 'partners', 'income', 'expenses', 'payouts']) {
    const r = await api.get(`/api/${c}`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, [], c);
  }
});

let partnerId, driverId, vehicleId, companyVehicleId;

test('create partner, driver and vehicles with validation', async () => {
  const bad = await api.post('/api/partners', { name: '' });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.fields.name && bad.body.fields.phone);

  partnerId = (await api.post('/api/partners', { name: 'Ravi', phone: '99999 11111' })).body.id;
  driverId = (await api.post('/api/drivers', { name: 'Kumar', phone: '88888 22222', licenseExpiry: '2027-06-01' })).body.id;
  assert.ok(partnerId && driverId);

  assert.equal((await api.post('/api/drivers', { name: 'Bad date', phone: '1', licenseExpiry: '2027-02-30' })).status, 400);
  assert.equal((await api.post('/api/vehicles', { name: 'X', plate: 'TN 1', partnerId: '64b000000000000000000000' })).status, 400, 'unknown partner rejected');

  const v = await api.post('/api/vehicles', { name: 'Pulsar 150', plate: 'TN 01 ZZ 0001', type: 'Bike', driverId, partnerId, partnerShare: '' });
  assert.equal(v.status, 201, JSON.stringify(v.body));
  assert.equal(v.body.partnerShare, 50);
  assert.equal(v.body.plateKey, undefined);
  vehicleId = v.body.id;

  const dup = await api.post('/api/vehicles', { name: 'Dup', plate: 'tn01zz0001' });
  assert.equal(dup.status, 409);

  companyVehicleId = (await api.post('/api/vehicles', { name: 'Swift', plate: 'TN 07 EF 9012', type: 'Car', partnerId: '' })).body.id;
  assert.ok(companyVehicleId);
});

test('income + expenses give the right profit and 50/50 split', async () => {
  assert.equal((await api.post('/api/income', { vehicleId, date: '2026-11-05', amount: 0 })).status, 400);
  assert.equal((await api.post('/api/income', { vehicleId, date: '2026-11-05', amount: 'abc' })).status, 400);
  assert.equal((await api.post('/api/income', { vehicleId, driverId, date: '2026-11-05', type: 'Rent', amount: 1000 })).status, 201);
  assert.equal((await api.post('/api/expenses', { vehicleId, date: '2026-11-06', category: 'Service', amount: 400, paidBy: 'Partner' })).status, 201);
  assert.equal((await api.post('/api/expenses', { vehicleId, date: '2026-11-07', category: 'Fuel', amount: 100 })).status, 201);
  assert.equal((await api.post('/api/income', { vehicleId: companyVehicleId, date: '2026-10-10', amount: 3000 })).status, 201);
  assert.equal((await api.post('/api/expenses', { vehicleId: companyVehicleId, date: '2026-10-11', category: 'Repair', amount: 3500 })).status, 201);

  const list = await api.get('/api/vehicles?from=2026-11-01&to=2026-11-30');
  const pl = list.body.find((v) => v.id === vehicleId).pl;
  assert.deepEqual([pl.income, pl.expense, pl.profit, pl.ownerAmt, pl.partnerAmt, pl.partnerPaid], [1000, 500, 500, 250, 250, 400]);

  const sum = await api.get(`/api/partners/${partnerId}/summary`);
  assert.equal(sum.body.allTime.balance, 650); // 250 share + 400 they paid

  const pay = await api.post('/api/payouts', { partnerId, date: '2026-11-20', amount: 650, method: 'UPI' });
  assert.equal(pay.status, 201);
  assert.equal((await api.get(`/api/partners/${partnerId}/summary`)).body.allTime.balance, 0);

  const profit = await api.get('/api/reports/profit');
  assert.equal(profit.body.income, 4000);
  assert.equal(profit.body.expense, 4000);
  assert.equal(profit.body.profit, 0);
  assert.equal(profit.body.ownerAmt, -250); // +250 from shared bike, −500 from the car
});

test('filters on income / expenses', async () => {
  assert.equal((await api.get('/api/expenses?category=Fuel')).body.length, 1);
  assert.equal((await api.get(`/api/expenses?vehicleId=${companyVehicleId}`)).body.length, 1);
  assert.equal((await api.get('/api/income?from=2026-11-01&to=2026-11-30')).body.length, 1);
  assert.equal((await api.get('/api/income?vehicleId=nope')).status, 400);
  assert.equal((await api.get('/api/income?from=31-12-2026')).status, 400);
});

test('reports and dashboard', async () => {
  for (const t of ['summary', 'vehicles', 'partners', 'drivers', 'categories', 'monthly']) {
    const r = await api.get(`/api/reports/${t}?from=2026-10-01&to=2026-11-30`);
    assert.equal(r.status, 200, t);
    assert.ok(Array.isArray(r.body.rows) && r.body.cols.length, t);
  }
  assert.equal((await api.get('/api/reports/nope')).status, 404);
  const d = await api.get('/api/reports/dashboard?today=2026-11-25');
  assert.equal(d.status, 200);
  assert.equal(d.body.month.income, 1000);
  assert.equal(d.body.monthly.length, 6);
});

test('update, backup and restore', async () => {
  const u = await api.put(`/api/vehicles/${vehicleId}`, { status: 'In Repair', partnerShare: 40 });
  assert.equal(u.body.status, 'In Repair');
  assert.equal(u.body.partnerShare, 40);
  const backup = (await api.get('/api/data/backup')).body;
  assert.equal(backup.vehicles.length, 2);
  await api.del('/api/data', { confirm: 'DELETE' });
  assert.equal((await api.get('/api/vehicles')).body.length, 0);
  const bad = await api.post('/api/data/restore', { app: 'other' });
  assert.equal(bad.status, 400);
  const r = await api.post('/api/data/restore', backup);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await api.get('/api/vehicles')).body.length, 2);
  assert.equal((await api.get('/api/income')).body.length, 2);
});

test('deletes clean up related data', async () => {
  const dp = await api.del(`/api/partners/${partnerId}`);
  assert.equal(dp.body.vehiclesNowCompanyOwned, 1);
  assert.equal((await api.get(`/api/vehicles/${vehicleId}`)).body.partnerId, null);
  assert.equal((await api.get('/api/payouts')).body.length, 0);

  const dd = await api.del(`/api/drivers/${driverId}`);
  assert.equal(dd.body.unassignedVehicles, 1);

  const dv = await api.del(`/api/vehicles/${vehicleId}`);
  assert.equal(dv.body.deletedIncome, 1);
  assert.equal(dv.body.deletedExpenses, 2);
  assert.equal((await api.get(`/api/vehicles/${vehicleId}`)).status, 404);
  assert.equal((await api.get('/api/vehicles/not-an-id')).status, 404);
});

test('settings and password change', async () => {
  const s = await api.put('/api/settings', { company: 'Roman Empire Rentals', currency: '₹' });
  assert.equal(s.body.company, 'Roman Empire Rentals');
  assert.equal((await api.put('/api/auth/password', { currentPassword: 'wrong', newPassword: 'newsecret123' })).status, 400);
  assert.equal((await api.put('/api/auth/password', { currentPassword: 'secret123', newPassword: 'newsecret123' })).status, 200);
  assert.equal((await request(app).post('/api/auth/login').send({ email: 'owner@example.com', password: 'newsecret123' })).status, 200);
});
