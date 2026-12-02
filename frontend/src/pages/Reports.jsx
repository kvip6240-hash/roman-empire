import { useState } from 'react';
import { useApp, useApi } from '../context/AppContext.jsx';
import { money, fmtDate, fmtMonth, toCsv, downloadFile, today } from '../lib/format.js';
import { periodText } from '../lib/period.js';
import PeriodBar from '../components/PeriodBar.jsx';
import { PageHead, Button, PL, Card, Table, Loading, ErrorBox } from '../components/ui.jsx';
import { ColumnChart, HBars, Legend } from '../components/Charts.jsx';

const TABS = [['summary', 'Summary'], ['vehicles', 'Vehicle-wise'], ['partners', 'Partner-wise'], ['drivers', 'Driver-wise'], ['driverSummary', 'Driver summary'], ['careOf', 'Care Of'], ['categories', 'Expense categories'], ['monthly', 'Month-wise']];
const ALIGN_RIGHT = new Set(['money', 'pl', 'num', 'raw']);

function cell(v, type) {
  if (v === '' || v == null) return '';
  switch (type) {
    case 'money': return money(v);
    case 'pl': return <PL value={v} />;
    case 'date': return v === '—' ? v : fmtDate(v);
    case 'month': return fmtMonth(v, true);
    default: return String(v);
  }
}

function Chart({ chart }) {
  if (!chart) return null;
  if (chart.type === 'columns') {
    return (
      <>
        <Legend items={chart.series.length === 1 && chart.series[0].colorNeg
          ? [{ name: 'Profit', color: 'income' }, { name: 'Loss', color: 'expense' }]
          : chart.series.map((s) => ({ name: s.name, color: s.color }))} />
        <ColumnChart months={chart.labels} series={chart.series} label="Report chart" />
      </>
    );
  }
  return <HBars items={chart.items} diverging={chart.diverging} color={chart.color || 'income'} />;
}

export default function ReportsPage() {
  const { rangeQuery, range, settings } = useApp();
  const [tab, setTab] = useState('summary');
  const { data: r, error } = useApi(`/reports/${tab}`, rangeQuery);

  const exportCsv = () => {
    const rows = [[`${settings.company} – ${r.title}`], ['Period', periodText(range)], [], r.cols.map((c) => c.label)];
    r.rows.forEach((row) => rows.push(row.slice(0, r.cols.length).map((v, i) => (r.cols[i].type === 'month' ? fmtMonth(v, true) : v))));
    if (r.total) rows.push(r.total);
    downloadFile(`${r.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${today()}.csv`, toCsv(rows), 'text/csv');
  };

  return (
    <>
      {r && <div className="print-head"><h2>{settings?.company} – {r.title}</h2><p>{periodText(range)} · printed {fmtDate(today())}</p></div>}
      <PageHead title="Reports" sub="Built from your vehicles, drivers, partners, income and expenses.">
        <Button icon="download" onClick={exportCsv} disabled={!r}>Export CSV</Button>
        <Button icon="printer" primary onClick={() => window.print()} disabled={!r}>Print / PDF</Button>
      </PageHead>
      <PeriodBar />
      <div className="tabs">
        {TABS.map(([k, label]) => <button key={k} type="button" className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>)}
      </div>
      <ErrorBox error={error} />
      {!r ? <Loading /> : (
        <>
          {r.chart && r.rows.length > 0 && <Card title={r.title} right={<span className="muted small">{periodText(range)}</span>}><Chart chart={r.chart} /></Card>}
          <Card title={`${r.title} – table`} right={<span className="muted small">{r.rows.length} rows</span>} flush>
            <Table
              rowKey={(_row, i) => i}
              rows={r.rows}
              empty="No data for this period."
              columns={r.cols.map((c, i) => ({ label: c.label, cls: ALIGN_RIGHT.has(c.type) || c.align === 'right' ? 'r' : '', cell: (row) => cell(row[i], c.type === 'raw' ? row[2] : c.type) }))}
              footer={r.total && r.rows.length ? r.total.map((v, i) => (i === 0 ? v : cell(v, r.cols[i].type))) : null}
            />
            {r.note && <div className="card-body small muted">{r.note}</div>}
          </Card>
        </>
      )}
    </>
  );
}
