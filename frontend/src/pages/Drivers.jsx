import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp, useApi } from '../context/AppContext.jsx';
import { useForms } from '../forms.js';
import { del } from '../lib/api.js';
import { money, fmtDate, plural, today, toCsv, downloadFile } from '../lib/format.js';
import { periodText } from '../lib/period.js';
import PeriodBar from '../components/PeriodBar.jsx';
import { PageHead, Button, Tile, PL, Card, Table, StatusBadge, RowActions, Loading, ErrorBox, SearchBox, Avatar, LicenceBadge } from '../components/ui.jsx';
import { IncomeTable, useLookups } from '../components/EntryTables.jsx';
import { monthRange, sum, net, dayName, round2 } from '../lib/trips.js';
import { PaidBadge, useTripActions } from '../components/TripBits.jsx';

function confirmDelete(confirm, d, after) {
  confirm({
    title: 'Delete driver', success: 'Driver deleted',
    message: <>Delete <b>{d.name}</b>? They will be removed from any vehicle they drive. Past income entries are kept.</>,
    onYes: async () => { await del(`/drivers/${d.id}`); if (after) after(); },
  });
}

const VehicleLinks = ({ list }) => (list.length
  ? list.map((v) => <div key={v.id}><Link to={`/vehicles/${v.id}`}>{v.name}</Link><span className="sub">{v.plate}</span></div>)
  : <span className="muted">None</span>);

export function DriversPage() {
  const { rangeQuery, range, confirm } = useApp();
  const forms = useForms();
  const [q, setQ] = useState('');
  const { data, error } = useApi('/drivers', rangeQuery);
  const s = q.trim().toLowerCase();
  const rows = (data || []).filter((d) => !s || [d.name, d.phone, d.licenseNo].join(' ').toLowerCase().includes(s));

  return (
    <>
      <PageHead title="Drivers" sub={data ? plural(data.length, 'driver', 'drivers') : ''}>
        <Button icon="plus" primary onClick={() => forms.driver()}>Add driver</Button>
      </PageHead>
      <PeriodBar />
      <ErrorBox error={error} />
      <Card flush title={<div className="toolbar"><SearchBox value={q} onChange={setQ} placeholder="Search name, phone, licence…" /></div>} right={<span className="muted small">Total brought in column: {periodText(range)}</span>}>
        {!data ? <Loading /> : (
          <Table rows={rows} empty={data.length ? 'No drivers match your search.' : <>No drivers yet. Click <b>Add driver</b>.</>} columns={[
            { label: 'Driver', cell: (d) => <div className="cell-with-icon"><Avatar name={d.name} /><div><Link to={`/drivers/${d.id}`}>{d.name}</Link><span className="sub">{d.phone}</span></div></div> },
            { label: 'Licence', cell: (d) => <>{d.licenseNo || '—'}<span className="sub"><LicenceBadge expiry={d.licenseExpiry} /></span></> },
            { label: 'Vehicle', cell: (d) => <VehicleLinks list={d.vehicles} /> },
            { label: 'Status', cell: (d) => <StatusBadge status={d.status} /> },
            { label: 'Total brought in', cls: 'r', cell: (d) => <>{money(d.stats.income + (d.stats.tripAmount || 0))}{d.stats.trips ? <span className="sub">{plural(d.stats.trips, 'trip', 'trips')}</span> : null}</> },
            { label: '', cls: 'r', cell: (d) => <RowActions view={`/drivers/${d.id}`} onEdit={() => forms.driver(d)} onDelete={() => confirmDelete(confirm, d)} /> },
          ]} />
        )}
      </Card>
    </>
  );
}

function TripSheet({ driver }) {
  const { settings } = useApp();
  const forms = useForms();
  const { toggle, remove } = useTripActions();
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const mk = month || today().slice(0, 7);
  const { data, error } = useApi('/trips', { driverId: driver.id, ...monthRange(mk) });
  const vehicles = useApi('/vehicles');
  const vMap = new Map((vehicles.data || []).map((x) => [x.id, x]));
  const list = data || [];
  const amount = sum(list, 'amount');
  const expense = sum(list, 'expense');
  const unpaid = sum(list.filter((x) => x.paymentStatus === 'Pending'), 'amount');

  const exportCsv = () => {
    const head = ['Trip No', 'Date', 'Day', 'Guest', 'Vehicle', 'Pickup', 'Drop off', 'Type', 'Amount', 'Expense', 'Net', 'Status'];
    const rows = list.map((x) => [x.tripNo, x.date, dayName(x.date), x.guestName, vMap.get(x.vehicleId)?.name || '', x.pickup, x.dropoff, x.tripType, x.amount, x.expense, net(x), x.paymentStatus]);
    rows.push(['Total', '', '', '', '', '', '', '', amount, expense, round2(amount - expense), '']);
    downloadFile(`${driver.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-trips-${mk}.csv`, toCsv([[`${settings?.company || ''} – ${driver.name} trip sheet ${mk}`], head, ...rows]), 'text/csv');
  };

  return (
    <>
      <div className="print-head"><h2>{settings?.company} – {driver.name}</h2><p>Trip sheet {mk} · printed {fmtDate(today())}</p></div>
      <div className="tiles">
        <Tile label="Total trips" value={list.length} icon="car" sub={mk} />
        <Tile label="Total amount" value={money(amount)} icon="income" tone="blue" />
        <Tile label="Total expense" value={money(expense)} icon="expense" tone="red" />
        <Tile label="Net" value={<PL value={round2(amount - expense)} />} icon="profit" tone="green" />
        <Tile label="Unpaid" value={money(unpaid)} icon="alert" tone="amber" />
      </div>
      <ErrorBox error={error} />
      <Card flush title={<div className="toolbar"><input type="month" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} /></div>}
        right={<span className="no-print"><Button icon="download" onClick={exportCsv} disabled={!list.length}>CSV</Button> <Button icon="printer" onClick={() => window.print()} disabled={!list.length}>Print</Button></span>}>
        {data ? (
          <Table rows={list} empty="No trips for this driver in this month." footer={list.length ? ['Total (' + list.length + ')', '', '', '', '', '', '', money(amount), money(expense), <PL value={round2(amount - expense)} />, '', ''] : null} columns={[
            { label: 'Trip No', cell: (x) => <b className="nowrap">{x.tripNo}</b> },
            { label: 'Date', cell: (x) => <span className="nowrap">{fmtDate(x.date)}</span> },
            { label: 'Day', cell: (x) => dayName(x.date) },
            { label: 'Guest', cell: (x) => x.guestName || <span className="muted">—</span> },
            { label: 'Vehicle', cell: (x) => vMap.get(x.vehicleId)?.name || <span className="muted">—</span> },
            { label: 'Route', cell: (x) => [x.pickup, x.dropoff].filter(Boolean).join(' → ') || <span className="muted">—</span> },
            { label: 'Type', cell: (x) => x.tripType },
            { label: 'Amount', cls: 'r', cell: (x) => <b>{money(x.amount)}</b> },
            { label: 'Expense', cls: 'r', cell: (x) => (x.expense ? money(x.expense) : '') },
            { label: 'Net', cls: 'r', cell: (x) => <PL value={net(x)} /> },
            { label: 'Status', cell: (x) => <PaidBadge trip={x} onToggle={toggle} /> },
            { label: '', cls: 'r', cell: (x) => <span className="no-print"><RowActions onEdit={() => forms.trip(x)} onDelete={() => remove(x)} /></span> },
          ]} />
        ) : <Loading />}
      </Card>
    </>
  );
}

export function DriverDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { rangeQuery, range, confirm } = useApp();
  const forms = useForms();
  const driver = useApi(`/drivers/${id}`);
  const summary = useApi(`/drivers/${id}/summary`, rangeQuery);
  const incs = useApi('/income', { driverId: id, from: range.from, to: range.to });
  const lookups = useLookups();

  if (driver.error) return <><PageHead title="Driver not found" back={['/drivers', 'All drivers']} /><ErrorBox error={driver.error} /></>;
  const d = driver.data;
  if (!d || !summary.data) return <Loading />;
  const { stats, vehicles } = summary.data;

  return (
    <>
      <PageHead title={d.name} back={['/drivers', 'All drivers']} sub={<>{d.phone} &nbsp;<StatusBadge status={d.status} /></>}>
        <Button icon="edit" onClick={() => forms.driver(d)}>Edit</Button>
        <Button icon="trash" danger onClick={() => confirmDelete(confirm, d, () => nav('/drivers'))}>Delete</Button>
      </PageHead>
      <div className="no-print">
      <Card>
        <div className="info">
          <div><label>Licence number</label><span>{d.licenseNo || '—'}</span></div>
          <div><label>Licence expiry</label><span><LicenceBadge expiry={d.licenseExpiry} /></span></div>
          <div><label>Joined</label><span>{fmtDate(d.joinDate)}</span></div>
          <div><label>Vehicle</label><span><VehicleLinks list={vehicles} /></span></div>
          <div><label>Address</label><span>{d.address || '—'}</span></div>
          <div><label>Notes</label><span className="muted" style={{ fontWeight: 500 }}>{d.notes || '—'}</span></div>
        </div>
      </Card>
      </div>
      <h3 className="section-title">Monthly trip sheet</h3>
      <TripSheet driver={d} />
      <div className="no-print">
      <h3 className="section-title">Income brought in</h3>
      <PeriodBar />
      <div className="tiles">
        <Tile label="Total brought in" value={money(stats.income + (stats.tripAmount || 0))} icon="income" tone="blue" sub={`Income ${money(stats.income)} + trips ${money(stats.tripAmount || 0)}`} />
        <Tile label="Jobs / entries" value={stats.count} icon="report" />
        <Tile label="Average per entry" value={money(stats.average)} icon="profit" tone="green" />
      </div>
      <Card title="Income entries" flush>
        {incs.data ? <IncomeTable list={incs.data} showVehicle lookups={lookups} /> : <Loading />}
      </Card>
      </div>
    </>
  );
}
