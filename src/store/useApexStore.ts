import { create } from 'zustand';
import {
  calcMarginRequired,
  calcOrderCharges,
  calcPositionPnl,
  evaluatePreTradeRisk,
  formatINR,
} from '../domain/calculations';
import {
  computeAdaptiveLearning,
  generateAutoOptionSignal,
} from '../domain/signalEngine';
import { brokerService, createDefaultBrokerState } from '../services/brokerService';
import { marketDataService } from '../services/marketDataService';
import type {
  AutoSignal,
  ChartPositionOverlay,
  ChatMessage,
  CustomSignalIndicator,
  HoldingRecord,
  Instrument,
  InstrumentKind,
  JournalTrade,
  MarketNewsItem,
  MutualFund,
  NotificationItem,
  OrderRecord,
  OrderSide,
  OrderTab,
  OrderType,
  PersistedBrokerState,
  PositionRecord,
  PriceAlert,
  ProductType,
  RiskConfig,
  SectorHeatmapItem,
  UserProfile,
  WalletState,
  Watchlist,
} from '../types/trading';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'gain' | 'loss' | 'warning';
}

export interface OrderTicketDraft {
  symbol: string;
  name?: string;
  exchange?: 'NSE' | 'BSE' | 'NFO' | 'MCX' | 'MF';
  kind?: InstrumentKind;
  side?: OrderSide;
  price?: number;
  lotSize?: number;
  qty?: number;
  product?: ProductType;
  isOption?: boolean;
  expiry?: string;
}

interface ApexState extends PersistedBrokerState {
  // Market data
  instruments: Instrument[];
  prevPrices: Record<string, number>;
  flashMap: Record<string, 'up' | 'down' | null>;
  mutualFunds: MutualFund[];
  sectors: SectorHeatmapItem[];
  news: MarketNewsItem[];
  vix: number;
  isLoading: boolean;
  error: string | null;
  isOffline: boolean;
  lastTickAt: number;
  initialized: boolean;

  // UI state
  orderTicket: OrderTicketDraft | null;
  searchOpen: boolean;
  signalInboxOpen: boolean;
  floatingChatOpen: boolean;
  toasts: ToastMessage[];
  chatMessages: ChatMessage[];
  autoSignals: AutoSignal[];
  chartPositions: ChartPositionOverlay[];
  customIndicators: CustomSignalIndicator[];
  integrationStatus: {
    upstoxConfigured: boolean;
    telegramConfigured: boolean;
    geminiConfigured: boolean;
  };

  // Actions
  init: () => Promise<void>;
  retryLoad: () => Promise<void>;
  refreshIntegrationStatus: () => Promise<void>;
  setSimulatedOffline: (offline: boolean) => void;
  openOrderTicket: (draft: OrderTicketDraft) => void;
  closeOrderTicket: () => void;
  setSearchOpen: (open: boolean) => void;
  setSignalInboxOpen: (open: boolean) => void;
  setFloatingChatOpen: (open: boolean) => void;
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;

  // Auto signals, chart positions & custom indicators
  generateLiveSignal: (underlying: string, targetPoints?: number) => Promise<AutoSignal | null>;
  approveAutoSignal: (
    signalId: string,
    overrides?: { entryPrice?: number; stopLoss?: number; target?: number; lots?: number },
  ) => { ok: boolean; error?: string };
  dismissAutoSignal: (signalId: string) => void;
  updateChartPosition: (id: string, patch: { entryPrice?: number; stopLoss?: number; target?: number }) => void;
  removeChartPosition: (id: string) => void;
  addCustomIndicator: (ind: Omit<CustomSignalIndicator, 'id'>) => void;
  toggleCustomIndicator: (id: string) => void;
  deleteCustomIndicator: (id: string) => void;

  // Trading & broker actions
  placeOrder: (params: {
    symbol: string;
    name: string;
    exchange: 'NSE' | 'BSE' | 'NFO' | 'MCX' | 'MF';
    kind: InstrumentKind;
    side: OrderSide;
    product: ProductType;
    orderType: OrderType;
    qty: number;
    lotSize: number;
    price: number;
    triggerPrice?: number;
    stopLoss?: number;
    isOption?: boolean;
    sipFrequency?: 'MONTHLY' | 'WEEKLY';
    basketName?: string;
  }) => { ok: boolean; error?: string; order?: OrderRecord };
  cancelOrder: (orderId: string) => void;
  modifyOrder: (orderId: string, patch: { price?: number; qty?: number; stopLoss?: number }) => void;
  toggleSipStatus: (orderId: string) => void;
  executeBasket: (basketName: string) => void;
  exitPosition: (positionId: string) => void;
  exitAllPositions: () => void;

  // Watchlist actions
  addWatchlist: (name: string) => void;
  removeWatchlist: (id: string) => void;
  addSymbolToWatchlist: (watchlistId: string, symbol: string) => void;
  removeSymbolFromWatchlist: (watchlistId: string, symbol: string) => void;
  reorderWatchlistSymbols: (watchlistId: string, symbols: string[]) => void;

  // Alerts & Notifications
  addPriceAlert: (symbol: string, condition: 'ABOVE' | 'BELOW', targetPrice: number, note?: string) => void;
  deletePriceAlert: (id: string) => void;
  togglePriceAlert: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;

  // Risk & Wallet & Profile
  updateRiskConfig: (patch: Partial<RiskConfig>) => void;
  toggleKillSwitch: (active: boolean) => void;
  clearCooldown: () => void;
  addVirtualFunds: (amount: number) => void;
  resetVirtualAccount: () => void;
  updateProfile: (patch: Partial<UserProfile>) => void;

  // Ask Apex Chat
  addChatMessage: (msg: ChatMessage) => void;
  clearChat: () => void;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function persist(state: ApexState): void {
  const payload: PersistedBrokerState = {
    wallet: state.wallet,
    orders: state.orders,
    positions: state.positions,
    holdings: state.holdings,
    watchlists: state.watchlists,
    alerts: state.alerts,
    notifications: state.notifications,
    risk: state.risk,
    journal: state.journal,
    profile: state.profile,
    autoSignals: state.autoSignals,
    chartPositions: state.chartPositions,
    customIndicators: state.customIndicators,
  };
  brokerService.savePersistedState(payload);
}

let unsubTicks: (() => void) | null = null;

const initialBroker = typeof window !== 'undefined' ? brokerService.loadPersistedState() ?? createDefaultBrokerState() : createDefaultBrokerState();

export const useApexStore = create<ApexState>((set, get) => ({
  ...initialBroker,
  autoSignals: initialBroker.autoSignals ?? [],
  chartPositions: initialBroker.chartPositions ?? [],
  customIndicators: initialBroker.customIndicators ?? [
    {
      id: 'ind-simple-glow',
      name: 'Apex Simple Glow',
      fastPeriod: 5,
      slowPeriod: 13,
      buyColor: '#22C55E',
      sellColor: '#EF4444',
      enabled: true,
    },
  ],
  signalInboxOpen: false,
  floatingChatOpen: false,
  integrationStatus: {
    upstoxConfigured: false,
    telegramConfigured: false,
    geminiConfigured: false,
  },
  instruments: [],
  prevPrices: {},
  flashMap: {},
  mutualFunds: [],
  sectors: [],
  news: [],
  vix: 13.82,
  isLoading: true,
  error: null,
  isOffline: false,
  lastTickAt: Date.now(),
  initialized: false,

  orderTicket: null,
  searchOpen: false,
  toasts: [],
  chatMessages: [
    {
      id: 'welcome-apex',
      role: 'assistant',
      mode: 'intro',
      content:
        'Hi! I am **Ask Apex**, your paper-trading assistant. Ask me for a market summary, stock analysis, option chain reading, pre-trade risk check, trade journal review, or a screener query. I only read live simulated app data, never promise returns, and never place orders on my own.\n\n*Not financial advice.*',
      dataUsed: ['App state ready'],
      createdAt: Date.now(),
    },
  ],

  init: async () => {
    if (get().initialized) return;
    set({ initialized: true, isLoading: true, error: null });

    try {
      const [instruments, mutualFunds, sectors, news] = await Promise.all([
        marketDataService.getInstruments(),
        marketDataService.getMutualFunds(),
        marketDataService.getSectorHeatmap(),
        marketDataService.getNews(),
      ]);

      const prevPrices: Record<string, number> = {};
      instruments.forEach((i) => {
        prevPrices[i.symbol] = i.ltp;
      });

      set({
        instruments,
        prevPrices,
        mutualFunds,
        sectors,
        news,
        isLoading: false,
        error: null,
        lastTickAt: Date.now(),
      });

      // Attach live 1-second tick subscription
      if (unsubTicks) unsubTicks();
      unsubTicks = marketDataService.subscribeTicks((ticked, vix) => {
        const current = get();
        if (current.isOffline) return;

        const nextPrev: Record<string, number> = {};
        const nextFlash: Record<string, 'up' | 'down' | null> = {};
        const priceLookup = new Map<string, Instrument>();

        for (const inst of ticked) {
          const old = current.prevPrices[inst.symbol] ?? inst.ltp;
          nextPrev[inst.symbol] = inst.ltp;
          nextFlash[inst.symbol] = inst.ltp > old ? 'up' : inst.ltp < old ? 'down' : null;
          priceLookup.set(inst.symbol, inst);
        }

        // Sync live prices into positions and holdings
        const nextPositions = current.positions.map((pos) => {
          const match = priceLookup.get(pos.symbol);
          return match ? { ...pos, ltp: match.ltp, prevClose: match.prevClose } : pos;
        });
        const nextHoldings = current.holdings.map((h) => {
          const match = priceLookup.get(h.symbol);
          return match ? { ...h, ltp: match.ltp, prevClose: match.prevClose } : h;
        });

        // Evaluate active price alerts
        let alertsChanged = false;
        const nextNotifications = [...current.notifications];
        const nextAlerts = current.alerts.map((al) => {
          if (!al.active || al.triggered) return al;
          const match = priceLookup.get(al.symbol);
          if (!match) return al;
          const hit =
            (al.condition === 'ABOVE' && match.ltp >= al.targetPrice) ||
            (al.condition === 'BELOW' && match.ltp <= al.targetPrice);
          if (!hit) return al;
          alertsChanged = true;
          const note: NotificationItem = {
            id: makeId('NOT'),
            title: `Price Alert · ${al.symbol}`,
            message: `${al.symbol} crossed ${al.condition === 'ABOVE' ? 'above' : 'below'} ${formatINR(al.targetPrice)} (LTP ${formatINR(match.ltp)}).`,
            kind: 'ALERT',
            read: false,
            createdAt: Date.now(),
          };
          nextNotifications.unshift(note);
          current.pushToast(note.message, 'warning');
          return { ...al, triggered: true, triggeredAt: Date.now(), active: false };
        });

        // Auto-execute matching open LIMIT orders when price crosses
        let ordersChanged = false;
        const nextOrders = [...current.orders];
        let nextWallet = current.wallet;
        let nextRisk = current.risk;

        for (let idx = 0; idx < nextOrders.length; idx++) {
          const ord = nextOrders[idx];
          if (ord.status !== 'OPEN' || ord.orderType !== 'LIMIT') continue;
          const match = priceLookup.get(ord.symbol);
          if (!match) continue;
          const fillHit =
            (ord.side === 'BUY' && match.ltp <= ord.price) ||
            (ord.side === 'SELL' && match.ltp >= ord.price);
          if (!fillHit) continue;
          ordersChanged = true;
          nextOrders[idx] = { ...ord, status: 'EXECUTED', tab: 'CLOSED', updatedAt: Date.now() };
          nextPositions.unshift({
            id: makeId('POS'),
            symbol: ord.symbol,
            name: ord.name,
            exchange: ord.exchange,
            kind: ord.kind,
            product: ord.product,
            side: ord.side,
            qty: ord.qty,
            lotSize: ord.lotSize,
            avgPrice: ord.price,
            ltp: match.ltp,
            prevClose: match.prevClose,
            stopLoss: ord.stopLoss,
            realizedPnl: 0,
            openedAt: Date.now(),
          });
          nextRisk = { ...nextRisk, tradesToday: nextRisk.tradesToday + 1 };
          nextNotifications.unshift({
            id: makeId('NOT'),
            title: `Limit Filled · ${ord.symbol}`,
            message: `${ord.side} ${ord.qty} @ ${formatINR(ord.price)} executed in paper mode.`,
            kind: 'ORDER',
            read: false,
            createdAt: Date.now(),
          });
          current.pushToast(`Limit order filled: ${ord.side} ${ord.symbol}`, 'gain');
        }

        // Update sector heatmap every tick from equities
        const sectorMap = new Map<string, Instrument[]>();
        for (const inst of ticked) {
          if (inst.kind !== 'EQUITY') continue;
          const arr = sectorMap.get(inst.sector) ?? [];
          arr.push(inst);
          sectorMap.set(inst.sector, arr);
        }
        const nextSectors: SectorHeatmapItem[] = Array.from(sectorMap.entries())
          .map(([sector, items]) => ({
            sector,
            changePct: Number((items.reduce((s, x) => s + x.dayChangePct, 0) / items.length).toFixed(2)),
            advances: items.filter((x) => x.dayChangePct >= 0).length,
            declines: items.filter((x) => x.dayChangePct < 0).length,
            leader: [...items].sort((a, b) => b.dayChangePct - a.dayChangePct)[0].symbol,
          }))
          .sort((a, b) => b.changePct - a.changePct);

        set({
          instruments: ticked,
          prevPrices: nextPrev,
          flashMap: nextFlash,
          vix,
          positions: nextPositions,
          holdings: nextHoldings,
          sectors: nextSectors,
          alerts: nextAlerts,
          notifications: nextNotifications.slice(0, 60),
          orders: nextOrders,
          wallet: nextWallet,
          risk: nextRisk,
          lastTickAt: Date.now(),
        });

        if (alertsChanged || ordersChanged) {
          persist(get());
        }
      });
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Unable to load market data.',
      });
    }
  },

  retryLoad: async () => {
    set({ initialized: false, isOffline: false });
    marketDataService.setSimulatedOffline(false);
    await get().init();
  },

  setSimulatedOffline: (offline) => {
    marketDataService.setSimulatedOffline(offline);
    set({ isOffline: offline });
    get().pushToast(offline ? 'Simulated offline mode enabled' : 'Live simulated feed resumed', offline ? 'warning' : 'gain');
  },

  openOrderTicket: (draft) => set({ orderTicket: draft }),
  closeOrderTicket: () => set({ orderTicket: null }),
  setSearchOpen: (open) => set({ searchOpen: open }),

  pushToast: (text, tone = 'info') => {
    const id = makeId('TST');
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3200);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  placeOrder: (params) => {
    const state = get();
    const isOption = params.isOption ?? params.kind === 'OPTION';
    const inst = state.instruments.find((i) => i.symbol === params.symbol);
    const marginRequired = calcMarginRequired({
      price: params.price,
      qty: params.qty,
      side: params.side,
      product: params.product,
      isOption,
    });
    const unrealizedDailyPnl = state.positions.reduce((s, p) => s + calcPositionPnl(p).unrealizedPnl, 0);

    const check = evaluatePreTradeRisk({
      instrument: inst ?? { symbol: params.symbol, kind: params.kind, isExpiryToday: false },
      side: params.side,
      price: params.price,
      qty: params.qty,
      stopLoss: params.stopLoss,
      marginRequired,
      wallet: state.wallet,
      risk: state.risk,
      unrealizedDailyPnl,
    });

    // Allow SIP/Basket drafts even if offline? Still enforce kill switch for live fills
    if (!params.basketName && !check.allowed) {
      return { ok: false, error: check.blockers[0] };
    }

    const charges = calcOrderCharges({
      price: params.price,
      qty: params.qty,
      side: params.side,
      product: params.product,
      isOption,
    });

    const isImmediate = params.orderType === 'MARKET' && !params.sipFrequency && !params.basketName;
    const status = params.basketName
      ? 'BASKET_DRAFT'
      : params.sipFrequency
        ? 'ACTIVE_SIP'
        : isImmediate
          ? 'EXECUTED'
          : 'OPEN';
    const tab: OrderTab = params.basketName
      ? 'BASKET'
      : params.sipFrequency
        ? 'SIP'
        : isImmediate
          ? 'CLOSED'
          : 'OPEN';

    const order: OrderRecord = {
      id: makeId(params.sipFrequency ? 'SIP' : params.basketName ? 'BSK' : 'ORD'),
      symbol: params.symbol,
      name: params.name,
      exchange: params.exchange,
      kind: params.kind,
      side: params.side,
      product: params.product,
      orderType: params.orderType,
      qty: params.qty,
      lotSize: params.lotSize,
      price: params.price,
      triggerPrice: params.triggerPrice,
      stopLoss: params.stopLoss,
      status,
      tab,
      charges: charges.total,
      sipFrequency: params.sipFrequency,
      sipDate: params.sipFrequency === 'WEEKLY' ? 'Every Monday' : params.sipFrequency === 'MONTHLY' ? '5th of every month' : undefined,
      basketName: params.basketName,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const nextOrders = [order, ...state.orders];
    let nextWallet: WalletState = state.wallet;
    let nextPositions: PositionRecord[] = [...state.positions];
    let nextHoldings: HoldingRecord[] = [...state.holdings];
    let nextRisk: RiskConfig = state.risk;

    if (isImmediate) {
      nextWallet = {
        ...state.wallet,
        availableCash: Number(Math.max(0, state.wallet.availableCash - marginRequired - charges.total).toFixed(2)),
        usedMargin: Number((state.wallet.usedMargin + marginRequired).toFixed(2)),
      };
      nextRisk = { ...state.risk, tradesToday: state.risk.tradesToday + 1 };

      if (params.product === 'DELIVERY' && params.kind === 'EQUITY' && params.side === 'BUY') {
        const existingIdx = nextHoldings.findIndex((h) => h.symbol === params.symbol);
        if (existingIdx >= 0) {
          const ex = nextHoldings[existingIdx];
          const totalQty = ex.qty + params.qty;
          const avg = (ex.avgPrice * ex.qty + params.price * params.qty) / totalQty;
          nextHoldings[existingIdx] = { ...ex, qty: totalQty, avgPrice: Number(avg.toFixed(2)), ltp: inst?.ltp ?? params.price };
        } else {
          nextHoldings.unshift({
            symbol: params.symbol,
            name: params.name,
            exchange: params.exchange,
            sector: inst?.sector ?? 'Equities',
            qty: params.qty,
            avgPrice: params.price,
            ltp: inst?.ltp ?? params.price,
            prevClose: inst?.prevClose ?? params.price,
          });
        }
      } else {
        nextPositions.unshift({
          id: makeId('POS'),
          symbol: params.symbol,
          name: params.name,
          exchange: params.exchange,
          kind: params.kind,
          product: params.product,
          side: params.side,
          qty: params.qty,
          lotSize: params.lotSize,
          avgPrice: params.price,
          ltp: inst?.ltp ?? params.price,
          prevClose: inst?.prevClose ?? params.price,
          stopLoss: params.stopLoss,
          realizedPnl: 0,
          openedAt: Date.now(),
        });
      }
    } else if (status === 'OPEN') {
      nextWallet = {
        ...state.wallet,
        availableCash: Number(Math.max(0, state.wallet.availableCash - marginRequired).toFixed(2)),
        usedMargin: Number((state.wallet.usedMargin + marginRequired).toFixed(2)),
      };
    }

    const note: NotificationItem = {
      id: makeId('NOT'),
      title: `${status === 'EXECUTED' ? 'Order Executed' : status === 'ACTIVE_SIP' ? 'SIP Created' : status === 'BASKET_DRAFT' ? 'Added to Basket' : 'Order Placed'} · ${params.symbol}`,
      message: `${params.side} ${params.qty} @ ${formatINR(params.price)} (${params.orderType}, ${params.product}). Paper mode.`,
      kind: 'ORDER',
      read: false,
      createdAt: Date.now(),
    };

    set({
      orders: nextOrders,
      wallet: nextWallet,
      positions: nextPositions,
      holdings: nextHoldings,
      risk: nextRisk,
      notifications: [note, ...state.notifications].slice(0, 60),
    });
    persist(get());
    get().pushToast(note.title, 'gain');
    return { ok: true, order };
  },

  cancelOrder: (orderId) => {
    const state = get();
    const target = state.orders.find((o) => o.id === orderId);
    if (!target || (target.status !== 'OPEN' && target.status !== 'BASKET_DRAFT')) return;
    const refund =
      target.status === 'OPEN'
        ? calcMarginRequired({
            price: target.price,
            qty: target.qty,
            side: target.side,
            product: target.product,
            isOption: target.kind === 'OPTION',
          })
        : 0;
    const nextOrders = state.orders.map((o) =>
      o.id === orderId ? { ...o, status: 'CANCELLED' as const, tab: 'CLOSED' as const, updatedAt: Date.now() } : o,
    );
    const nextWallet = {
      ...state.wallet,
      availableCash: Number((state.wallet.availableCash + refund).toFixed(2)),
      usedMargin: Number(Math.max(0, state.wallet.usedMargin - refund).toFixed(2)),
    };
    set({ orders: nextOrders, wallet: nextWallet });
    persist(get());
    get().pushToast(`Cancelled ${target.symbol}`, 'info');
  },

  modifyOrder: (orderId, patch) => {
    set((s) => ({
      orders: s.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              price: patch.price ?? o.price,
              qty: patch.qty ?? o.qty,
              stopLoss: patch.stopLoss ?? o.stopLoss,
              updatedAt: Date.now(),
            }
          : o,
      ),
    }));
    persist(get());
    get().pushToast('Order updated', 'gain');
  },

  toggleSipStatus: (orderId) => {
    set((s) => ({
      orders: s.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: o.status === 'ACTIVE_SIP' ? 'PAUSED_SIP' : 'ACTIVE_SIP',
              updatedAt: Date.now(),
            }
          : o,
      ),
    }));
    persist(get());
    get().pushToast('SIP status updated', 'info');
  },

  executeBasket: (basketName) => {
    const state = get();
    const items = state.orders.filter((o) => o.tab === 'BASKET' && o.basketName === basketName && o.status === 'BASKET_DRAFT');
    if (items.length === 0) return;
    let okCount = 0;
    for (const item of items) {
      const res = get().placeOrder({
        symbol: item.symbol,
        name: item.name,
        exchange: item.exchange,
        kind: item.kind,
        side: item.side,
        product: item.product,
        orderType: 'MARKET',
        qty: item.qty,
        lotSize: item.lotSize,
        price: state.instruments.find((i) => i.symbol === item.symbol)?.ltp ?? item.price,
      });
      if (res.ok) okCount++;
    }
    if (okCount > 0) {
      set((s) => ({
        orders: s.orders.filter((o) => !(o.tab === 'BASKET' && o.basketName === basketName && o.status === 'BASKET_DRAFT')),
      }));
      persist(get());
      get().pushToast(`Executed ${okCount} basket orders`, 'gain');
    }
  },

  exitPosition: (positionId) => {
    const state = get();
    const pos = state.positions.find((p) => p.id === positionId);
    if (!pos) return;
    const { unrealizedPnl } = calcPositionPnl(pos);
    const releasedMargin = calcMarginRequired({
      price: pos.avgPrice,
      qty: pos.qty,
      side: pos.side,
      product: pos.product,
      isOption: pos.kind === 'OPTION',
    });

    const isLoss = unrealizedPnl < 0;
    const nextConsecLosses = isLoss ? state.risk.consecutiveLosses + 1 : 0;
    const triggerCooldown = nextConsecLosses >= state.risk.consecutiveLossCooldownThreshold;
    const cooldownUntil = triggerCooldown
      ? Date.now() + state.risk.cooldownMinutes * 60 * 1000
      : state.risk.cooldownUntil;

    const journalEntry: JournalTrade = {
      id: makeId('J'),
      symbol: pos.symbol,
      side: pos.side,
      qty: pos.qty,
      entryPrice: pos.avgPrice,
      exitPrice: pos.ltp,
      pnl: unrealizedPnl,
      hadStopLoss: Boolean(pos.stopLoss && pos.stopLoss > 0),
      followedPlan: Boolean(pos.stopLoss && pos.stopLoss > 0),
      mistakeTag: isLoss && !pos.stopLoss ? 'NO_SL' : undefined,
      closedAt: Date.now(),
    };

    const closedOrder: OrderRecord = {
      id: makeId('ORD'),
      symbol: pos.symbol,
      name: pos.name,
      exchange: pos.exchange,
      kind: pos.kind,
      side: pos.side === 'BUY' ? 'SELL' : 'BUY',
      product: pos.product,
      orderType: 'MARKET',
      qty: pos.qty,
      lotSize: pos.lotSize,
      price: pos.ltp,
      status: 'EXECUTED',
      tab: 'CLOSED',
      charges: calcOrderCharges({ price: pos.ltp, qty: pos.qty, side: pos.side === 'BUY' ? 'SELL' : 'BUY', product: pos.product, isOption: pos.kind === 'OPTION' }).total,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      note: `Exited position (${formatINR(unrealizedPnl, { showSign: true })})`,
    };

    set({
      positions: state.positions.filter((p) => p.id !== positionId),
      orders: [closedOrder, ...state.orders],
      journal: [journalEntry, ...state.journal],
      wallet: {
        ...state.wallet,
        availableCash: Number((state.wallet.availableCash + releasedMargin + unrealizedPnl).toFixed(2)),
        usedMargin: Number(Math.max(0, state.wallet.usedMargin - releasedMargin).toFixed(2)),
      },
      risk: {
        ...state.risk,
        dailyRealizedPnl: Number((state.risk.dailyRealizedPnl + unrealizedPnl).toFixed(2)),
        consecutiveLosses: nextConsecLosses,
        cooldownUntil,
      },
      notifications: [
        {
          id: makeId('NOT'),
          title: `Position Exited · ${pos.symbol}`,
          message: `Booked ${formatINR(unrealizedPnl, { showSign: true })} at ${formatINR(pos.ltp)}.${triggerCooldown ? ` Cooldown activated for ${state.risk.cooldownMinutes}m.` : ''}`,
          kind: (triggerCooldown ? 'RISK' : 'ORDER') as NotificationItem['kind'],
          read: false,
          createdAt: Date.now(),
        },
        ...state.notifications,
      ].slice(0, 60),
    });
    persist(get());
    get().pushToast(
      `Exited ${pos.symbol} (${formatINR(unrealizedPnl, { decimals: 0, showSign: true })})`,
      unrealizedPnl >= 0 ? 'gain' : 'loss',
    );
  },

  exitAllPositions: () => {
    const ids = get().positions.map((p) => p.id);
    if (ids.length === 0) return;
    ids.forEach((id) => get().exitPosition(id));
    get().pushToast(`Exited ${ids.length} open positions`, 'warning');
  },

  addWatchlist: (name) => {
    const clean = name.trim();
    if (!clean) return;
    set((s) => ({
      watchlists: [...s.watchlists, { id: makeId('WL'), name: clean.slice(0, 24), symbols: [] }],
    }));
    persist(get());
  },

  removeWatchlist: (id) => {
    set((s) => ({
      watchlists: s.watchlists.length > 1 ? s.watchlists.filter((w) => w.id !== id) : s.watchlists,
    }));
    persist(get());
  },

  addSymbolToWatchlist: (watchlistId, symbol) => {
    set((s) => ({
      watchlists: s.watchlists.map((w) =>
        w.id === watchlistId && !w.symbols.includes(symbol) ? { ...w, symbols: [...w.symbols, symbol] } : w,
      ),
    }));
    persist(get());
    get().pushToast(`${symbol} added to watchlist`, 'gain');
  },

  removeSymbolFromWatchlist: (watchlistId, symbol) => {
    set((s) => ({
      watchlists: s.watchlists.map((w) =>
        w.id === watchlistId ? { ...w, symbols: w.symbols.filter((x) => x !== symbol) } : w,
      ),
    }));
    persist(get());
  },

  reorderWatchlistSymbols: (watchlistId, symbols) => {
    set((s) => ({
      watchlists: s.watchlists.map((w) => (w.id === watchlistId ? { ...w, symbols } : w)),
    }));
    persist(get());
  },

  addPriceAlert: (symbol, condition, targetPrice, note) => {
    const alert: PriceAlert = {
      id: makeId('ALT'),
      symbol,
      condition,
      targetPrice,
      active: true,
      triggered: false,
      createdAt: Date.now(),
      note,
    };
    set((s) => ({ alerts: [alert, ...s.alerts] }));
    persist(get());
    get().pushToast(`Alert set: ${symbol} ${condition.toLowerCase()} ${formatINR(targetPrice)}`, 'gain');
  },

  deletePriceAlert: (id) => {
    set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) }));
    persist(get());
  },

  togglePriceAlert: (id) => {
    set((s) => ({
      alerts: s.alerts.map((a) => (a.id === id ? { ...a, active: !a.active, triggered: false } : a)),
    }));
    persist(get());
  },

  markAllNotificationsRead: () => {
    set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) }));
    persist(get());
  },

  clearNotifications: () => {
    set({ notifications: [] });
    persist(get());
  },

  updateRiskConfig: (patch) => {
    set((s) => ({ risk: { ...s.risk, ...patch } }));
    persist(get());
    get().pushToast('Risk rules saved', 'gain');
  },

  toggleKillSwitch: (active) => {
    const s = get();
    if (active) {
      const ids = s.positions.map((p) => p.id);
      ids.forEach((id) => get().exitPosition(id));
    }
    set((cur) => ({
      risk: { ...cur.risk, killSwitchActive: active },
      notifications: [
        {
          id: makeId('NOT'),
          title: active ? 'Kill Switch ACTIVATED' : 'Kill Switch Released',
          message: active
            ? 'New paper orders are blocked and open positions were closed.'
            : 'Paper trading unlocked. Risk guardrails remain enforced.',
          kind: 'RISK' as const,
          read: false,
          createdAt: Date.now(),
        },
        ...cur.notifications,
      ].slice(0, 60),
    }));
    persist(get());
    get().pushToast(active ? 'Kill switch ON — trading halted' : 'Kill switch OFF', active ? 'loss' : 'gain');
  },

  clearCooldown: () => {
    set((s) => ({ risk: { ...s.risk, cooldownUntil: null, consecutiveLosses: 0 } }));
    persist(get());
    get().pushToast('Cooldown cleared', 'info');
  },

  addVirtualFunds: (amount) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    set((s) => ({
      wallet: {
        ...s.wallet,
        availableCash: Number((s.wallet.availableCash + amount).toFixed(2)),
        initialCapital: Number((s.wallet.initialCapital + amount).toFixed(2)),
      },
      notifications: [
        {
          id: makeId('NOT'),
          title: 'Virtual Funds Added',
          message: `Added ${formatINR(amount)} simulated cash to your paper wallet.`,
          kind: 'INFO' as const,
          read: false,
          createdAt: Date.now(),
        },
        ...s.notifications,
      ].slice(0, 60),
    }));
    persist(get());
    get().pushToast(`Added ${formatINR(amount, { decimals: 0 })} virtual cash`, 'gain');
  },

  resetVirtualAccount: () => {
    const fresh = brokerService.resetAllData();
    set({ ...fresh });
    get().pushToast('Paper account reset to default ₹5,00,000', 'info');
  },

  updateProfile: (patch) => {
    set((s) => ({ profile: { ...s.profile, ...patch } }));
    persist(get());
    get().pushToast('Profile updated', 'gain');
  },

  refreshIntegrationStatus: async () => {
    try {
      const resp = await fetch('/api/integrations/status');
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        upstoxConfigured: boolean;
        telegramConfigured: boolean;
        geminiConfigured: boolean;
      };
      set({ integrationStatus: data });
    } catch {
      // keep previous defaults
    }
  },

  setSignalInboxOpen: (open) => set({ signalInboxOpen: open }),
  setFloatingChatOpen: (open) => set({ floatingChatOpen: open }),

  generateLiveSignal: async (underlying, targetPoints = 15) => {
    const state = get();
    const inst =
      state.instruments.find((i) => i.symbol === underlying) ??
      state.instruments.find((i) => i.symbol === 'NIFTY 50');
    if (!inst) return null;

    let candles = [];
    try {
      candles = await marketDataService.getCandles(inst.symbol, '5m');
    } catch {
      get().pushToast('Feed offline — cannot compute live signal', 'warning');
      return null;
    }

    const learning = computeAdaptiveLearning(state.journal);
    const sig = generateAutoOptionSignal({
      instrument: inst,
      candles,
      learning,
      targetPoints,
    });

    // Save immediately to in-app signal inbox
    set((s) => ({
      autoSignals: [sig, ...s.autoSignals].slice(0, 30),
      notifications: [
        {
          id: makeId('NOT'),
          title: `BUY SIGNAL · ${sig.optionSymbol}`,
          message: `${sig.lots} lots @ ₹${sig.entryPrice} | SL ₹${sig.stopLoss} | Target ₹${sig.target} (+${sig.targetPoints} pts). Tap Messages to approve.`,
          kind: 'ALERT' as const,
          read: false,
          createdAt: Date.now(),
        },
        ...s.notifications,
      ].slice(0, 60),
    }));
    persist(get());
    get().pushToast(`New signal: BUY ${sig.optionSymbol} (2 lots)`, 'gain');

    // Attempt server-side Telegram relay honestly
    try {
      const resp = await fetch('/api/signals/relay-telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          optionSymbol: sig.optionSymbol,
          underlying: sig.underlying,
          side: sig.side,
          lots: sig.lots,
          lotSize: sig.lotSize,
          entryPrice: sig.entryPrice,
          stopLoss: sig.stopLoss,
          target: sig.target,
          confidence: sig.confidence,
          reason: sig.reason,
        }),
      });
      const tg = (await resp.json()) as { status?: AutoSignal['telegramStatus']; detail?: string };
      set((s) => ({
        autoSignals: s.autoSignals.map((item) =>
          item.id === sig.id
            ? { ...item, telegramStatus: tg.status ?? 'FAILED', telegramDetail: tg.detail }
            : item,
        ),
      }));
      persist(get());
    } catch {
      set((s) => ({
        autoSignals: s.autoSignals.map((item) =>
          item.id === sig.id
            ? { ...item, telegramStatus: 'FAILED', telegramDetail: 'Network error reaching Telegram relay.' }
            : item,
        ),
      }));
      persist(get());
    }

    return sig;
  },

  approveAutoSignal: (signalId, overrides) => {
    const state = get();
    const sig = state.autoSignals.find((s) => s.id === signalId);
    if (!sig || sig.status !== 'PENDING') {
      return { ok: false, error: 'Signal is no longer pending.' };
    }

    const entryPrice = overrides?.entryPrice ?? sig.entryPrice;
    const stopLoss = overrides?.stopLoss ?? sig.stopLoss;
    const target = overrides?.target ?? sig.target;
    const lots = overrides?.lots ?? sig.lots;
    const qty = lots * sig.lotSize;

    const exchange = state.instruments.find((i) => i.symbol === sig.underlying)?.exchange === 'MCX' ? 'MCX' : 'NFO';
    const orderRes = get().placeOrder({
      symbol: sig.optionSymbol,
      name: `${sig.underlying} ${sig.expiry} ${sig.strike} ${sig.optionType}`,
      exchange,
      kind: 'OPTION',
      side: sig.side,
      product: 'INTRADAY',
      orderType: 'MARKET',
      qty,
      lotSize: sig.lotSize,
      price: entryPrice,
      stopLoss,
      isOption: true,
    });

    if (!orderRes.ok) {
      return { ok: false, error: orderRes.error };
    }

    // Auto-place Long/Short position overlay on the underlying chart
    const inst = state.instruments.find((i) => i.symbol === sig.underlying);
    const chartSpot = inst?.ltp ?? entryPrice;
    const isLongChart = sig.optionType === 'CE';
    const ptMove = Math.max(1, target - entryPrice);
    const slMove = Math.max(1, entryPrice - stopLoss);

    const overlay: ChartPositionOverlay = {
      id: makeId('CPOS'),
      symbol: sig.underlying,
      optionSymbol: sig.optionSymbol,
      side: isLongChart ? 'LONG' : 'SHORT',
      entryPrice: chartSpot,
      stopLoss: Number((isLongChart ? chartSpot - slMove : chartSpot + slMove).toFixed(2)),
      target: Number((isLongChart ? chartSpot + ptMove : chartSpot - ptMove).toFixed(2)),
      lots,
      qty,
      active: true,
      createdAt: Date.now(),
    };

    set((s) => ({
      autoSignals: s.autoSignals.map((item) =>
        item.id === signalId
          ? { ...item, status: 'APPROVED' as const, entryPrice, stopLoss, target, lots }
          : item,
      ),
      chartPositions: [overlay, ...s.chartPositions].slice(0, 12),
    }));
    persist(get());
    get().pushToast(`Approved! Position plotted on ${sig.underlying} chart`, 'gain');
    return { ok: true };
  },

  dismissAutoSignal: (signalId) => {
    set((s) => ({
      autoSignals: s.autoSignals.map((item) =>
        item.id === signalId ? { ...item, status: 'DISMISSED' as const } : item,
      ),
    }));
    persist(get());
    get().pushToast('Signal dismissed', 'info');
  },

  updateChartPosition: (id, patch) => {
    set((s) => ({
      chartPositions: s.chartPositions.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
    persist(get());
    get().pushToast('Chart SL/Target updated', 'gain');
  },

  removeChartPosition: (id) => {
    set((s) => ({ chartPositions: s.chartPositions.filter((p) => p.id !== id) }));
    persist(get());
  },

  addCustomIndicator: (ind) => {
    set((s) => ({
      customIndicators: [...s.customIndicators, { ...ind, id: makeId('IND') }],
    }));
    persist(get());
    get().pushToast(`Added indicator: ${ind.name}`, 'gain');
  },

  toggleCustomIndicator: (id) => {
    set((s) => ({
      customIndicators: s.customIndicators.map((i) => (i.id === id ? { ...i, enabled: !i.enabled } : i)),
    }));
    persist(get());
  },

  deleteCustomIndicator: (id) => {
    set((s) => ({ customIndicators: s.customIndicators.filter((i) => i.id !== id) }));
    persist(get());
  },

  addChatMessage: (msg) => set((s) => ({ chatMessages: [...s.chatMessages, msg] })),
  clearChat: () =>
    set({
      chatMessages: [
        {
          id: makeId('CHAT'),
          role: 'assistant',
          mode: 'intro',
          content: 'Chat cleared. Ask me anything about the current market snapshot, option chain, risk limits, or journal.\n\n*Not financial advice.*',
          createdAt: Date.now(),
        },
      ],
    }),
}));
