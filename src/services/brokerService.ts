import type { BrokerService, PersistedBrokerState } from '../types/trading';

const STORAGE_KEY = 'jarvis_apex_paper_state_v1';

export function createDefaultBrokerState(): PersistedBrokerState {
  const now = Date.now();
  return {
    wallet: {
      availableCash: 425000,
      usedMargin: 75000,
      initialCapital: 500000,
    },
    watchlists: [
      {
        id: 'wl-core',
        name: 'Core Nifty',
        symbols: ['RELIANCE', 'HDFCBANK', 'TCS', 'INFY', 'ICICIBANK', 'BHARTIARTL'],
      },
      {
        id: 'wl-momentum',
        name: 'Momentum',
        symbols: ['SUNPHARMA', 'ZOMATO', 'M&M', 'LT', 'SBIN'],
      },
      {
        id: 'wl-watch',
        name: 'Mean Reversion',
        symbols: ['TATAMOTORS', 'TATASTEEL', 'BAJFINANCE', 'ITC'],
      },
    ],
    orders: [
      {
        id: 'ORD-1041',
        symbol: 'RELIANCE',
        name: 'Reliance Industries Ltd',
        exchange: 'NSE',
        kind: 'EQUITY',
        side: 'BUY',
        product: 'DELIVERY',
        orderType: 'LIMIT',
        qty: 10,
        lotSize: 1,
        price: 2880.0,
        stopLoss: 2820.0,
        status: 'OPEN',
        tab: 'OPEN',
        charges: 33.9,
        createdAt: now - 42 * 60 * 1000,
        updatedAt: now - 42 * 60 * 1000,
      },
      {
        id: 'ORD-1040',
        symbol: 'HDFCBANK',
        name: 'HDFC Bank Ltd',
        exchange: 'NSE',
        kind: 'EQUITY',
        side: 'BUY',
        product: 'INTRADAY',
        orderType: 'MARKET',
        qty: 25,
        lotSize: 1,
        price: 1738.0,
        stopLoss: 1715.0,
        status: 'EXECUTED',
        tab: 'CLOSED',
        charges: 21.4,
        createdAt: now - 110 * 60 * 1000,
        updatedAt: now - 110 * 60 * 1000,
      },
      {
        id: 'ORD-1039',
        symbol: 'INFY',
        name: 'Infosys Ltd',
        exchange: 'NSE',
        kind: 'EQUITY',
        side: 'SELL',
        product: 'INTRADAY',
        orderType: 'MARKET',
        qty: 15,
        lotSize: 1,
        price: 1906.0,
        stopLoss: 1928.0,
        status: 'EXECUTED',
        tab: 'CLOSED',
        charges: 18.9,
        createdAt: now - 165 * 60 * 1000,
        updatedAt: now - 165 * 60 * 1000,
      },
      {
        id: 'SIP-2001',
        symbol: 'NIFTY 50',
        name: 'Apex Nifty 50 Index Direct Growth',
        exchange: 'MF',
        kind: 'MUTUAL_FUND',
        side: 'BUY',
        product: 'DELIVERY',
        orderType: 'MARKET',
        qty: 25,
        lotSize: 1,
        price: 198.42,
        status: 'ACTIVE_SIP',
        tab: 'SIP',
        charges: 0,
        sipFrequency: 'MONTHLY',
        sipDate: '5th of every month',
        createdAt: now - 28 * 86400 * 1000,
        updatedAt: now - 3 * 86400 * 1000,
      },
      {
        id: 'SIP-2002',
        symbol: 'TCS',
        name: 'Tata Consultancy Services',
        exchange: 'NSE',
        kind: 'EQUITY',
        side: 'BUY',
        product: 'DELIVERY',
        orderType: 'MARKET',
        qty: 2,
        lotSize: 1,
        price: 4168.0,
        status: 'PAUSED_SIP',
        tab: 'SIP',
        charges: 9.8,
        sipFrequency: 'WEEKLY',
        sipDate: 'Every Monday',
        createdAt: now - 14 * 86400 * 1000,
        updatedAt: now - 2 * 86400 * 1000,
      },
      {
        id: 'BSK-3001',
        symbol: 'BHARTIARTL',
        name: 'Bharti Airtel Ltd',
        exchange: 'NSE',
        kind: 'EQUITY',
        side: 'BUY',
        product: 'DELIVERY',
        orderType: 'MARKET',
        qty: 5,
        lotSize: 1,
        price: 1642.5,
        status: 'BASKET_DRAFT',
        tab: 'BASKET',
        charges: 9.6,
        basketName: 'Core Compounders',
        createdAt: now - 2 * 86400 * 1000,
        updatedAt: now - 2 * 86400 * 1000,
      },
      {
        id: 'BSK-3002',
        symbol: 'SUNPHARMA',
        name: 'Sun Pharmaceutical Ind.',
        exchange: 'NSE',
        kind: 'EQUITY',
        side: 'BUY',
        product: 'DELIVERY',
        orderType: 'LIMIT',
        qty: 4,
        lotSize: 1,
        price: 1850.0,
        status: 'BASKET_DRAFT',
        tab: 'BASKET',
        charges: 8.7,
        basketName: 'Core Compounders',
        createdAt: now - 2 * 86400 * 1000,
        updatedAt: now - 2 * 86400 * 1000,
      },
    ],
    positions: [
      {
        id: 'POS-1',
        symbol: 'HDFCBANK',
        name: 'HDFC Bank Ltd',
        exchange: 'NSE',
        kind: 'EQUITY',
        product: 'INTRADAY',
        side: 'BUY',
        qty: 25,
        lotSize: 1,
        avgPrice: 1738.0,
        ltp: 1748.5,
        prevClose: 1732.55,
        stopLoss: 1715.0,
        realizedPnl: 0,
        openedAt: now - 110 * 60 * 1000,
      },
      {
        id: 'POS-2',
        symbol: 'INFY',
        name: 'Infosys Ltd',
        exchange: 'NSE',
        kind: 'EQUITY',
        product: 'INTRADAY',
        side: 'SELL',
        qty: 15,
        lotSize: 1,
        avgPrice: 1906.0,
        ltp: 1894.2,
        prevClose: 1909.1,
        stopLoss: 1928.0,
        realizedPnl: 0,
        openedAt: now - 165 * 60 * 1000,
      },
    ],
    holdings: [
      { symbol: 'RELIANCE', name: 'Reliance Industries Ltd', exchange: 'NSE', sector: 'Energy', qty: 18, avgPrice: 2740.0, ltp: 2912.4, prevClose: 2872.75 },
      { symbol: 'TCS', name: 'Tata Consultancy Services', exchange: 'NSE', sector: 'IT', qty: 10, avgPrice: 3985.0, ltp: 4168.0, prevClose: 4186.85 },
      { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd', exchange: 'NSE', sector: 'Banking', qty: 35, avgPrice: 1180.0, ltp: 1296.8, prevClose: 1288.55 },
      { symbol: 'SUNPHARMA', name: 'Sun Pharmaceutical Ind.', exchange: 'NSE', sector: 'Pharma', qty: 16, avgPrice: 1710.0, ltp: 1862.35, prevClose: 1812.5 },
      { symbol: 'ITC', name: 'ITC Ltd', exchange: 'NSE', sector: 'FMCG', qty: 80, avgPrice: 448.0, ltp: 478.6, prevClose: 476.9 },
    ],
    alerts: [
      {
        id: 'ALT-1',
        symbol: 'NIFTY 50',
        condition: 'ABOVE',
        targetPrice: 24450,
        active: true,
        triggered: false,
        createdAt: now - 3 * 3600 * 1000,
        note: 'Watch breakout above resistance',
      },
      {
        id: 'ALT-2',
        symbol: 'RELIANCE',
        condition: 'BELOW',
        targetPrice: 2880,
        active: true,
        triggered: false,
        createdAt: now - 6 * 3600 * 1000,
        note: 'Pending limit entry zone',
      },
    ],
    notifications: [
      {
        id: 'NOT-1',
        title: 'Paper environment active',
        message: 'All prices, option chains, and fills in JARVIS APEX are simulated with virtual INR.',
        kind: 'INFO',
        read: false,
        createdAt: now - 5 * 60 * 1000,
      },
      {
        id: 'NOT-2',
        title: 'Order executed · HDFCBANK',
        message: 'Paper BUY 25 shares @ ₹1,738.00 (Intraday) with SL ₹1,715.00.',
        kind: 'ORDER',
        read: false,
        createdAt: now - 110 * 60 * 1000,
      },
      {
        id: 'NOT-3',
        title: 'Risk guardrail reminder',
        message: 'BANKNIFTY weekly expiry detected today. Check theta decay before trading options.',
        kind: 'RISK',
        read: true,
        createdAt: now - 180 * 60 * 1000,
      },
    ],
    risk: {
      dailyLossLimit: 10000,
      maxTradesPerDay: 3,
      consecutiveLossCooldownThreshold: 2,
      cooldownMinutes: 15,
      killSwitchActive: false,
      cooldownUntil: null,
      tradesToday: 1,
      consecutiveLosses: 0,
      dailyRealizedPnl: 840,
      requireStopLossWarning: true,
      defaultCapitalPctLimit: 25,
    },
    journal: [
      { id: 'J-1', symbol: 'BHARTIARTL', side: 'BUY', qty: 20, entryPrice: 1598, exitPrice: 1628, pnl: 600, hadStopLoss: true, followedPlan: true, closedAt: now - 1 * 86400 * 1000 },
      { id: 'J-2', symbol: 'TATAMOTORS', side: 'BUY', qty: 30, entryPrice: 942, exitPrice: 924, pnl: -540, hadStopLoss: false, followedPlan: false, mistakeTag: 'NO_SL', closedAt: now - 2 * 86400 * 1000 },
      { id: 'J-3', symbol: 'RELIANCE', side: 'BUY', qty: 15, entryPrice: 2820, exitPrice: 2884, pnl: 960, hadStopLoss: true, followedPlan: true, closedAt: now - 3 * 86400 * 1000 },
      { id: 'J-4', symbol: 'INFY', side: 'SELL', qty: 20, entryPrice: 1924, exitPrice: 1898, pnl: 520, hadStopLoss: true, followedPlan: true, closedAt: now - 4 * 86400 * 1000 },
      { id: 'J-5', symbol: 'TATASTEEL', side: 'BUY', qty: 100, entryPrice: 158, exitPrice: 153.2, pnl: -480, hadStopLoss: false, followedPlan: false, mistakeTag: 'FOMO_ENTRY', closedAt: now - 5 * 86400 * 1000 },
      { id: 'J-6', symbol: 'SBIN', side: 'BUY', qty: 40, entryPrice: 822, exitPrice: 843, pnl: 840, hadStopLoss: true, followedPlan: true, closedAt: now - 6 * 86400 * 1000 },
      { id: 'J-7', symbol: 'BAJFINANCE', side: 'SELL', qty: 5, entryPrice: 7210, exitPrice: 7285, pnl: -375, hadStopLoss: false, followedPlan: false, mistakeTag: 'NO_SL', closedAt: now - 7 * 86400 * 1000 },
    ],
    profile: {
      name: 'Paper Trader',
      handle: '@apex_paper',
      email: 'paper-trader@jarvisapex.local',
      experience: 'Intermediate',
      defaultExchange: 'NSE',
      soundAlerts: false,
      autoConfirmOff: false,
    },
  };
}

class MockBrokerService implements BrokerService {
  public loadPersistedState(): PersistedBrokerState | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as PersistedBrokerState;
    } catch {
      return null;
    }
  }

  public savePersistedState(state: PersistedBrokerState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully
    }
  }

  public resetAllData(): PersistedBrokerState {
    const fresh = createDefaultBrokerState();
    this.savePersistedState(fresh);
    return fresh;
  }
}

export const brokerService = new MockBrokerService();
