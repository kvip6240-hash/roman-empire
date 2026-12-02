import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp, useApi } from '../context/AppContext.jsx';
import { useForms } from '../forms.js';
import { del } from '../lib/api.js';
import { money, fmtDate, plural } from '../lib/format.js';
import { periodText } from '../lib/period.js';
import PeriodBar from '../components/PeriodBar.jsx';
import { PageHead, Button, Tile, Card, Table, StatusBadge, RowActions, Loading, ErrorBox, SearchBox, Avatar, LicenceBadge } from '../components/ui.jsx';
import { IncomeTable, useLookups } from '../components/EntryTables.jsx';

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
      <Card flush title={<div className="toolbar"><SearchBox value={q} onChange={setQ} placeholder="Search name, phone, licence…" /></div>} right={<span className="muted small">Income column: {periodText(range)}</span>}>
        {!data ? <Loading /> : (
          <Table rows={rows} empty={data.length ? 'No drivers match your search.' : <>No drivers yet. Click <b>Add driver</b>.</>} columns={[
            { label: 'Driver', cell: (d) => <div className="cell-with-icon"><Avatar name={d.name} /><div><Link to={`/drivers/${d.id}`}>{d.name}</Link><span className="sub">{d.phone}</span></div></div> },
            { label: 'Licence', cell: (d) => <>{d.licenseNo || '—'}<span className="sub"><LicenceBadge expiry={d.licenseExpiry} /></span></> },
            { label: 'Vehicle', cell: (d) => <VehicleLinks list={d.vehicles} /> },
            { label: 'Status', cell: (d) => <StatusBadge status={d.status} /> },
            { label: 'Income brought in', cls: 'r', cell: (d) => money(d.stats.income) },
            { label: '', cls: 'r', cell: (d) => <RowActions view={`/drivers/${d.id}`} onEdit={() => forms.driver(d)} onDelete={() => confirmDelete(confirm, d)} /> },
          ]} />
        )}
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
      <PeriodBar />
      <div className="tiles">
        <Tile label="Income brought in" value={money(stats.income)} icon="income" tone="blue" />
        <Tile label="Jobs / entries" value={stats.count} icon="report" />
        <Tile label="Average per entry" value={money(stats.average)} icon="profit" tone="green" />
      </div>
      <Card title="Income entries" flush>
        {incs.data ? <IncomeTable list={incs.data} showVehicle lookups={lookups} /> : <Loading />}
      </Card>
    </>
  );
}
