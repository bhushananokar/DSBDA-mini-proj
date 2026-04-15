import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import TopBar from './components/layout/TopBar';
import TrainingDrawer from './components/layout/TrainingDrawer';
import DashboardPage from './pages/DashboardPage';
import PerformancePage from './pages/PerformancePage';
import StockExplorerPage from './pages/StockExplorerPage';
import SettingsPage from './pages/SettingsPage';
import { usePollingStatus } from './hooks/usePollingStatus';
import { usePerformance } from './hooks/usePerformance';
import { usePredict } from './hooks/usePredict';

export default function App() {
  // Initialize global polling and data fetching
  usePollingStatus();
  usePerformance();
  usePredict();

  return (
    <div className="min-h-screen bg-bg text-text selection:bg-blue/30">
      <TopBar />
      <TrainingDrawer />
      
      <main className="pt-24 pb-12 px-6 max-w-[1600px] mx-auto">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/performance" element={<PerformancePage />} />
          <Route path="/stock/:ticker" element={<StockExplorerPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {/* Background Ambient Effects */}
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-full h-full pointer-events-none z-[-1] overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue/5 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue/5 blur-[120px] rounded-full" />
      </div>
    </div>
  );
}
