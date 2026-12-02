/* Trip register: replaces the Excel trip sheet. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp, useApi } from '../context/AppContext.jsx';
import { useForms } from '../forms.js';
import { money, fmtDate, today, toCsv, downloadFile, plural } from '../lib/format.js';
import { dayName, monthRange, sum, net } from '../lib/trips.js';
import { PaidBadge, useTripActions } from '../components/TripBits.jsx';
import { PageHead, Button, Tile, PL, Card, Table, Badge, RowActions, Loading, ErrorBox, SearchBox, Select } from '../components/ui.jsx';

export default function TripsPage() {
  const { meta } = useApp();
  const forms = useForms();
  const { toggle, remove } = useTripActions();
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [f, setF] = useState({ driverId: '', vehicleId: '', careOfId: '', status: '', tripType: '' });
  const [q, setQ] = useState('');
  const setFilter = (k) => (v) => setF((o) => ({ ...o, [k]: v }));
  const drivers = useApi('/drivers');
  const vehicles = useApi('/vehicles');
  const careOfs = useApi('/careofs');
  const mk = month || today().slice(0, 7);
  const { data, error } = useApi('/trips', { ...monthRange(mk), ...f, q: q.trim() });
  const dMap = new Map((drivers.data || []).map((x) => [x.id, x]));
  const vMap = new Map((vehicles.data || []).map((x) => [x.id, x]));
  const cMap = new Map((careOfs.data || []).map((x) => [x.id, x]));
  const list = data || [];
  const nameOf = (m, id) => (id && m.get(id)?.name) || '';

  const exportCsv = () => {
    const head = ['Trip No', 'Date', 'Day', 'Driver', 'Guest', 'Vehicle', 'Pickup', 'Drop off', 'Type', 'Hours', 'Extra hr', 'Amount', 'Expense', 'Net', 'Care Of', 'Commission', 'Status', 'Paid on', 'Notes'];
    const rows = list.map((x) => [x.tripNo, x.date, dayName(x.date), nameOf(dMap, x.driverId), x.guestName, nameOf(vMap, x.vehicleId), x.pickup, x.dropoff, x.tripType, x.hours ?? '', x.extraHours, x.amount, x.expense, net(x), nameOf(cMap, x.careOfId), x.commission, x.paymentStatus, x.paidDate, x.notes]);
    downloadFile(`trips-${mk}.csv`, toCsv([head, ...rows]), 'text/csv');
  };

  const cols = [
    { label: 'Trip No', cell: (x) => <b className="nowrap">{x.tripNo}</b> },
    { label: 'Date', cell: (x) => <span className="nowrap">{fmtDate(x.date)}</span> },
    { label: 'Day', cell: (x) => dayName(x.date) },
    { label: 'Driver', cell: (x) => (x.driverId && dMap.get(x.driverId) ? <Link to={`/drivers/${x.driverId}`}>{dMap.get(x.driverId).name}</Link> : <span className="muted">—</span>) },
    { label: 'Guest', cell: (x) => x.guestName || <span className="muted">—</span> },
    { label: 'Vehicle', cell: (x) => { const v = vMap.get(x.vehicleId); return v ? <><Link to={`/vehicles/${v.id}`}>{v.name}</Link><span className="sub">{v.plate}</span></> : <span className="muted">—</span>; } },
    { label: 'Pickup', cell: (x) => x.pickup || <span className="muted">—</span> },
    { label: 'Drop off', cell: (x) => x.dropoff || <span className="muted">—</span> },
    { label: 'Type', cell: (x) => <Badge tone="blue">{x.tripType}</Badge> },
    { label: 'Hours', cls: 'r', cell: (x) => (x.hours ?? '') },
    { label: 'Extra hr', cls: 'r', cell: (x) => x.extraHours || '' },
    { label: 'Amount', cls: 'r', cell: (x) => <b>{money(x.amount)}</b> },
    { label: 'Expense', cls: 'r', cell: (x) => (x.expense ? money(x.expense) : '') },
    { label: 'Net', cls: 'r', cell: (x) => <PL value={net(x)} /> },
    { label: 'Care Of', cell: (x) => (x.careOfId && cMap.get(x.careOfId) ? <Link to={`/careof/${x.careOfId}`}>{cMap.get(x.careOfId).name}</Link> : <span className="muted">Direct</span>) },
    { label: 'Commission', cls: 'r', cell: (x) => (x.commission ? money(x.commission) : '') },
    { label: 'Status', cell: (x) => <PaidBadge trip={x} onToggle={toggle} /> },
    { label: '', cls: 'r', cell: (x) => <RowActions onEdit={() => forms.trip(x)} onDelete={() => remove(x)} /> },
  ];
  const foot = cols.map((c) => {
    switch (c.label) {
      case 'Trip No': return `Total (${list.length})`;
      case 'Amount': return money(sum(list, 'amount'));
      case 'Expense': return money(sum(list, 'expense'));
      case 'Net': return <PL value={sum(list, 'amount') - sum(list, 'expense')} />;
      case 'Commission': return money(sum(list, 'commission'));
      default: return '';
    }
  });
  const pending = list.filter((x) => x.paymentStatus !== 'Paid');

  return (
    <>
      <PageHead title="Trips" sub="Every job: who drove, for whom, what it earned and whether you have been paid.">
        <Button icon="download" onClick={exportCsv} disabled={!list.length}>Export CSV</Button>
        <Button icon="plus" primary onClick={() => forms.trip()}>Add trip</Button>
      </PageHead>
      <div className="tiles">
        <Tile label="Trips" value={list.length} icon="car" sub={mk} />
        <Tile label="Billed" value={money(sum(list, 'amount'))} icon="income" tone="blue" sub={`Expenses ${money(sum(list, 'expense'))}`} />
        <Tile label="Pending" value={money(sum(pending, 'amount'))} icon="alert" tone="amber" sub={plural(pending.length, 'trip', 'trips')} />
        <Tile label="Commission" value={money(sum(list, 'commission'))} icon="partner" tone="red" sub="Earned by Care Of this month" />
      </div>
      <ErrorBox error={error} />
      <Card flush title={
        <div className="toolbar">
          <input type="month" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} />
          <SearchBox value={q} onChange={setQ} placeholder="Search guest, place…" />
          <Select value={f.driverId} onChange={setFilter('driverId')} all="All drivers" options={(drivers.data || []).map((d) => [d.id, d.name])} />
          <Select value={f.vehicleId} onChange={setFilter('vehicleId')} all="All vehicles" options={(vehicles.data || []).map((v) => [v.id, `${v.name} · ${v.plate}`])} />
          <Select value={f.careOfId} onChange={setFilter('careOfId')} all="All Care Of" options={(careOfs.data || []).map((c) => [c.id, c.name])} />
          <Select value={f.tripType} onChange={setFilter('tripType')} all="All types" options={meta?.tripTypes || []} />
          <Select value={f.status} onChange={setFilter('status')} all="Any status" options={meta?.paymentStatus || ['Pending', 'Paid']} />
        </div>
      }>
        {data ? <Table columns={cols} rows={list} empty="No trips for these filters. Click Add trip." footer={list.length ? foot : null} /> : <Loading />}
      </Card>
    </>
  );
}
