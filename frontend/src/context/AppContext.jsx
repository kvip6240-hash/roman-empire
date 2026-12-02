import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { get, put, getToken, setToken, setUnauthorizedHandler } from '../lib/api.js';
import { setCurrency, today } from '../lib/format.js';
import { periodRange } from '../lib/period.js';

const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

export function AppProvider({ children }) {
  const [status, setStatus] = useState('loading'); // loading | setup | login | ready | offline
  const [user, setUser] = useState(null);
  const [settings, setSettingsState] = useState(null);
  const [meta, setMeta] = useState(null);
  const [version, setVersion] = useState(0);
  const [toastMsg, setToastMsg] = useState('');
  const [dialog, setDialog] = useState(null);
  const [period, setPeriodState] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('re-period')) || { key: 'month' }; } catch { return { key: 'month' }; }
  });
  const toastTimer = useRef();

  const applySettings = (s) => { setSettingsState(s); setCurrency(s.currency); };

  const boot = useCallback(async () => {
    try {
      if (getToken()) {
        const [me, s, m] = await Promise.all([get('/auth/me'), get('/settings'), get('/meta')]);
        setUser(me); applySettings(s); setMeta(m); setStatus('ready');
        return;
      }
      const st = await get('/auth/status');
      setStatus(st.needsSetup ? 'setup' : 'login');
    } catch (e) {
      if (e.status === 401) {
        setToken(null);
        try { const st = await get('/auth/status'); setStatus(st.needsSetup ? 'setup' : 'login'); } catch { setStatus('offline'); }
      } else setStatus('offline');
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => { setToken(null); setUser(null); setStatus('login'); });
    boot();
  }, [boot]);

  const value = useMemo(() => {
    const notify = (msg) => {
      setToastMsg(msg);
      clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToastMsg(''), 2600);
    };
    const range = periodRange(period);
    return {
      status, user, settings, meta, version, period, dialog,
      /** current period as API query: { from, to, today } */
      range,
      rangeQuery: { from: range.from, to: range.to, today: today() },
      setPeriod: (p) => { sessionStorage.setItem('re-period', JSON.stringify(p)); setPeriodState(p); },
      login: (token) => { setToken(token); setStatus('loading'); boot(); },
      logout: () => { setToken(null); setUser(null); setStatus('login'); },
      retry: () => { setStatus('loading'); boot(); },
      refresh: () => setVersion((v) => v + 1),
      notify,
      toastMsg,
      saveSettings: async (patch) => { const s = await put('/settings', patch); applySettings(s); return s; },
      setUser,
      openForm: (spec) => setDialog({ kind: 'form', spec, id: Date.now() }),
      confirm: (spec) => setDialog({ kind: 'confirm', spec, id: Date.now() }),
      closeDialog: () => setDialog(null),
    };
  }, [status, user, settings, meta, version, period, dialog, toastMsg, boot]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

/** Fetch from the API; re-fetches when the path/query change or after any save (refresh()). */
export function useApi(path, query) {
  const { version } = useApp();
  const key = path ? path + JSON.stringify(query || {}) : '';
  const [state, setState] = useState({ key: '', data: null, loading: true, error: null });
  useEffect(() => {
    if (!path) return undefined;
    let alive = true;
    setState((s) => ({ ...s, loading: true, ...(s.key !== key ? { data: null, error: null } : {}) }));
    get(path, query)
      .then((data) => alive && setState({ key, data, loading: false, error: null }))
      .catch((error) => alive && setState({ key, data: null, loading: false, error }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);
  return state;
}
