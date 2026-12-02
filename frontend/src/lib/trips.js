/* Pure helpers shared by the Trips, Drivers and Care Of pages. */
import { parse } from './format.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const dayName = (d) => (d ? DAYS[parse(d).getDay()] : '');
export const monthRange = (mk) => {
  const [y, m] = mk.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${mk}-01`, to: `${mk}-${String(last).padStart(2, '0')}` };
};
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const sum = (list, k) => round2(list.reduce((a, x) => a + (Number(x[k]) || 0), 0));
export const net = (x) => round2((Number(x.amount) || 0) - (Number(x.expense) || 0));
