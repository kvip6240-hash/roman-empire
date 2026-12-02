import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp, useApi } from '../context/AppContext.jsx';
import { useForms } from '../forms.js';
import { del } from '../lib/api.js';
import { money, fmtDate, plural } from '../lib/format.js';
import { periodText } from '../lib/period.js';
import PeriodBar from '../components/PeriodBar.jsx';
import Icon, { vehicleIconName } from '../components/Icon.jsx';
import { PageHead, Button, Tile, PL, Card, Table, Badge, StatusBadge, RowActions, Loading, ErrorBox, SearchBox, Select } from '../components/ui.jsx';
import { ColumnChart, HBars, Legend } from '../components/Charts.jsx';
import { TripList } from '../components/TripBits.jsx';
import { ExpenseTable, IncomeTable, useLookups } from '../components/EntryTables.jsx';

export function confirmDeleteVehicle(confirm, v, after) {
  confirm({
    title: 'Delete vehicle', success: 'Vehicle deleted',
    message: (
      <>Delete <b>{v.name} ({v.plate})</b>?<br /><br />This also deletes <b>all its income and expense entries</b>, so reports will no longer include them.
        If you just stopped using it, edit it and set its status to <i>Inactive</i> instead.</>
    ),
    onYes: async () => { await del(`/vehicles/${v.id}`); if (after) after(); },
  });
}

function Ownership({ pl }) {
  if (!pl.share) return <Badge tone="brand">Company 100%</Badge>;
  return <><Link to={`/partners/${pl.partnerId}`}>{pl.partnerName}</Link><span className="sub">You {100 - pl.share}% · Partner {pl.share}%</span></>;
}

export function VehiclesPage() {
  const { rangeQuery, range, meta, confirm } = useApp();
  const forms = useForms();
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const { data, error } = useApi('/vehicles', rangeQuery);

  const s = q.trim().toLowerCase();
  const rows = (data || []).filter((v) => (!type || v.type === type) && (!status || v.status === status) &&
    (!s || [v.name, v.plate, v.pl.driverName, v.pl.partnerName].join(' ').toLowerCase().includes(s)));

  return (
    <>
      <PageHead title="Vehicles" sub={data ? plural(data.length, 'vehicle', 'vehicles') + ' in your fleet' : ''}>
        <Button icon="plus" primary onClick={() => forms.vehicle()}>Add vehicle</Button>
      </PageHead>
      <PeriodBar />
      <ErrorBox error={error} />
      <Card flush title={
        <div className="toolbar">
          <SearchBox value={q} onChange={setQ} placeholder="Search name, plate, driver…" />
          <Select value={type} onChange={setType} all="All types" options={meta?.vehicleTypes || []} />
          <Select value={status} onChange={setStatus} all="All status" options={meta?.vehicleStatus || []} />
        </div>
      } right={<span className="muted small">Money columns: {periodText(range)}</span>}>
        {!data ? <Loading /> : (
          <Table rows={rows} empty={data.length ? 'No vehicles match your search.' : <>No vehicles yet. Click <b>Add vehicle</b> to add your first one.</>} columns={[
            {
              label: 'Vehicle', cell: (v) => (
                <div className="cell-with-icon">
                  <span className="mini-ic"><Icon name={vehicleIconName(v.type)} size={17} /></span>
                  <div><Link to={`/vehicles/${v.id}`}>{v.name}</Link><span className="sub">{v.plate} · {v.type}{v.year ? ` · ${v.year}` : ''}</span></div>
                </div>
              ),
            },
            { label: 'Driver', cell: (v) => (v.driverId ? <Link to={`/drivers/${v.driverId}`}>{v.pl.driverName}</Link> : <span className="muted">Not assigned</span>) },
            { label: 'Ownership', cell: (v) => <Ownership pl={v.pl} /> },
            { label: 'Status', cell: (v) => <StatusBadge status={v.status} /> },
            { label: 'Income', cls: 'r', cell: (v) => money(v.pl.income) },
            { label: 'Expenses', cls: 'r', cell: (v) => money(v.pl.expense) },
            { label: 'Profit / Loss', cls: 'r', cell: (v) => <b><PL value={v.pl.profit} /></b> },
            { label: '', cls: 'r', cell: (v) => <RowActions view={`/vehicles/${v.id}`} onEdit={() => forms.vehicle(v)} onDelete={() => confirmDeleteVehicle(confirm, v)} /> },
          ]} />
        )}
      </Card>
    </>
  );
}

export function VehicleDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { rangeQuery, range, confirm } = useApp();
  const forms = useForms();
  const [tab, setTab] = useState('expenses');
  const vehicle = useApi(`/vehicles/${id}`);
  const summary = useApi(`/vehicles/${id}/summary`, rangeQuery);
  const exps = useApi('/expenses', { vehicleId: id, from: range.from, to: range.to });
  const incs = useApi('/income', { vehicleId: id, from: range.from, to: range.to });
  const trips = useApi('/trips', { vehicleId: id, from: range.from, to: range.to });
  const lookups = useLookups();

  if (vehicle.error) {
    return <><PageHead title="Vehicle not found" back={['/vehicles', 'All vehicles']} /><ErrorBox error={vehicle.error} /></>;
  }
  const v = vehicle.data;
  if (!v || !summary.data) return <Loading />;
  const { pl, monthly, categories } = summary.data;
  const share = pl.share;

  return (
    <>
      <PageHead title={v.name} back={['/vehicles', 'All vehicles']} sub={<>{v.plate} · {v.type}{v.year ? ` · ${v.year}` : ''} &nbsp;<StatusBadge status={v.status} /></>}>
        <Button icon="income" onClick={() => forms.income(null, { vehicleId: v.id, driverId: v.driverId || '' })}>Add income</Button>
        <Button icon="plus" primary onClick={() => forms.expense(null, { vehicleId: v.id })}>Add expense</Button>
        <Button icon="edit" onClick={() => forms.vehicle(v)}>Edit</Button>
        <Button icon="trash" danger onClick={() => confirmDeleteVehicle(confirm, v, () => nav('/vehicles'))}>Delete</Button>
      </PageHead>
      <Card>
        <div className="info">
          <div><label>Driver</label><span>{v.driverId ? <Link to={`/drivers/${v.driverId}`}>{pl.driverName}</Link> : <span className="muted">Not assigned</span>}</span></div>
          <div>
            <label>Ownership</label>
            <span>{share ? <>Shared with <Link to={`/partners/${pl.partnerId}`}>{pl.partnerName}</Link></> : 'Company only (100%)'}</span>
            {share > 0 && (
              <>
                <div className="split"><i style={{ width: `${100 - share}%`, background: 'var(--r500)' }} /><i style={{ width: `${share}%`, background: 'var(--income)' }} /></div>
                <small className="muted">You {100 - share}% · {pl.partnerName} {share}%</small>
              </>
            )}
          </div>
          <div><label>Added on</label><span>{fmtDate(v.purchaseDate)}</span></div>
          <div><label>Notes</label><span className="muted" style={{ fontWeight: 500 }}>{v.notes || '—'}</span></div>
        </div>
      </Card>
      <PeriodBar />
      <div className="tiles">
        <Tile label="Income" value={money(pl.income)} icon="income" tone="blue" sub={`${plural(pl.incomeCount, 'entry', 'entries')} · ${plural(pl.tripCount || 0, 'trip', 'trips')}`} />
        <Tile label="Expenses" value={money(pl.expense)} icon="expense" tone="red" sub={`${plural(pl.expenseCount, 'entry', 'entries')} · ${plural(pl.tripCount || 0, 'trip', 'trips')}`} />
        <Tile label={pl.profit >= 0 ? 'Profit' : 'Loss'} value={<PL value={pl.profit} />} icon={pl.profit >= 0 ? 'profit' : 'loss'} tone={pl.profit >= 0 ? 'green' : 'red'} />
        {share > 0 && <Tile label={`Your share (${100 - share}%)`} value={<PL value={pl.ownerAmt} />} icon="wallet" />}
        {share > 0 && <Tile label={`${pl.partnerName} (${share}%)`} value={<PL value={pl.partnerAmt} />} icon="partner" tone="blue" sub={pl.partnerPaid ? `Paid ${money(pl.partnerPaid)} of expenses` : ''} />}
      </div>
      <div className="grid2">
        <Card title="Monthly income vs expenses" right={<Legend items={[{ name: 'Income', color: 'income' }, { name: 'Expenses', color: 'expense' }]} />}>
          <ColumnChart months={monthly.map((x) => x.month)} label="Monthly income and expenses"
            series={[{ name: 'Income', color: 'income', values: monthly.map((x) => x.income) }, { name: 'Expenses', color: 'expense', values: monthly.map((x) => x.expense) }]} />
        </Card>
        <Card title="Where the money went" right={<span className="muted small">{periodText(range)}</span>}>
          <HBars items={categories} color="expense" />
        </Card>
      </div>
      <Card flush>
        <div className="card-body" style={{ paddingBottom: 0 }}>
          <div className="tabs" style={{ marginBottom: 0 }}>
            <button type="button" className={tab === 'expenses' ? 'on' : ''} onClick={() => setTab('expenses')}>Expenses ({exps.data?.length ?? '…'})</button>
            <button type="button" className={tab === 'income' ? 'on' : ''} onClick={() => setTab('income')}>Income ({incs.data?.length ?? '…'})</button>
            <button type="button" className={tab === 'trips' ? 'on' : ''} onClick={() => setTab('trips')}>Trips ({trips.data?.length ?? '…'})</button>
          </div>
        </div>
        {tab === 'trips'
          ? (trips.data ? <TripList list={trips.data} /> : <Loading />)
          : tab === 'expenses'
          ? (exps.data ? <ExpenseTable list={exps.data} lookups={lookups} /> : <Loading />)
          : (incs.data ? <IncomeTable list={incs.data} lookups={lookups} /> : <Loading />)}
      </Card>
    </>
  );
}
