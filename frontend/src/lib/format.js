/* Formatting helpers. The currency symbol comes from Settings (set by AppContext). */
let currency = '₹';
export const setCurrency = (c) => { currency = c ?? ''; };

export function money(n) {
  const v = Math.round(Number(n) || 0);
  return `${v < 0 ? '-' : ''}${currency}${Math.abs(v).toLocaleString('en-IN')}`;
}

export function moneyShort(n) {
  const a = Math.abs(n);
  let s;
  if (a >= 1e7) s = `${(a / 1e7).toFixed(a % 1e7 ? 1 : 0)}Cr`;
  else if (a >= 1e5) s = `${(a / 1e5).toFixed(a % 1e5 ? 1 : 0)}L`;
  else if (a >= 1e3) s = `${(a / 1e3).toFixed(a % 1e3 ? 1 : 0)}k`;
  else s = String(Math.round(a));
  return `${n < 0 ? '-' : ''}${currency}${s}`;
}

export const plClass = (n) => (n > 0 ? 'pos' : n < 0 ? 'neg' : '');

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');

export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const parse = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };

export function fmtDate(s) {
  if (!s) return '—';
  const d = parse(s);
  if (Number.isNaN(d.getTime())) return s;
  return `${pad(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()}`;
}
export const fmtMonth = (mk, withYear) => `${MON[Number(mk.slice(5, 7)) - 1]}${withYear ? ` ${mk.slice(2, 4)}` : ''}`;
export function monthLabels(months) {
  const multiYear = months.length > 0 && months[0].slice(0, 4) !== months[months.length - 1].slice(0, 4);
  return months.map((m) => fmtMonth(m, multiYear));
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const initials = (name) => String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function downloadFile(filename, text, type = 'text/plain') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function toCsv(rows) {
  return `﻿${rows.map((r) => r.map((c) => {
    const s = c == null ? '' : String(c);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\r\n')}`;
}
