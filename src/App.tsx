import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { OrderTicketSheet } from './components/OrderTicketSheet';
import {
  AlertsPage,
  NotificationsPage,
  ProfilePage,
  SettingsRiskPage,
  VirtualFundsPage,
} from './pages/AccountPages';
import { AskApexPage } from './pages/AskApexPage';
import { DetailPage } from './pages/DetailPage';
import { HoldingsPage } from './pages/HoldingsPage';
import { HomePage } from './pages/HomePage';
import { OptionChainPage } from './pages/OptionChainPage';
import { OrdersPage } from './pages/OrdersPage';
import { PositionsPage } from './pages/PositionsPage';
import { StrategyBuilderPage } from './pages/StrategyBuilderPage';
import { WatchlistPage } from './pages/WatchlistPage';
import { useApexStore } from './store/useApexStore';

export default function App(): React.ReactElement {
  const init = useApexStore((s) => s.init);

  useEffect(() => {
    void init();
  }, [init]);

  return (
    <BrowserRouter>
      <AppShell orderTicketSlot={<OrderTicketSheet />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/watchlist" element={<WatchlistPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/positions" element={<PositionsPage />} />
          <Route path="/holdings" element={<HoldingsPage />} />
          <Route path="/instrument/:symbol" element={<DetailPage />} />
          <Route path="/option-chain/:symbol" element={<OptionChainPage />} />
          <Route path="/strategies" element={<StrategyBuilderPage />} />
          <Route path="/ask-apex" element={<AskApexPage />} />
          <Route path="/account/notifications" element={<NotificationsPage />} />
          <Route path="/account/alerts" element={<AlertsPage />} />
          <Route path="/account/profile" element={<ProfilePage />} />
          <Route path="/account/settings" element={<SettingsRiskPage />} />
          <Route path="/account/funds" element={<VirtualFundsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}
