import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp, useApi } from '../context/AppContext.jsx';
import { useForms } from '../forms.js';
import { del } from '../lib/api.js';
import { money, fmtDate, plural } from '../lib/format.js';
import { periodText } from '../lib/period.js';
import PeriodBar from '../components/PeriodBar.jsx';
import { PageHead, Button, Tile, PL, Card, Table, Badge, RowActions, Loading, ErrorBox, Avatar } from '../components/ui.jsx';

function confirmDelete(confirm, x, after) {
  confirm({
    title: 'Delete partner', success: 'Partner deleted',
    message: <>Delete <b>{x.name}</b> and their payment history?<br /><br />Any vehicles shared with them become 100% company owned.</>,
    onYes: async () => { await del(`/partners/${x.id}`); if (after) after(); },
  });
}

function balanceText(b, name) {
  if (b > 0) return name ? `You owe ${name}` : 'You owe them';
  if (b < 0) return name ? `${name} owes you` : 'They owe you';
  return 'Settled';
}

export function PartnersPage() {
  const { rangeQuery, range, confirm } = useApp();
  const forms = useForms();
  const { data, error } = useApi('/partners', rangeQuery);

  return (
    <>
      <PageHead title="Partners" sub="People who co-own a vehicle with you. Profit and loss on shared vehicles is split with them.">
        <Button icon="pay" onClick={() => forms.payout()}>Pay partner</Button>
        <Button icon="plus" primary onClick={() => forms.partner()}>Add partner</Button>
      </PageHead>
      <PeriodBar />
      <ErrorBox error={error} />
      <Card flush title={data ? plural(data.length, 'partner', 'partners') : 'Partners'} right={<span className="muted small">Share: {periodText(range)} · Balance: all time</span>}>
        {!data ? <Loading /> : (
          <Table rows={data} empty={<>No partners yet. Click <b>Add partner</b>, then choose them on a vehicle.</>} columns={[
            { label: 'Partner', cell: (x) => <div className="cell-with-icon"><Avatar name={x.name} blue /><div><Link to={`/partners/${x.id}`}>{x.name}</Link><span className="sub">{x.phone}</span></div></div> },
            { label: 'Shared vehicles', cell: (x) => (x.vehicles.length ? x.vehicles.map((v) => <div key={v.id}><Link to={`/vehicles/${v.id}`}>{v.name}</Link><span className="sub">{v.plate} · {v.share}% share</span></div>) : <span className="muted">None yet</span>) },
            { label: 'Their profit share', cls: 'r', cell: (x) => <PL value={x.share} /> },
            { label: 'Balance due', cls: 'r', cell: (x) => <><b><PL value={x.balance} /></b><span className="sub">{balanceText(x.balance)}</span></> },
            { label: '', cls: 'r', cell: (x) => <RowActions view={`/partners/${x.id}`} onEdit={() => forms.partner(x)} onDelete={() => confirmDelete(confirm, x)} /> },
          ]} />
        )}
      </Card>
    </>
  );
}

export function PartnerDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { rangeQuery, range, confirm, settings } = useApp();
  const forms = useForms();
  const partner = useApi(`/partners/${id}`);
  const summary = useApi(`/partners/${id}/summary`, rangeQuery);
  const pays = useApi('/payouts', { partnerId: id, from: range.from, to: range.to });

  if (partner.error) return <><PageHead title="Partner not found" back={['/partners', 'All partners']} /><ErrorBox error={partner.error} /></>;
  const x = partner.data;
  if (!x || !summary.data) return <Loading />;
  const { period: pl, allTime } = summary.data;
  const first = x.name.split(' ')[0];

  return (
    <>
      <div className="print-head"><h2>{settings?.company} – Partner statement</h2><p>{x.name} · {periodText(range)}</p></div>
      <PageHead title={x.name} back={['/partners', 'All partners']} sub={[x.phone, x.email].filter(Boolean).join(' · ')}>
        <Button icon="printer" onClick={() => window.print()}>Print statement</Button>
        <Button icon="pay" primary onClick={() => forms.payout(null, x.id)}>Pay partner</Button>
        <Button icon="edit" onClick={() => forms.partner(x)}>Edit</Button>
        <Button icon="trash" danger onClick={() => confirmDelete(confirm, x, () => nav('/partners'))}>Delete</Button>
      </PageHead>
      <div className="tiles">
        <Tile label="Balance due (all time)" value={<PL value={allTime.balance} />} icon="wallet" tone={allTime.balance >= 0 ? 'blue' : 'red'} sub={balanceText(allTime.balance, x.name)} />
      </div>
      <PeriodBar />
      <div className="tiles">
        <Tile label="Profit of shared vehicles" value={<PL value={pl.profit} />} icon="profit" tone="green" sub={`Income ${money(pl.income)} − Expenses ${money(pl.expense)}`} />
        <Tile label="Their share of profit" value={<PL value={pl.share} />} icon="partner" tone="blue" />
        <Tile label="Expenses they paid" value={money(pl.expensesPaid)} icon="expense" tone="amber" sub="Added back to their balance" />
        <Tile label="Paid to them" value={money(pl.paidOut)} icon="pay" />
      </div>
      <Card title="Shared vehicles" right={<span className="muted small">{periodText(range)}</span>} flush>
        <Table rows={pl.vehicles} rowKey={(r) => r.vehicleId} empty={`No shared vehicles. Edit a vehicle and choose ${x.name} as partner.`}
          footer={pl.vehicles.length ? ['Total', '', money(pl.income), money(pl.expense), <PL value={pl.profit} />, <PL value={pl.profit - pl.share} />, <PL value={pl.share} />] : null}
          columns={[
            { label: 'Vehicle', cell: (r) => <><Link to={`/vehicles/${r.vehicleId}`}>{r.name}</Link><span className="sub">{r.plate}</span></> },
            { label: 'Split', cell: (r) => `You ${100 - r.share}% · ${first} ${r.share}%` },
            { label: 'Income', cls: 'r', cell: (r) => money(r.income) },
            { label: 'Expenses', cls: 'r', cell: (r) => money(r.expense) },
            { label: 'Profit / Loss', cls: 'r', cell: (r) => <PL value={r.profit} /> },
            { label: 'Your share', cls: 'r', cell: (r) => <PL value={r.ownerAmt} /> },
            { label: 'Their share', cls: 'r', cell: (r) => <b><PL value={r.partnerAmt} /></b> },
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
                <RowActions onEdit={() => forms.payout(y)} onDelete={() => confirm({
                  title: 'Delete payment', success: 'Payment deleted',
                  message: <>Delete the payment of <b>{money(y.amount)}</b> on {fmtDate(y.date)}?</>,
                  onYes: () => del(`/payouts/${y.id}`),
                })} />
              ),
            },
          ]} />
        )}
      </Card>
      <Card>
        <div className="small muted" style={{ lineHeight: 1.7 }}><b>How the balance works:</b> their share of profit (or loss) on shared vehicles + expenses they paid from their own pocket − money you already paid them. A positive balance means you owe them; negative means they owe you.</div>
      </Card>
      <Card>
        <div className="info">
          <div><label>ID number</label><span>{x.idNumber || '—'}</span></div>
          <div><label>Partner since</label><span>{fmtDate(x.joinDate)}</span></div>
          <div><label>Address</label><span>{x.address || '—'}</span></div>
          <div><label>Notes</label><span className="muted" style={{ fontWeight: 500 }}>{x.notes || '—'}</span></div>
        </div>
      </Card>
    </>
  );
}
