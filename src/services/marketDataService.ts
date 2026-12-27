import { calcMaxPain, calcPCR, getMoneyness } from '../domain/calculations';
import type {
  Candle,
  ConstituentItem,
  Instrument,
  MarketDataService,
  MarketNewsItem,
  MutualFund,
  OptionChainSnapshot,
  OptionStrikeRow,
  SectorHeatmapItem,
  Timeframe,
} from '../types/trading';

const EXPIRIES_NIFTY = ['30 Jan 2027', '06 Feb 2027', '13 Feb 2027', '27 Feb 2027'];
const EXPIRIES_SENSEX = ['31 Jan 2027', '07 Feb 2027', '28 Feb 2027'];

const NIFTY_CONSTITUENTS: ConstituentItem[] = [
  { symbol: 'HDFCBANK', name: 'HDFC Bank', weightPct: 11.4, ltp: 1748.5, changePct: 0.92 },
  { symbol: 'RELIANCE', name: 'Reliance Industries', weightPct: 9.8, ltp: 2912.4, changePct: 1.38 },
  { symbol: 'ICICIBANK', name: 'ICICI Bank', weightPct: 8.1, ltp: 1296.8, changePct: 0.64 },
  { symbol: 'INFY', name: 'Infosys', weightPct: 6.2, ltp: 1894.2, changePct: -0.78 },
  { symbol: 'TCS', name: 'Tata Consultancy', weightPct: 4.3, ltp: 4168.0, changePct: -0.45 },
  { symbol: 'BHARTIARTL', name: 'Bharti Airtel', weightPct: 3.9, ltp: 1642.5, changePct: 2.15 },
  { symbol: 'LT', name: 'Larsen & Toubro', weightPct: 3.8, ltp: 3684.0, changePct: 1.12 },
  { symbol: 'ITC', name: 'ITC Ltd', weightPct: 3.7, ltp: 478.6, changePct: 0.36 },
];

const INITIAL_INSTRUMENTS: Instrument[] = [
  {
    symbol: 'NIFTY 50',
    name: 'NSE Nifty 50 Index',
    exchange: 'NSE',
    kind: 'INDEX',
    sector: 'Index',
    ltp: 24382.45,
    prevClose: 24246.8,
    open: 24290.0,
    high: 24428.9,
    low: 24231.2,
    high52W: 26277.35,
    low52W: 21281.45,
    volume: 342800000,
    lotSize: 75,
    expiry: '30 Jan 2027',
    vwap: 24344.2,
    dayChange: 135.65,
    dayChangePct: 0.56,
    isExpiryToday: false,
    futuresBasis: 68.4,
    constituents: NIFTY_CONSTITUENTS,
  },
  {
    symbol: 'SENSEX',
    name: 'BSE Sensex 30 Index',
    exchange: 'BSE',
    kind: 'INDEX',
    sector: 'Index',
    ltp: 80412.6,
    prevClose: 80028.15,
    open: 80115.0,
    high: 80548.0,
    low: 79964.2,
    high52W: 85978.25,
    low52W: 70234.4,
    volume: 128400000,
    lotSize: 20,
    expiry: '31 Jan 2027',
    vwap: 80320.5,
    dayChange: 384.45,
    dayChangePct: 0.48,
    isExpiryToday: false,
    futuresBasis: 192.0,
    constituents: NIFTY_CONSTITUENTS.slice(0, 6),
  },
  {
    symbol: 'BANKNIFTY',
    name: 'NSE Bank Nifty Index',
    exchange: 'NSE',
    kind: 'INDEX',
    sector: 'Banking',
    ltp: 52184.3,
    prevClose: 52348.7,
    open: 52295.0,
    high: 52490.0,
    low: 52010.5,
    high52W: 54467.35,
    low52W: 44429.0,
    volume: 198200000,
    lotSize: 30,
    expiry: '29 Jan 2027',
    vwap: 52265.1,
    dayChange: -164.4,
    dayChangePct: -0.31,
    isExpiryToday: true,
    futuresBasis: 145.5,
    constituents: NIFTY_CONSTITUENTS.filter((c) => c.symbol.includes('BANK')),
  },
  {
    symbol: 'FINNIFTY',
    name: 'NSE Nifty Financial Services',
    exchange: 'NSE',
    kind: 'INDEX',
    sector: 'Finance',
    ltp: 23842.6,
    prevClose: 23764.1,
    open: 23790.0,
    high: 23915.0,
    low: 23720.4,
    high52W: 25280.0,
    low52W: 20120.0,
    volume: 94200000,
    lotSize: 65,
    expiry: '28 Jan 2027',
    vwap: 23810.5,
    dayChange: 78.5,
    dayChangePct: 0.33,
    futuresBasis: 52.0,
  },
  {
    symbol: 'CRUDEOIL',
    name: 'MCX Crude Oil Mini/Std',
    exchange: 'MCX',
    kind: 'INDEX',
    sector: 'Energy',
    ltp: 6148.0,
    prevClose: 6092.0,
    open: 6104.0,
    high: 6182.0,
    low: 6076.0,
    high52W: 7240.0,
    low52W: 5410.0,
    volume: 4285000,
    lotSize: 100,
    expiry: '19 Feb 2027',
    vwap: 6132.0,
    dayChange: 56.0,
    dayChangePct: 0.92,
    futuresBasis: 18.0,
  },
  {
    symbol: 'NATURALGAS',
    name: 'MCX Natural Gas',
    exchange: 'MCX',
    kind: 'INDEX',
    sector: 'Energy',
    ltp: 294.6,
    prevClose: 299.1,
    open: 298.4,
    high: 301.2,
    low: 291.5,
    high52W: 342.0,
    low52W: 138.0,
    volume: 11840000,
    lotSize: 1250,
    expiry: '25 Feb 2027',
    vwap: 296.4,
    dayChange: -4.5,
    dayChangePct: -1.5,
    futuresBasis: 2.1,
  },
  {
    symbol: 'RELIANCE',
    name: 'Reliance Industries Ltd',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'Energy',
    ltp: 2912.4,
    prevClose: 2872.75,
    open: 2880.0,
    high: 2926.8,
    low: 2869.5,
    high52W: 3217.9,
    low52W: 2568.0,
    volume: 8425600,
    lotSize: 250,
    peRatio: 26.8,
    marketCapCr: 1971200,
    vwap: 2898.6,
    dayChange: 39.65,
    dayChangePct: 1.38,
  },
  {
    symbol: 'HDFCBANK',
    name: 'HDFC Bank Ltd',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'Banking',
    ltp: 1748.5,
    prevClose: 1732.55,
    open: 1735.0,
    high: 1756.2,
    low: 1726.0,
    high52W: 1794.0,
    low52W: 1363.55,
    volume: 14230400,
    lotSize: 550,
    peRatio: 19.4,
    marketCapCr: 1334500,
    vwap: 1742.1,
    dayChange: 15.95,
    dayChangePct: 0.92,
  },
  {
    symbol: 'TCS',
    name: 'Tata Consultancy Services',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'IT',
    ltp: 4168.0,
    prevClose: 4186.85,
    open: 4195.0,
    high: 4208.5,
    low: 4151.2,
    high52W: 4592.25,
    low52W: 3591.5,
    volume: 2145300,
    lotSize: 175,
    peRatio: 31.2,
    marketCapCr: 1508000,
    vwap: 4178.4,
    dayChange: -18.85,
    dayChangePct: -0.45,
  },
  {
    symbol: 'INFY',
    name: 'Infosys Ltd',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'IT',
    ltp: 1894.2,
    prevClose: 1909.1,
    open: 1912.0,
    high: 1919.6,
    low: 1885.4,
    high52W: 2006.45,
    low52W: 1358.35,
    volume: 6789200,
    lotSize: 400,
    peRatio: 28.5,
    marketCapCr: 786400,
    vwap: 1901.7,
    dayChange: -14.9,
    dayChangePct: -0.78,
  },
  {
    symbol: 'ICICIBANK',
    name: 'ICICI Bank Ltd',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'Banking',
    ltp: 1296.8,
    prevClose: 1288.55,
    open: 1290.0,
    high: 1304.5,
    low: 1282.1,
    high52W: 1362.35,
    low52W: 985.5,
    volume: 11890000,
    lotSize: 700,
    peRatio: 18.7,
    marketCapCr: 914500,
    vwap: 1293.6,
    dayChange: 8.25,
    dayChangePct: 0.64,
  },
  {
    symbol: 'BHARTIARTL',
    name: 'Bharti Airtel Ltd',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'Telecom',
    ltp: 1642.5,
    prevClose: 1607.95,
    open: 1612.0,
    high: 1651.0,
    low: 1609.0,
    high52W: 1658.4,
    low52W: 1096.2,
    volume: 9421000,
    lotSize: 475,
    peRatio: 54.2,
    marketCapCr: 938200,
    vwap: 1631.9,
    dayChange: 34.55,
    dayChangePct: 2.15,
  },
  {
    symbol: 'TATAMOTORS',
    name: 'Tata Motors Ltd',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'Auto',
    ltp: 914.65,
    prevClose: 932.4,
    open: 931.0,
    high: 936.2,
    low: 908.8,
    high52W: 1179.0,
    low52W: 778.0,
    volume: 15840300,
    lotSize: 550,
    peRatio: 10.6,
    marketCapCr: 336700,
    vwap: 920.8,
    dayChange: -17.75,
    dayChangePct: -1.9,
  },
  {
    symbol: 'LT',
    name: 'Larsen & Toubro Ltd',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'Infra',
    ltp: 3684.0,
    prevClose: 3643.2,
    open: 3650.0,
    high: 3698.5,
    low: 3638.0,
    high52W: 3748.9,
    low52W: 3175.0,
    volume: 2814500,
    lotSize: 150,
    peRatio: 35.9,
    marketCapCr: 506200,
    vwap: 3671.4,
    dayChange: 40.8,
    dayChangePct: 1.12,
  },
  {
    symbol: 'SUNPHARMA',
    name: 'Sun Pharmaceutical Ind.',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'Pharma',
    ltp: 1862.35,
    prevClose: 1812.5,
    open: 1818.0,
    high: 1869.9,
    low: 1814.2,
    high52W: 1878.0,
    low52W: 1320.0,
    volume: 4210800,
    lotSize: 350,
    peRatio: 38.4,
    marketCapCr: 446800,
    vwap: 1848.1,
    dayChange: 49.85,
    dayChangePct: 2.75,
  },
  {
    symbol: 'ITC',
    name: 'ITC Ltd',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'FMCG',
    ltp: 478.6,
    prevClose: 476.9,
    open: 477.5,
    high: 481.2,
    low: 474.8,
    high52W: 528.5,
    low52W: 399.35,
    volume: 13245000,
    lotSize: 1600,
    peRatio: 28.9,
    marketCapCr: 598500,
    vwap: 478.1,
    dayChange: 1.7,
    dayChangePct: 0.36,
  },
  {
    symbol: 'TATASTEEL',
    name: 'Tata Steel Ltd',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'Metals',
    ltp: 151.4,
    prevClose: 154.9,
    open: 154.5,
    high: 155.8,
    low: 150.2,
    high52W: 184.6,
    low52W: 128.2,
    volume: 32840000,
    lotSize: 5500,
    peRatio: 22.1,
    marketCapCr: 189100,
    vwap: 152.7,
    dayChange: -3.5,
    dayChangePct: -2.26,
  },
  {
    symbol: 'ZOMATO',
    name: 'Zomato Ltd',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'Consumer Tech',
    ltp: 268.85,
    prevClose: 259.6,
    open: 260.4,
    high: 271.5,
    low: 258.9,
    high52W: 276.4,
    low52W: 130.5,
    volume: 42150000,
    lotSize: 2000,
    peRatio: 145.0,
    marketCapCr: 237800,
    vwap: 266.2,
    dayChange: 9.25,
    dayChangePct: 3.56,
  },
  {
    symbol: 'M&M',
    name: 'Mahindra & Mahindra Ltd',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'Auto',
    ltp: 3042.15,
    prevClose: 2992.4,
    open: 3001.0,
    high: 3058.0,
    low: 2989.5,
    high52W: 3098.0,
    low52W: 1575.0,
    volume: 3890100,
    lotSize: 175,
    peRatio: 29.3,
    marketCapCr: 378200,
    vwap: 3028.4,
    dayChange: 49.75,
    dayChangePct: 1.66,
  },
  {
    symbol: 'BAJFINANCE',
    name: 'Bajaj Finance Ltd',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'Finance',
    ltp: 7184.5,
    prevClose: 7265.2,
    open: 7250.0,
    high: 7289.0,
    low: 7152.0,
    high52W: 7829.0,
    low52W: 6187.8,
    volume: 1425800,
    lotSize: 125,
    peRatio: 30.8,
    marketCapCr: 444900,
    vwap: 7211.0,
    dayChange: -80.7,
    dayChangePct: -1.11,
  },
  {
    symbol: 'SBIN',
    name: 'State Bank of India',
    exchange: 'NSE',
    kind: 'EQUITY',
    sector: 'Banking',
    ltp: 842.3,
    prevClose: 834.1,
    open: 836.0,
    high: 846.8,
    low: 831.5,
    high52W: 912.0,
    low52W: 622.0,
    volume: 16820000,
    lotSize: 750,
    peRatio: 10.9,
    marketCapCr: 751600,
    vwap: 840.2,
    dayChange: 8.2,
    dayChangePct: 0.98,
  },
];

const MUTUAL_FUNDS: MutualFund[] = [
  {
    id: 'mf-nifty-idx',
    name: 'Apex Nifty 50 Index Direct Growth',
    category: 'Large Cap Index',
    amc: 'Quantara Mutual',
    nav: 198.42,
    prevNav: 197.31,
    return1Y: 18.6,
    return3Y: 14.9,
    expenseRatio: 0.18,
    risk: 'Very High',
    minSip: 500,
    rating: 5,
  },
  {
    id: 'mf-flexi-cap',
    name: 'Meridian Flexi Cap Direct Growth',
    category: 'Flexi Cap',
    amc: 'Meridian AMC',
    nav: 84.16,
    prevNav: 83.62,
    return1Y: 24.3,
    return3Y: 19.2,
    expenseRatio: 0.62,
    risk: 'Very High',
    minSip: 1000,
    rating: 5,
  },
  {
    id: 'mf-midcap-opp',
    name: 'Veda Midcap Opportunities Direct',
    category: 'Mid Cap',
    amc: 'Veda Asset Mgmt',
    nav: 142.85,
    prevNav: 141.94,
    return1Y: 29.8,
    return3Y: 23.4,
    expenseRatio: 0.78,
    risk: 'Very High',
    minSip: 500,
    rating: 4,
  },
  {
    id: 'mf-balanced-adv',
    name: 'Crest Balanced Advantage Direct',
    category: 'Hybrid',
    amc: 'Crest Funds',
    nav: 51.34,
    prevNav: 51.2,
    return1Y: 14.2,
    return3Y: 12.1,
    expenseRatio: 0.54,
    risk: 'Moderately High',
    minSip: 500,
    rating: 4,
  },
  {
    id: 'mf-liquid',
    name: 'Harbor Liquid Reserve Direct Growth',
    category: 'Liquid Debt',
    amc: 'Harbor AMC',
    nav: 3428.12,
    prevNav: 3427.45,
    return1Y: 7.3,
    return3Y: 6.4,
    expenseRatio: 0.14,
    risk: 'Moderate',
    minSip: 1000,
    rating: 4,
  },
];

const NEWS_ITEMS: MarketNewsItem[] = [
  {
    id: 'n1',
    headline: 'Sun Pharma rallies 2.8% as specialty drug pipeline beats street estimates',
    source: 'Apex Market Wire',
    timeAgo: '14m ago',
    sentiment: 'POSITIVE',
    tag: 'Pharma',
    relatedSymbol: 'SUNPHARMA',
    summary: 'Strong US dermatology traction lifted sentiment across healthcare names; simulated volume ran 1.8x 20-day average.',
  },
  {
    id: 'n2',
    headline: 'Telecom leads Nifty gainers on ARPU expansion commentary from Bharti Airtel',
    source: 'Dalal Pulse',
    timeAgo: '38m ago',
    sentiment: 'POSITIVE',
    tag: 'Telecom',
    relatedSymbol: 'BHARTIARTL',
    summary: 'Analysts expect gradual tariff pass-through to support EBITDA margins over the next three quarters.',
  },
  {
    id: 'n3',
    headline: 'Metal pack dips 1.9% amid softer global iron ore futures',
    source: 'Apex Market Wire',
    timeAgo: '1h ago',
    sentiment: 'NEGATIVE',
    tag: 'Metals',
    relatedSymbol: 'TATASTEEL',
    summary: 'Domestic steelmakers saw profit booking near resistance zones ahead of monthly inventory updates.',
  },
  {
    id: 'n4',
    headline: 'India VIX stays contained near 13.8 as weekly expiry hedging builds at 24,400',
    source: 'Options Desk',
    timeAgo: '2h ago',
    sentiment: 'NEUTRAL',
    tag: 'Derivatives',
    relatedSymbol: 'NIFTY 50',
    summary: 'Put writing at 24,300 and call OI at 24,500 define a tight intraday range in simulated chain data.',
  },
];

function seedFromString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

class MockMarketDataService implements MarketDataService {
  private instruments: Instrument[] = INITIAL_INSTRUMENTS.map((i) => ({ ...i }));
  private vix = 13.82;
  private offline = false;
  private listeners = new Set<(instruments: Instrument[], vix: number) => void>();
  private timer: ReturnType<typeof setInterval> | null = null;

  public setSimulatedOffline(offline: boolean): void {
    this.offline = offline;
  }

  public isOffline(): boolean {
    return this.offline;
  }

  private ensureTimer(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (this.offline) return;
      this.stepPrices();
      const snapshot = this.instruments.map((i) => ({ ...i }));
      this.listeners.forEach((cb) => cb(snapshot, this.vix));
    }, 1000);
  }

  private stepPrices(): void {
    // Update VIX gently
    const vixDrift = (Math.random() - 0.5) * 0.08;
    this.vix = Number(Math.max(10.5, Math.min(28.0, this.vix + vixDrift)).toFixed(2));

    for (const inst of this.instruments) {
      const volPct = inst.kind === 'INDEX' ? 0.00045 : 0.0014;
      const move = (Math.random() - 0.492) * 2 * inst.ltp * volPct;
      const next = Math.max(inst.prevClose * 0.85, inst.ltp + move);
      inst.ltp = Number(next.toFixed(2));
      inst.high = Math.max(inst.high, inst.ltp);
      inst.low = Math.min(inst.low, inst.ltp);
      inst.dayChange = Number((inst.ltp - inst.prevClose).toFixed(2));
      inst.dayChangePct = Number(((inst.dayChange / inst.prevClose) * 100).toFixed(2));
      inst.volume += Math.floor(Math.random() * (inst.kind === 'INDEX' ? 250000 : 12000));
      if (inst.vwap !== undefined) {
        inst.vwap = Number((inst.vwap * 0.995 + inst.ltp * 0.005).toFixed(2));
      }
    }
  }

  public async getInstruments(): Promise<Instrument[]> {
    await new Promise((r) => setTimeout(r, 180));
    if (this.offline) {
      throw new Error('Market feed is offline. Showing cached prices when available.');
    }
    return this.instruments.map((i) => ({ ...i }));
  }

  public async getMutualFunds(): Promise<MutualFund[]> {
    await new Promise((r) => setTimeout(r, 120));
    return MUTUAL_FUNDS.map((m) => ({ ...m }));
  }

  public async getCandles(symbol: string, timeframe: Timeframe): Promise<Candle[]> {
    await new Promise((r) => setTimeout(r, 140));
    if (this.offline) {
      throw new Error('Cannot fetch candles while offline.');
    }
    const inst = this.instruments.find((i) => i.symbol === symbol) ?? this.instruments[0];
    const stepSeconds =
      timeframe === '1m' ? 60 : timeframe === '5m' ? 300 : timeframe === '15m' ? 900 : 86400;
    const count = timeframe === '1D' ? 90 : 100;
    const rand = seededRandom(seedFromString(`${symbol}-${timeframe}`));
    const volScale =
      timeframe === '1m' ? 0.0014 : timeframe === '5m' ? 0.0026 : timeframe === '15m' ? 0.004 : 0.012;

    const nowSec = Math.floor(Date.now() / 1000 / stepSeconds) * stepSeconds;
    const candles: Candle[] = [];
    let cursor = inst.prevClose * (0.985 + rand() * 0.03);

    for (let i = count; i >= 1; i--) {
      const time = nowSec - i * stepSeconds;
      const open = cursor;
      const change = (rand() - 0.485) * 2 * open * volScale;
      const close = Math.max(open * 0.92, open + change);
      const wickUp = Math.abs((rand() * 0.8 + 0.15) * open * volScale);
      const wickDown = Math.abs((rand() * 0.8 + 0.15) * open * volScale);
      const high = Math.max(open, close) + wickUp;
      const low = Math.min(open, close) - wickDown;
      const volume = Math.floor((inst.kind === 'INDEX' ? 900000 : 45000) * (0.5 + rand() * 1.4));
      candles.push({
        time,
        open: Number(open.toFixed(2)),
        high: Number(high.toFixed(2)),
        low: Number(low.toFixed(2)),
        close: Number(close.toFixed(2)),
        volume,
      });
      cursor = close;
    }

    // Anchor final candle close cleanly to live LTP
    if (candles.length > 0) {
      const last = candles[candles.length - 1];
      last.close = inst.ltp;
      last.high = Math.max(last.high, inst.ltp);
      last.low = Math.min(last.low, inst.ltp);
    }

    return candles;
  }

  public async getOptionChain(underlying: string, expiry?: string): Promise<OptionChainSnapshot> {
    await new Promise((r) => setTimeout(r, 120));
    if (this.offline) {
      throw new Error('Option chain unavailable offline.');
    }
    const inst =
      this.instruments.find((i) => i.symbol === underlying) ??
      this.instruments.find((i) => i.symbol === 'NIFTY 50')!;
    const isSensex = inst.symbol === 'SENSEX';
    const isBankNifty = inst.symbol === 'BANKNIFTY';
    const step = isSensex ? 100 : isBankNifty ? 100 : inst.kind === 'INDEX' ? 50 : Math.max(10, Math.round(inst.ltp * 0.02 / 10) * 10);
    const availableExpiries = isSensex ? EXPIRIES_SENSEX : EXPIRIES_NIFTY;
    const selectedExpiry = expiry && availableExpiries.includes(expiry) ? expiry : availableExpiries[0];
    const atmStrike = Math.round(inst.ltp / step) * step;
    const rand = seededRandom(seedFromString(`${inst.symbol}-${selectedExpiry}`));

    const dteMultiplier = 1 + availableExpiries.indexOf(selectedExpiry) * 0.35;
    const rows: OptionStrikeRow[] = [];
    let totalCallOi = 0;
    let totalPutOi = 0;

    for (let k = -7; k <= 7; k++) {
      const strike = atmStrike + k * step;
      const dist = (strike - inst.ltp) / step;
      const absDist = Math.abs(dist);
      const timeValue = Math.max(4, step * 1.4 * dteMultiplier * Math.exp(-absDist * 0.32));
      const callIntrinsic = Math.max(0, inst.ltp - strike);
      const putIntrinsic = Math.max(0, strike - inst.ltp);

      // Slight live jitter anchored to current LTP
      const callLtp = Number(Math.max(1.05, callIntrinsic + timeValue * (0.94 + rand() * 0.14)).toFixed(2));
      const putLtp = Number(Math.max(1.05, putIntrinsic + timeValue * (0.94 + rand() * 0.14)).toFixed(2));

      const baseOi = isSensex ? 1400000 : isBankNifty ? 2100000 : 4800000;
      // More Call OI above spot, more Put OI below spot (classic market structure)
      const callWeight = dist >= 0 ? 1.25 : 0.45;
      const putWeight = dist <= 0 ? 1.32 : 0.42;
      const bell = Math.exp(-absDist * 0.22);

      const callOi = Math.round(baseOi * bell * callWeight * (0.65 + rand() * 0.7));
      const putOi = Math.round(baseOi * bell * putWeight * (0.65 + rand() * 0.7));
      const callOiChange = Math.round(callOi * ((rand() - 0.35) * 0.28));
      const putOiChange = Math.round(putOi * ((rand() - 0.3) * 0.32));

      totalCallOi += callOi;
      totalPutOi += putOi;

      const callIv = Number((this.vix + absDist * 0.65 + rand() * 1.4).toFixed(1));
      const putIv = Number((this.vix + absDist * 0.8 + rand() * 1.4).toFixed(1));
      const callDelta = Number(Math.max(0.05, Math.min(0.95, 0.5 - dist * 0.08)).toFixed(2));
      const putDelta = Number((callDelta - 1).toFixed(2));

      rows.push({
        strike,
        expiry: selectedExpiry,
        callOi,
        callOiChange,
        callLtp,
        callPrevLtp: Number((callLtp * (0.97 + rand() * 0.06)).toFixed(2)),
        callIv,
        callDelta,
        callMoneyness: getMoneyness(strike, inst.ltp, 'CE', step * 0.55),
        putOi,
        putOiChange,
        putLtp,
        putPrevLtp: Number((putLtp * (0.97 + rand() * 0.06)).toFixed(2)),
        putIv,
        putDelta,
        putMoneyness: getMoneyness(strike, inst.ltp, 'PE', step * 0.55),
        pcr: calcPCR(callOi, putOi),
      });
    }

    return {
      underlying: inst.symbol,
      spot: inst.ltp,
      expiry: selectedExpiry,
      availableExpiries,
      vix: this.vix,
      maxPain: calcMaxPain(rows),
      overallPcr: calcPCR(totalCallOi, totalPutOi),
      lotSize: inst.lotSize,
      rows,
      updatedAt: Date.now(),
    };
  }

  public async getSectorHeatmap(): Promise<SectorHeatmapItem[]> {
    const groups = new Map<string, Instrument[]>();
    for (const i of this.instruments) {
      if (i.kind !== 'EQUITY') continue;
      const list = groups.get(i.sector) ?? [];
      list.push(i);
      groups.set(i.sector, list);
    }
    return Array.from(groups.entries())
      .map(([sector, items]) => {
        const avg = items.reduce((s, x) => s + x.dayChangePct, 0) / items.length;
        const leader = [...items].sort((a, b) => b.dayChangePct - a.dayChangePct)[0].symbol;
        return {
          sector,
          changePct: Number(avg.toFixed(2)),
          advances: items.filter((x) => x.dayChangePct >= 0).length,
          declines: items.filter((x) => x.dayChangePct < 0).length,
          leader,
        };
      })
      .sort((a, b) => b.changePct - a.changePct);
  }

  public async getNews(): Promise<MarketNewsItem[]> {
    return NEWS_ITEMS;
  }

  public subscribeTicks(callback: (instruments: Instrument[], vix: number) => void): () => void {
    this.listeners.add(callback);
    this.ensureTimer();
    return () => {
      this.listeners.delete(callback);
    };
  }
}

export const marketDataService = new MockMarketDataService();
