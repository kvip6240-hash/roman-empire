/* Lightweight SVG/HTML charts with hover tooltips (no chart library needed). */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { money, moneyShort, plClass, esc, fmtMonth, monthLabels } from '../lib/format.js';

// colours by role – income deep navy / expenses brand red (validated for colour-blind separation)
const COLORS = { income: '#24649e', expense: '#b91c1c' };
const col = (c) => COLORS[c] || c;

export function Legend({ items }) {
  return (
    <div className="legend">
      {items.map((s) => <span key={s.name}><i style={{ background: col(s.color) }} />{s.name}</span>)}
    </div>
  );
}

function niceStep(v) {
  if (v <= 0) return 1;
  const e = 10 ** Math.floor(Math.log10(v));
  const f = v / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}

function barPath(x, y0, y1, w, r) {
  const h = Math.abs(y1 - y0);
  if (h < 0.5) return '';
  r = Math.min(r, h, w / 2);
  if (y1 < y0) return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z`;
  return `M${x},${y0}V${y1 - r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 - r}V${y0}Z`;
}

/** months: ['2026-07', ...]; series: [{ name, color, colorNeg?, values }] */
export function ColumnChart({ months, series, height = 260, label = 'Chart' }) {
  const W = 720, H = height, pl = 58, pr = 10, pt = 14, pb = 30;
  const all = series.flatMap((s) => s.values);
  const mn = Math.min(0, ...all);
  let mx = Math.max(0, ...all);
  if (mn === 0 && mx === 0) mx = 1;
  const step = niceStep((mx - mn) / 4);
  const lo = Math.floor(mn / step) * step, hi = Math.ceil(mx / step) * step;
  const y = (v) => pt + ((hi - v) / (hi - lo)) * (H - pt - pb);
  const labels = monthLabels(months);
  const band = (W - pl - pr) / Math.max(1, months.length), n = series.length;
  const bw = Math.min(26, (band * 0.72 - (n - 1) * 2) / n), gw = bw * n + (n - 1) * 2;
  const ticks = [];
  for (let t = lo; t <= hi + step / 1e6; t += step) ticks.push(Math.abs(t) < step / 1e6 ? 0 : t);
  const color = (s, v) => col(s.colorNeg && v < 0 ? s.colorNeg : s.color);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" preserveAspectRatio="xMinYMid meet" role="img" aria-label={label}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} className={`grid${t === 0 ? ' zero' : ''}`} />
          <text x={pl - 8} y={y(t) + 4} className="tick" textAnchor="end">{moneyShort(t)}</text>
        </g>
      ))}
      {months.map((m, i) => {
        const x0 = pl + band * i + (band - gw) / 2;
        const tip = `<b>${esc(fmtMonth(m, true))}</b><br>${series.map((s) => `<i style="background:${color(s, s.values[i])}"></i>${esc(s.name)}: <b>${esc(money(s.values[i]))}</b>`).join('<br>')}`;
        return (
          <g key={m}>
            <text x={pl + band * i + band / 2} y={H - 10} className="tick" textAnchor="middle">{labels[i]}</text>
            {series.map((s, j) => <path key={s.name} d={barPath(x0 + j * (bw + 2), y(0), y(s.values[i]), bw, 2)} fill={color(s, s.values[i])} />)}
            <rect x={pl + band * i} y={pt} width={band} height={H - pt - pb} className="hit" data-tip={tip} />
          </g>
        );
      })}
    </svg>
  );
}

/** items: [{ label, value, href?, tip? }] */
export function HBars({ items, diverging, color = 'income', negColor = 'expense', empty = 'No data for this period.' }) {
  if (!items.length) return <div className="empty">{empty}</div>;
  const max = Math.max(1, ...items.map((x) => Math.abs(x.value)));
  const hasNeg = diverging && items.some((x) => x.value < 0);
  return (
    <div className="hbars">
      {items.map((x) => {
        const pct = (Math.abs(x.value) / max) * (hasNeg ? 50 : 100);
        const c = col(x.value < 0 ? negColor : color);
        const style = hasNeg ? { background: c, width: `${pct}%`, [x.value < 0 ? 'right' : 'left']: '50%' } : { background: c, width: `${pct}%`, left: 0 };
        return (
          <div key={x.label + (x.href || '')} className="hbar" data-tip={`<b>${esc(x.label)}</b><br>${esc(money(x.value))}${x.tip ? `<br>${x.tip}` : ''}`}>
            <span className="lbl">{x.href ? <Link to={x.href}>{x.label}</Link> : x.label}</span>
            <span className="track"><b style={style} />{hasNeg && <span className="mid" style={{ left: '50%' }} />}</span>
            <span className={`val ${diverging ? plClass(x.value) : ''}`}>{money(x.value)}</span>
          </div>
        );
      })}
    </div>
  );
}

/** One shared tooltip for every element with data-tip. Mount once. */
export function TooltipLayer() {
  useEffect(() => {
    const tip = document.createElement('div');
    tip.className = 'tip';
    document.body.appendChild(tip);
    const over = (e) => {
      const t = e.target.closest?.('[data-tip]');
      if (!t) { tip.style.display = 'none'; return; }
      tip.innerHTML = t.getAttribute('data-tip');
      tip.style.display = 'block';
    };
    const move = (e) => {
      if (tip.style.display !== 'block') return;
      let x = e.clientX + 14, y = e.clientY + 14;
      if (x + tip.offsetWidth > window.innerWidth - 8) x = e.clientX - tip.offsetWidth - 14;
      if (y + tip.offsetHeight > window.innerHeight - 8) y = e.clientY - tip.offsetHeight - 14;
      tip.style.left = `${x}px`;
      tip.style.top = `${y}px`;
    };
    document.addEventListener('mouseover', over);
    document.addEventListener('mousemove', move);
    return () => { document.removeEventListener('mouseover', over); document.removeEventListener('mousemove', move); tip.remove(); };
  }, []);
  return null;
}
