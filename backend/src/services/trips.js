const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Suggested trip amount from the rate card. Hourly trips bill extra hours at the hourly rate. */
export function suggestAmount(trip = {}, rates = {}) {
  const extra = num(trip.extraHours);
  const r = (k) => num(rates?.[k]);
  switch (trip.tripType) {
    case 'Full Day': return round2(r('fullDay') + extra * r('extraHour'));
    case 'Half Day': return round2(r('halfDay') + extra * r('extraHour'));
    case 'Hourly': return round2((num(trip.hours) + extra) * r('hourly'));
    case 'Transfer': return round2(r('transfer'));
    case 'Point to Point': return round2(r('pointToPoint'));
    default: return 0;
  }
}

export function suggestCommission(amount, careOf) {
  if (!careOf) return 0;
  const value = num(careOf.commissionValue);
  if (careOf.commissionType === 'fixed') return round2(value);
  if (careOf.commissionType === 'percent') return round2((num(amount) * value) / 100);
  return 0;
}

/** Clears fields that do not apply to the trip's type/state. Mutates and returns t. */
export function normaliseTrip(t) {
  if (t.tripType !== 'Hourly') t.hours = null;
  if (t.tripType === 'Transfer' || t.tripType === 'Point to Point') t.extraHours = 0;
  if (!t.careOfId) t.commission = 0;
  if (t.paymentStatus === 'Pending') t.paidDate = '';
  return t;
}

export function nextTripNo(lastNo) {
  const m = /(\d+)\s*$/.exec(String(lastNo || ''));
  const n = m ? parseInt(m[1], 10) + 1 : 1;
  return `Trip-${String(n).padStart(3, '0')}`;
}
