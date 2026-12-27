import {
  BarChart3,
  Bell,
  Bookmark,
  Bot,
  BrainCircuit,
  Briefcase,
  CandlestickChart,
  ClipboardList,
  Cpu,
  FileCheck2,
  Globe,
  History,
  Home,
  Keyboard,
  Layers,
  LayoutGrid,
  LogOut,
  Maximize2,
  MessageSquare,
  Minimize2,
  OctagonAlert,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  PieChart,
  Play,
  Settings,
  ShieldAlert,
  TrendingUp,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {AuthGate} from './components/AuthGate';
import {ChartsView} from './components/ChartsView';
import {HomeView, MarketsView, OptionChainView, WatchlistView} from './components/CoreViews';
import {
  AnalyticsView,
  AuditLogsView,
  BacktestingView,
  LearningView,
  RiskCenterView,
  SettingsView,
} from './components/QuantLabViews';
import {ScalpProTicket, type ScalpTicketSelection} from './components/ScalpProTicket';
import {SignalInboxDrawer} from './components/SignalInboxDrawer';
import {SwingAiView} from './components/SwingAiView';
import {SwingStockChartModal} from './components/SwingStockChartModal';
import {
  ApexUltraView,
  IntelligenceView,
  OrdersView,
  PortfolioView,
  PositionsView,
} from './components/StrategyViews';
import {
  type PinnedWatchItem,
  type WatchlistGroups,
  WatchlistPanel,
  loadWatchlists,
  saveWatchlists,
} from './components/WatchlistPanel';
import {HonestyBadge, formatNum} from './components/ui/Badges';
import {useOnlineStatus, usePWAInstall} from './hooks/usePWAInstall';
import {apiRequest, getAuthToken, setAuthToken} from './lib/api';
import type {
  CustomIndicatorConfig,
  InstrumentId,
  MarketRegime,
  MonthlyProfitPrediction,
  OptionSide,
  SignalMessage,
  SwingStockSignal,
  TerminalBootstrap,
  ViewId,
} from './types/terminal';

interface NavEntry {
  id: ViewId;
  label: string;
  desc?: string;
  icon: React.ComponentType<{className?: string; strokeWidth?: number}>;
  color: string;
}

const RAIL_ITEMS: NavEntry[] = [
  {id: 'workspace', label: 'Workspace (3-Pane Terminal)', icon: LayoutGrid, color: 'text-violet-400'},
  {id: 'home', label: 'Home / Command Center', icon: Home, color: 'text-sky-400'},
  {id: 'markets', label: 'Markets & Breadth', icon: Globe, color: 'text-cyan-400'},
  {id: 'watchlist', label: 'Watchlist', icon: Bookmark, color: 'text-amber-300'},
  {id: 'charts', label: 'Pro Charts', icon: CandlestickChart, color: 'text-emerald-400'},
  {id: 'option-chain', label: 'Option Chain', icon: Layers, color: 'text-indigo-400'},
  {id: 'intelligence', label: 'JARVIS AI & Dash Rules', icon: Bot, color: 'text-fuchsia-400'},
  {id: 'apex-ultra', label: 'APEX ULTRA (15-Gate Engine)', icon: Cpu, color: 'text-purple-400'},
  {id: 'swing-ai', label: 'Swing AI & Monthly Forecast', icon: TrendingUp, color: 'text-emerald-400'},
  {id: 'positions', label: 'Positions (MTM)', icon: Briefcase, color: 'text-teal-400'},
  {id: 'orders', label: 'Orders & Fib Limits', icon: ClipboardList, color: 'text-blue-400'},
  {id: 'portfolio', label: 'Portfolio & Equity Curve', icon: PieChart, color: 'text-lime-400'},
  {id: 'backtesting', label: 'Backtesting', icon: History, color: 'text-orange-300'},
  {id: 'learning', label: 'AI Learning (Champ/Challenger)', icon: BrainCircuit, color: 'text-pink-400'},
  {id: 'analytics', label: 'Analytics', icon: BarChart3, color: 'text-cyan-300'},
  {id: 'risk-center', label: 'Risk Center', icon: ShieldAlert, color: 'text-rose-400'},
  {id: 'audit-logs', label: 'Audit Logs (SHA-256)', icon: FileCheck2, color: 'text-emerald-300'},
  {id: 'settings', label: 'Settings', icon: Settings, color: 'text-slate-300'},
];

const MOBILE_MORE_ITEMS: NavEntry[] = [
  {id: 'workspace', label: '3-Pane Desk', desc: 'Watchlist + Chart + Ticket', icon: LayoutGrid, color: 'text-violet-400'},
  {id: 'swing-ai', label: 'Swing AI', desc: 'Alerts & monthly forecast', icon: TrendingUp, color: 'text-emerald-400'},
  {id: 'markets', label: 'Markets', desc: 'Indices, VIX & global cues', icon: Globe, color: 'text-cyan-400'},
  {id: 'watchlist', label: 'Watchlist', desc: '5 lists & quick actions', icon: Bookmark, color: 'text-amber-300'},
  {id: 'option-chain', label: 'Option Chain', desc: 'Greeks & L2 Depth', icon: Layers, color: 'text-indigo-400'},
  {id: 'intelligence', label: 'JARVIS AI', desc: 'Dash rule guardrails', icon: Bot, color: 'text-fuchsia-400'},
  {id: 'positions', label: 'Positions', desc: 'Live MTM & exits', icon: Briefcase, color: 'text-teal-400'},
  {id: 'portfolio', label: 'Portfolio', desc: 'Donut & equity curve', icon: PieChart, color: 'text-lime-400'},
  {id: 'backtesting', label: 'Backtesting', desc: 'Replay & costs', icon: History, color: 'text-orange-300'},
  {id: 'learning', label: 'AI Learning', desc: 'Champ / Challenger', icon: BrainCircuit, color: 'text-pink-400'},
  {id: 'analytics', label: 'Analytics', desc: 'Expectancy & Sharpe', icon: BarChart3, color: 'text-cyan-300'},
  {id: 'risk-center', label: 'Risk Center', desc: 'Locks & Kill Switch', icon: ShieldAlert, color: 'text-rose-400'},
  {id: 'audit-logs', label: 'Audit Logs', desc: 'SHA-256 chain', icon: FileCheck2, color: 'text-emerald-300'},
  {id: 'settings', label: 'Settings', desc: 'Broker & PWA', icon: Settings, color: 'text-slate-300'},
];

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<TerminalBootstrap | null>(null);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<ViewId>('workspace');
  const [activeInstrument, setActiveInstrument] = useState<InstrumentId>('NIFTY');
  const [ticketSelection, setTicketSelection] = useState<ScalpTicketSelection | null>(null);

  const [watchlists, setWatchlists] = useState<WatchlistGroups>(() => loadWatchlists());
  const [activeWatchlistTab, setActiveWatchlistTab] = useState<1 | 2 | 3 | 4 | 5>(1);

  const [ticketDockOpen, setTicketDockOpen] = useState(true);
  const [orderPadOpen, setOrderPadOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [killConfirmArmed, setKillConfirmArmed] = useState(false);
  const [activeSwingChartId, setActiveSwingChartId] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const sseAbortRef = useRef<AbortController | null>(null);
  const isOnline = useOnlineStatus();
  const {isInstallable, isInstalled, install} = usePWAInstall();

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3500);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    const res = await apiRequest<TerminalBootstrap>('/api/bootstrap');
    setData(res);
  }, []);

  useEffect(() => {
    if (view !== 'charts' && zenMode) setZenMode(false);
  }, [view, zenMode]);

  useEffect(() => {
    if (!killConfirmArmed) return;
    const t = setTimeout(() => setKillConfirmArmed(false), 4000);
    return () => clearTimeout(t);
  }, [killConfirmArmed]);

  // Persist watchlists 1–5
  useEffect(() => {
    saveWatchlists(watchlists);
  }, [watchlists]);

  const handlePinItem = useCallback(
    (item: PinnedWatchItem) => {
      setWatchlists((prev) => {
        const list = prev[activeWatchlistTab] ?? [];
        if (list.some((x) => x.symbol === item.symbol)) {
          showToast(`${item.symbol} is already pinned in Watchlist #${activeWatchlistTab}.`);
          return prev;
        }
        showToast(`Pinned ${item.symbol} to Watchlist #${activeWatchlistTab}.`);
        return {...prev, [activeWatchlistTab]: [item, ...list]};
      });
    },
    [activeWatchlistTab, showToast],
  );

  const handleUnpinItem = useCallback(
    (symbol: string) => {
      setWatchlists((prev) => ({
        ...prev,
        [activeWatchlistTab]: (prev[activeWatchlistTab] ?? []).filter((x) => x.symbol !== symbol),
      }));
      showToast(`Removed ${symbol} from Watchlist #${activeWatchlistTab}.`);
    },
    [activeWatchlistTab, showToast],
  );

  // Sync fullscreen change listener
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  // Load initial data + authenticated SSE fetch stream
  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoading(true);
    refreshBootstrap()
      .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to load terminal.'))
      .finally(() => {
        if (active) setLoading(false);
      });

    const controller = new AbortController();
    sseAbortRef.current = controller;

    (async () => {
      try {
        const res = await fetch('/api/stream', {
          headers: {Authorization: `Bearer ${token}`},
          signal: controller.signal,
        });
        if (!res.ok || !res.body) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (active) {
          const {value, done} = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, {stream: true});
          const parts = buffer.split('\n\n');
          buffer = parts.pop() || '';
          for (const part of parts) {
            if (!part.startsWith('data: ')) continue;
            const json = part.slice(6).trim();
            if (!json) continue;
            try {
              const evt = JSON.parse(json);
              if (evt.type === 'tick') {
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        market: evt.market,
                        account: evt.account,
                        rules: evt.rules,
                        evaluations: evt.evaluations,
                        proposals: evt.proposals,
                        positions: evt.positions,
                        orders: evt.orders,
                        signals: evt.signals ?? prev.signals,
                        unreadSignals:
                          typeof evt.unreadSignals === 'number' ? evt.unreadSignals : prev.unreadSignals,
                        telegramConfigured:
                          typeof evt.telegramConfigured === 'boolean'
                            ? evt.telegramConfigured
                            : prev.telegramConfigured,
                        customIndicators: evt.customIndicators ?? prev.customIndicators,
                        swingSignals: evt.swingSignals ?? prev.swingSignals,
                        pendingSwingCount:
                          typeof evt.pendingSwingCount === 'number'
                            ? evt.pendingSwingCount
                            : prev.pendingSwingCount,
                        monthlyPrediction: evt.monthlyPrediction ?? prev.monthlyPrediction,
                      }
                    : prev,
                );
              }
            } catch {
              // ignore keep-alive
            }
          }
        }
      } catch {
        // stream aborted on logout/unmount
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [token, refreshBootstrap, showToast]);

  const handleAuthenticated = (tok: string) => {
    setAuthToken(tok);
    setToken(tok);
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', {method: 'POST'});
    } catch {
      // proceed
    }
    sseAbortRef.current?.abort();
    setAuthToken(null);
    setToken(null);
    setData(null);
  };

  const handleFeedModeToggle = async () => {
    if (!data) return;
    try {
      const next = data.market.feedMode === 'UNAVAILABLE' ? 'REPLAY_SIMULATOR' : 'UNAVAILABLE';
      const updated = await apiRequest<TerminalBootstrap>('/api/feed/mode', {
        method: 'POST',
        body: JSON.stringify({mode: next}),
      });
      setData(updated);
      showToast(next === 'REPLAY_SIMULATOR' ? 'Replay / Paper Simulator running.' : 'Tick simulator paused (UNAVAILABLE).');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to toggle feed mode.');
    }
  };

  const handleRegimeChange = async (regime: MarketRegime) => {
    try {
      const updated = await apiRequest<TerminalBootstrap>('/api/feed/regime', {
        method: 'POST',
        body: JSON.stringify({regime}),
      });
      setData(updated);
      showToast(`Regime switched to ${regime}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to switch regime.');
    }
  };

  const handleKillSwitch = useCallback(
    async (active = true) => {
      try {
        const res = await apiRequest<{active: boolean; closedCount: number; bootstrap: TerminalBootstrap}>('/api/risk/kill-switch', {
          method: 'POST',
          body: JSON.stringify({active}),
        });
        setData(res.bootstrap);
        setKillConfirmArmed(false);
        showToast(active ? `Kill Switch ACTIVE (${res.closedCount} position(s) closed).` : 'Kill Switch disarmed.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to toggle Kill Switch.');
      }
    },
    [showToast],
  );

  const handleScalpSubmit = async (payload: {
    instrumentId: InstrumentId;
    symbol: string;
    side: OptionSide;
    lots: number;
    entryPrice: number;
    stopLoss: number;
    target: number;
    trailingEnabled: boolean;
  }) => {
    const res = await apiRequest<{bootstrap: TerminalBootstrap}>('/api/orders/scalp', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setData(res.bootstrap);
    showToast(`Executed ${payload.symbol} paper order.`);
  };

  const handleClosePosition = async (id: string, fraction: number) => {
    const res = await apiRequest<{bootstrap: TerminalBootstrap}>(`/api/positions/${id}/close`, {
      method: 'POST',
      body: JSON.stringify({fraction}),
    });
    setData(res.bootstrap);
    showToast(fraction === 0.5 ? 'Exited 50% partial position.' : 'Position closed cleanly.');
  };

  const handleLoadTicket = useCallback((sel: ScalpTicketSelection) => {
    setActiveInstrument(sel.instrumentId);
    setTicketSelection(sel);
    if (window.innerWidth >= 1280 && view !== 'charts') {
      setTicketDockOpen(true);
    } else {
      setOrderPadOpen(true);
    }
  }, [view]);

  const handleQuickSide = useCallback(
    (desiredSide: 'CE' | 'PE') => {
      if (!data) return;
      const isCrude = activeInstrument === 'CRUDEOIL';
      const side: OptionSide = isCrude ? (desiredSide === 'CE' ? 'LONG' : 'SHORT') : desiredSide;
      const snap = data.market.instruments[activeInstrument];
      let price = 0;
      let symbol = `${activeInstrument} ${side}`;
      if (isCrude && snap.spot) {
        price = snap.spot;
        symbol = 'CRUDEOILM-FUT';
      } else if (snap.spot !== null) {
        const atm = Math.round(snap.spot / snap.spec.strikeStep) * snap.spec.strikeStep;
        const opt = snap.optionChain.find((o) => o.strike === atm && o.side === desiredSide);
        if (opt) {
          price = opt.ltp;
          symbol = opt.symbol;
        }
      }
      handleLoadTicket({instrumentId: activeInstrument, symbol, side, price});
    },
    [data, activeInstrument, handleLoadTicket],
  );

  // Global Upstox Pro Web Hotkeys: Shift+B, Shift+S, Esc, Alt+K
  useEffect(() => {
    if (!token || !data) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.key === 'Escape') {
        setOrderPadOpen(false);
        setInboxOpen(false);
        setBellOpen(false);
        setHotkeysOpen(false);
        setMobileMenuOpen(false);
        setActiveSwingChartId(null);
        setZenMode(false);
        return;
      }
      if (isTyping) return;
      if (e.shiftKey && (e.key === 'B' || e.key === 'b')) {
        e.preventDefault();
        handleQuickSide('CE');
      } else if (e.shiftKey && (e.key === 'S' || e.key === 's')) {
        e.preventDefault();
        handleQuickSide('PE');
      } else if (e.altKey && (e.key === 'K' || e.key === 'k')) {
        e.preventDefault();
        void handleKillSwitch(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [token, data, handleQuickSide, handleKillSwitch]);

  const handleDispatchSignal = useCallback(
    async (payload: {
      instrumentId: InstrumentId;
      symbol: string;
      side: SignalMessage['side'];
      entryPrice?: number | null;
      stopLoss?: number | null;
      target?: number | null;
      score?: number | null;
      probability?: number | null;
      source: SignalMessage['source'];
      reason: string;
      sendTelegram: boolean;
    }) => {
      const res = await apiRequest<{
        signal: SignalMessage;
        signals: SignalMessage[];
        unreadSignals: number;
        telegramConfigured: boolean;
      }>('/api/signals/dispatch', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              signals: res.signals,
              unreadSignals: res.unreadSignals,
              telegramConfigured: res.telegramConfigured,
            }
          : prev,
      );
      showToast(
        res.signal.telegramStatus === 'SENT'
          ? `Signal ${payload.side} sent to Telegram & Inbox.`
          : `Signal ${payload.side} saved in Message Box.`,
      );
    },
    [showToast],
  );

  const handleMarkSignalsRead = useCallback(async () => {
    const res = await apiRequest<{signals: SignalMessage[]; unreadSignals: number}>(
      '/api/signals/mark-read',
      {method: 'POST'},
    );
    setData((prev) =>
      prev ? {...prev, signals: res.signals, unreadSignals: res.unreadSignals} : prev,
    );
  }, []);

  const handleClearSignals = useCallback(async () => {
    const res = await apiRequest<{signals: SignalMessage[]; unreadSignals: number}>(
      '/api/signals/clear',
      {method: 'POST'},
    );
    setData((prev) =>
      prev ? {...prev, signals: res.signals, unreadSignals: res.unreadSignals} : prev,
    );
    showToast('Signal message box cleared.');
  }, [showToast]);

  const handleSaveIndicator = useCallback(
    async (payload: {
      id?: string;
      name: string;
      formula: CustomIndicatorConfig['formula'];
      period: number;
      multiplier: number;
      color: string;
      lineStyle: CustomIndicatorConfig['lineStyle'];
      enabled: boolean;
      signalRule: CustomIndicatorConfig['signalRule'];
    }) => {
      const res = await apiRequest<{customIndicators: CustomIndicatorConfig[]}>('/api/indicators', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setData((prev) => (prev ? {...prev, customIndicators: res.customIndicators} : prev));
      showToast(`Saved indicator "${payload.name}".`);
    },
    [showToast],
  );

  const handleDeleteIndicator = useCallback(
    async (id: string) => {
      const res = await apiRequest<{customIndicators: CustomIndicatorConfig[]}>(
        `/api/indicators/${encodeURIComponent(id)}`,
        {method: 'DELETE'},
      );
      setData((prev) => (prev ? {...prev, customIndicators: res.customIndicators} : prev));
      showToast('Custom indicator deleted.');
    },
    [showToast],
  );

  const handleGenerateSwing = useCallback(async () => {
    const res = await apiRequest<{
      signal: SwingStockSignal;
      swingSignals: SwingStockSignal[];
      pendingSwingCount: number;
      signals: SignalMessage[];
      unreadSignals: number;
      monthlyPrediction: MonthlyProfitPrediction | null;
    }>('/api/swing/generate', {method: 'POST', body: JSON.stringify({sendTelegram: true})});
    setData((prev) =>
      prev
        ? {
            ...prev,
            swingSignals: res.swingSignals,
            pendingSwingCount: res.pendingSwingCount,
            signals: res.signals,
            unreadSignals: res.unreadSignals,
            monthlyPrediction: res.monthlyPrediction ?? prev.monthlyPrediction,
          }
        : prev,
    );
    showToast(`New Swing Alert: BUY ${res.signal.symbol} @ ₹${res.signal.entryPrice}`);
  }, [showToast]);

  const handleApproveSwing = useCallback(
    async (id: string, qty?: number) => {
      const res = await apiRequest<{signal: SwingStockSignal; bootstrap: TerminalBootstrap}>(
        `/api/swing/${encodeURIComponent(id)}/approve`,
        {method: 'POST', body: JSON.stringify(qty ? {qty} : {})},
      );
      setData(res.bootstrap);
      showToast(`Approved & bought ${res.signal.qty} ${res.signal.symbol} (paper ledger).`);
    },
    [showToast],
  );

  const handleDismissSwing = useCallback(
    async (id: string) => {
      const res = await apiRequest<{signal: SwingStockSignal; bootstrap: TerminalBootstrap}>(
        `/api/swing/${encodeURIComponent(id)}/dismiss`,
        {method: 'POST'},
      );
      setData(res.bootstrap);
      showToast(`Marked ${res.signal.symbol} as Not Interested.`);
    },
    [showToast],
  );

  const handleCloseSwing = useCallback(
    async (id: string) => {
      const res = await apiRequest<{signal: SwingStockSignal; bootstrap: TerminalBootstrap}>(
        `/api/swing/${encodeURIComponent(id)}/close`,
        {method: 'POST'},
      );
      setData(res.bootstrap);
      showToast(`Closed ${res.signal.symbol} swing position.`);
    },
    [showToast],
  );

  const handleRefreshPrediction = useCallback(async () => {
    const res = await apiRequest<{monthlyPrediction: MonthlyProfitPrediction}>('/api/swing/prediction', {
      method: 'POST',
    });
    setData((prev) => (prev ? {...prev, monthlyPrediction: res.monthlyPrediction} : prev));
    showToast('AI monthly profit prediction refreshed.');
  }, [showToast]);

  if (!token || !getAuthToken()) {
    return <AuthGate onAuthenticated={handleAuthenticated} />;
  }

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center text-slate-300">
        <div className="text-center space-y-2">
          <div className="font-display text-base font-semibold text-white">Loading JARVIS APEX…</div>
          <div className="text-xs text-slate-500">Syncing paper ledger &amp; 15-gate engine</div>
        </div>
      </div>
    );
  }

  const pendingProposals = data.proposals.filter((p) => p.status === 'PENDING');
  const swingList = data.swingSignals ?? [];
  const pendingSwingCount =
    typeof data.pendingSwingCount === 'number'
      ? data.pendingSwingCount
      : swingList.filter((s) => s.status === 'PENDING').length;
  const totalAlerts = data.unreadSignals + pendingProposals.length + pendingSwingCount;
  const activeSwingChart = activeSwingChartId
    ? swingList.find((s) => s.id === activeSwingChartId) ?? null
    : null;
  const replayActive = data.market.feedMode === 'REPLAY_SIMULATOR';
  const feedOnline = data.market.badge !== 'UNAVAILABLE';

  const inChartZen = view === 'charts' && zenMode;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-[#0B0E14] text-slate-100">
      {/* Slim Institutional Upstox Pro Web Top Header */}
      {!inChartZen && (
      <header className="sticky top-0 z-40 h-13 sm:h-14 border-b border-[#1E222D] bg-[#0D1017]/95 backdrop-blur-md">
        <div className="flex h-full items-center justify-between gap-2 px-2.5 sm:px-3.5 min-w-0">
          {/* Left: Brand */}
          <button
            onClick={() => setView('workspace')}
            className="flex items-center gap-2 shrink-0 focus:outline-none"
            title="JARVIS APEX Workspace"
          >
            <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-[#5D20D3]/20 border border-[#5D20D3]/50">
              <svg viewBox="0 0 36 36" className="h-4 w-4 sm:h-5 sm:w-5" fill="none">
                <path d="M18 5L30 29H24.5L18 16L11.5 29H6L18 5Z" fill="#00B386" />
                <circle cx="18" cy="25" r="2.4" fill="#A855F7" />
              </svg>
            </span>
            <span className="font-display text-xs sm:text-[15px] font-bold tracking-tight text-white whitespace-nowrap">
              <span className="sm:hidden">APEX</span>
              <span className="hidden sm:inline">JARVIS APEX</span>
            </span>
          </button>

          {/* Center: Compact Live Index Strip on Desktop */}
          <div className="hidden xl:flex items-center gap-4 overflow-x-auto no-scrollbar min-w-0">
            {(['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL'] as InstrumentId[]).map((id) => {
              const snap = data.market.instruments[id];
              const isUp = (snap.changePct ?? 0) >= 0;
              return (
                <button
                  key={id}
                  onClick={() => {
                    setActiveInstrument(id);
                    if (view === 'home') setView('charts');
                  }}
                  className="flex items-center gap-1.5 text-xs whitespace-nowrap text-slate-400 hover:text-white transition"
                >
                  <span className="font-semibold text-slate-200">{id === 'BANKNIFTY' ? 'BANKN' : id === 'CRUDEOIL' ? 'CRUDE' : id}</span>
                  <span className="font-mono tabular-nums text-white">
                    {snap.spot !== null ? formatNum(snap.spot, id === 'CRUDEOIL' ? 0 : 2) : '—'}
                  </span>
                  <span className={`font-mono text-[11px] tabular-nums ${
                    snap.changePct === null ? 'text-slate-500' : isUp ? 'text-[#00B386]' : 'text-[#EB5B3C]'
                  }`}>
                    {snap.changePct !== null ? `${isUp ? '+' : ''}${snap.changePct}%` : ''}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right: Exact Upstox Utility Icons */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 min-w-0">
            {/* Wifi / WifiOff Data Feed Status */}
            <div className="hidden sm:inline-flex items-center gap-1.5">
              {feedOnline ? (
                <Wifi className="h-4 w-4 text-[#00B386]" aria-label="Feed Connected" />
              ) : (
                <WifiOff className="h-4 w-4 text-[#EB5B3C]" aria-label="Feed Disconnected" />
              )}
              <HonestyBadge badge={data.market.badge} compact />
            </div>

            {replayActive && (
              <select
                value={data.market.regime}
                onChange={(e) => handleRegimeChange(e.target.value as MarketRegime)}
                aria-label="Replay market regime"
                className="hidden 2xl:block rounded-lg border border-[#1E222D] bg-[#131722] px-2 py-1 text-[11px] text-slate-200 focus:border-[#5D20D3] focus:outline-none"
              >
                <option value="TRENDING_BULL">Trending Bull</option>
                <option value="TRENDING_BEAR">Trending Bear</option>
                <option value="CHOPPY_RANGE">Choppy Range</option>
                <option value="HIGH_VIX_SPIKE">High VIX Spike</option>
                <option value="EIA_BLACKOUT">EIA Blackout</option>
              </select>
            )}

            {/* Play / Pause Simulator Toggle */}
            <button
              onClick={handleFeedModeToggle}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 sm:px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition ${
                replayActive
                  ? 'border-[#F59E0B]/45 bg-[#F59E0B]/12 text-amber-300 hover:bg-[#F59E0B]/20'
                  : 'border-[#00B386]/45 bg-[#00B386]/15 text-[#00B386] hover:bg-[#00B386]/25'
              }`}
              title={replayActive ? 'Pause market tick simulator' : 'Start market tick simulator'}
            >
              {replayActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">{replayActive ? 'Pause' : 'Play'}</span>
            </button>

            {/* Bell: Live Alerts & Proposals Popover */}
            <div className="relative">
              <button
                onClick={() => setBellOpen((v) => !v)}
                className="btn-tactile relative inline-flex items-center justify-center rounded-lg border border-[#1E222D] bg-[#131722] p-1.5 text-amber-300 hover:border-amber-400/60 hover:text-amber-200 transition"
                title="Live Alerts & Proposals"
                aria-label="Open alerts popover"
              >
                <Bell className="h-4 w-4" strokeWidth={1.8} />
                {totalAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 rounded-full bg-[#FF4D4F] px-1 py-0.2 font-mono text-[9px] font-bold leading-tight text-white">
                    {totalAlerts > 9 ? '9+' : totalAlerts}
                  </span>
                )}
              </button>
              {bellOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setBellOpen(false)} />
                  <div className="absolute right-0 mt-1.5 z-40 w-80 max-w-[92vw] rounded-xl border border-[#1E222D] bg-[#131722] shadow-2xl overflow-hidden">
                    <div className="flex items-center justify-between border-b border-[#1E222D] px-3 py-2 text-xs font-semibold text-white">
                      <span>Alerts &amp; Proposals ({totalAlerts})</span>
                      <button
                        onClick={() => {
                          setBellOpen(false);
                          setInboxOpen(true);
                        }}
                        className="text-[10px] text-violet-300 hover:underline"
                      >
                        Open Signal Box
                      </button>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-[#1E222D] text-[11px]">
                      {pendingProposals.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => {
                            setBellOpen(false);
                            setView('apex-ultra');
                          }}
                          className="w-full text-left px-3 py-2.5 hover:bg-[#1A1F2E] transition"
                        >
                          <div className="font-mono font-semibold text-[#00D19A]">PROPOSAL · {p.symbol}</div>
                          <div className="text-slate-400">Score {p.strategyScore}/100 · Entry ₹{formatNum(p.entryPrice)}</div>
                        </button>
                      ))}
                      {swingList
                        .filter((sw) => sw.status === 'PENDING')
                        .slice(0, 5)
                        .map((sw) => (
                          <button
                            key={sw.id}
                            onClick={() => {
                              setBellOpen(false);
                              setView('swing-ai');
                            }}
                            className="w-full text-left px-3 py-2.5 hover:bg-[#1A1F2E] transition"
                          >
                            <div className="font-mono font-semibold text-[#00C087]">SWING · BUY {sw.symbol}</div>
                            <div className="text-slate-400">
                              Entry ₹{formatNum(sw.entryPrice)} · TGT +{sw.expectedGainPct}% · Score {sw.score}/100
                            </div>
                          </button>
                        ))}
                      {data.signals.slice(0, 5).map((s) => (
                        <button
                          key={s.id}
                          onClick={() => {
                            setBellOpen(false);
                            setInboxOpen(true);
                          }}
                          className="w-full text-left px-3 py-2.5 hover:bg-[#1A1F2E] transition"
                        >
                          <div className="font-mono font-semibold text-slate-100">{s.side} · {s.symbol}</div>
                          <div className="text-slate-400 truncate">{s.reason}</div>
                        </button>
                      ))}
                      {pendingProposals.length === 0 && pendingSwingCount === 0 && data.signals.length === 0 && (
                        <div className="px-3 py-8 text-center text-slate-500">No active alerts or proposals.</div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Quick Signal Message Box */}
            <button
              onClick={() => setInboxOpen(true)}
              className="btn-tactile relative inline-flex items-center justify-center rounded-lg border border-[#1E222D] bg-[#131722] p-1.5 text-sky-400 hover:border-sky-400/60 hover:text-sky-300 transition"
              title="Quick Signal Message Box & Telegram Mirror"
              aria-label="Open signal message box"
            >
              <MessageSquare className="h-4 w-4" strokeWidth={1.8} />
              {data.unreadSignals + pendingSwingCount > 0 && (
                <span className="absolute -top-1 -right-1 rounded-full bg-[#00C087] px-1 font-mono text-[9px] font-bold leading-tight text-[#051410]">
                  {data.unreadSignals + pendingSwingCount > 9 ? '9+' : data.unreadSignals + pendingSwingCount}
                </span>
              )}
            </button>

            {/* Fullscreen Terminal Toggle */}
            <button
              onClick={toggleFullscreen}
              className="btn-tactile hidden sm:inline-flex items-center justify-center rounded-lg border border-[#1E222D] bg-[#131722] p-1.5 text-emerald-400 hover:border-emerald-400/60 hover:text-emerald-300 transition"
              title={isFullscreen ? 'Exit fullscreen terminal' : 'Fullscreen terminal'}
              aria-label="Toggle fullscreen terminal"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" strokeWidth={1.8} /> : <Maximize2 className="h-4 w-4" strokeWidth={1.8} />}
            </button>

            {/* Hotkeys Cheat-Sheet Modal */}
            <button
              onClick={() => setHotkeysOpen(true)}
              className="btn-tactile hidden md:inline-flex items-center justify-center rounded-lg border border-[#1E222D] bg-[#131722] p-1.5 text-violet-400 hover:border-violet-400/60 hover:text-violet-300 transition"
              title="Keyboard Hotkeys Cheat-Sheet"
              aria-label="Open keyboard hotkeys"
            >
              <Keyboard className="h-4 w-4" strokeWidth={1.8} />
            </button>

            {/* Ticket Dock Toggle (Desktop xl+) */}
            <button
              onClick={() => setTicketDockOpen((v) => !v)}
              className="btn-tactile hidden xl:inline-flex items-center justify-center rounded-lg border border-[#1E222D] bg-[#131722] p-1.5 text-cyan-400 hover:border-cyan-400/60 hover:text-cyan-300 transition"
              title="Toggle ScalpPro Ticket Dock"
              aria-label="Toggle ScalpPro Ticket Dock"
            >
              {ticketDockOpen ? <PanelRightClose className="h-4 w-4" strokeWidth={1.8} /> : <PanelRightOpen className="h-4 w-4" strokeWidth={1.8} />}
            </button>

            {/* Red Emergency Kill Switch Button */}
            <button
              onClick={() => handleKillSwitch(!data.account.killSwitchActive)}
              className={`btn-tactile hidden sm:inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition whitespace-nowrap ${
                data.account.killSwitchActive
                  ? 'border-[#00C087]/50 bg-[#00C087]/15 text-[#00D19A]'
                  : 'border-[#FF4D4F]/60 bg-[#FF4D4F]/20 text-[#FF7D61] hover:bg-[#FF4D4F]/30'
              }`}
              title="Emergency Kill Switch (Alt+K)"
            >
              <OctagonAlert className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span className="hidden lg:inline">{data.account.killSwitchActive ? 'DISARM' : 'KILL SWITCH'}</span>
            </button>

            <button
              onClick={handleLogout}
              className="rounded-lg p-1.5 text-rose-400/80 hover:bg-[#1A1F2E] hover:text-rose-300 transition"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.8} />
            </button>
          </div>
        </div>
      </header>
      )}

      {/* Mobile / Tablet Compact Index Ticker */}
      {!inChartZen && (
      <div className="xl:hidden border-b border-[#1E222D] bg-[#0B0E14] w-full max-w-full overflow-hidden">
        <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar px-3 py-1.5">
          {(['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL'] as InstrumentId[]).map((id) => {
            const snap = data.market.instruments[id];
            const isUp = (snap.changePct ?? 0) >= 0;
            return (
              <button
                key={id}
                onClick={() => {
                  setActiveInstrument(id);
                  if (view === 'home') setView('charts');
                }}
                className="flex items-center gap-1.5 text-[11px] whitespace-nowrap text-slate-400 shrink-0"
              >
                <span className="font-semibold text-slate-200">{id === 'BANKNIFTY' ? 'BANKN' : id === 'CRUDEOIL' ? 'CRUDE' : id}</span>
                <span className="font-mono tabular-nums text-white">
                  {snap.spot !== null ? formatNum(snap.spot, id === 'CRUDEOIL' ? 0 : 2) : '—'}
                </span>
                <span className={`font-mono text-[10px] tabular-nums ${
                  snap.changePct === null ? 'text-slate-500' : isUp ? 'text-[#00B386]' : 'text-[#EB5B3C]'
                }`}>
                  {snap.changePct !== null ? `${isUp ? '+' : ''}${snap.changePct}%` : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      )}

      {/* Main Shell: Exact 56px Left Navigation Rail + Fluid Workspace + Right ScalpPro Dock */}
      <div className="flex flex-1 min-h-0 w-full min-w-0">
        {/* Exact 56px Upstox Pro Web Left Vertical Navigation Rail */}
        {!inChartZen && (
        <aside className="hidden lg:flex flex-col w-[56px] shrink-0 border-r border-[#1E222D] bg-[#0D1017] py-2 items-center overflow-y-auto no-scrollbar">
          {RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            const badge =
              item.id === 'apex-ultra' && pendingProposals.length > 0
                ? pendingProposals.length
                : item.id === 'swing-ai' && pendingSwingCount > 0
                  ? pendingSwingCount
                  : item.id === 'positions' && data.account.openPositionsCount > 0
                    ? data.account.openPositionsCount
                    : null;
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                title={item.label}
                aria-label={item.label}
                className={`relative w-full h-10 flex items-center justify-center transition group ${
                  active ? 'bg-[#6C3DF4]/18 text-white' : 'hover:bg-[#131722]'
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#6C3DF4] shadow-[0_0_10px_#6C3DF4]" />
                )}
                <Icon
                  className={`h-[18px] w-[18px] transition-transform duration-150 group-hover:scale-110 ${
                    active ? 'text-white' : `${item.color} opacity-80 group-hover:opacity-100`
                  }`}
                  strokeWidth={1.8}
                />
                {badge !== null && (
                  <span className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-[#00C087]" />
                )}
              </button>
            );
          })}
        </aside>
        )}

        {/* Center Fluid Workspace */}
        <main className="flex-1 min-w-0 overflow-y-auto">
          <div
            className={`mx-auto w-full min-w-0 ${
              view === 'charts'
                ? inChartZen
                  ? 'max-w-full p-1.5 sm:p-2'
                  : 'max-w-full p-1.5 sm:p-2.5 pb-28 lg:pb-2.5'
                : view === 'workspace'
                  ? 'max-w-full p-2.5 sm:p-3 pb-32 lg:pb-8'
                  : 'max-w-[1440px] px-3 py-3.5 sm:px-5 sm:py-5 pb-32 lg:pb-8'
            }`}
          >
            {view === 'workspace' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 min-w-0">
                <div className="lg:col-span-3 h-[420px] lg:h-[calc(100vh-5.2rem)]">
                  <WatchlistPanel
                    market={data.market}
                    activeTab={activeWatchlistTab}
                    onChangeTab={setActiveWatchlistTab}
                    watchlists={watchlists}
                    onPinItem={handlePinItem}
                    onUnpinItem={handleUnpinItem}
                    onSelectInstrument={setActiveInstrument}
                    onNavigate={setView}
                    onLoadTicket={handleLoadTicket}
                    compact
                  />
                </div>
                <div className="lg:col-span-9 min-w-0">
                  <ChartsView
                    market={data.market}
                    activeInstrument={activeInstrument}
                    onSelectInstrument={setActiveInstrument}
                    evaluation={data.evaluations[activeInstrument]}
                    evaluations={data.evaluations}
                    openPositions={data.positions}
                    customIndicators={data.customIndicators}
                    telegramConfigured={data.telegramConfigured}
                    onSaveIndicator={handleSaveIndicator}
                    onDeleteIndicator={handleDeleteIndicator}
                    onDispatchSignal={handleDispatchSignal}
                    onLoadTicket={handleLoadTicket}
                    compactHeader
                  />
                </div>
              </div>
            )}

            {view === 'home' && (
              <HomeView
                account={data.account}
                rules={data.rules}
                market={data.market}
                evaluations={data.evaluations}
                positions={data.positions}
                onNavigate={setView}
                onEnableReplay={handleFeedModeToggle}
                onLoadTicket={handleLoadTicket}
              />
            )}
            {view === 'markets' && (
              <MarketsView
                market={data.market}
                onSelectInstrument={setActiveInstrument}
                onNavigate={setView}
              />
            )}
            {view === 'watchlist' && (
              <WatchlistView
                market={data.market}
                activeTab={activeWatchlistTab}
                onChangeTab={setActiveWatchlistTab}
                watchlists={watchlists}
                onPinItem={handlePinItem}
                onUnpinItem={handleUnpinItem}
                onSelectInstrument={setActiveInstrument}
                onNavigate={setView}
                onLoadTicket={handleLoadTicket}
              />
            )}
            {view === 'charts' && (
              <ChartsView
                market={data.market}
                activeInstrument={activeInstrument}
                onSelectInstrument={setActiveInstrument}
                evaluation={data.evaluations[activeInstrument]}
                evaluations={data.evaluations}
                openPositions={data.positions}
                customIndicators={data.customIndicators}
                telegramConfigured={data.telegramConfigured}
                onSaveIndicator={handleSaveIndicator}
                onDeleteIndicator={handleDeleteIndicator}
                onDispatchSignal={handleDispatchSignal}
                onLoadTicket={handleLoadTicket}
                dedicatedSection
                zenMode={zenMode}
                onToggleZenMode={() => setZenMode((v) => !v)}
                onExitSection={() => {
                  setZenMode(false);
                  setView('home');
                }}
                onOpenSignals={() => setInboxOpen(true)}
                unreadSignals={data.unreadSignals}
                watchlists={watchlists}
                activeWatchlistTab={activeWatchlistTab}
                onChangeWatchlistTab={setActiveWatchlistTab}
                onPinItem={handlePinItem}
                onUnpinItem={handleUnpinItem}
                onNavigate={setView}
              />
            )}
            {view === 'option-chain' && (
              <OptionChainView
                market={data.market}
                activeInstrument={activeInstrument}
                onSelectInstrument={setActiveInstrument}
                onLoadTicket={handleLoadTicket}
                onPinItem={handlePinItem}
                activeWatchlistTab={activeWatchlistTab}
              />
            )}
            {view === 'intelligence' && (
              <IntelligenceView
                market={data.market}
                overnightReport={data.overnightReport}
                morningLogs={data.morningLogs}
                rules={data.rules}
                onRefresh={refreshBootstrap}
              />
            )}
            {view === 'apex-ultra' && (
              <ApexUltraView
                market={data.market}
                evaluations={data.evaluations}
                proposals={data.proposals}
                activeInstrument={activeInstrument}
                onSelectInstrument={setActiveInstrument}
                onRefresh={refreshBootstrap}
              />
            )}
            {view === 'swing-ai' && (
              <SwingAiView
                swingSignals={swingList}
                monthlyPrediction={data.monthlyPrediction ?? null}
                telegramConfigured={data.telegramConfigured}
                onGenerateSwing={handleGenerateSwing}
                onApproveSwing={handleApproveSwing}
                onDismissSwing={handleDismissSwing}
                onCloseSwing={handleCloseSwing}
                onRefreshPrediction={handleRefreshPrediction}
                onOpenSwingChart={(sig) => setActiveSwingChartId(sig.id)}
              />
            )}
            {view === 'positions' && (
              <PositionsView
                positions={data.positions}
                onClosePosition={handleClosePosition}
                onKillSwitch={() => handleKillSwitch(true)}
              />
            )}
            {view === 'orders' && (
              <OrdersView orders={data.orders} proposals={data.proposals} />
            )}
            {view === 'portfolio' && (
              <PortfolioView account={data.account} rules={data.rules} />
            )}
            {view === 'backtesting' && (
              <BacktestingView backtests={data.backtests} onRefresh={refreshBootstrap} />
            )}
            {view === 'learning' && (
              <LearningView models={data.models} onRefresh={refreshBootstrap} />
            )}
            {view === 'analytics' && (
              <AnalyticsView positions={data.positions} backtests={data.backtests} />
            )}
            {view === 'risk-center' && (
              <RiskCenterView
                account={data.account}
                rules={data.rules}
                onRefresh={refreshBootstrap}
                onKillSwitch={handleKillSwitch}
              />
            )}
            {view === 'audit-logs' && <AuditLogsView />}
            {view === 'settings' && (
              <SettingsView
                systemHealth={data.systemHealth}
                eiaBlackouts={data.eiaBlackouts}
                onRefresh={refreshBootstrap}
              />
            )}
          </div>
        </main>

        {/* Persistent Right-Dock ScalpPro 1-Tap Execution Ticket (Desktop xl+, auto-hidden in dedicated Charts section so chart spans 100%) */}
        {ticketDockOpen && view !== 'charts' && !inChartZen && (
          <aside className="hidden xl:flex flex-col w-[328px] shrink-0 border-l border-[#1E222D] bg-[#131722] h-[calc(100vh-3.5rem)] sticky top-14">
            <ScalpProTicket
              market={data.market}
              rules={data.rules}
              evaluations={data.evaluations}
              selection={ticketSelection}
              activeInstrument={activeInstrument}
              onSelectInstrument={setActiveInstrument}
              onSubmitOrder={handleScalpSubmit}
              onKillSwitch={() => handleKillSwitch(true)}
              killSwitchActive={data.account.killSwitchActive}
            />
          </aside>
        )}
      </div>

      {/* Keyboard Hotkeys Cheat-Sheet Modal */}
      {hotkeysOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-xs" onClick={() => setHotkeysOpen(false)} />
          <div className="relative z-10 w-full max-w-sm rounded-2xl border border-[#1E222D] bg-[#131722] p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-[#A855F7]" /> Keyboard Hotkeys
              </h3>
              <button onClick={() => setHotkeysOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="divide-y divide-[#1E222D] text-xs">
              {[
                {keys: 'Shift + B', desc: 'Load ATM Buy CE / Long into ScalpPro'},
                {keys: 'Shift + S', desc: 'Load ATM Buy PE / Short into ScalpPro'},
                {keys: 'Esc', desc: 'Close active ticket, drawer or modal'},
                {keys: 'Alt + K', desc: 'Trigger Emergency Kill Switch'},
              ].map((hk) => (
                <div key={hk.keys} className="flex items-center justify-between py-2.5 gap-3">
                  <span className="text-slate-300">{hk.desc}</span>
                  <kbd className="rounded border border-[#2B3347] bg-[#0B0E14] px-2 py-0.5 font-mono text-[10px] font-semibold text-white whitespace-nowrap">
                    {hk.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over ScalpPro Drawer (Mobile / Tablet / Smaller Laptops) */}
      {orderPadOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="flex-1 bg-black/65 backdrop-blur-xs" onClick={() => setOrderPadOpen(false)} />
          <div className="animate-drawer-right w-full max-w-[100vw] sm:max-w-[380px] h-full border-l border-[#1E222D] bg-[#131722] shadow-2xl">
            <ScalpProTicket
              market={data.market}
              rules={data.rules}
              evaluations={data.evaluations}
              selection={ticketSelection}
              activeInstrument={activeInstrument}
              onSelectInstrument={setActiveInstrument}
              onSubmitOrder={handleScalpSubmit}
              onKillSwitch={() => handleKillSwitch(true)}
              killSwitchActive={data.account.killSwitchActive}
              onCloseDrawer={() => setOrderPadOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Slide-Over Quick Signal & Automated Swing Stock Message Box */}
      <SignalInboxDrawer
        open={inboxOpen}
        onClose={() => setInboxOpen(false)}
        signals={data.signals}
        swingSignals={swingList}
        monthlyPrediction={data.monthlyPrediction ?? null}
        telegramConfigured={data.telegramConfigured}
        market={data.market}
        evaluations={data.evaluations}
        activeInstrument={activeInstrument}
        onDispatchSignal={handleDispatchSignal}
        onMarkRead={handleMarkSignalsRead}
        onClearAll={handleClearSignals}
        onLoadTicket={handleLoadTicket}
        onGenerateSwing={handleGenerateSwing}
        onApproveSwing={handleApproveSwing}
        onDismissSwing={handleDismissSwing}
        onCloseSwing={handleCloseSwing}
        onOpenSwingChart={(sig) => setActiveSwingChartId(sig.id)}
        onOpenSwingView={() => setView('swing-ai')}
      />

      {/* Interactive Swing Stock Candlestick Chart & Position Now Analysis Modal */}
      <SwingStockChartModal
        signal={activeSwingChart}
        onClose={() => setActiveSwingChartId(null)}
        onApprove={handleApproveSwing}
        onDismiss={handleDismissSwing}
        onClosePosition={handleCloseSwing}
      />

      {/* Mobile Slide-Up Menu Sheet */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end">
          <div className="flex-1 bg-black/65 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <div className="rounded-t-3xl border-t border-[#1E222D] bg-[#131722] px-4 pt-3 pb-6 shadow-2xl max-h-[82vh] overflow-y-auto">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#2B3347]" />
            <div className="flex items-center justify-between mb-3 px-1">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">Terminal Menu</h2>
                <p className="text-[11px] text-slate-400">All 17 Upstox Pro Web Views</p>
              </div>
              <button onClick={() => setMobileMenuOpen(false)} className="rounded-lg p-2 text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 mb-3">
              {MOBILE_MORE_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-[#6C3DF4] bg-[#6C3DF4]/18 text-white'
                        : 'border-[#1E222D] bg-[#0B0E14] text-slate-200 hover:border-[#2B3347]'
                    }`}
                  >
                    <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${active ? 'text-white' : item.color}`} strokeWidth={1.8} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{item.label}</div>
                      {item.desc && <div className="text-[10px] text-slate-500 truncate">{item.desc}</div>}
                    </div>
                  </button>
                );
              })}
            </div>
            {!isInstalled && isInstallable && (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  install();
                }}
                className="w-full rounded-xl bg-[#00B386]/15 border border-[#00B386]/40 px-4 py-2.5 text-xs font-semibold text-[#00B386]"
              >
                Install JARVIS APEX App
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sticky Mobile Quick-Action Bar */}
      {!inChartZen && (
      <div className="fixed bottom-16 left-0 right-0 z-30 lg:hidden border-t border-[#1E222D] bg-[#0B0E14]/95 backdrop-blur-md px-2.5 py-1.5">
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => handleQuickSide('CE')}
            className="h-9 rounded-lg border border-[#00B386]/40 bg-[#00B386]/18 text-[11px] font-bold text-[#00B386]"
          >
            {activeInstrument === 'CRUDEOIL' ? 'LONG FUT' : 'BUY CE'}
          </button>
          <button
            onClick={() => handleQuickSide('PE')}
            className="h-9 rounded-lg border border-[#EB5B3C]/40 bg-[#EB5B3C]/18 text-[11px] font-bold text-[#FF7D61]"
          >
            {activeInstrument === 'CRUDEOIL' ? 'SHORT FUT' : 'BUY PE'}
          </button>
          <button
            onClick={() => {
              if (data.account.killSwitchActive) {
                void handleKillSwitch(false);
              } else if (!killConfirmArmed) {
                setKillConfirmArmed(true);
              } else {
                void handleKillSwitch(true);
              }
            }}
            className={`h-9 rounded-lg border text-[11px] font-bold transition ${
              data.account.killSwitchActive
                ? 'border-[#00B386]/50 bg-[#00B386]/15 text-[#00B386]'
                : killConfirmArmed
                  ? 'border-[#EB5B3C] bg-[#EB5B3C] text-white'
                  : 'border-[#EB5B3C]/45 bg-[#131722] text-[#FF7D61]'
            }`}
          >
            {data.account.killSwitchActive ? 'DISARM' : killConfirmArmed ? 'CONFIRM?' : 'KILL SW'}
          </button>
        </div>
      </div>
      )}

      {/* Mobile 5-Tab Bottom Navigation (Direct 1-tap access to separate Charts section) */}
      {!inChartZen && (
      <nav className="fixed bottom-0 left-0 right-0 z-40 lg:hidden border-t border-[#1E222D] bg-[#0D1017]/95 backdrop-blur-md">
        <div className="grid grid-cols-5 h-16 items-center">
          {[
            {id: 'home' as ViewId, label: 'Home', icon: Home, color: 'text-sky-400'},
            {id: 'charts' as ViewId, label: 'Charts', icon: CandlestickChart, color: 'text-emerald-400'},
            {id: 'apex-ultra' as ViewId, label: 'APEX', icon: Cpu, color: 'text-purple-400'},
            {id: 'orders' as ViewId, label: 'Orders', icon: ClipboardList, color: 'text-amber-300'},
          ].map((item) => {
            const Icon = item.icon;
            const active = view === item.id && !mobileMenuOpen;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setMobileMenuOpen(false);
                  setView(item.id);
                }}
                className={`flex flex-col items-center justify-center min-h-[44px] gap-1 transition ${
                  active ? `${item.color} scale-105` : 'text-slate-500'
                }`}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.85} />
                <span className="text-[10px] font-medium">{item.label}</span>
              </button>
            );
          })}
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`flex flex-col items-center justify-center min-h-[44px] gap-1 transition ${
              mobileMenuOpen ? 'text-violet-400' : 'text-slate-500'
            }`}
          >
            <LayoutGrid className="h-[18px] w-[18px]" strokeWidth={1.85} />
            <span className="text-[10px] font-medium">More</span>
          </button>
        </div>
      </nav>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-28 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-xl border border-[#1E222D] bg-[#1A1F2E] px-4 py-2.5 text-xs font-medium text-white shadow-xl whitespace-nowrap max-w-[92vw] truncate">
          {toast}
        </div>
      )}

      {/* Offline Banner */}
      {!isOnline && (
        <div className="fixed top-16 right-4 z-50 rounded-xl border border-amber-500/40 bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-200">
          Offline Mode — Cached shell active
        </div>
      )}
    </div>
  );
}
