/* Business dates are stored as 'YYYY-MM-DD' strings: no time-zone surprises, easy range queries. */
import { badRequest } from './httpError.js';

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => iso(new Date());
export const monthKey = (s) => String(s).slice(0, 7);
export const monthStart = (y, m) => iso(new Date(y, m, 1));
export const monthEnd = (y, m) => iso(new Date(y, m + 1, 0));
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);

/** last n month keys ending with the month of endIso */
export function lastMonths(n, endIso = today()) {
  const d = parse(endIso);
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(iso(new Date(d.getFullYear(), d.getMonth() - i, 1)).slice(0, 7));
  return out;
}

export function monthsBetween(from, to) {
  const a = parse(from), b = parse(to), out = [];
  const d = new Date(a.getFullYear(), a.getMonth(), 1);
  while (d <= b && out.length < 240) { out.push(iso(d).slice(0, 7)); d.setMonth(d.getMonth() + 1); }
  return out;
}

export const inRange = (date, p) => (!p || !p.from || date >= p.from) && (!p || !p.to || date <= p.to);

/** Reads ?from=&to= (both optional; missing = open-ended). */
export function rangeFromQuery(q = {}) {
  const from = q.from ? String(q.from) : '';
  const to = q.to ? String(q.to) : '';
  if (from && !isValidDate(from)) throw badRequest('from must be a date like 2026-01-31');
  if (to && !isValidDate(to)) throw badRequest('to must be a date like 2026-01-31');
  if (from && to && from > to) return { from: to, to: from };
  return { from, to };
}

/** ?today= lets the browser send its own local date (server may run in another time zone). */
export function todayFromQuery(q = {}) {
  const t = q.today ? String(q.today) : '';
  return isValidDate(t) ? t : today();
}

export function dateQuery(range) {
  const q = {};
  if (range.from) q.$gte = range.from;
  if (range.to) q.$lte = range.to;
  return Object.keys(q).length ? { date: q } : {};
}
