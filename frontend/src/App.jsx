import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext.jsx';
import { DialogHost } from './components/Dialogs.jsx';
import Layout from './components/Layout.jsx';
import { Setup, Login, Offline } from './pages/Auth.jsx';
import Dashboard from './pages/Dashboard.jsx';
import { VehiclesPage, VehicleDetailPage } from './pages/Vehicles.jsx';
import { DriversPage, DriverDetailPage } from './pages/Drivers.jsx';
import { PartnersPage, PartnerDetailPage } from './pages/Partners.jsx';
import { IncomePage, ExpensesPage, ProfitPage } from './pages/Money.jsx';
import TripsPage from './pages/Trips.jsx';
import { CareOfPage, CareOfDetailPage } from './pages/CareOf.jsx';
import ReportsPage from './pages/Reports.jsx';
import SettingsPage from './pages/Settings.jsx';

function Gate() {
  const { status } = useApp();
  if (status === 'loading') return <div className="boot">Loading…</div>;
  if (status === 'offline') return <Offline />;
  if (status === 'setup') return <Setup />;
  if (status === 'login') return <Login />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="vehicles" element={<VehiclesPage />} />
        <Route path="vehicles/:id" element={<VehicleDetailPage />} />
        <Route path="drivers" element={<DriversPage />} />
        <Route path="drivers/:id" element={<DriverDetailPage />} />
        <Route path="partners" element={<PartnersPage />} />
        <Route path="partners/:id" element={<PartnerDetailPage />} />
        <Route path="trips" element={<TripsPage />} />
        <Route path="careof" element={<CareOfPage />} />
        <Route path="careof/:id" element={<CareOfDetailPage />} />
        <Route path="income" element={<IncomePage />} />
        <Route path="expenses" element={<ExpensesPage />} />
        <Route path="profit" element={<ProfitPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <Gate />
        <DialogHost />
      </AppProvider>
    </BrowserRouter>
  );
}
