/* Rate-card suggestions for trips. Mirrors backend/src/services/trips.js (suggestAmount, suggestCommission). */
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
