export type Exchange = 'NSE' | 'BSE' | 'NFO' | 'MCX' | 'MF';

export type InstrumentKind = 'EQUITY' | 'INDEX' | 'OPTION' | 'FUTURE' | 'MUTUAL_FUND';

export type Timeframe = '1m' | '5m' | '15m' | '1D';

export type OrderSide = 'BUY' | 'SELL';

export type ProductType = 'DELIVERY' | 'INTRADAY';

export type OrderType = 'MARKET' | 'LIMIT' | 'SL';

export type OrderTab = 'OPEN' | 'CLOSED' | 'SIP' | 'BASKET';

export type OrderStatus = 'OPEN' | 'EXECUTED' | 'CANCELLED' | 'REJECTED' | 'ACTIVE_SIP' | 'PAUSED_SIP' | 'BASKET_DRAFT';

export type OptionType = 'CE' | 'PE';

export type Moneyness = 'ITM' | 'ATM' | 'OTM';

export interface Candle {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Instrument {
  symbol: string;
  name: string;
  exchange: Exchange;
  kind: InstrumentKind;
  sector: string;
  ltp: number;
  prevClose: number;
  open: number;
  high: number;
  low: number;
  high52W: number;
  low52W: number;
  volume: number;
  lotSize: number;
  peRatio?: number;
  marketCapCr?: number;
  expiry?: string;
  vwap?: number;
  dayChange: number;
  dayChangePct: number;
  isExpiryToday?: boolean;
  constituents?: ConstituentItem[];
  futuresBasis?: number;
}

export interface ConstituentItem {
  symbol: string;
  name: string;
  weightPct: number;
  ltp: number;
  changePct: number;
}

export interface MutualFund {
  id: string;
  name: string;
  category: string;
  amc: string;
  nav: number;
  prevNav: number;
  return1Y: number;
  return3Y: number;
  expenseRatio: number;
  risk: 'Moderate' | 'Moderately High' | 'High' | 'Very High';
  minSip: number;
  rating: number;
}

export interface OptionStrikeRow {
  strike: number;
  expiry: string;
  callOi: number;
  callOiChange: number;
  callLtp: number;
  callPrevLtp: number;
  callIv: number;
  callDelta: number;
  callMoneyness: Moneyness;
  putOi: number;
  putOiChange: number;
  putLtp: number;
  putPrevLtp: number;
  putIv: number;
  putDelta: number;
  putMoneyness: Moneyness;
  pcr: number;
}

export interface OptionChainSnapshot {
  underlying: string;
  spot: number;
  expiry: string;
  availableExpiries: string[];
  vix: number;
  maxPain: number;
  overallPcr: number;
  lotSize: number;
  rows: OptionStrikeRow[];
  updatedAt: number;
}

export interface SectorHeatmapItem {
  sector: string;
  changePct: number;
  advances: number;
  declines: number;
  leader: string;
}

export interface MarketNewsItem {
  id: string;
  headline: string;
  source: string;
  timeAgo: string;
  sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';
  tag: string;
  relatedSymbol?: string;
  summary: string;
}

export interface Watchlist {
  id: string;
  name: string;
  symbols: string[];
}

export interface StrategyLeg {
  id: string;
  side: OrderSide;
  type: OptionType;
  strike: number;
  lots: number;
  premium: number;
}

export type StrategyCategory = 'BULLISH' | 'BEARISH' | 'VOLATILE' | 'NEUTRAL';

export interface StrategyTemplate {
  id: string;
  name: string;
  category: StrategyCategory;
  description: string;
  buildLegs: (atmStrike: number, step: number, baseCall: number, basePut: number) => Omit<StrategyLeg, 'id'>[];
}

export interface PayoffPoint {
  price: number;
  pnl: number;
}

export interface StrategyMetrics {
  maxProfit: number | 'UNLIMITED';
  maxLoss: number | 'UNLIMITED';
  breakevens: number[];
  netCredit: number; // positive = credit received, negative = debit paid
  marginEstimate: number;
  riskReward: string;
  points: PayoffPoint[];
}

export interface OrderCharges {
  brokerage: number;
  stt: number;
  exchangeTx: number;
  gst: number;
  sebi: number;
  stampDuty: number;
  total: number;
}

export interface OrderRecord {
  id: string;
  symbol: string;
  name: string;
  exchange: Exchange;
  kind: InstrumentKind;
  side: OrderSide;
  product: ProductType;
  orderType: OrderType;
  qty: number;
  lotSize: number;
  price: number; // limit/exec price
  triggerPrice?: number;
  stopLoss?: number;
  status: OrderStatus;
  tab: OrderTab;
  charges: number;
  sipFrequency?: 'MONTHLY' | 'WEEKLY';
  sipDate?: string;
  basketName?: string;
  createdAt: number;
  updatedAt: number;
  note?: string;
}

export interface PositionRecord {
  id: string;
  symbol: string;
  name: string;
  exchange: Exchange;
  kind: InstrumentKind;
  product: ProductType;
  side: OrderSide;
  qty: number;
  lotSize: number;
  avgPrice: number;
  ltp: number;
  prevClose: number;
  stopLoss?: number;
  expiry?: string;
  realizedPnl: number;
  openedAt: number;
}

export interface HoldingRecord {
  symbol: string;
  name: string;
  exchange: Exchange;
  sector: string;
  qty: number;
  avgPrice: number;
  ltp: number;
  prevClose: number;
}

export interface JournalTrade {
  id: string;
  symbol: string;
  side: OrderSide;
  qty: number;
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  hadStopLoss: boolean;
  followedPlan: boolean;
  mistakeTag?: 'NO_SL' | 'OVERTRADED' | 'EARLY_EXIT' | 'FOMO_ENTRY' | 'AVERAGED_DOWN';
  closedAt: number;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  condition: 'ABOVE' | 'BELOW';
  targetPrice: number;
  active: boolean;
  triggered: boolean;
  triggeredAt?: number;
  createdAt: number;
  note?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  kind: 'ORDER' | 'ALERT' | 'RISK' | 'INFO';
  read: boolean;
  createdAt: number;
}

export interface RiskConfig {
  dailyLossLimit: number; // e.g. 5000
  maxTradesPerDay: number; // e.g. 8
  consecutiveLossCooldownThreshold: number; // e.g. 2
  cooldownMinutes: number; // e.g. 15
  killSwitchActive: boolean;
  cooldownUntil: number | null;
  tradesToday: number;
  consecutiveLosses: number;
  dailyRealizedPnl: number;
  requireStopLossWarning: boolean;
  defaultCapitalPctLimit: number; // e.g. 25
}

export interface PreTradeRiskResult {
  allowed: boolean;
  blockers: string[];
  warnings: string[];
  positionValue: number;
  estimatedMaxLoss: number | null;
  pctOfCapital: number;
  missingStopLoss: boolean;
  isExpiryDay: boolean;
}

export interface WalletState {
  availableCash: number;
  usedMargin: number;
  initialCapital: number;
}

export interface UserProfile {
  name: string;
  handle: string;
  email: string;
  experience: 'Beginner' | 'Intermediate' | 'Active Trader';
  defaultExchange: 'NSE' | 'BSE';
  soundAlerts: boolean;
  autoConfirmOff: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  dataUsed?: string[];
  missingData?: string[];
  createdAt: number;
  isError?: boolean;
  mode?: string;
}

export interface IndicatorSnapshot {
  ema9: number | null;
  ema21: number | null;
  vwap: number | null;
  rsi14: number | null;
  macd: { macd: number; signal: number; histogram: number } | null;
  support: number | null;
  resistance: number | null;
}

export interface MarketOverviewStats {
  vix: number;
  advances: number;
  declines: number;
  breadthRatio: number;
  niftyTrend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
  sensexTrend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
}

export interface MarketDataService {
  getInstruments(): Promise<Instrument[]>;
  getMutualFunds(): Promise<MutualFund[]>;
  getCandles(symbol: string, timeframe: Timeframe): Promise<Candle[]>;
  getOptionChain(underlying: string, expiry?: string): Promise<OptionChainSnapshot>;
  getSectorHeatmap(): Promise<SectorHeatmapItem[]>;
  getNews(): Promise<MarketNewsItem[]>;
  subscribeTicks(callback: (instruments: Instrument[], vix: number) => void): () => void;
  setSimulatedOffline(offline: boolean): void;
}

export interface BrokerService {
  loadPersistedState(): PersistedBrokerState | null;
  savePersistedState(state: PersistedBrokerState): void;
  resetAllData(): PersistedBrokerState;
}

export interface AutoSignal {
  id: string;
  underlying: string;
  optionSymbol: string;
  optionType: OptionType;
  strike: number;
  expiry: string;
  side: OrderSide;
  lots: number;
  lotSize: number;
  entryPrice: number;
  stopLoss: number;
  target: number;
  targetPoints: number;
  stopLossPoints: number;
  confidence: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'DISMISSED';
  telegramStatus: 'PENDING' | 'SENT' | 'NOT_CONFIGURED' | 'FAILED' | 'SKIPPED';
  telegramDetail?: string;
  createdAt: number;
}

export interface ChartPositionOverlay {
  id: string;
  symbol: string; // underlying chart symbol e.g. NIFTY 50
  optionSymbol: string;
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  stopLoss: number;
  target: number;
  lots: number;
  qty: number;
  active: boolean;
  createdAt: number;
}

export interface CustomSignalIndicator {
  id: string;
  name: string;
  fastPeriod: number;
  slowPeriod: number;
  buyColor: string;
  sellColor: string;
  enabled: boolean;
}

export interface NextDayPrediction {
  id: string;
  dateLabel: string;
  bias: 'GAP_UP' | 'GAP_DOWN' | 'FLAT';
  expectedGapPct: number;
  vix: number;
  keySupport: number;
  keyResistance: number;
  recommendedUnderlying: string;
  recommendedOptionSymbol: string;
  optionType: OptionType;
  strike: number;
  expiry: string;
  entryPrice: number;
  stopLoss: number;
  target: number;
  lots: number;
  lotSize: number;
  confidence: number;
  rationale: string;
  missingDataNote: string;
  createdAt: number;
}

export interface PersistedBrokerState {
  wallet: WalletState;
  orders: OrderRecord[];
  positions: PositionRecord[];
  holdings: HoldingRecord[];
  watchlists: Watchlist[];
  alerts: PriceAlert[];
  notifications: NotificationItem[];
  risk: RiskConfig;
  journal: JournalTrade[];
  profile: UserProfile;
  autoSignals?: AutoSignal[];
  chartPositions?: ChartPositionOverlay[];
  customIndicators?: CustomSignalIndicator[];
}

