import { Link } from 'react-router-dom';
import { Table, Badge, RowActions } from './ui.jsx';
import { useApp, useApi } from '../context/AppContext.jsx';
import { useForms } from '../forms.js';
import { del } from '../lib/api.js';
import { money, fmtDate } from '../lib/format.js';

/** Vehicle + driver name lookups for tables. */
export function useLookups() {
  const vehicles = useApi('/vehicles');
  const drivers = useApi('/drivers');
  const v = new Map((vehicles.data || []).map((x) => [x.id, x]));
  const d = new Map((drivers.data || []).map((x) => [x.id, x]));
  return { vehicle: (id) => v.get(id), driver: (id) => d.get(id) };
}

const total = (list) => list.reduce((a, x) => a + (Number(x.amount) || 0), 0);

function VehicleCell({ v }) {
  return v ? <><Link to={`/vehicles/${v.id}`}>{v.name}</Link><span className="sub">{v.plate}</span></> : <span className="muted">—</span>;
}

export function ExpenseTable({ list, showVehicle, lookups }) {
  const { confirm } = useApp();
  const forms = useForms();
  const cols = [{ label: 'Date', cell: (x) => <span className="nowrap">{fmtDate(x.date)}</span> }];
  if (showVehicle) cols.push({ label: 'Vehicle', cell: (x) => <VehicleCell v={lookups.vehicle(x.vehicleId)} /> });
  cols.push(
    { label: 'Category', cell: (x) => <Badge tone="brand">{x.category}</Badge> },
    { label: 'Paid by', cell: (x) => (x.paidBy === 'Partner' ? <Badge tone="blue">Partner</Badge> : <span className="muted">Company</span>) },
    { label: 'Note', cell: (x) => <span className="muted">{x.note}</span> },
    { label: 'Amount', cls: 'r', cell: (x) => <b>{money(x.amount)}</b> },
    {
      label: '', cls: 'r', cell: (x) => (
        <RowActions
          onEdit={() => forms.expense(x)}
          onDelete={() => confirm({
            title: 'Delete expense', success: 'Expense deleted',
            message: <>Delete this {x.category} expense of <b>{money(x.amount)}</b> on {fmtDate(x.date)}?</>,
            onYes: () => del(`/expenses/${x.id}`),
          })}
        />
      ),
    },
  );
  const foot = cols.map((c, i) => (i === 0 ? `Total (${list.length})` : c.label === 'Amount' ? money(total(list)) : ''));
  return <Table columns={cols} rows={list} empty="No expenses in this period." footer={list.length ? foot : null} />;
}

export function IncomeTable({ list, showVehicle, lookups }) {
  const { confirm } = useApp();
  const forms = useForms();
  const cols = [{ label: 'Date', cell: (x) => <span className="nowrap">{fmtDate(x.date)}</span> }];
  if (showVehicle) cols.push({ label: 'Vehicle', cell: (x) => <VehicleCell v={lookups.vehicle(x.vehicleId)} /> });
  cols.push(
    { label: 'Type', cell: (x) => <Badge tone="blue">{x.type}</Badge> },
    { label: 'Driver', cell: (x) => { const d = x.driverId && lookups.driver(x.driverId); return d ? <Link to={`/drivers/${d.id}`}>{d.name}</Link> : <span className="muted">—</span>; } },
    { label: 'Note', cell: (x) => <span className="muted">{x.note}</span> },
    { label: 'Amount', cls: 'r', cell: (x) => <b className="pos">{money(x.amount)}</b> },
    {
      label: '', cls: 'r', cell: (x) => (
        <RowActions
          onEdit={() => forms.income(x)}
          onDelete={() => confirm({
            title: 'Delete income', success: 'Income deleted',
            message: <>Delete this income of <b>{money(x.amount)}</b> on {fmtDate(x.date)}?</>,
            onYes: () => del(`/income/${x.id}`),
          })}
        />
      ),
    },
  );
  const foot = cols.map((c, i) => (i === 0 ? `Total (${list.length})` : c.label === 'Amount' ? money(total(list)) : ''));
  return <Table columns={cols} rows={list} empty="No income in this period." footer={list.length ? foot : null} />;
}
