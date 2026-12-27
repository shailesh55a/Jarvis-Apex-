import type {
  Candle,
  HoldingRecord,
  IndicatorSnapshot,
  Instrument,
  JournalTrade,
  Moneyness,
  OptionStrikeRow,
  OptionType,
  OrderCharges,
  OrderSide,
  PayoffPoint,
  PositionRecord,
  PreTradeRiskResult,
  ProductType,
  RiskConfig,
  StrategyLeg,
  StrategyMetrics,
  WalletState,
} from '../types/trading';

/**
 * Formats a number in the Indian numbering system (e.g., 1,00,000.00).
 */
export function formatINR(value: number, options?: { decimals?: number; showSymbol?: boolean; showSign?: boolean }): string {
  const decimals = options?.decimals ?? 2;
  const showSymbol = options?.showSymbol ?? true;
  const showSign = options?.showSign ?? false;
  const abs = Math.abs(Number.isFinite(value) ? value : 0);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  const sign = value < 0 ? '-' : showSign && value > 0 ? '+' : '';
  return `${sign}${showSymbol ? '₹' : ''}${formatted}`;
}

export function formatCompactINR(value: number, showSymbol = true): string {
  const abs = Math.abs(Number.isFinite(value) ? value : 0);
  const sign = value < 0 ? '-' : '';
  const sym = showSymbol ? '₹' : '';
  if (abs >= 1e7) return `${sign}${sym}${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}${sym}${(abs / 1e5).toFixed(2)} L`;
  if (abs >= 1e3) return `${sign}${sym}${(abs / 1e3).toFixed(1)} K`;
  return `${sign}${sym}${abs.toFixed(0)}`;
}

export function formatQty(value: number): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(value));
}

export function formatOI(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e7) return `${(value / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${(value / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return `${Math.round(value)}`;
}

export function formatIST(timestampMs: number, includeSeconds = false): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: includeSeconds ? '2-digit' : undefined,
    hour12: true,
  }).format(new Date(timestampMs));
}

export function formatISTDate(timestampMs: number): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(timestampMs));
}

// ---------- Technical Indicators (Pure Functions) ----------

export function calcEMA(values: number[], period: number): (number | null)[] {
  if (period <= 0 || values.length === 0) return [];
  const k = 2 / (period + 1);
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return out;

  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let ema = sum / period;
  out[period - 1] = Number(ema.toFixed(2));

  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = Number(ema.toFixed(2));
  }
  return out;
}

export function calcVWAP(candles: Candle[]): (number | null)[] {
  const out: (number | null)[] = [];
  let cumPV = 0;
  let cumVol = 0;
  for (const c of candles) {
    const typical = (c.high + c.low + c.close) / 3;
    const vol = Math.max(c.volume, 1);
    cumPV += typical * vol;
    cumVol += vol;
    out.push(Number((cumPV / cumVol).toFixed(2)));
  }
  return out;
}

export function calcRSI(values: number[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length <= period) return out;

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  out[period] = avgLoss === 0 ? 100 : Number((100 - 100 / (1 + avgGain / avgLoss)).toFixed(2));

  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : Number((100 - 100 / (1 + avgGain / avgLoss)).toFixed(2));
  }
  return out;
}

export interface MacdPoint {
  macd: number | null;
  signal: number | null;
  histogram: number | null;
}

export function calcMACD(values: number[], fast = 12, slow = 26, signalPeriod = 9): MacdPoint[] {
  const emaFast = calcEMA(values, fast);
  const emaSlow = calcEMA(values, slow);
  const macdLine: (number | null)[] = values.map((_, i) => {
    const f = emaFast[i];
    const s = emaSlow[i];
    if (f === null || s === null) return null;
    return Number((f - s).toFixed(2));
  });

  const validMacdValues: number[] = [];
  const validIndices: number[] = [];
  macdLine.forEach((v, i) => {
    if (v !== null) {
      validMacdValues.push(v);
      validIndices.push(i);
    }
  });

  const signalFromValid = calcEMA(validMacdValues, signalPeriod);
  const signalLine: (number | null)[] = new Array(values.length).fill(null);
  validIndices.forEach((origIdx, k) => {
    signalLine[origIdx] = signalFromValid[k] ?? null;
  });

  return values.map((_, i) => {
    const m = macdLine[i];
    const s = signalLine[i];
    return {
      macd: m,
      signal: s,
      histogram: m !== null && s !== null ? Number((m - s).toFixed(2)) : null,
    };
  });
}

export function calcSupportResistance(candles: Candle[], lookback = 20): { support: number | null; resistance: number | null } {
  if (candles.length === 0) return { support: null, resistance: null };
  const slice = candles.slice(-Math.min(lookback, candles.length));
  let support = Infinity;
  let resistance = -Infinity;
  for (const c of slice) {
    if (c.low < support) support = c.low;
    if (c.high > resistance) resistance = c.high;
  }
  return {
    support: Number.isFinite(support) ? Number(support.toFixed(2)) : null,
    resistance: Number.isFinite(resistance) ? Number(resistance.toFixed(2)) : null,
  };
}

export function buildIndicatorSnapshot(candles: Candle[]): IndicatorSnapshot {
  const closes = candles.map((c) => c.close);
  const ema9Arr = calcEMA(closes, 9);
  const ema21Arr = calcEMA(closes, 21);
  const vwapArr = calcVWAP(candles);
  const rsiArr = calcRSI(closes, 14);
  const macdArr = calcMACD(closes);
  const sr = calcSupportResistance(candles, 25);
  const last = candles.length - 1;
  const lastMacd = last >= 0 ? macdArr[last] : null;
  return {
    ema9: last >= 0 ? ema9Arr[last] ?? null : null,
    ema21: last >= 0 ? ema21Arr[last] ?? null : null,
    vwap: last >= 0 ? vwapArr[last] ?? null : null,
    rsi14: last >= 0 ? rsiArr[last] ?? null : null,
    macd:
      lastMacd && lastMacd.macd !== null && lastMacd.signal !== null && lastMacd.histogram !== null
        ? { macd: lastMacd.macd, signal: lastMacd.signal, histogram: lastMacd.histogram }
        : null,
    support: sr.support,
    resistance: sr.resistance,
  };
}

// ---------- Option Chain Analytics (Pure Functions) ----------

export function getMoneyness(strike: number, spot: number, type: OptionType, atmTolerance = 25): Moneyness {
  if (Math.abs(strike - spot) <= atmTolerance) return 'ATM';
  if (type === 'CE') return strike < spot ? 'ITM' : 'OTM';
  return strike > spot ? 'ITM' : 'OTM';
}

export function calcPCR(callOi: number, putOi: number): number {
  if (callOi <= 0) return 0;
  return Number((putOi / callOi).toFixed(2));
}

export function calcMaxPain(rows: Pick<OptionStrikeRow, 'strike' | 'callOi' | 'putOi'>[]): number {
  if (rows.length === 0) return 0;
  let bestStrike = rows[0].strike;
  let minTotalPain = Infinity;

  for (const candidate of rows) {
    const expiryPrice = candidate.strike;
    let totalPain = 0;
    for (const r of rows) {
      if (expiryPrice > r.strike) {
        totalPain += (expiryPrice - r.strike) * r.callOi;
      }
      if (expiryPrice < r.strike) {
        totalPain += (r.strike - expiryPrice) * r.putOi;
      }
    }
    if (totalPain < minTotalPain) {
      minTotalPain = totalPain;
      bestStrike = expiryPrice;
    }
  }
  return bestStrike;
}

// ---------- Strategy Payoff Builder (Pure Functions) ----------

export function calcLegPayoff(leg: StrategyLeg, expiryPrice: number, lotSize: number): number {
  const intrinsic =
    leg.type === 'CE' ? Math.max(0, expiryPrice - leg.strike) : Math.max(0, leg.strike - expiryPrice);
  const qty = leg.lots * lotSize;
  if (leg.side === 'BUY') {
    return (intrinsic - leg.premium) * qty;
  }
  return (leg.premium - intrinsic) * qty;
}

export function calcPayoffCurve(legs: StrategyLeg[], spot: number, lotSize: number, steps = 48): PayoffPoint[] {
  if (legs.length === 0) return [];
  const strikes = legs.map((l) => l.strike);
  const minStrike = Math.min(...strikes, spot);
  const maxStrike = Math.max(...strikes, spot);
  const span = Math.max(maxStrike - minStrike, spot * 0.04, 400);
  const start = Math.max(0, Math.floor((minStrike - span * 0.55) / 10) * 10);
  const end = Math.ceil((maxStrike + span * 0.55) / 10) * 10;
  const step = (end - start) / steps;

  const points: PayoffPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const price = Math.round(start + i * step);
    const pnl = legs.reduce((sum, leg) => sum + calcLegPayoff(leg, price, lotSize), 0);
    points.push({ price, pnl: Math.round(pnl) });
  }
  return points;
}

export function calcStrategyMetrics(legs: StrategyLeg[], spot: number, lotSize: number): StrategyMetrics {
  if (legs.length === 0) {
    return {
      maxProfit: 0,
      maxLoss: 0,
      breakevens: [],
      netCredit: 0,
      marginEstimate: 0,
      riskReward: '—',
      points: [],
    };
  }

  const points = calcPayoffCurve(legs, spot, lotSize, 60);
  const netCredit = legs.reduce(
    (acc, leg) => acc + (leg.side === 'SELL' ? leg.premium : -leg.premium) * leg.lots * lotSize,
    0,
  );

  // Detect tail slopes at extreme high & extreme low prices
  const slopeHigh = legs.reduce((s, leg) => {
    if (leg.type !== 'CE') return s;
    return s + (leg.side === 'BUY' ? 1 : -1) * leg.lots * lotSize;
  }, 0);
  const slopeLow = legs.reduce((s, leg) => {
    if (leg.type !== 'PE') return s;
    return s + (leg.side === 'BUY' ? -1 : 1) * leg.lots * lotSize;
  }, 0);

  const pnls = points.map((p) => p.pnl);
  const sampleMax = Math.max(...pnls);
  const sampleMin = Math.min(...pnls);

  const maxProfit: number | 'UNLIMITED' = slopeHigh > 0 ? 'UNLIMITED' : Math.round(sampleMax);
  const maxLoss: number | 'UNLIMITED' = slopeHigh < 0 || slopeLow > 0 ? 'UNLIMITED' : Math.round(Math.min(0, sampleMin));

  // Linearly interpolate breakevens where P&L crosses zero
  const breakevens: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if ((a.pnl < 0 && b.pnl > 0) || (a.pnl > 0 && b.pnl < 0)) {
      const ratio = Math.abs(a.pnl) / (Math.abs(a.pnl) + Math.abs(b.pnl));
      breakevens.push(Math.round(a.price + (b.price - a.price) * ratio));
    } else if (a.pnl === 0 && (i === 1 || points[i - 2].pnl !== 0)) {
      breakevens.push(a.price);
    }
  }

  // Approximate margin: sell legs require base SPAN margin; hedged spreads get offset
  const sellLots = legs.filter((l) => l.side === 'SELL').reduce((s, l) => s + l.lots, 0);
  const buyLots = legs.filter((l) => l.side === 'BUY').reduce((s, l) => s + l.lots, 0);
  const debitCost = Math.max(0, -netCredit);
  const hedgedOffset = Math.min(sellLots, buyLots);
  const nakedSell = Math.max(0, sellLots - buyLots);
  const marginEstimate = Math.round(
    sellLots === 0 ? debitCost : nakedSell * spot * lotSize * 0.14 + hedgedOffset * Math.max(25000, spot * lotSize * 0.04) + Math.abs(Math.min(0, netCredit)),
  );

  const riskReward =
    maxProfit === 'UNLIMITED'
      ? '∞ : 1'
      : maxLoss === 'UNLIMITED'
        ? '1 : ∞'
        : Math.abs(maxLoss) > 0
          ? `1 : ${(maxProfit / Math.abs(maxLoss)).toFixed(2)}`
          : '—';

  return {
    maxProfit,
    maxLoss,
    breakevens: Array.from(new Set(breakevens)),
    netCredit: Math.round(netCredit),
    marginEstimate,
    riskReward,
    points,
  };
}

// ---------- Order Charges & Margin (Pure Functions) ----------

export function calcOrderCharges(params: {
  price: number;
  qty: number;
  side: OrderSide;
  product: ProductType;
  isOption?: boolean;
}): OrderCharges {
  const turnover = Math.max(0, params.price * params.qty);
  const brokerage = params.isOption
    ? 20
    : params.product === 'DELIVERY'
      ? 0
      : Math.min(20, turnover * 0.0003);
  const stt = params.isOption
    ? params.side === 'SELL'
      ? turnover * 0.000625
      : 0
    : params.product === 'DELIVERY'
      ? turnover * 0.001
      : params.side === 'SELL'
        ? turnover * 0.00025
        : 0;
  const exchangeTx = params.isOption ? turnover * 0.0005 : turnover * 0.0000345;
  const sebi = turnover * 0.000001;
  const gst = (brokerage + exchangeTx + sebi) * 0.18;
  const stampDuty = params.side === 'BUY' ? (params.isOption ? turnover * 0.00003 : turnover * (params.product === 'DELIVERY' ? 0.00015 : 0.00003)) : 0;
  const total = brokerage + stt + exchangeTx + gst + sebi + stampDuty;

  const round2 = (n: number) => Number(n.toFixed(2));
  return {
    brokerage: round2(brokerage),
    stt: round2(stt),
    exchangeTx: round2(exchangeTx),
    gst: round2(gst),
    sebi: round2(sebi),
    stampDuty: round2(stampDuty),
    total: round2(total),
  };
}

export function calcMarginRequired(params: {
  price: number;
  qty: number;
  side: OrderSide;
  product: ProductType;
  isOption?: boolean;
}): number {
  const notional = Math.max(0, params.price * params.qty);
  if (params.isOption) {
    return params.side === 'BUY' ? Number(notional.toFixed(2)) : Number((notional * 4.5 + 35000).toFixed(2));
  }
  return params.product === 'DELIVERY' ? Number(notional.toFixed(2)) : Number((notional * 0.2).toFixed(2));
}

// ---------- Portfolio & Journal Math (Pure Functions) ----------

export function calcPositionPnl(pos: Pick<PositionRecord, 'side' | 'qty' | 'avgPrice' | 'ltp' | 'prevClose' | 'realizedPnl'>): {
  unrealizedPnl: number;
  totalPnl: number;
  dayPnl: number;
  pnlPct: number;
} {
  const mult = pos.side === 'BUY' ? 1 : -1;
  const unrealizedPnl = (pos.ltp - pos.avgPrice) * pos.qty * mult;
  const dayPnl = (pos.ltp - (pos.prevClose || pos.avgPrice)) * pos.qty * mult;
  const cost = Math.max(1, pos.avgPrice * pos.qty);
  return {
    unrealizedPnl: Number(unrealizedPnl.toFixed(2)),
    totalPnl: Number((unrealizedPnl + pos.realizedPnl).toFixed(2)),
    dayPnl: Number(dayPnl.toFixed(2)),
    pnlPct: Number(((unrealizedPnl / cost) * 100).toFixed(2)),
  };
}

export function calcHoldingsMetrics(holdings: HoldingRecord[]): {
  invested: number;
  currentValue: number;
  totalReturns: number;
  totalReturnsPct: number;
  dayReturns: number;
  sectorAllocation: { sector: string; value: number; pct: number }[];
} {
  let invested = 0;
  let currentValue = 0;
  let dayReturns = 0;
  const sectorMap = new Map<string, number>();

  for (const h of holdings) {
    const inv = h.avgPrice * h.qty;
    const cur = h.ltp * h.qty;
    invested += inv;
    currentValue += cur;
    dayReturns += (h.ltp - h.prevClose) * h.qty;
    sectorMap.set(h.sector, (sectorMap.get(h.sector) ?? 0) + cur);
  }

  const totalReturns = currentValue - invested;
  const totalReturnsPct = invested > 0 ? (totalReturns / invested) * 100 : 0;
  const sectorAllocation = Array.from(sectorMap.entries())
    .map(([sector, value]) => ({
      sector,
      value: Number(value.toFixed(2)),
      pct: currentValue > 0 ? Number(((value / currentValue) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.value - a.value);

  return {
    invested: Number(invested.toFixed(2)),
    currentValue: Number(currentValue.toFixed(2)),
    totalReturns: Number(totalReturns.toFixed(2)),
    totalReturnsPct: Number(totalReturnsPct.toFixed(2)),
    dayReturns: Number(dayReturns.toFixed(2)),
    sectorAllocation,
  };
}

export interface JournalStats {
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  avgWin: number;
  avgLoss: number;
  netPnl: number;
  expectancy: number;
  profitFactor: number | null;
  recurringMistakes: { tag: string; count: number; label: string }[];
}

const MISTAKE_LABELS: Record<string, string> = {
  NO_SL: 'Missing stop-loss',
  OVERTRADED: 'Overtrading beyond plan',
  EARLY_EXIT: 'Exited winner too early',
  FOMO_ENTRY: 'Chased breakout (FOMO)',
  AVERAGED_DOWN: 'Averaged down losing trade',
};

export function calcJournalStats(trades: JournalTrade[]): JournalStats {
  if (trades.length === 0) {
    return {
      totalTrades: 0,
      wins: 0,
      losses: 0,
      winRatePct: 0,
      avgWin: 0,
      avgLoss: 0,
      netPnl: 0,
      expectancy: 0,
      profitFactor: null,
      recurringMistakes: [],
    };
  }

  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl < 0);
  const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  const avgWin = wins.length > 0 ? grossWin / wins.length : 0;
  const avgLoss = losses.length > 0 ? grossLoss / losses.length : 0;
  const winRate = wins.length / trades.length;
  const netPnl = trades.reduce((s, t) => s + t.pnl, 0);
  const expectancy = winRate * avgWin - (1 - winRate) * avgLoss;

  const mistakeMap = new Map<string, number>();
  for (const t of trades) {
    if (t.mistakeTag) {
      mistakeMap.set(t.mistakeTag, (mistakeMap.get(t.mistakeTag) ?? 0) + 1);
    }
  }
  const recurringMistakes = Array.from(mistakeMap.entries())
    .map(([tag, count]) => ({ tag, count, label: MISTAKE_LABELS[tag] ?? tag }))
    .sort((a, b) => b.count - a.count);

  return {
    totalTrades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRatePct: Number((winRate * 100).toFixed(1)),
    avgWin: Number(avgWin.toFixed(2)),
    avgLoss: Number(avgLoss.toFixed(2)),
    netPnl: Number(netPnl.toFixed(2)),
    expectancy: Number(expectancy.toFixed(2)),
    profitFactor: grossLoss > 0 ? Number((grossWin / grossLoss).toFixed(2)) : null,
    recurringMistakes,
  };
}

// ---------- Pre-Trade Risk Check (Pure Function) ----------

export function evaluatePreTradeRisk(params: {
  instrument?: Pick<Instrument, 'symbol' | 'isExpiryToday' | 'kind'>;
  side: OrderSide;
  price: number;
  qty: number;
  stopLoss?: number;
  marginRequired: number;
  wallet: WalletState;
  risk: RiskConfig;
  unrealizedDailyPnl: number;
  nowMs?: number;
}): PreTradeRiskResult {
  const now = params.nowMs ?? Date.now();
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (params.risk.killSwitchActive) {
    blockers.push('Kill switch is ACTIVE. Turn it off in Risk Controls to place paper orders.');
  }

  if (params.risk.cooldownUntil && params.risk.cooldownUntil > now) {
    const minsLeft = Math.max(1, Math.ceil((params.risk.cooldownUntil - now) / 60000));
    blockers.push(`Cooldown active after consecutive losses (${minsLeft}m left).`);
  }

  const combinedDailyPnl = params.risk.dailyRealizedPnl + params.unrealizedDailyPnl;
  if (combinedDailyPnl <= -Math.abs(params.risk.dailyLossLimit)) {
    blockers.push(`Daily loss limit reached (${formatINR(combinedDailyPnl, { decimals: 0 })} vs -${formatINR(params.risk.dailyLossLimit, { decimals: 0 })}).`);
  }

  if (params.risk.tradesToday >= params.risk.maxTradesPerDay) {
    blockers.push(`Max trades per day reached (${params.risk.tradesToday}/${params.risk.maxTradesPerDay}).`);
  }

  if (params.marginRequired > params.wallet.availableCash) {
    blockers.push(`Insufficient virtual funds. Need ${formatINR(params.marginRequired)}, available ${formatINR(params.wallet.availableCash)}.`);
  }

  const totalCapital = Math.max(1, params.wallet.availableCash + params.wallet.usedMargin);
  const positionValue = Number((params.price * params.qty).toFixed(2));
  const pctOfCapital = Number(((params.marginRequired / totalCapital) * 100).toFixed(1));

  if (pctOfCapital > params.risk.defaultCapitalPctLimit) {
    warnings.push(`Margin uses ${pctOfCapital}% of virtual capital (guideline: ≤${params.risk.defaultCapitalPctLimit}%).`);
  }

  const missingStopLoss = params.stopLoss === undefined || params.stopLoss <= 0;
  let estimatedMaxLoss: number | null = null;
  if (missingStopLoss) {
    warnings.push('No stop-loss set. Downside is not capped.');
  } else if (params.stopLoss) {
    const slDiff = params.side === 'BUY' ? params.price - params.stopLoss : params.stopLoss - params.price;
    if (slDiff <= 0) {
      warnings.push(
        params.side === 'BUY'
          ? 'Stop-loss is at or above entry price for a BUY order.'
          : 'Stop-loss is at or below entry price for a SELL order.',
      );
    } else {
      estimatedMaxLoss = Number((slDiff * params.qty).toFixed(2));
      const remainingLossBudget = Math.max(0, params.risk.dailyLossLimit + combinedDailyPnl);
      if (estimatedMaxLoss > remainingLossBudget) {
        warnings.push(
          `Estimated SL loss (${formatINR(estimatedMaxLoss, { decimals: 0 })}) exceeds remaining daily loss buffer (${formatINR(remainingLossBudget, { decimals: 0 })}).`,
        );
      }
    }
  }

  const isExpiryDay = Boolean(params.instrument?.isExpiryToday);
  if (isExpiryDay) {
    warnings.push('Expiry day: options decay faster and volatility can spike sharply.');
  }

  return {
    allowed: blockers.length === 0,
    blockers,
    warnings,
    positionValue,
    estimatedMaxLoss,
    pctOfCapital,
    missingStopLoss,
    isExpiryDay,
  };
}

// ---------- Natural-Language Screener (Pure Function) ----------

export function runNlScreener(query: string, instruments: Instrument[]): { matches: Instrument[]; explanation: string } {
  const q = query.trim().toLowerCase();
  const equities = instruments.filter((i) => i.kind === 'EQUITY');
  if (!q) {
    return { matches: equities.slice(0, 6), explanation: 'Showing default NSE large-cap universe.' };
  }

  let matches = [...equities];
  const filtersApplied: string[] = [];

  if (q.includes('gainer') || q.includes('up') || q.includes('green') || q.includes('bull')) {
    matches = matches.filter((i) => i.dayChangePct > 0).sort((a, b) => b.dayChangePct - a.dayChangePct);
    filtersApplied.push('positive day change');
  } else if (q.includes('loser') || q.includes('down') || q.includes('red') || q.includes('bear')) {
    matches = matches.filter((i) => i.dayChangePct < 0).sort((a, b) => a.dayChangePct - b.dayChangePct);
    filtersApplied.push('negative day change');
  }

  const sectorKeywords = ['bank', 'it', 'auto', 'pharma', 'energy', 'fmcg', 'metal', 'telecom', 'finance', 'infra'];
  const hitSector = sectorKeywords.find((kw) => q.includes(kw));
  if (hitSector) {
    matches = matches.filter((i) => i.sector.toLowerCase().includes(hitSector));
    filtersApplied.push(`sector matches "${hitSector}"`);
  }

  if (q.includes('52w') || q.includes('high') || q.includes('breakout')) {
    matches = matches.filter((i) => i.ltp >= i.high52W * 0.96);
    filtersApplied.push('within 4% of 52W high');
  }

  const underMatch = q.match(/(?:under|below|<)\s*(?:₹|rs\.?)?\s*(\d{2,5})/);
  if (underMatch) {
    const cap = Number(underMatch[1]);
    matches = matches.filter((i) => i.ltp <= cap);
    filtersApplied.push(`price ≤ ₹${cap}`);
  }

  const aboveMatch = q.match(/(?:above|over|>)\s*(?:₹|rs\.?)?\s*(\d{2,5})/);
  if (aboveMatch) {
    const floor = Number(aboveMatch[1]);
    matches = matches.filter((i) => i.ltp >= floor);
    filtersApplied.push(`price ≥ ₹${floor}`);
  }

  const peMatch = q.match(/pe\s*(?:under|below|<)\s*(\d{1,3})/);
  if (peMatch) {
    const maxPe = Number(peMatch[1]);
    matches = matches.filter((i) => i.peRatio !== undefined && i.peRatio <= maxPe);
    filtersApplied.push(`P/E ≤ ${maxPe}`);
  }

  if (q.includes('high volume') || q.includes('active')) {
    matches = matches.sort((a, b) => b.volume - a.volume).slice(0, 5);
    filtersApplied.push('highest volume');
  }

  if (filtersApplied.length === 0) {
    matches = matches.filter(
      (i) =>
        i.symbol.toLowerCase().includes(q) ||
        i.name.toLowerCase().includes(q) ||
        i.sector.toLowerCase().includes(q),
    );
    filtersApplied.push(`text match "${query.trim()}"`);
  }

  return {
    matches,
    explanation: `Filtered by: ${filtersApplied.join(', ')}. (${matches.length} found)`,
  };
}
