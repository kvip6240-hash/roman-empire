import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { money, plClass, fmtDate, today, parse } from '../lib/format.js';

export function PageHead({ title, sub, back, children }) {
  return (
    <>
      {back && <Link className="back" to={back[0]}><Icon name="back" size={14} /> {back[1]}</Link>}
      <div className="page-head">
        <div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
        <div className="actions">{children}</div>
      </div>
    </>
  );
}

export function Button({ icon, children, primary, danger, small, ...rest }) {
  return (
    <button type="button" className={`btn${primary ? ' btn-primary' : ''}${danger ? ' btn-danger' : ''}${small ? ' btn-sm' : ''}`} {...rest}>
      {icon && <Icon name={icon} size={16} />} {children}
    </button>
  );
}

/**
 * One plain figure: label, value, optional sub line. No icon tile – `icon` is accepted but ignored.
 * `tone` colours the value only when it carries meaning: 'neg' (red), 'pos' (green), 'warn' (amber).
 * Older decorative tones ('blue', 'red', 'green', 'amber') are ignored so the row stays calm.
 */
export function Tile({ label, value, icon, tone = '', sub }) {
  const t = ['neg', 'pos', 'warn'].includes(tone) ? ` t-${tone}` : '';
  return (
    <div className={`figure${t}`}>
      <label>{label}</label>
      <b>{value}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}

/** A single row of figures separated by hairlines (wraps to 2 columns on phones). */
export const Figures = ({ children }) => <div className="figures">{children}</div>;

/** Dot + text. Tones: gray, green, amber, red, blue ('brand' renders as gray). */
export const Badge = ({ tone = 'gray', children }) => <span className={`badge b-${tone}`}>{children}</span>;
export const StatusBadge = ({ status }) => <Badge tone={status === 'Active' ? 'green' : status === 'In Repair' ? 'amber' : 'gray'}>{status}</Badge>;
export const Money = ({ value }) => <>{money(value)}</>;
export const PL = ({ value }) => <span className={plClass(value)}>{money(value)}</span>;

/** A flat section: title row over a hairline, then content. No box, no shadow. */
export function Card({ title, right, children, flush, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && <div className="card-head">{typeof title === 'string' ? <h3>{title}</h3> : title}{right}</div>}
      {flush ? children : <div className="card-body">{children}</div>}
    </section>
  );
}

export function Loading({ text = 'Loading…' }) {
  return <div className="empty">{text}</div>;
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="card"><div className="card-body">
      <b className="neg">Could not load data</b>
      <p className="muted" style={{ margin: '6px 0 0' }}>{error.message}</p>
      {onRetry && <div style={{ marginTop: 10 }}><Button onClick={onRetry}>Try again</Button></div>}
    </div></div>
  );
}

export function RowActions({ view, onEdit, onDelete }) {
  return (
    <div className="row-actions">
      {view && <Link className="icon-btn" to={view} title="Open"><Icon name="eye" size={16} /></Link>}
      {onEdit && <button type="button" className="icon-btn" title="Edit" onClick={onEdit}><Icon name="edit" size={16} /></button>}
      {onDelete && <button type="button" className="icon-btn del" title="Delete" onClick={onDelete}><Icon name="trash" size={16} /></button>}
    </div>
  );
}

/** columns: [{ label, cls, cell: (row) => node }] */
export function Table({ columns, rows, empty = 'Nothing here yet.', footer, rowKey = (r) => r.id }) {
  if (!rows || !rows.length) return <div className="empty">{empty}</div>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{columns.map((c, i) => <th key={i} className={c.cls}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={rowKey(r, ri) ?? ri}>{columns.map((c, i) => <td key={i} className={c.cls}>{c.cell(r)}</td>)}</tr>
          ))}
        </tbody>
        {footer && <tfoot><tr>{footer.map((f, i) => <td key={i} className={columns[i]?.cls}>{f}</td>)}</tr></tfoot>}
      </table>
    </div>
  );
}

export function LicenceBadge({ expiry }) {
  if (!expiry) return <span className="muted">—</span>;
  const days = Math.round((parse(expiry) - parse(today())) / 864e5);
  if (days < 0) return <Badge tone="red">Expired {fmtDate(expiry)}</Badge>;
  if (days <= 30) return <Badge tone="amber">Expires in {days} day{days === 1 ? '' : 's'}</Badge>;
  return <>{fmtDate(expiry)}</>;
}

/** Initials in a neutral circle (`blue` is accepted for older callers but no longer changes the colour). */
export function Avatar({ name, blue }) {
  const ini = String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  return <span className="avatar" aria-hidden="true">{ini}</span>;
}

export function SearchBox({ value, onChange, placeholder }) {
  return (
    <label className="search">
      <Icon name="search" size={15} />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </label>
  );
}

export function Select({ value, onChange, options, all }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {all && <option value="">{all}</option>}
      {options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o];
        return <option key={v} value={v}>{l}</option>;
      })}
    </select>
  );
}
