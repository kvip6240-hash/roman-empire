/* Income log, expense tracker and profit / loss tracker. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp, useApi } from '../context/AppContext.jsx';
import { useForms } from '../forms.js';
import { money, plural } from '../lib/format.js';
import { periodText } from '../lib/period.js';
import PeriodBar from '../components/PeriodBar.jsx';
import { PageHead, Button, Tile, PL, Card, Table, Badge, Loading, ErrorBox, SearchBox, Select } from '../components/ui.jsx';
import { ColumnChart, HBars, Legend } from '../components/Charts.jsx';
import { ExpenseTable, IncomeTable, useLookups } from '../components/EntryTables.jsx';

const sumAmt = (list) => list.reduce((a, x) => a + (Number(x.amount) || 0), 0);
function topBy(list, key) {
  const m = {};
  list.forEach((x) => { m[x[key]] = (m[x[key]] || 0) + (Number(x.amount) || 0); });
  const k = Object.keys(m).sort((a, b) => m[b] - m[a])[0];
  return k ? [k, m[k]] : null;
}
const vehicleOptions = (vs) => (vs || []).map((v) => [v.id, `${v.name} · ${v.plate}`]);

export function ExpensesPage() {
  const { range, meta } = useApp();
  const forms = useForms();
  const [vehicleId, setVehicleId] = useState('');
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const lookups = useLookups();
  const vehicles = useApi('/vehicles');
  const { data, error } = useApi('/expenses', { from: range.from, to: range.to, vehicleId, category });
  const s = q.trim().toLowerCase();
  const list = (data || []).filter((x) => !s || (x.note || '').toLowerCase().includes(s) || x.category.toLowerCase().includes(s));
  const topCat = topBy(list, 'category');
  const topV = topBy(list, 'vehicleId');

  return (
    <>
      <PageHead title="Expenses" sub="Every cost, recorded against the vehicle it was spent on.">
        <Button icon="plus" primary onClick={() => forms.expense(null, vehicleId ? { vehicleId } : null)}>Add expense</Button>
      </PageHead>
      <PeriodBar />
      <ErrorBox error={error} />
      <div className="tiles">
        <Tile label="Total expenses" value={money(sumAmt(list))} icon="expense" tone="red" sub={plural(list.length, 'entry', 'entries')} />
        <Tile label="Biggest category" value={topCat ? topCat[0] : '—'} icon="report" tone="amber" sub={topCat ? money(topCat[1]) : ''} />
        <Tile label="Costliest vehicle" value={topV ? lookups.vehicle(topV[0])?.name || '—' : '—'} icon="car" sub={topV ? money(topV[1]) : ''} />
        <Tile label="Paid by partners" value={money(sumAmt(list.filter((x) => x.paidBy === 'Partner')))} icon="partner" tone="blue" />
      </div>
      <Card flush title={
        <div className="toolbar">
          <SearchBox value={q} onChange={setQ} placeholder="Search notes…" />
          <Select value={vehicleId} onChange={setVehicleId} all="All vehicles" options={vehicleOptions(vehicles.data)} />
          <Select value={category} onChange={setCategory} all="All categories" options={meta?.expenseCategories || []} />
        </div>
      }>
        {data ? <ExpenseTable list={list} showVehicle lookups={lookups} /> : <Loading />}
      </Card>
    </>
  );
}

export function IncomePage() {
  const { range, meta } = useApp();
  const forms = useForms();
  const [vehicleId, setVehicleId] = useState('');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const lookups = useLookups();
  const vehicles = useApi('/vehicles');
  const { data, error } = useApi('/income', { from: range.from, to: range.to, vehicleId, type });
  const s = q.trim().toLowerCase();
  const list = (data || []).filter((x) => !s || (x.note || '').toLowerCase().includes(s));
  const total = sumAmt(list);
  const topV = topBy(list, 'vehicleId');

  return (
    <>
      <PageHead title="Income" sub="Money each vehicle earned: rent, trips, deliveries.">
        <Button icon="plus" primary onClick={() => { const v = lookups.vehicle(vehicleId); forms.income(null, v ? { vehicleId: v.id, driverId: v.driverId || '' } : null); }}>Add income</Button>
      </PageHead>
      <PeriodBar />
      <ErrorBox error={error} />
      <div className="tiles">
        <Tile label="Total income" value={money(total)} icon="income" tone="blue" sub={plural(list.length, 'entry', 'entries')} />
        <Tile label="Average per entry" value={money(list.length ? total / list.length : 0)} icon="profit" tone="green" />
        <Tile label="Top earning vehicle" value={topV ? lookups.vehicle(topV[0])?.name || '—' : '—'} icon="bike" sub={topV ? money(topV[1]) : ''} />
      </div>
      <Card flush title={
        <div className="toolbar">
          <SearchBox value={q} onChange={setQ} placeholder="Search notes…" />
          <Select value={vehicleId} onChange={setVehicleId} all="All vehicles" options={vehicleOptions(vehicles.data)} />
          <Select value={type} onChange={setType} all="All types" options={meta?.incomeTypes || []} />
        </div>
      }>
        {data ? <IncomeTable list={list} showVehicle lookups={lookups} /> : <Loading />}
      </Card>
    </>
  );
}

export function ProfitPage() {
  const { rangeQuery, range } = useApp();
  const { data, error } = useApi('/reports/profit', rangeQuery);
  const head = (
    <PageHead title="Profit & Loss" sub="Income minus expenses for every vehicle, and how it splits between you and your partners.">
      <Link className="btn" to="/reports">Full reports</Link>
    </PageHead>
  );
  if (error) return <>{head}<ErrorBox error={error} /></>;
  if (!data) return <>{head}<PeriodBar /><Loading /></>;
  const rows = [...data.rows].sort((a, b) => b.profit - a.profit);
  const winners = rows.filter((r) => r.profit > 0).length;
  const losers = rows.filter((r) => r.profit < 0).length;

  return (
    <>
      {head}
      <PeriodBar />
      <div className="tiles">
        <Tile label="Income" value={money(data.income)} icon="income" tone="blue" />
        <Tile label="Expenses" value={money(data.expense)} icon="expense" tone="red" />
        <Tile label={data.profit >= 0 ? 'Net profit' : 'Net loss'} value={<PL value={data.profit} />} icon={data.profit >= 0 ? 'profit' : 'loss'} tone={data.profit >= 0 ? 'green' : 'red'} sub={data.income ? `Margin ${Math.round((data.profit / data.income) * 100)}%` : ''} />
        <Tile label="Your share" value={<PL value={data.ownerAmt} />} icon="wallet" sub="After partner splits" />
        <Tile label="Partners’ share" value={<PL value={data.partnerAmt} />} icon="partner" tone="blue" />
      </div>
      <div className="grid2">
        <Card title="Monthly profit / loss" right={<Legend items={[{ name: 'Profit', color: 'income' }, { name: 'Loss', color: 'expense' }]} />}>
          <ColumnChart months={data.monthly.map((x) => x.month)} label="Monthly profit and loss"
            series={[{ name: 'Profit / Loss', color: 'income', colorNeg: 'expense', values: data.monthly.map((x) => x.profit) }]} />
        </Card>
        <Card title="Profit by vehicle" right={<span className="muted small">{winners} in profit · {losers} in loss</span>}>
          <HBars diverging empty="Add vehicles to see profit and loss." items={rows.map((r) => ({ label: r.name, value: r.profit, href: `/vehicles/${r.vehicleId}`, tip: `Income ${money(r.income)}<br>Expenses ${money(r.expense)}` }))} />
        </Card>
      </div>
      <Card title="Vehicle-wise profit & loss" right={<span className="muted small">{periodText(range)}</span>} flush>
        <Table rows={rows} rowKey={(r) => r.vehicleId} empty="Add vehicles to see profit and loss."
          footer={rows.length ? [`Total (${rows.length})`, '', money(data.income), money(data.expense), <PL value={data.profit} />, '', <PL value={data.ownerAmt} />, <PL value={data.partnerAmt} />] : null}
          columns={[
            { label: 'Vehicle', cell: (r) => <><Link to={`/vehicles/${r.vehicleId}`}>{r.name}</Link><span className="sub">{r.plate}</span></> },
            { label: 'Partner', cell: (r) => (r.share ? <><Link to={`/partners/${r.partnerId}`}>{r.partnerName}</Link><span className="sub">{r.share}% share</span></> : <span className="muted">—</span>) },
            { label: 'Income', cls: 'r', cell: (r) => money(r.income) },
            { label: 'Expenses', cls: 'r', cell: (r) => money(r.expense) },
            { label: 'Profit / Loss', cls: 'r', cell: (r) => <b><PL value={r.profit} /></b> },
            { label: 'Result', cell: (r) => (r.profit > 0 ? <Badge tone="green">Profit</Badge> : r.profit < 0 ? <Badge tone="red">Loss</Badge> : <Badge>No change</Badge>) },
            { label: 'Your share', cls: 'r', cell: (r) => <PL value={r.ownerAmt} /> },
            { label: 'Partner share', cls: 'r', cell: (r) => (r.share ? <PL value={r.partnerAmt} /> : <span className="muted">—</span>) },
          ]} />
      </Card>
    </>
  );
}
