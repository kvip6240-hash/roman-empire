import { iso, today, fmtDate } from './format.js';

export const PERIODS = [
  ['month', 'This month'], ['last', 'Last month'], ['3m', 'Last 3 months'], ['6m', 'Last 6 months'],
  ['year', 'This year'], ['all', 'All time'], ['custom', 'Custom'],
];

const ms = (y, m) => iso(new Date(y, m, 1));
const me = (y, m) => iso(new Date(y, m + 1, 0));

/** { key, from?, to? } → { from, to } ('' = open-ended) */
export function periodRange(p) {
  const d = new Date(), y = d.getFullYear(), m = d.getMonth(), t = today();
  switch (p.key) {
    case 'month': return { from: ms(y, m), to: t };
    case 'last': return { from: ms(y, m - 1), to: me(y, m - 1) };
    case '3m': return { from: ms(y, m - 2), to: t };
    case '6m': return { from: ms(y, m - 5), to: t };
    case 'year': return { from: `${y}-01-01`, to: t };
    case 'custom': return { from: p.from || ms(y, m), to: p.to || t };
    default: return { from: '', to: '' };
  }
}

export const periodText = (r) => (r.from ? `${fmtDate(r.from)} – ${fmtDate(r.to)}` : 'All time');
