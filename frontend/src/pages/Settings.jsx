import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { get, post, put, del } from '../lib/api.js';
import { downloadFile, today } from '../lib/format.js';
import { PageHead, Button, Card } from '../components/ui.jsx';

const RATE_FIELDS = [['fullDay', 'Full day'], ['halfDay', 'Half day'], ['hourly', 'Per hour (Hourly trips)'], ['transfer', 'Transfer'], ['pointToPoint', 'Point to point'], ['extraHour', 'Extra hour']];

export default function SettingsPage() {
  const { settings, saveSettings, user, setUser, notify, confirm, refresh } = useApp();
  const [biz, setBiz] = useState({ company: '', tagline: '', currency: '' });
  const [me, setMe] = useState({ name: '', email: '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [rates, setRates] = useState({});
  const fileRef = useRef(null);

  useEffect(() => { if (settings) setBiz({ company: settings.company, tagline: settings.tagline, currency: settings.currency }); }, [settings]);
  useEffect(() => { if (settings?.rates) setRates(settings.rates); }, [settings]);
  useEffect(() => { if (user) setMe({ name: user.name, email: user.email }); }, [user]);

  const run = async (fn, ok) => { try { await fn(); notify(ok); } catch (e) { notify(e.message); } };

  const restore = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let data;
      try { data = JSON.parse(reader.result); } catch { notify('That file is not a valid backup'); return; }
      confirm({
        title: 'Restore backup', yesLabel: 'Restore', success: 'Backup restored',
        message: <>Replace <b>all</b> current vehicles, drivers, partners, income, expenses and payments with the backup <b>{file.name}</b>?</>,
        onYes: async () => { await post('/data/restore', data); },
      });
    };
    reader.readAsText(file);
  };

  return (
    <>
      <PageHead title="Settings" sub="Business details, your login and your data." />
      <div className="grid2">
        <Card title="Business details">
          <form className="form-grid" onSubmit={(e) => { e.preventDefault(); run(() => saveSettings(biz), 'Details saved'); }}>
            <label className="field"><span>Business name</span><input value={biz.company} onChange={(e) => setBiz({ ...biz, company: e.target.value })} required /></label>
            <label className="field"><span>Tagline (under the logo)</span><input value={biz.tagline} onChange={(e) => setBiz({ ...biz, tagline: e.target.value })} /></label>
            <label className="field"><span>Currency symbol</span><input value={biz.currency} maxLength={4} onChange={(e) => setBiz({ ...biz, currency: e.target.value })} /></label>
            <div className="field full"><button className="btn btn-primary" type="submit" style={{ alignSelf: 'flex-start' }}>Save details</button></div>
          </form>
        </Card>
        <Card title="Your login">
          <form className="form-grid" onSubmit={(e) => { e.preventDefault(); run(async () => setUser(await put('/auth/me', me)), 'Profile saved'); }}>
            <label className="field"><span>Your name</span><input value={me.name} onChange={(e) => setMe({ ...me, name: e.target.value })} required /></label>
            <label className="field"><span>Email</span><input type="email" value={me.email} onChange={(e) => setMe({ ...me, email: e.target.value })} required /></label>
            <div className="field full"><button className="btn" type="submit" style={{ alignSelf: 'flex-start' }}>Save profile</button></div>
          </form>
          <hr className="sep" />
          <form className="form-grid" onSubmit={(e) => {
            e.preventDefault();
            if (pw.newPassword !== pw.confirm) { notify('New passwords do not match'); return; }
            run(async () => { await put('/auth/password', pw); setPw({ currentPassword: '', newPassword: '', confirm: '' }); }, 'Password changed');
          }}>
            <label className="field full"><span>Current password</span><input type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></label>
            <label className="field"><span>New password (min 8)</span><input type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required minLength={8} /></label>
            <label className="field"><span>Confirm new password</span><input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required /></label>
            <div className="field full"><button className="btn" type="submit" style={{ alignSelf: 'flex-start' }}>Change password</button></div>
          </form>
        </Card>
      </div>
      <Card title="Rate card">
        <p className="muted small" style={{ marginTop: 0, lineHeight: 1.6 }}>Default prices used to fill in the amount when you add a trip. You can always type a different amount on the trip itself.</p>
        <form className="form-grid" onSubmit={(e) => {
          e.preventDefault();
          run(() => saveSettings({ rates: Object.fromEntries(RATE_FIELDS.map(([k]) => [k, Number(rates[k]) || 0])) }), 'Rate card saved');
        }}>
          {RATE_FIELDS.map(([k, label]) => (
            <label className="field" key={k}><span>{label}</span><input type="number" min="0" step="0.01" value={rates[k] ?? ''} onChange={(e) => setRates({ ...rates, [k]: e.target.value })} /></label>
          ))}
          <div className="field full"><button className="btn btn-primary" type="submit" style={{ alignSelf: 'flex-start' }}>Save rate card</button></div>
        </form>
      </Card>
      <Card title="Your data">
        <p className="muted small" style={{ marginTop: 0, lineHeight: 1.6 }}>Your data is stored in the MongoDB database on your server. Download a backup regularly and keep it somewhere safe.</p>
        <div className="actions">
          <Button icon="download" onClick={() => run(async () => downloadFile(`roman-empire-backup-${today()}.json`, JSON.stringify(await get('/data/backup'), null, 2), 'application/json'), 'Backup downloaded')}>Download backup</Button>
          <Button icon="upload" onClick={() => fileRef.current?.click()}>Restore backup</Button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={restore} />
          <Button icon="trash" danger onClick={() => confirm({
            title: 'Delete all data', yesLabel: 'Delete everything', success: 'All data deleted',
            message: <>Delete <b>all</b> vehicles, drivers, partners, income, expenses, trips, Care Of and Care Of payments? Your login and settings stay. <b>This cannot be undone</b> – download a backup first.</>,
            onYes: async () => { await del('/data', { confirm: 'DELETE' }); refresh(); },
          })}>Delete all data</Button>
        </div>
      </Card>
    </>
  );
}
