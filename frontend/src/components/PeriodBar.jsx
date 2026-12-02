import { useApp } from '../context/AppContext.jsx';
import { PERIODS, periodText } from '../lib/period.js';
import { addDays, today } from '../lib/format.js';

export default function PeriodBar() {
  const { period, setPeriod, range } = useApp();
  const choose = (key) => {
    if (key === 'custom') setPeriod({ key, from: range.from || addDays(today(), -30), to: range.to || today() });
    else setPeriod({ key });
  };
  const setDate = (which, v) => {
    if (!v) return;
    const next = { ...range, [which]: v };
    if (next.from > next.to) [next.from, next.to] = [next.to, next.from];
    setPeriod({ key: 'custom', from: next.from, to: next.to });
  };
  return (
    <div className="period">
      {PERIODS.map(([k, label]) => (
        <button key={k} type="button" className={period.key === k ? 'on' : ''} onClick={() => choose(k)}>{label}</button>
      ))}
      {period.key === 'custom' && (
        <>
          <input type="date" value={range.from} onChange={(e) => setDate('from', e.target.value)} />
          <span className="muted">to</span>
          <input type="date" value={range.to} onChange={(e) => setDate('to', e.target.value)} />
        </>
      )}
      <span className="range">{periodText(range)}</span>
    </div>
  );
}
