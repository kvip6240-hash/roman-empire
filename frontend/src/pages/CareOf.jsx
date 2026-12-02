/* Care Of: the people a job came through, who earn a commission. List + C-O Statement. */
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp, useApi } from '../context/AppContext.jsx';
import { useForms } from '../forms.js';
import { del } from '../lib/api.js';
import { money, fmtDate } from '../lib/format.js';
import { periodText } from '../lib/period.js';
import PeriodBar from '../components/PeriodBar.jsx';
import { PageHead, Button, Tile, PL, Card, Table, Badge, RowActions, Loading, ErrorBox, Avatar } from '../components/ui.jsx';
import { dayName } from '../lib/trips.js';
import { PaidBadge, useTripActions } from '../components/TripBits.jsx';

const terms = (c) => (c.commissionType === 'fixed' ? `${money(c.commissionValue)} per trip` : `${c.commissionValue}% of amount`);

function confirmDelete(confirm, x, after) {
  confirm({
    title: 'Delete Care Of', success: 'Care Of deleted',
    message: <>Delete <b>{x.name}</b> and their payment history? This is refused while they still have trips.</>,
    onYes: async () => { await del(`/careofs/${x.id}`); if (after) after(); },
  });
}

export function CareOfPage() {
  const { range, confirm } = useApp();
  const forms = useForms();
  const { data, error } = useApi('/careofs', { from: range.from, to: range.to });

  return (
    <>
      <PageHead title="Care Of" sub="People a job came through. They earn a commission on each trip.">
        <Button icon="pay" onClick={() => forms.careOfPayout()}>Pay Care Of</Button>
        <Button icon="plus" primary onClick={() => forms.careOf()}>Add Care Of</Button>
      </PageHead>
      <PeriodBar />
      <ErrorBox error={error} />
      <Card flush title={data ? `${data.length} Care Of` : 'Care Of'} right={<span className="muted small">Trips: {periodText(range)} · Balance: all time</span>}>
        {!data ? <Loading /> : (
          <Table rows={data} empty={<>No Care Of yet. Click <b>Add Care Of</b>, then pick them on a trip.</>} columns={[
            { label: 'Name', cell: (x) => <div className="cell-with-icon"><Avatar name={x.name} blue /><div><Link to={`/careof/${x.id}`}>{x.name}</Link><span className="sub">{x.phone}</span></div></div> },
            { label: 'Commission', cell: (x) => terms(x) },
            { label: 'Trips', cls: 'r', cell: (x) => x.stats.trips },
            { label: 'Trip amount', cls: 'r', cell: (x) => money(x.stats.amount) },
            { label: 'Commission earned', cls: 'r', cell: (x) => money(x.stats.commission) },
            { label: 'Paid out', cls: 'r', cell: (x) => money(x.stats.paid) },
            { label: 'Balance due', cls: 'r', cell: (x) => <b><PL value={x.stats.balance} /></b> },
            { label: '', cls: 'r', cell: (x) => <RowActions view={`/careof/${x.id}`} onEdit={() => forms.careOf(x)} onDelete={() => confirmDelete(confirm, x)} /> },
          ]} />
        )}
      </Card>
    </>
  );
}

export function CareOfDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { range, confirm, settings } = useApp();
  const forms = useForms();
  const { toggle } = useTripActions();
  const careOf = useApi(`/careofs/${id}`);
  const summary = useApi(`/careofs/${id}/summary`, { from: range.from, to: range.to });
  const pays = useApi('/careof-payouts', { careOfId: id, from: range.from, to: range.to });
  const drivers = useApi('/drivers');
  const dMap = new Map((drivers.data || []).map((x) => [x.id, x]));

  if (careOf.error) return <><PageHead title="Care Of not found" back={['/careof', 'All Care Of']} /><ErrorBox error={careOf.error} /></>;
  const x = careOf.data;
  if (!x || !summary.data) return <Loading />;
  const { period: pl, allTime, trips } = summary.data;

  return (
    <>
      <div className="print-head"><h2>{settings?.company} – C-O Statement</h2><p>{x.name} · {periodText(range)}</p></div>
      <div className="no-print">
      <PageHead title={x.name} back={['/careof', 'All Care Of']} sub={[x.phone, terms(x)].filter(Boolean).join(' · ')}>
        <Button icon="printer" onClick={() => window.print()}>Print statement</Button>
        <Button icon="pay" primary onClick={() => forms.careOfPayout(null, x.id)}>Pay</Button>
        <Button icon="edit" onClick={() => forms.careOf(x)}>Edit</Button>
        <Button icon="trash" danger onClick={() => confirmDelete(confirm, x, () => nav('/careof'))}>Delete</Button>
      </PageHead>
      </div>
      <div className="tiles">
        <Tile label="Balance due (all time)" value={<PL value={allTime.balance} />} icon="wallet" tone={allTime.balance > 0 ? 'red' : 'green'} sub={`Earned ${money(allTime.commission)} − paid ${money(allTime.paid)}`} />
      </div>
      <PeriodBar />
      <div className="tiles">
        <Tile label="Trips" value={pl.trips} icon="car" />
        <Tile label="Trip amount" value={money(pl.amount)} icon="income" tone="blue" />
        <Tile label="Commission earned" value={money(pl.commission)} icon="profit" tone="green" />
        <Tile label="Paid to them" value={money(pl.paid)} icon="pay" />
      </div>
      <Card title="Trips" right={<span className="muted small">{periodText(range)}</span>} flush>
        <Table rows={trips} empty="No trips in this period." footer={trips.length ? ['Total', '', '', '', '', money(pl.amount), money(pl.commission), ''] : null} columns={[
          { label: 'Trip No', cell: (t) => <b className="nowrap">{t.tripNo}</b> },
          { label: 'Date', cell: (t) => <span className="nowrap">{fmtDate(t.date)} <span className="muted">{dayName(t.date)}</span></span> },
          { label: 'Guest', cell: (t) => t.guestName || <span className="muted">—</span> },
          { label: 'Driver', cell: (t) => dMap.get(t.driverId)?.name || <span className="muted">—</span> },
          { label: 'Type', cell: (t) => <Badge tone="blue">{t.tripType}</Badge> },
          { label: 'Amount', cls: 'r', cell: (t) => money(t.amount) },
          { label: 'Commission', cls: 'r', cell: (t) => <b>{money(t.commission)}</b> },
          { label: 'Status', cell: (t) => <PaidBadge trip={t} onToggle={toggle} /> },
        ]} />
      </Card>
      <Card title={`Payments to ${x.name}`} right={<span className="muted small">{periodText(range)}</span>} flush>
        {!pays.data ? <Loading /> : (
          <Table rows={pays.data} empty="No payments in this period." columns={[
            { label: 'Date', cell: (y) => fmtDate(y.date) },
            { label: 'Method', cell: (y) => <Badge>{y.method}</Badge> },
            { label: 'Note', cell: (y) => <span className="muted">{y.note}</span> },
            { label: 'Amount', cls: 'r', cell: (y) => <b>{money(y.amount)}</b> },
            {
              label: '', cls: 'r', cell: (y) => (
                <span className="no-print"><RowActions onEdit={() => forms.careOfPayout(y)} onDelete={() => confirm({
                  title: 'Delete payment', success: 'Payment deleted',
                  message: <>Delete the payment of <b>{money(y.amount)}</b> on {fmtDate(y.date)}?</>,
                  onYes: () => del(`/careof-payouts/${y.id}`),
                })} /></span>
              ),
            },
          ]} />
        )}
      </Card>
      <Card className="no-print">
        <div className="small muted" style={{ lineHeight: 1.7 }}><b>How the balance works:</b> commission earned on all their trips (all time) minus money you have already paid them. Positive means you owe them.</div>
        {x.notes && <div className="small" style={{ marginTop: 8 }}>{x.notes}</div>}
      </Card>
    </>
  );
}
