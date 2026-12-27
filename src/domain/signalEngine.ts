import { calcEMA, calcRSI } from './calculations';
import type {
  AutoSignal,
  Candle,
  Instrument,
  JournalTrade,
  NextDayPrediction,
} from '../types/trading';

export interface SimpleGlowSignalPoint {
  index: number;
  time: number;
  price: number;
  side: 'BUY' | 'SELL';
  label: string;
}

/**
 * Simple, low-clutter signal indicator:
 * - Single GREEN BUY signal + candle glow when fast EMA crosses above slow EMA with momentum confirmation.
 * - Single RED SELL signal + candle glow when fast EMA crosses below slow EMA.
 */
export function computeSimpleGlowSignals(
  candles: Candle[],
  fastPeriod = 5,
  slowPeriod = 13,
): {
  signals: SimpleGlowSignalPoint[];
  glowMap: Map<number, 'BUY' | 'SELL'>;
  latestBias: 'BUY' | 'SELL' | 'NEUTRAL';
} {
  const signals: SimpleGlowSignalPoint[] = [];
  const glowMap = new Map<number, 'BUY' | 'SELL'>();
  if (candles.length < Math.max(fastPeriod, slowPeriod) + 2) {
    return { signals, glowMap, latestBias: 'NEUTRAL' };
  }

  const closes = candles.map((c) => c.close);
  const fast = calcEMA(closes, fastPeriod);
  const slow = calcEMA(closes, slowPeriod);
  const rsi = calcRSI(closes, 14);

  let latestBias: 'BUY' | 'SELL' | 'NEUTRAL' = 'NEUTRAL';

  for (let i = 1; i < candles.length; i++) {
    const pf = fast[i - 1];
    const ps = slow[i - 1];
    const cf = fast[i];
    const cs = slow[i];
    if (pf === null || ps === null || cf === null || cs === null) continue;

    const r = rsi[i] ?? 50;
    if (pf <= ps && cf > cs && r >= 44) {
      signals.push({
        index: i,
        time: candles[i].time,
        price: candles[i].low,
        side: 'BUY',
        label: 'BUY',
      });
      glowMap.set(candles[i].time, 'BUY');
      latestBias = 'BUY';
    } else if (pf >= ps && cf < cs && r <= 58) {
      signals.push({
        index: i,
        time: candles[i].time,
        price: candles[i].high,
        side: 'SELL',
        label: 'SELL',
      });
      glowMap.set(candles[i].time, 'SELL');
      latestBias = 'SELL';
    } else {
      latestBias = cf > cs ? 'BUY' : cf < cs ? 'SELL' : 'NEUTRAL';
    }
  }

  return { signals, glowMap, latestBias };
}

export interface AdaptiveLearningSummary {
  dayStreak: number;
  accuracyPct: number;
  winRatePct: number;
  bestInstrument: string;
  avoidInstrument: string | null;
  slDisciplinePct: number;
  learnedBiasScore: number; // 0-100 calibrated readiness
  recommendedSlPoints: number;
  recommendedTargetPoints: number;
  rulesLearned: string[];
  honestNote: string;
}

/**
 * Deterministic self-learning loop from every closed trade.
 * Calibrates stop-loss points, confidence thresholds, and highlights recurring mistakes.
 * Never promises zero losses.
 */
export function computeAdaptiveLearning(journal: JournalTrade[]): AdaptiveLearningSummary {
  if (journal.length === 0) {
    return {
      dayStreak: 1,
      accuracyPct: 0,
      winRatePct: 0,
      bestInstrument: 'NIFTY 50',
      avoidInstrument: null,
      slDisciplinePct: 100,
      learnedBiasScore: 55,
      recommendedSlPoints: 10,
      recommendedTargetPoints: 15,
      rulesLearned: [
        'Default 2-lot, +15 pt target / -10 pt SL discipline active.',
        'Max 3 trades per day enforced to avoid overtrading.',
      ],
      honestNote:
        'No bot can guarantee zero losses. Each closed trade updates win rates and adjusts risk caution.',
    };
  }

  const wins = journal.filter((t) => t.pnl > 0);
  const losses = journal.filter((t) => t.pnl < 0);
  const winRatePct = Number(((wins.length / journal.length) * 100).toFixed(1));
  const slCount = journal.filter((t) => t.hadStopLoss).length;
  const slDisciplinePct = Number(((slCount / journal.length) * 100).toFixed(0));

  // Instrument performance map
  const bySym = new Map<string, { pnl: number; count: number }>();
  for (const t of journal) {
    const base = t.symbol.split(' ')[0] || t.symbol;
    const prev = bySym.get(base) ?? { pnl: 0, count: 0 };
    bySym.set(base, { pnl: prev.pnl + t.pnl, count: prev.count + 1 });
  }
  const ranked = Array.from(bySym.entries()).sort((a, b) => b[1].pnl - a[1].pnl);
  const bestInstrument = ranked[0]?.[0] ?? 'NIFTY 50';
  const worst = ranked[ranked.length - 1];
  const avoidInstrument = worst && worst[1].pnl < 0 ? worst[0] : null;

  // Count distinct trading days
  const uniqueDays = new Set(
    journal.map((t) => new Date(t.closedAt).toISOString().slice(0, 10)),
  ).size;

  // Adaptive SL: tighten slightly after recent loss streak or missing SL trades
  const recentLosses = journal.slice(0, 3).filter((t) => t.pnl < 0).length;
  const recommendedSlPoints = recentLosses >= 2 ? 7 : slDisciplinePct < 70 ? 8 : 10;
  const recommendedTargetPoints = 15;

  const noSlLosses = losses.filter((t) => !t.hadStopLoss).length;
  const rulesLearned: string[] = [];
  if (noSlLosses > 0) {
    rulesLearned.push(`Caught ${noSlLosses} losing trade(s) without stop-loss — auto-attaching SL ${recommendedSlPoints} pts on every signal.`);
  }
  if (avoidInstrument) {
    rulesLearned.push(`Lowered priority on ${avoidInstrument} after negative cumulative P&L.`);
  }
  rulesLearned.push(`Prioritizing ${bestInstrument} setups where historical accuracy is strongest.`);
  if (recentLosses >= 2) {
    rulesLearned.push('Tightened stop-loss to 7 pts after consecutive losses (recovery mode).');
  } else {
    rulesLearned.push('Holding +15 pt target / 2 lots discipline with max 3 trades/day.');
  }

  const learnedBiasScore = Math.min(92, Math.max(38, Math.round(winRatePct * 0.65 + slDisciplinePct * 0.25 + Math.min(uniqueDays, 10))));

  return {
    dayStreak: Math.max(1, uniqueDays),
    accuracyPct: winRatePct,
    winRatePct,
    bestInstrument,
    avoidInstrument,
    slDisciplinePct,
    learnedBiasScore,
    recommendedSlPoints,
    recommendedTargetPoints,
    rulesLearned,
    honestNote:
      'Learning adapts filters and SL discipline from past trades; it cannot guarantee zero losses.',
  };
}

/**
 * Generates an actionable 15-point option signal ("BUY THIS NOW") using live simulated prices,
 * candle glow direction, and adaptive learning SL points.
 */
export function generateAutoOptionSignal(params: {
  instrument: Instrument;
  candles: Candle[];
  learning: AdaptiveLearningSummary;
  targetPoints?: number;
}): AutoSignal {
  const { instrument, candles, learning } = params;
  const targetPoints = params.targetPoints ?? 15;
  const { latestBias } = computeSimpleGlowSignals(candles);

  // Pick direction cleanly from candle signal or intraday trend
  const bullish = latestBias === 'BUY' || (latestBias === 'NEUTRAL' && instrument.dayChangePct >= 0);
  const optionType: 'CE' | 'PE' = bullish ? 'CE' : 'PE';

  const isCommodity = instrument.exchange === 'MCX';
  const step =
    instrument.symbol === 'SENSEX' || instrument.symbol === 'BANKNIFTY'
      ? 100
      : instrument.symbol === 'CRUDEOIL'
        ? 50
        : instrument.symbol === 'NATURALGAS'
          ? 5
          : 50;

  const strike = Math.round(instrument.ltp / step) * step;
  const expiry = instrument.expiry ?? '30 Jan 2027';
  const cleanName = instrument.symbol.replace(/\s+/g, '');
  const optionSymbol = `${cleanName} ${strike} ${optionType}`;

  // Estimated ATM premium proportional to instrument volatility/price
  const rawPremium =
    instrument.symbol === 'NATURALGAS'
      ? Math.max(12, Math.round(instrument.ltp * 0.06))
      : instrument.symbol === 'CRUDEOIL'
        ? Math.max(85, Math.round(instrument.ltp * 0.025))
        : instrument.symbol === 'SENSEX'
          ? Math.max(190, Math.round(instrument.ltp * 0.0042))
          : instrument.symbol === 'BANKNIFTY'
            ? Math.max(165, Math.round(instrument.ltp * 0.0045))
            : Math.max(85, Math.round(instrument.ltp * 0.0048));

  const entryPrice = Number(rawPremium.toFixed(2));
  const slPoints = isCommodity && instrument.symbol === 'NATURALGAS' ? Math.min(5, learning.recommendedSlPoints) : learning.recommendedSlPoints;
  const tpPoints = isCommodity && instrument.symbol === 'NATURALGAS' ? 8 : targetPoints;

  const stopLoss = Number(Math.max(1, entryPrice - slPoints).toFixed(2));
  const target = Number((entryPrice + tpPoints).toFixed(2));
  const lots = 2; // user requested 2 lots per trade

  const confidence = Math.min(
    88,
    Math.max(
      52,
      Math.round(
        (latestBias !== 'NEUTRAL' ? 72 : 60) +
          (instrument.symbol === learning.bestInstrument ? 8 : 0) -
          (instrument.symbol === learning.avoidInstrument ? 10 : 0),
      ),
    ),
  );

  return {
    id: `SIG-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    underlying: instrument.symbol,
    optionSymbol,
    optionType,
    strike,
    expiry,
    side: 'BUY',
    lots,
    lotSize: instrument.lotSize,
    entryPrice,
    stopLoss,
    target,
    targetPoints: tpPoints,
    stopLossPoints: slPoints,
    confidence,
    reason: bullish
      ? `Simple Glow BUY signal on ${instrument.symbol} (${instrument.dayChangePct >= 0 ? '+' : ''}${instrument.dayChangePct}%). Targeting +${tpPoints} pts with auto SL (-${slPoints} pts).`
      : `Simple Glow SELL signal on ${instrument.symbol} (${instrument.dayChangePct}%). Buying ATM Put targeting +${tpPoints} pts with auto SL (-${slPoints} pts).`,
    status: 'PENDING',
    telegramStatus: 'PENDING',
    createdAt: Date.now(),
  };
}

/**
 * Computes Next-Day Opening Market Prediction & Morning First-Trade Option Suggestion.
 */
export function buildNextDayPrediction(params: {
  instruments: Instrument[];
  vix: number;
  learning: AdaptiveLearningSummary;
}): NextDayPrediction {
  const { instruments, vix, learning } = params;
  const nifty = instruments.find((i) => i.symbol === 'NIFTY 50') ?? instruments[0];
  const banknifty = instruments.find((i) => i.symbol === 'BANKNIFTY');

  const equities = instruments.filter((i) => i.kind === 'EQUITY');
  const advances = equities.filter((i) => i.dayChangePct >= 0).length;
  const breadthRatio = equities.length > 0 ? advances / equities.length : 0.5;

  const score = (nifty?.dayChangePct ?? 0) * 1.4 + (banknifty?.dayChangePct ?? 0) * 0.6 + (breadthRatio - 0.5) * 2.2 - (vix > 18 ? 0.8 : 0);
  const bias: NextDayPrediction['bias'] = score > 0.45 ? 'GAP_UP' : score < -0.45 ? 'GAP_DOWN' : 'FLAT';
  const expectedGapPct = Number((bias === 'FLAT' ? score * 0.15 : Math.max(-1.4, Math.min(1.4, score * 0.32))).toFixed(2));

  const targetInst = nifty ?? instruments[0];
  const step = targetInst.symbol === 'BANKNIFTY' || targetInst.symbol === 'SENSEX' ? 100 : 50;
  const strike = Math.round((targetInst.ltp * (1 + expectedGapPct / 100)) / step) * step;
  const optionType: 'CE' | 'PE' = bias === 'GAP_DOWN' ? 'PE' : 'CE';
  const entryPrice = Math.max(95, Math.round(targetInst.ltp * 0.005));
  const stopLoss = Number(Math.max(10, entryPrice - learning.recommendedSlPoints).toFixed(2));
  const target = Number((entryPrice + 15).toFixed(2));

  return {
    id: `MORN-${new Date().toISOString().slice(0, 10)}`,
    dateLabel: 'Next Session Open (09:15–09:30 IST)',
    bias,
    expectedGapPct,
    vix,
    keySupport: Number((targetInst.low * 0.996).toFixed(0)),
    keyResistance: Number((targetInst.high * 1.004).toFixed(0)),
    recommendedUnderlying: targetInst.symbol,
    recommendedOptionSymbol: `${targetInst.symbol.replace(/\s+/g, '')} ${strike} ${optionType}`,
    optionType,
    strike,
    expiry: targetInst.expiry ?? '30 Jan 2027',
    entryPrice,
    stopLoss,
    target,
    lots: 2,
    lotSize: targetInst.lotSize,
    confidence: Math.min(82, Math.max(48, Math.round(58 + Math.abs(score) * 10 - (vix > 18 ? 10 : 0)))),
    rationale:
      bias === 'GAP_UP'
        ? `Breadth (${advances}/${equities.length} green) and ${targetInst.symbol} strength favor a Gap Up open. Wait for 09:20 IST candle close above opening range before approving 2-lot ${optionType}.`
        : bias === 'GAP_DOWN'
          ? `Weak breadth (${advances}/${equities.length} green) hints at a Gap Down open. Watch rejection below opening low before approving 2-lot ${optionType}.`
          : `Balanced cues suggest a Flat open. Avoid rushing in the first 5 minutes; wait for a clean green/red Simple Glow breakout.`,
    missingDataNote: 'Live GIFT NIFTY & FII/DII data require server-side Upstox feed token.',
    createdAt: Date.now(),
  };
}
