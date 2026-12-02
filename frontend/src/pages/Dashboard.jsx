import { Link } from 'react-router-dom';
import { useApp, useApi } from '../context/AppContext.jsx';
import { useForms } from '../forms.js';
import { PageHead, Button, Tile, PL, Card, Table, Badge, Loading, ErrorBox } from '../components/ui.jsx';
import { ColumnChart, HBars, Legend } from '../components/Charts.jsx';
import Icon from '../components/Icon.jsx';
import { money, fmtDate, today, plural } from '../lib/format.js';

function delta(now, before) {
  if (!before) return '';
  const d = Math.round(((now - before) / Math.abs(before)) * 100);
  return `${d >= 0 ? '▲' : '▼'} ${Math.abs(d)}% vs last month`;
}

function AlertText({ a }) {
  const v = a.vehicleId && <Link to={`/vehicles/${a.vehicleId}`}>{a.name}</Link>;
  const d = a.driverId && <Link to={`/drivers/${a.driverId}`}>{a.name}</Link>;
  const p = a.partnerId && <Link to={`/partners/${a.partnerId}`}>{a.name}</Link>;
  switch (a.kind) {
    case 'licence-expired': return <>Licence expired – {d} ({fmtDate(a.date)})</>;
    case 'licence-soon': return <>Licence expires in {a.days} days – {d}</>;
    case 'in-repair': return <>{v} is in repair</>;
    case 'no-driver': return <>{v} has no driver assigned</>;
    case 'loss': return <>{v} is in loss this month ({money(a.amount)})</>;
    case 'unpaid-trips': return <><Link to="/trips">{plural(a.count, 'unpaid trip', 'unpaid trips')}</Link> – {money(a.amount)} waiting to be collected</>;
    case 'owe-partner': return <>You owe {p} {money(a.amount)}</>;
    default: return null;
  }
}

export default function Dashboard() {
  const { user } = useApp();
  const forms = useForms();
  const { data, error, loading } = useApi('/reports/dashboard', { today: today() });
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const head = (
    <PageHead title={`${greet}, ${user?.name || ''}`} sub={`${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · This month so far`}>
      <Button icon="income" onClick={() => forms.income()}>Add income</Button>
      <Button icon="plus" primary onClick={() => forms.expense()}>Add expense</Button>
    </PageHead>
  );
  if (error) return <>{head}<ErrorBox error={error} /></>;
  if (!data) return <>{head}<Loading /></>;

  const { month: t, lastMonth: lt, counts } = data;
  const unpaidAlert = data.alerts.find((a) => a.kind === 'unpaid-trips');

  if (!counts.vehicles) {
    return (
      <>
        {head}
        <Card title="Welcome! Let’s set up your fleet">
          <ol className="steps">
            <li><Link to="/partners">Add your partners</Link> – friends who co-own a vehicle with you (optional)</li>
            <li><Link to="/drivers">Add your drivers</Link></li>
            <li><Link to="/vehicles">Add your vehicles</Link> – choose the driver and partner for each</li>
            <li>Record <b>income</b> and <b>expenses</b> for each vehicle as they happen</li>
            <li>See <Link to="/profit">profit &amp; loss</Link> and <Link to="/reports">reports</Link> build up automatically</li>
          </ol>
        </Card>
      </>
    );
  }

  return (
    <>
      {head}
      <div className="tiles">
        <Tile label="Income this month" value={money(t.income)} icon="income" tone="blue" sub={delta(t.income, lt.income)} />
        <Tile label="Expenses this month" value={money(t.expense)} icon="expense" tone="red" sub={delta(t.expense, lt.expense)} />
        <Tile label={t.profit >= 0 ? 'Profit this month' : 'Loss this month'} value={<PL value={t.profit} />} icon={t.profit >= 0 ? 'profit' : 'loss'} tone={t.profit >= 0 ? 'green' : 'red'} sub={`Your share ${money(t.ownerAmt)}`} />
        <Tile label="Unpaid trips" value={money(data.unpaid)} icon="alert" tone="amber" sub={unpaidAlert ? plural(unpaidAlert.count, 'trip', 'trips') + ' waiting' : 'All trips paid'} />
        <Tile label="Commission due" value={money(data.commissionDue)} icon="partner" tone="red" sub="Owed to Care Of" />
        <Tile label="Fleet" value={`${counts.activeVehicles} / ${counts.vehicles} active`} icon="bike" sub={`${counts.drivers} drivers · ${counts.partners} partners`} />
      </div>
      <div className="grid2">
        <Card title="Last 6 months" right={<Legend items={[{ name: 'Income', color: 'income' }, { name: 'Expenses', color: 'expense' }]} />}>
          <ColumnChart months={data.monthly.map((x) => x.month)} label="Income and expenses, last 6 months"
            series={[{ name: 'Income', color: 'income', values: data.monthly.map((x) => x.income) }, { name: 'Expenses', color: 'expense', values: data.monthly.map((x) => x.expense) }]} />
        </Card>
        <Card title="Profit by vehicle" right={<span className="muted small">This month</span>}>
          <HBars diverging items={[...data.vehicles].sort((a, b) => b.profit - a.profit).map((r) => ({ label: r.name, value: r.profit, href: `/vehicles/${r.vehicleId}`, tip: `Income ${money(r.income)}<br>Expenses ${money(r.expense)}` }))} />
        </Card>
      </div>
      <div className="grid2">
        <Card title="Recent entries" right={<Link className="small" to="/expenses">All expenses</Link>} flush>
          <Table rowKey={(r) => r.kind + r.id} rows={data.recent} empty="No entries yet." columns={[
            { label: 'Date', cell: (r) => <span className="nowrap">{fmtDate(r.date)}</span> },
            { label: 'Vehicle', cell: (r) => <Link to={`/vehicles/${r.vehicleId}`}>{r.vehicleName}</Link> },
            { label: 'What', cell: (r) => <Badge tone={r.kind === 'income' ? 'blue' : 'brand'}>{r.label}</Badge> },
            { label: 'Amount', cls: 'r', cell: (r) => (r.kind === 'income' ? <b className="pos">+{money(r.amount)}</b> : <b className="neg">−{money(r.amount)}</b>) },
          ]} />
        </Card>
        <Card title="Needs attention" right={<span className="muted small">{data.alerts.length}</span>}>
          {data.alerts.length ? (
            <ul className="alert-list">
              {data.alerts.map((a, i) => (
                <li key={i}><span className={`badge b-${a.level}`} style={{ padding: 4 }}><Icon name="alert" size={13} /></span><span><AlertText a={a} /></span></li>
              ))}
            </ul>
          ) : <div className="empty">All good – nothing needs attention.</div>}
        </Card>
      </div>
      {loading && <span className="sr-only">Refreshing…</span>}
    </>
  );
}
