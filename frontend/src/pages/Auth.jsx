import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import { useApp } from '../context/AppContext.jsx';
import { post } from '../lib/api.js';

function AuthShell({ title, sub, children }) {
  return (
    <div className="auth">
      <div className="auth-art">
        <div className="brand big"><div className="logo"><Icon name="bike" size={28} /></div><div><strong>Roman Empire</strong><span>Fleet · Rentals</span></div></div>
        <div className="auth-pitch">
          <h2>Every trip, driver and dirham — in one place.</h2>
          <p>Run your vehicles, drivers, partners and profit without the spreadsheet.</p>
          <ul>
            <li><span className="tick" aria-hidden="true">✓</span>Trips, drivers and vehicles</li>
            <li><span className="tick" aria-hidden="true">✓</span>Care Of commission and partner split</li>
            <li><span className="tick" aria-hidden="true">✓</span>Profit and reports you can print</li>
          </ul>
        </div>
        <div className="auth-foot">© {new Date().getFullYear()} Roman Empire</div>
        <svg className="auth-mark" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="0.6" strokeLinecap="round"><circle cx="6" cy="16" r="3.5" /><circle cx="18" cy="16" r="3.5" /><path d="M6 16l4-7h4l4 7M10 9l2-3h3" /></svg>
      </div>
      <div className="auth-card-wrap">
        <div className="auth-card">
          <h1>{title}</h1>
          <p className="muted">{sub}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

function Field({ label, error, ...props }) {
  return (
    <label className={`field${error ? ' err' : ''}`}>
      <span>{label}</span>
      <input {...props} />
      {error && <small className="neg">{error}</small>}
    </label>
  );
}

export function Setup() {
  const { login } = useApp();
  const [f, setF] = useState({ company: 'Roman Empire', name: '', email: '', password: '', confirm: '' });
  const [err, setErr] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setMsg('');
    if (f.password !== f.confirm) { setErr({ confirm: 'Passwords do not match' }); return; }
    setBusy(true);
    try {
      const r = await post('/auth/setup', { company: f.company, name: f.name, email: f.email, password: f.password });
      login(r.token);
    } catch (ex) {
      setErr(ex.fields || {});
      setMsg(ex.message);
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Create owner account" sub="First time here – set up your login. Only you can open the app.">
      <form onSubmit={submit} className="auth-form">
        <Field label="Business name" value={f.company} onChange={on('company')} required />
        <Field label="Your name" value={f.name} onChange={on('name')} required error={err.name} autoFocus />
        <Field label="Email" type="email" value={f.email} onChange={on('email')} required error={err.email} />
        <Field label="Password (min 8 characters)" type="password" value={f.password} onChange={on('password')} required error={err.password} />
        <Field label="Confirm password" type="password" value={f.confirm} onChange={on('confirm')} required error={err.confirm} />
        {msg && <p className="neg small">{msg}</p>}
        <button className="btn btn-primary block" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
      </form>
    </AuthShell>
  );
}

export function Login() {
  const { login } = useApp();
  const [f, setF] = useState({ email: '', password: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const r = await post('/auth/login', f);
      login(r.token);
    } catch (ex) {
      setMsg(ex.message);
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Owner login" sub="Sign in to manage your fleet">
      <form onSubmit={submit} className="auth-form">
        <Field label="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required autoFocus />
        <Field label="Password" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
        {msg && <p className="neg small">{msg}</p>}
        <button className="btn btn-primary block" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Login'}</button>
      </form>
    </AuthShell>
  );
}

export function Offline() {
  const { retry } = useApp();
  return (
    <AuthShell title="Server not reachable" sub="The app could not connect to the backend API.">
      <p className="small" style={{ lineHeight: 1.7 }}>Make sure MongoDB and the backend are running:<br /><code>docker compose up -d</code><br /><code>cd backend &amp;&amp; npm run dev</code></p>
      <button className="btn btn-primary block" type="button" onClick={retry}>Try again</button>
    </AuthShell>
  );
}
