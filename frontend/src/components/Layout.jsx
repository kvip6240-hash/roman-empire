import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import Icon from './Icon.jsx';
import { Avatar } from './ui.jsx';
import { TooltipLayer } from './Charts.jsx';
import { useApp } from '../context/AppContext.jsx';

const NAV = [
  ['Overview', [['/', 'Dashboard', 'dashboard']]],
  ['Fleet', [['/vehicles', 'Vehicles', 'bike'], ['/drivers', 'Drivers', 'driver'], ['/partners', 'Partners', 'partner'], ['/careof', 'Care Of', 'wallet']]],
  ['Money', [['/trips', 'Trips', 'car'], ['/income', 'Income', 'income'], ['/expenses', 'Expenses', 'expense'], ['/profit', 'Profit & Loss', 'profit']]],
  ['Insights', [['/reports', 'Reports', 'report'], ['/settings', 'Settings', 'settings']]],
];
const TITLES = { '': 'Dashboard', vehicles: 'Vehicles', drivers: 'Drivers', partners: 'Partners', careof: 'Care Of', trips: 'Trips', income: 'Income', expenses: 'Expenses', profit: 'Profit & Loss', reports: 'Reports', settings: 'Settings' };

export default function Layout() {
  const { settings, user, logout, confirm } = useApp();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const section = loc.pathname.split('/')[1] || '';
  const title = TITLES[section] || '';

  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => { document.title = `${title} – ${settings?.company || ''}`; }, [title, settings]);

  return (
    <div className={`app${open ? ' nav-open' : ''}`}>
      <TooltipLayer />
      <aside className="sidebar">
        <div className="brand">
          <div className="logo"><Icon name="bike" size={24} /></div>
          <div><strong>{settings?.company}</strong><span>{settings?.tagline}</span></div>
        </div>
        <nav>
          {NAV.map(([group, items]) => (
            <div key={group}>
              <div className="nav-title">{group}</div>
              {items.map(([to, label, icon]) => (
                <NavLink key={to} to={to} end={to === '/'}><Icon name={icon} /> {label}</NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button type="button" className="logout" onClick={() => confirm({ title: 'Log out', message: 'Log out of this device?', yesLabel: 'Log out', onYes: async () => logout() })}>
            <Icon name="logout" size={16} /> Log out
          </button>
        </div>
      </aside>
      <div className="overlay" onClick={() => setOpen(false)} />
      <div className="main">
        <header className="topbar">
          <button type="button" className="menu-btn" aria-label="Menu" onClick={() => setOpen((o) => !o)}><Icon name="menu" size={22} /></button>
          <h3>{title}</h3>
          <div className="spacer" />
          <div className="user-chip"><Avatar name={user?.name} /><div><strong>{user?.name}</strong><span>{settings?.company}</span></div></div>
        </header>
        <main className="content"><Outlet /></main>
      </div>
    </div>
  );
}
