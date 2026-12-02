/* Shared trip UI: paid/pending badge and the paid-toggle / delete actions. */
import { useApp } from '../context/AppContext.jsx';
import { del, post } from '../lib/api.js';
import { fmtDate, today } from '../lib/format.js';
import { Badge } from './ui.jsx';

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
