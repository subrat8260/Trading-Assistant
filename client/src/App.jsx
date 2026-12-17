import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import MainLayout from './layouts/MainLayout';
import DashboardPage from './pages/DashboardPage';

const AutoSignalsPage = lazy(() => import('./pages/AutoSignalsPage'));
const AssetsAnalysisPage = lazy(() => import('./pages/AssetsAnalysisPage'));
const TradeLogPage = lazy(() => import('./pages/TradeLogPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

const PageLoader = () => (
  <div className="flex min-h-[50vh] items-center justify-center text-slate-400">
    <Loader2 className="h-7 w-7 animate-spin text-emerald-500" />
  </div>
);

function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Redirect legacy auth routes directly to main workspace */}
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/register" element={<Navigate to="/" replace />} />

        {/* Main Application Routes (Open Access) */}
        <Route path="/" element={<MainLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="auto-signals" element={<AutoSignalsPage />} />
          <Route path="assets-analysis" element={<AssetsAnalysisPage />} />
          <Route path="trades" element={<TradeLogPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export default App;
