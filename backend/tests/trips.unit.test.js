import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestAmount, suggestCommission, normaliseTrip, nextTripNo } from '../src/services/trips.js';

const rates = { fullDay: 900, halfDay: 500, hourly: 100, transfer: 150, pointToPoint: 200, extraHour: 80 };

test('suggestAmount', () => {
  assert.equal(suggestAmount({ tripType: 'Full Day', extraHours: 2 }, rates), 1060);
  assert.equal(suggestAmount({ tripType: 'Hourly', hours: 8, extraHours: 1 }, rates), 900);
  assert.equal(suggestAmount({ tripType: 'Transfer', extraHours: 3 }, rates), 150);
  assert.equal(suggestAmount({ tripType: 'Point to Point' }, rates), 200);
  assert.equal(suggestAmount({ tripType: 'Half Day', extraHours: '' }, rates), 500);
  assert.equal(suggestAmount({ tripType: 'Bogus' }, rates), 0);
  assert.equal(suggestAmount({ tripType: 'Full Day' }, {}), 0);
});

test('suggestCommission', () => {
  assert.equal(suggestCommission(900, { commissionType: 'percent', commissionValue: 10 }), 90);
  assert.equal(suggestCommission(900, { commissionType: 'fixed', commissionValue: 50 }), 50);
  assert.equal(suggestCommission(900, null), 0);
  assert.equal(suggestCommission(100, { commissionType: 'percent', commissionValue: 3.333 }), 3.33);
});

test('normaliseTrip', () => {
  const t = normaliseTrip({ tripType: 'Transfer', hours: 3, extraHours: 2, careOfId: null, commission: 40, paymentStatus: 'Pending', paidDate: '2026-01-01' });
  assert.equal(t.hours, null);
  assert.equal(t.extraHours, 0);
  assert.equal(t.commission, 0);
  assert.equal(t.paidDate, '');
  const h = normaliseTrip({ tripType: 'Hourly', hours: 4, careOfId: 'abc', commission: 10, paymentStatus: 'Paid', paidDate: '2026-01-01' });
  assert.equal(h.hours, 4);
  assert.equal(h.commission, 10);
  assert.equal(h.paidDate, '2026-01-01');
});

test('nextTripNo', () => {
  assert.equal(nextTripNo('Trip-009'), 'Trip-010');
  assert.equal(nextTripNo(undefined), 'Trip-001');
  assert.equal(nextTripNo('Trip-999'), 'Trip-1000');
});
