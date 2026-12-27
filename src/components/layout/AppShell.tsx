import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  ClipboardList,
  Home,
  LineChart,
  MessageSquare,
  Search,
  ShieldAlert,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { formatCompactINR } from '../../domain/calculations';
import { useApexStore } from '../../store/useApexStore';
import { FloatingApexChat } from '../FloatingApexChat';
import { SignalInboxDrawer } from '../SignalInboxDrawer';
import { Badge, ChangeText, FlashPrice, OfflineBanner } from '../ui/Common';

interface AppShellProps {
  children: React.ReactNode;
  orderTicketSlot?: React.ReactNode;
}

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/watchlist', label: 'Watchlist', icon: LineChart },
  { to: '/orders', label: 'Orders', icon: ClipboardList },
  { to: '/positions', label: 'Positions', icon: Briefcase },
  { to: '/holdings', label: 'Holdings', icon: Wallet },
];

/** Clean original geometric logo mark for Jarvis Apex */
const JarvisLogoMark: React.FC = () => (
  <svg width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
    <rect x="2" y="2" width="28" height="28" rx="8" fill="#14B8A6" fillOpacity="0.16" stroke="#14B8A6" strokeWidth="1.6" />
    <path d="M16 7L24 23H19.8L16 14.8L12.2 23H8L16 7Z" fill="#14B8A6" />
    <circle cx="16" cy="22" r="2.2" fill="#22C55E" />
  </svg>
);

export const AppShell: React.FC<AppShellProps> = ({ children, orderTicketSlot }) => {
  const navigate = useNavigate();
  const {
    instruments,
    flashMap,
    wallet,
    notifications,
    autoSignals,
    risk,
    isOffline,
    searchOpen,
    setSearchOpen,
    setSignalInboxOpen,
    setSimulatedOffline,
    refreshIntegrationStatus,
    toasts,
    dismissToast,
  } = useApexStore();

  const [query, setQuery] = useState('');

  useEffect(() => {
    void refreshIntegrationStatus();
  }, [refreshIntegrationStatus]);

  const nifty = instruments.find((i) => i.symbol === 'NIFTY 50');
  const sensex = instruments.find((i) => i.symbol === 'SENSEX');
  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const pendingSignalCount = autoSignals.filter((s) => s.status === 'PENDING').length;

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return instruments.slice(0, 10);
    return instruments.filter(
      (i) =>
        i.symbol.toLowerCase().includes(q) ||
        i.name.toLowerCase().includes(q) ||
        i.sector.toLowerCase().includes(q) ||
        i.exchange.toLowerCase().includes(q),
    );
  }, [query, instruments]);

  return (
    <div className="min-h-screen w-full bg-[#080A0E] flex justify-center">
      {/* Centered mobile-first shell: 360–430px wide */}
      <div className="relative w-full min-w-[360px] max-w-[430px] min-h-screen bg-[#0F1217] text-[#F1F5F9] flex flex-col border-x border-[#2A313C]/70 shadow-2xl shadow-black/60">
        {/* Global Index Ticker: NIFTY 50 & SENSEX */}
        <div className="bg-[#0B0E13] border-b border-[#2A313C] px-2.5 py-1.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[nifty, sensex].map((idx, idxPos) =>
            idx ? (
              <button
                key={idx.symbol}
                type="button"
                onClick={() => navigate(`/instrument/${encodeURIComponent(idx.symbol)}`)}
                className="flex-1 min-w-[148px] flex flex-col px-2.5 py-1 rounded-lg bg-[#1A1F27] border border-[#2A313C] hover:border-[#14B8A6]/60 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold tracking-wide text-[#CBD5E1] truncate">
                    {idx.symbol}
                  </span>
                  <span className="text-[9px] text-[#64748B] shrink-0">
                    {idx.expiry ? idx.expiry.slice(0, 6) : idx.exchange}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1 mt-0.5">
                  <FlashPrice
                    value={idx.ltp}
                    flash={flashMap[idx.symbol]}
                    showSymbol={false}
                    className="text-xs font-semibold text-white p-0"
                  />
                  <ChangeText
                    change={idx.dayChange}
                    pct={idx.dayChangePct}
                    compact
                    className="text-[10px] font-medium"
                  />
                </div>
              </button>
            ) : (
              <div
                key={`skel-${idxPos}`}
                className="flex-1 min-w-[148px] h-[44px] rounded-lg skeleton-shimmer"
              />
            ),
          )}
        </div>

        {/* App Header with Creative Brand Wordmark & Easy-to-See Icons */}
        <header className="sticky top-0 z-30 bg-[#0F1217]/95 backdrop-blur-md border-b border-[#2A313C] px-2.5 py-1.5 flex items-center justify-between gap-1">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex items-center gap-1.5 min-w-0 cursor-pointer text-left"
            >
              <JarvisLogoMark />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="font-brand text-[12px] font-extrabold text-[#F8FAFC] leading-none truncate">
                    Jarvis Apex
                  </span>
                  <Badge tone="paper" className="text-[8px] px-1 py-0 leading-tight">
                    PAPER
                  </Badge>
                </div>
                <span className="text-[9px] text-[#64748B] block mt-0.5">
                  Limit {risk.tradesToday}/{risk.maxTradesPerDay} trades
                </span>
              </div>
            </button>
          </div>

          {/* Crisp, High-Contrast Icon Actions */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search markets"
              className="w-10 h-11 rounded-lg flex items-center justify-center text-[#E2E8F0] hover:bg-[#1A1F27] cursor-pointer"
            >
              <Search className="w-[20px] h-[20px]" strokeWidth={2.2} />
            </button>

            {/* Live Signals Message Icon */}
            <button
              type="button"
              onClick={() => setSignalInboxOpen(true)}
              aria-label="Live option signals inbox"
              className="relative w-10 h-11 rounded-lg flex items-center justify-center text-[#14B8A6] hover:bg-[#1A1F27] cursor-pointer"
            >
              <MessageSquare className="w-[20px] h-[20px]" strokeWidth={2.2} />
              {pendingSignalCount > 0 && (
                <span className="absolute top-1.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#22C55E] text-[#052E16] text-[9px] font-extrabold flex items-center justify-center">
                  {pendingSignalCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/account/notifications')}
              aria-label="Alerts"
              className="relative w-10 h-11 rounded-lg flex items-center justify-center text-[#E2E8F0] hover:bg-[#1A1F27] cursor-pointer"
            >
              <Bell className="w-[20px] h-[20px]" strokeWidth={2.2} />
              {unreadNotifCount > 0 && (
                <span className="absolute top-2.5 right-2 w-2 h-2 rounded-full bg-[#EF4444]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/account/profile')}
              aria-label="Profile & Risk Settings"
              className="w-10 h-11 rounded-lg flex items-center justify-center text-[#E2E8F0] hover:bg-[#1A1F27] cursor-pointer"
            >
              <User className="w-[20px] h-[20px]" strokeWidth={2.2} />
            </button>
          </div>
        </header>

        {/* Quick Wallet Bar (Clean, Scannable) */}
        <div className="px-3 py-1.5 bg-[#12161E] border-b border-[#2A313C]/70 flex items-center justify-between text-[11px]">
          <button
            type="button"
            onClick={() => navigate('/account/funds')}
            className="flex items-center gap-1.5 text-[#CBD5E1] cursor-pointer"
          >
            <Wallet className="w-3.5 h-3.5 text-[#14B8A6]" />
            <span>Funds:</span>
            <strong className="text-white tabular-nums">
              {formatCompactINR(wallet.availableCash)}
            </strong>
          </button>
          <button
            type="button"
            onClick={() => setSignalInboxOpen(true)}
            className="text-[#4ADE80] font-semibold cursor-pointer"
          >
            ⚡ Live Signals
          </button>
        </div>

        {/* Kill switch warning ribbon if active */}
        {risk.killSwitchActive && (
          <button
            type="button"
            onClick={() => navigate('/account/settings')}
            className="w-full px-3 py-2 bg-[#EF4444]/15 border-b border-[#EF4444]/40 flex items-center justify-between text-xs text-[#FCA5A5] cursor-pointer"
          >
            <span className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="w-4 h-4 text-[#EF4444]" />
              Kill switch active — trading paused
            </span>
            <span className="underline text-[11px]">Manage</span>
          </button>
        )}

        {/* Offline Banner */}
        {isOffline && <OfflineBanner onReconnect={() => setSimulatedOffline(false)} />}

        {/* Main Scroll Area */}
        <main className="flex-1 overflow-y-auto px-3 py-3 pb-24">{children}</main>

        {/* Bottom Navigation Bar (5 Tabs with Clear Larger Icons) */}
        <nav
          aria-label="Primary navigation"
          className="fixed bottom-0 w-full max-w-[430px] z-30 bg-[#1A1F27]/98 backdrop-blur-md border-t border-[#2A313C] pb-safe"
        >
          <div className="grid grid-cols-5">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `min-h-[58px] flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors ${
                    isActive
                      ? 'text-[#14B8A6]'
                      : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className={`w-[22px] h-[22px] ${isActive ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
                    <span>{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>

        {/* Instant Search Modal */}
        {searchOpen && (
          <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 pt-8 px-3">
            <div className="w-full max-w-[406px] rounded-2xl bg-[#1A1F27] border border-[#2A313C] shadow-2xl overflow-hidden animate-fade-in">
              <div className="flex items-center gap-2 px-3 py-2 border-b border-[#2A313C]">
                <Search className="w-4 h-4 text-[#14B8A6] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search NIFTY, BANKNIFTY, CRUDEOIL, stocks..."
                  className="flex-1 bg-transparent text-sm text-white placeholder-[#64748B] focus:outline-none min-h-[44px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setQuery('');
                  }}
                  aria-label="Close search"
                  className="w-11 h-11 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#2A313C]/70">
                {searchResults.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[#94A3B8]">
                    No instruments match &ldquo;{query}&rdquo;.
                  </p>
                ) : (
                  searchResults.map((inst) => (
                    <button
                      key={inst.symbol}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setQuery('');
                        navigate(`/instrument/${encodeURIComponent(inst.symbol)}`);
                      }}
                      className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between hover:bg-[#212732] transition-colors cursor-pointer text-left"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-white">{inst.symbol}</span>
                          <Badge tone="neutral">{inst.exchange}</Badge>
                        </div>
                        <p className="text-[11px] text-[#94A3B8] truncate">{inst.name}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <FlashPrice
                          value={inst.ltp}
                          flash={flashMap[inst.symbol]}
                          className="text-sm font-semibold text-white p-0"
                        />
                        <ChangeText
                          change={inst.dayChange}
                          pct={inst.dayChangePct}
                          compact
                          className="block text-[11px] font-medium"
                        />
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Toast Notifications */}
        <div className="fixed top-[122px] left-1/2 -translate-x-1/2 z-50 w-full max-w-[390px] px-3 space-y-1.5 pointer-events-none">
          {toasts.map((t) => {
            const toneStyle =
              t.tone === 'gain'
                ? 'bg-[#22C55E]/95 text-[#052E16] border-[#4ADE80]'
                : t.tone === 'loss'
                  ? 'bg-[#EF4444]/95 text-white border-[#F87171]'
                  : t.tone === 'warning'
                    ? 'bg-[#F59E0B]/95 text-[#0F1217] border-[#FBBF24]'
                    : 'bg-[#1A1F27] text-white border-[#2A313C]';
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => dismissToast(t.id)}
                className={`pointer-events-auto w-full px-3 py-2 rounded-xl border text-xs font-semibold shadow-lg text-left animate-fade-in cursor-pointer ${toneStyle}`}
              >
                {t.text}
              </button>
            );
          })}
        </div>

        {/* Draggable Floating Ask Apex AI Chat Bubble & Drawer */}
        <FloatingApexChat />

        {/* Live Signal Inbox Drawer (Approve -> Auto Plot on Chart + Telegram Relay) */}
        <SignalInboxDrawer />

        {/* Order Ticket Bottom Sheet slot */}
        {orderTicketSlot}
      </div>
    </div>
  );
};
