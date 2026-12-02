/* Shared trip UI: paid/pending badge and the paid-toggle / delete actions. */
import { useApp } from '../context/AppContext.jsx';
import { del, post } from '../lib/api.js';
import { useForms } from '../forms.js';
import { money, fmtDate, today } from '../lib/format.js';
import { dayName, net } from '../lib/trips.js';
import { Badge, PL, Table, RowActions } from './ui.jsx';

export function PaidBadge({ trip, onToggle }) {
  const paid = trip.paymentStatus === 'Paid';
  return (
    <button type="button" className="badge-btn" title={paid ? 'Click to mark as pending' : 'Click to mark as paid'} onClick={() => onToggle(trip)}>
      <Badge tone={paid ? 'green' : 'amber'}>{trip.paymentStatus}</Badge>
    </button>
  );
}

export function useTripActions() {
  const { confirm, notify, refresh } = useApp();
  const toggle = async (t) => {
    try {
      await post(`/trips/${t.id}/paid`, { paid: t.paymentStatus !== 'Paid', date: today() });
      refresh();
    } catch (e) { notify(e.message); }
  };
  const remove = (t) => confirm({
    title: 'Delete trip', success: 'Trip deleted',
    message: <>Delete <b>{t.tripNo}</b>{t.guestName ? <> for {t.guestName}</> : null} on {fmtDate(t.date)}?</>,
    onYes: () => del(`/trips/${t.id}`),
  });
  return { toggle, remove };
}

/** Compact trip table for detail pages (vehicle, ...). */
export function TripList({ list, empty = 'No trips in this period.' }) {
  const forms = useForms();
  const { toggle, remove } = useTripActions();
  return (
    <Table rows={list} empty={empty} columns={[
      { label: 'Trip No', cell: (x) => <b className="nowrap">{x.tripNo}</b> },
      { label: 'Date', cell: (x) => <span className="nowrap">{fmtDate(x.date)} <span className="muted">{dayName(x.date)}</span></span> },
      { label: 'Guest', cell: (x) => x.guestName || <span className="muted">—</span> },
      { label: 'Type', cell: (x) => <Badge tone="blue">{x.tripType}</Badge> },
      { label: 'Amount', cls: 'r', cell: (x) => <b>{money(x.amount)}</b> },
      { label: 'Net', cls: 'r', cell: (x) => <PL value={net(x)} /> },
      { label: 'Status', cell: (x) => <PaidBadge trip={x} onToggle={toggle} /> },
      { label: '', cls: 'r', cell: (x) => <RowActions onEdit={() => forms.trip(x)} onDelete={() => remove(x)} /> },
    ]} />
  );
}
