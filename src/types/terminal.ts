export type DataBadge = 'LIVE' | 'SIMULATED / PAPER' | 'UNAVAILABLE';

export type InstrumentId = 'NIFTY' | 'BANKNIFTY' | 'SENSEX' | 'CRUDEOIL';

export type OptionSide = 'CE' | 'PE' | 'LONG' | 'SHORT';

export type GateStatus = 'PASS' | 'FAIL' | 'WARNING' | 'DATA_UNAVAILABLE';

export type MarketRegime =
  | 'TRENDING_BULL'
  | 'TRENDING_BEAR'
  | 'CHOPPY_RANGE'
  | 'HIGH_VIX_SPIKE'
  | 'EIA_BLACKOUT'
  | 'UNAVAILABLE';

export type FeedMode = 'UNAVAILABLE' | 'REPLAY_SIMULATOR';

export type ProposalStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'FILLED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'FIB_EXPIRED'
  | 'CANCELLED';

export type ViewId =
  | 'workspace'
  | 'home'
  | 'markets'
  | 'watchlist'
  | 'charts'
  | 'option-chain'
  | 'intelligence'
  | 'apex-ultra'
  | 'positions'
  | 'orders'
  | 'portfolio'
  | 'backtesting'
  | 'learning'
  | 'analytics'
  | 'risk-center'
  | 'audit-logs'
  | 'settings'
  | 'swing-ai';

export interface Candle {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface InstrumentSpec {
  id: InstrumentId;
  name: string;
  exchange: 'NSE' | 'BSE' | 'MCX';
  kind: 'INDEX_OPTION' | 'COMMODITY_FUTURE';
  lotSize: number;
  strikeStep: number;
  tickSize: number;
  allowedSides: OptionSide[];
  expiryLabel: string;
  sessionWindow: string;
  heavyweights: string[];
}

export interface OrderBookLevel {
  price: number;
  qty: number;
  orders: number;
}

export interface OptionQuote {
  strike: number;
  side: 'CE' | 'PE';
  symbol: string;
  ltp: number;
  changePct: number;
  bid: number | null;
  ask: number | null;
  spreadPct: number | null;
  volume: number;
  oi: number;
  oiChange: number;
  iv: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  moneyness: 'ATM' | 'ITM' | 'OTM';
  depthTop5Bids: OrderBookLevel[] | null;
  depthTop5Asks: OrderBookLevel[] | null;
  buildupTag: 'Long Buildup' | 'Short Buildup' | 'Short Covering' | 'Long Unwinding' | 'Put Writing' | 'Call Writing' | 'Neutral';
}

export interface HeavyweightTick {
  symbol: string;
  ltp: number;
  vwap5m: number;
  aboveVwap: boolean;
  changePct: number;
}

export interface InstrumentSnapshot {
  id: InstrumentId;
  spec: InstrumentSpec;
  badge: DataBadge;
  spot: number | null;
  prevClose: number | null;
  change: number | null;
  changePct: number | null;
  vwap: number | null;
  ema9: number | null;
  ema15: number | null;
  ema21: number | null;
  orbHigh: number | null;
  orbLow: number | null;
  adx: number | null;
  adxRising: boolean;
  rsi: number | null;
  pcr: number | null;
  volumeRatio: number | null;
  fib382Level: number | null;
  oiSupportStrike: number | null;
  oiResistanceStrike: number | null;
  heavyweights: HeavyweightTick[];
  usdInrChangePct: number | null;
  wtiChangePct: number | null;
  brentChangePct: number | null;
  candles: Candle[];
  optionChain: OptionQuote[];
  atmCeDepthAvailable: boolean;
  atmPeDepthAvailable: boolean;
  lastUpdated: number | null;
}

export interface MarketOverview {
  badge: DataBadge;
  feedMode: FeedMode;
  regime: MarketRegime;
  marketStatus: 'OPEN' | 'CLOSED' | 'BLACKOUT' | 'DISCONNECTED';
  indiaVix: number | null;
  advances: number | null;
  declines: number | null;
  adRatio: number | null;
  staleFeed: boolean;
  feedAgeMs: number | null;
  globalCues: {
    label: string;
    value: string;
    changePct: number | null;
    badge: DataBadge;
  }[];
  eiaBlackoutActive: boolean;
  eiaNextEvent: string;
  instruments: Record<InstrumentId, InstrumentSnapshot>;
  sessionClockIst: string;
}

export interface GateResult {
  gateNumber: number;
  name: string;
  status: GateStatus;
  mandatory: boolean;
  summary: string;
  detail: string;
  observedValue: string;
  threshold: string;
}

export interface ApexEvaluation {
  instrumentId: InstrumentId;
  badge: DataBadge;
  direction: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  recommendedSide: OptionSide | null;
  strategyScore: number; // 0..100
  calibratedProbability: number; // 0..100
  riskReward: number;
  mandatoryPassed: boolean;
  hasDataUnavailable: boolean;
  eligibleForProposal: boolean;
  blockReasons: string[];
  gates: GateResult[];
  evaluatedAt: number;
  fibEntryPrice: number | null;
  suggestedSymbol: string | null;
  suggestedStrike: number | null;
  suggestedEntry: number | null;
  suggestedSl: number | null;
  suggestedTarget: number | null;
  suggestedLots: number;
  estimatedCapital: number;
  estimatedRisk: number;
}

export interface AIExplanation {
  provider: 'gemini-helium' | 'ollama-local' | 'groq' | 'deterministic-fallback';
  detected: string;
  directionalRationale: string;
  supportingIndicators: string[];
  disagreeingIndicators: string[];
  invalidationTriggers: string[];
  missingData: string[];
  recommendation: 'TRADE' | 'NO TRADE';
  latencyMs: number;
  promptVersion: string;
  validated: boolean;
  createdAt: number;
}

export interface TradeProposal {
  id: string;
  idempotencyKey: string;
  instrumentId: InstrumentId;
  symbol: string;
  side: OptionSide;
  strike: number | null;
  lots: number;
  lotSize: number;
  qty: number;
  entryPrice: number;
  fibLimitPrice: number | null;
  stopLoss: number;
  target: number;
  riskAmount: number;
  capitalRequired: number;
  strategyScore: number;
  calibratedProbability: number;
  riskReward: number;
  status: ProposalStatus;
  reason: string;
  badge: DataBadge;
  createdAt: number;
  expiresAt: number; // 60s proposal TTL
  fibExpiresAt: number; // 20s Gate 15 Fib window
  aiExplanation: AIExplanation | null;
  gateSnapshot: GateResult[];
}

export interface CostBreakdown {
  brokerage: number;
  sttOrCtt: number;
  exchangeCharges: number;
  sebiFee: number;
  stampDuty: number;
  gst: number;
  slippage: number;
  totalCosts: number;
}

export interface PaperOrder {
  id: string;
  idempotencyKey: string;
  proposalId: string | null;
  instrumentId: InstrumentId;
  symbol: string;
  side: OptionSide;
  action: 'BUY' | 'SELL';
  lots: number;
  qty: number;
  orderPrice: number;
  fillPrice: number;
  status: 'PENDING' | 'FILLED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';
  reason: string;
  costs: CostBreakdown;
  badge: DataBadge;
  createdAt: number;
}

export interface Position {
  id: string;
  orderId: string;
  instrumentId: InstrumentId;
  symbol: string;
  side: OptionSide;
  lots: number;
  qty: number;
  entryPrice: number;
  currentPrice: number;
  stopLoss: number;
  initialStopLoss: number;
  target: number;
  trailingEnabled: boolean;
  trailingStep: number;
  realizedPnl: number;
  unrealizedPnl: number;
  costsPaid: number;
  status: 'OPEN' | 'CLOSED';
  exitReason: string | null;
  badge: DataBadge;
  openedAt: number;
  closedAt: number | null;
}

export interface RiskRulesConfig {
  maxTradesPerDay: number; // hard ceiling 3
  maxRiskPerTrade: number; // hard ceiling 500
  maxDailyLoss: number; // hard ceiling 2200
  maxOpenPositions: number; // hard ceiling 2
  maxCapitalPerTrade: number; // hard ceiling 25000
  dailyProfitTarget: number; // 1500 lock on realized PnL
  dailyStretchTarget: number; // 3000 stretch
  consecutiveLossCap: number;
  minStrategyScore: number; // 88
  minProbability: number; // 70
  minAdx: number; // 22
  rsiBullMin: number; // 55
  rsiBullMax: number; // 68
  rsiBearMin: number; // 32
  rsiBearMax: number; // 45
  pcrBullMin: number; // 1.05
  pcrBullMax: number; // 1.45
  pcrBearMin: number; // 0.60
  pcrBearMax: number; // 0.90
  maxSpreadPct: number; // 0.15
  depthImbalanceRatio: number; // 1.3
  proposalTtlSeconds: number; // 60
  fibWindowSeconds: number; // 20
  slippageBps: number; // 6 bps
  eiaBlackoutEnabled: boolean;
  crudeMaxWinningTradesPerSession: number; // 1
  customRules: {
    id: string;
    naturalText: string;
    jsonConstraint: Record<string, unknown>;
    active: boolean;
    createdAt: number;
  }[];
}

export interface AccountState {
  startingCapital: number;
  availableBalance: number;
  investedAmount: number;
  realizedDailyPnl: number;
  unrealizedPnl: number;
  cumulativePnl: number;
  tradesToday: number;
  tradesRemaining: number;
  openPositionsCount: number;
  consecutiveLosses: number;
  dailyProfitLockActive: boolean;
  dailyLossLockActive: boolean;
  killSwitchActive: boolean;
  crudeWinningTradesToday: number;
  tradingDateIst: string;
  equityCurve: {time: string; equity: number; pnl: number}[];
  badge: DataBadge;
}

export interface OvernightReport {
  id: string;
  sessionDate: string;
  gapScenario: 'GAP_UP' | 'GAP_DOWN' | 'FLAT' | 'UNVERIFIED';
  bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  confidenceScore: number;
  keySupports: number[];
  keyResistances: number[];
  ceTrigger: string;
  peTrigger: string;
  noTradeConditions: string[];
  eventRisks: string[];
  missingDataFlags: string[];
  conflictingDataFlags: string[];
  summary: string;
  provider: string;
  badge: DataBadge;
  createdAt: number;
}

export interface MorningConfirmationRecord {
  id: string;
  date: string;
  predictedScenario: string;
  actualOpening: string;
  orbConfirmed: boolean;
  vwapAligned: boolean;
  emaAligned: boolean;
  vixOk: boolean;
  optionLiquidityOk: boolean;
  outcomeMatch: 'MATCH' | 'PARTIAL' | 'MISMATCH' | 'PENDING';
  notes: string;
  createdAt: number;
}

export interface ModelVersion {
  id: string;
  name: string;
  role: 'CHAMPION' | 'CHALLENGER' | 'SHADOW';
  regimeFocus: string;
  sampleTrades: number;
  expectancy: number;
  profitFactor: number;
  maxDrawdown: number;
  brierScore: number;
  winRatePct: number;
  driftAlert: boolean;
  statusNote: string;
  updatedAt: number;
}

export interface BacktestResult {
  id: string;
  instrumentId: InstrumentId;
  regimeFilter: string;
  startDate: string;
  endDate: string;
  tradesCount: number;
  winRatePct: number;
  netPnl: number;
  grossPnl: number;
  totalCosts: number;
  expectancy: number;
  profitFactor: number;
  maxDrawdown: number;
  sharpeRatio: number;
  avgRMultiple: number;
  equityCurve: {step: number; equity: number; drawdown: number}[];
  regimeBreakdown: {regime: string; trades: number; winRate: number; netPnl: number}[];
  parameterSensitivity: {label: string; pf: number; expectancy: number; trades: number}[];
  disclosures: string[];
  createdAt: number;
}

export interface AuditLogEntry {
  id: number;
  timestamp: string;
  category: 'STARTUP' | 'AUTH' | 'FEED' | 'GATE' | 'PROPOSAL' | 'ORDER' | 'POSITION' | 'RISK' | 'AI' | 'MODEL' | 'SYSTEM';
  severity: 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';
  actor: string;
  action: string;
  details: string;
  prevHash: string;
  rowHash: string;
}

export interface EiaBlackoutWindow {
  id: string;
  title: string;
  dayLabel: string;
  startIst: string;
  endIst: string;
  enabled: boolean;
}

export interface SignalMessage {
  id: string;
  instrumentId: InstrumentId;
  symbol: string;
  side: 'BUY CE' | 'BUY PE' | 'LONG' | 'SHORT' | 'EXIT' | 'ALERT';
  entryPrice: number | null;
  stopLoss: number | null;
  target: number | null;
  score: number | null;
  probability: number | null;
  source: 'APEX_ENGINE' | 'CUSTOM_INDICATOR' | 'MANUAL';
  reason: string;
  badge: DataBadge;
  telegramStatus: 'SENT' | 'NOT_CONFIGURED' | 'SKIPPED' | 'FAILED';
  telegramDetail: string;
  isRead: boolean;
  createdAt: number;
}

export type CustomIndicatorFormula =
  | 'EMA'
  | 'SMA'
  | 'BOLLINGER_MID'
  | 'DONCHIAN_MID'
  | 'SUPERTREND'
  | 'VWAP_OFFSET';

export interface CustomIndicatorConfig {
  id: string;
  name: string;
  formula: CustomIndicatorFormula;
  period: number;
  multiplier: number;
  color: string;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  enabled: boolean;
  signalRule: 'NONE' | 'CROSS_ABOVE_PRICE' | 'CROSS_BELOW_PRICE';
  createdAt: number;
}

export type SwingSignalStatus = 'PENDING' | 'APPROVED' | 'DISMISSED' | 'CLOSED';

export type SwingRecommendation =
  | 'WAIT_ENTRY'
  | 'HOLD'
  | 'TRAIL_SL'
  | 'BOOK_PARTIAL'
  | 'EXIT_RISK'
  | 'TARGET_REACHED';

export interface SwingPositionAnalysis {
  status: 'BEFORE_ENTRY' | 'IN_PROFIT' | 'IN_LOSS' | 'NEAR_TARGET' | 'NEAR_SL';
  unrealizedPnl: number;
  unrealizedPct: number;
  distToTargetPct: number;
  distToSlPct: number;
  progressToTargetPct: number; // 0..100
  trendBias: 'BULLISH' | 'NEUTRAL' | 'BEARISH';
  rsi: number;
  ema9: number;
  ema21: number;
  recommendation: SwingRecommendation;
  summary: string;
  updatedAt: number;
}

export interface SwingStockSignal {
  id: string;
  symbol: string;
  companyName: string;
  exchange: 'NSE' | 'BSE';
  sector: string;
  action: 'BUY';
  status: SwingSignalStatus;
  entryPrice: number;
  currentPrice: number;
  stopLoss: number;
  target: number;
  qty: number;
  capitalRequired: number;
  expectedGainPct: number;
  maxLossInr: number;
  riskReward: number;
  holdingDays: string;
  confidence: number;
  score: number;
  rsi: number;
  ema9: number;
  ema21: number;
  adx: number;
  volumeSurgeX: number;
  rationale: string;
  keyLevels: {support: number; resistance: number; fibPullback: number};
  candles: Candle[];
  positionAnalysis: SwingPositionAnalysis;
  orderId: string | null;
  realizedPnl: number | null;
  costsPaid: number;
  badge: DataBadge;
  telegramStatus: 'SENT' | 'NOT_CONFIGURED' | 'SKIPPED' | 'FAILED';
  telegramDetail: string;
  createdAt: number;
  updatedAt: number;
}

export interface MonthlyProfitPrediction {
  conservativeInr: number;
  baseInr: number;
  optimisticInr: number;
  conservativePct: number;
  basePct: number;
  optimisticPct: number;
  projectedWinRatePct: number;
  avgRiskReward: number;
  expectedTradesPerMonth: number;
  capitalAllocatedInr: number;
  activeSwingCapitalInr: number;
  monthlyBreakdown: {
    label: string;
    conservative: number;
    base: number;
    optimistic: number;
  }[];
  factors: string[];
  rationale: string;
  disclaimer: string;
  provider: 'gemini-helium' | 'python-quant-v1' | 'deterministic-quant';
  badge: DataBadge;
  generatedAt: number;
}

export interface TerminalBootstrap {
  user: {id: number; email: string; role: string};
  account: AccountState;
  rules: RiskRulesConfig;
  market: MarketOverview;
  evaluations: Record<InstrumentId, ApexEvaluation>;
  proposals: TradeProposal[];
  orders: PaperOrder[];
  positions: Position[];
  overnightReport: OvernightReport | null;
  morningLogs: MorningConfirmationRecord[];
  models: ModelVersion[];
  backtests: BacktestResult[];
  eiaBlackouts: EiaBlackoutWindow[];
  signals: SignalMessage[];
  unreadSignals: number;
  telegramConfigured: boolean;
  customIndicators: CustomIndicatorConfig[];
  swingSignals: SwingStockSignal[];
  pendingSwingCount: number;
  monthlyPrediction: MonthlyProfitPrediction | null;
  systemHealth: {
    backend: 'HEALTHY';
    database: 'SQLITE_WAL_READY';
    pythonBackend?: 'RUNNING' | 'UNAVAILABLE';
    pythonVersion?: string | null;
    upstoxFeed: 'CONNECTED' | 'UNAVAILABLE';
    geminiAi: 'CONFIGURED' | 'FALLBACK_ONLY';
    telegramAlerts: 'CONFIGURED' | 'ENV_NOT_SET';
    ollamaLocal: 'NOT_DETECTED_CLOUD_HOST';
    groqCloud: 'NOT_CONFIGURED';
    uptimeSeconds: number;
    memoryMb: number;
  };
}


