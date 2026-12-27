import {GoogleGenAI} from '@google/genai';
import crypto from 'crypto';
import type {
  AccountState,
  BacktestResult,
  Candle,
  CostBreakdown,
  DataBadge,
  MonthlyProfitPrediction,
  PaperOrder,
  SwingPositionAnalysis,
  SwingRecommendation,
  SwingStockSignal,
} from '../src/types/terminal.js';
import {appendAuditLog} from './audit.js';
import {dbAll, dbGet, dbRun} from './db.js';
import {requestPythonMonthlyPrediction} from './pythonBridge.js';
import {sendTelegramMessage} from './signals.js';

interface SwingStockSpec {
  symbol: string;
  companyName: string;
  exchange: 'NSE';
  sector: string;
  basePrice: number;
  volatility: number;
  holdingDays: string;
  thesis: string;
}

const SWING_UNIVERSE: SwingStockSpec[] = [
  {
    symbol: 'RELIANCE',
    companyName: 'Reliance Industries Ltd.',
    exchange: 'NSE',
    sector: 'Energy & Telecom',
    basePrice: 1294,
    volatility: 0.016,
    holdingDays: '7–14 days',
    thesis: 'Pullback bounce off 21-EMA with improving relative strength and strong accumulation volume.',
  },
  {
    symbol: 'TCS',
    companyName: 'Tata Consultancy Services',
    exchange: 'NSE',
    sector: 'IT Services',
    basePrice: 4128,
    volatility: 0.014,
    holdingDays: '10–18 days',
    thesis: 'Higher-low consolidation breakout above weekly resistance with rising RSI momentum.',
  },
  {
    symbol: 'HDFCBANK',
    companyName: 'HDFC Bank Ltd.',
    exchange: 'NSE',
    sector: 'Private Banking',
    basePrice: 1742,
    volatility: 0.015,
    holdingDays: '8–15 days',
    thesis: 'Golden EMA crossover after range absorption; banking breadth supports upside continuation.',
  },
  {
    symbol: 'ICICIBANK',
    companyName: 'ICICI Bank Ltd.',
    exchange: 'NSE',
    sector: 'Private Banking',
    basePrice: 1318,
    volatility: 0.016,
    holdingDays: '6–12 days',
    thesis: 'Tight volatility contraction near swing high with volume expansion on green closes.',
  },
  {
    symbol: 'INFY',
    companyName: 'Infosys Ltd.',
    exchange: 'NSE',
    sector: 'IT Services',
    basePrice: 1865,
    volatility: 0.017,
    holdingDays: '7–15 days',
    thesis: 'Retest of 38.2% Fibonacci retracement holding cleanly above rising EMA 21.',
  },
  {
    symbol: 'SBIN',
    companyName: 'State Bank of India',
    exchange: 'NSE',
    sector: 'PSU Banking',
    basePrice: 826,
    volatility: 0.019,
    holdingDays: '5–12 days',
    thesis: 'PSU bank momentum breakout with institutional volume surge and healthy R:R setup.',
  },
  {
    symbol: 'TATAMOTORS',
    companyName: 'Tata Motors Ltd.',
    exchange: 'NSE',
    sector: 'Automobiles',
    basePrice: 912,
    volatility: 0.022,
    holdingDays: '8–16 days',
    thesis: 'Reversal base breakout above demand zone with improving ADX trend strength.',
  },
  {
    symbol: 'LT',
    companyName: 'Larsen & Toubro Ltd.',
    exchange: 'NSE',
    sector: 'Infrastructure',
    basePrice: 3562,
    volatility: 0.015,
    holdingDays: '10–20 days',
    thesis: 'Order-book leader holding ascending channel support with steady buyer absorption.',
  },
  {
    symbol: 'BHARTIARTL',
    companyName: 'Bharti Airtel Ltd.',
    exchange: 'NSE',
    sector: 'Telecom',
    basePrice: 1624,
    volatility: 0.014,
    holdingDays: '7–14 days',
    thesis: 'Strong structural uptrend; shallow pullback to EMA 9 provides tight-risk entry.',
  },
  {
    symbol: 'AXISBANK',
    companyName: 'Axis Bank Ltd.',
    exchange: 'NSE',
    sector: 'Private Banking',
    basePrice: 1184,
    volatility: 0.017,
    holdingDays: '6–14 days',
    thesis: 'Multi-session base breakout with clean invalidation below prior swing low.',
  },
];

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function calcEma(values: number[], period: number): number {
  if (values.length === 0) return 0;
  const k = 2 / (period + 1);
  let ema = values[0];
  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return Number(ema.toFixed(2));
}

function calcRsi(closes: number[], period = 14): number {
  if (closes.length < period + 1) return 54;
  let gains = 0;
  let losses = 0;
  const start = closes.length - period;
  for (let i = start; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 75;
  const rs = avgGain / avgLoss;
  return Number((100 - 100 / (1 + rs)).toFixed(1));
}

function calculateEquitySwingCosts(action: 'BUY' | 'SELL', price: number, qty: number, slippageBps = 5): {
  fillPrice: number;
  costs: CostBreakdown;
} {
  const slip = slippageBps / 10000;
  const fillPrice = Number((action === 'BUY' ? price * (1 + slip) : price * (1 - slip)).toFixed(2));
  const slippage = Number((Math.abs(fillPrice - price) * qty).toFixed(2));
  const turnover = fillPrice * qty;
  const brokerage = Math.min(20, Number((turnover * 0.0003).toFixed(2)));
  const sttOrCtt = Number((turnover * 0.001).toFixed(2)); // 0.1% equity delivery STT
  const exchangeCharges = Number((turnover * 0.0000325).toFixed(2));
  const sebiFee = Number((turnover * 0.000001).toFixed(2));
  const stampDuty = action === 'BUY' ? Number((turnover * 0.00015).toFixed(2)) : 0;
  const gst = Number(((brokerage + exchangeCharges + sebiFee) * 0.18).toFixed(2));
  const totalCosts = Number((brokerage + sttOrCtt + exchangeCharges + sebiFee + stampDuty + gst + slippage).toFixed(2));
  return {
    fillPrice,
    costs: {brokerage, sttOrCtt, exchangeCharges, sebiFee, stampDuty, gst, slippage, totalCosts},
  };
}

function generateDailyCandles(spec: SwingStockSpec, seedOffset: number): Candle[] {
  const rand = seededRandom(
    spec.symbol.split('').reduce((acc, c) => acc + c.charCodeAt(0) * 31, 0) + seedOffset,
  );
  const candles: Candle[] = [];
  const count = 60;
  const daySec = 86400;
  const nowDay = Math.floor(Date.now() / 1000 / daySec) * daySec;
  let price = spec.basePrice * (0.90 + rand() * 0.05);

  for (let i = count; i >= 1; i--) {
    const t = nowDay - i * daySec;
    // Gentle constructive swing drift with a healthy pullback between bars 45..52
    const drift = i < 16 && i > 8 ? -0.0022 : 0.0024;
    const change = drift + (rand() - 0.48) * spec.volatility;
    const open = Number(price.toFixed(2));
    const close = Number(Math.max(10, open * (1 + change)).toFixed(2));
    const range = Math.abs(close - open) + open * (0.004 + rand() * spec.volatility * 0.55);
    const high = Number((Math.max(open, close) + range * (0.3 + rand() * 0.5)).toFixed(2));
    const low = Number((Math.min(open, close) - range * (0.3 + rand() * 0.5)).toFixed(2));
    const baseVol = 1800000 + rand() * 1400000;
    const volBoost = i <= 4 ? 1.35 + rand() * 0.45 : 1;
    candles.push({
      time: t,
      open,
      high,
      low: Math.max(1, low),
      close,
      volume: Math.round(baseVol * volBoost),
    });
    price = close;
  }

  return candles;
}

export function computePositionAnalysis(
  sig: Pick<
    SwingStockSignal,
    'status' | 'entryPrice' | 'currentPrice' | 'stopLoss' | 'target' | 'qty' | 'costsPaid' | 'candles'
  >,
): SwingPositionAnalysis {
  const closes = sig.candles.map((c) => c.close);
  const ema9 = calcEma(closes, 9);
  const ema21 = calcEma(closes, 21);
  const rsi = calcRsi(closes, 14);

  const isActive = sig.status === 'APPROVED';
  const rawDiff = sig.currentPrice - sig.entryPrice;
  const unrealizedPnl = isActive ? Number((rawDiff * sig.qty - sig.costsPaid).toFixed(2)) : 0;
  const unrealizedPct = Number(((rawDiff / Math.max(sig.entryPrice, 1)) * 100).toFixed(2));
  const distToTargetPct = Number((((sig.target - sig.currentPrice) / Math.max(sig.currentPrice, 1)) * 100).toFixed(2));
  const distToSlPct = Number((((sig.currentPrice - sig.stopLoss) / Math.max(sig.currentPrice, 1)) * 100).toFixed(2));

  const span = Math.max(sig.target - sig.entryPrice, 0.01);
  const progressToTargetPct = Math.max(0, Math.min(100, Math.round(((sig.currentPrice - sig.entryPrice) / span) * 100)));

  const trendBias: 'BULLISH' | 'NEUTRAL' | 'BEARISH' =
    ema9 > ema21 && sig.currentPrice >= ema9
      ? 'BULLISH'
      : ema9 < ema21 && sig.currentPrice < ema21
        ? 'BEARISH'
        : 'NEUTRAL';

  let status: SwingPositionAnalysis['status'] = 'BEFORE_ENTRY';
  let recommendation: SwingRecommendation = 'WAIT_ENTRY';
  let summary = '';

  if (sig.status === 'PENDING') {
    status = 'BEFORE_ENTRY';
    recommendation = 'WAIT_ENTRY';
    summary = `Setup ready near ₹${sig.entryPrice.toFixed(2)} (${trendBias} bias, RSI ${rsi}). Approve to enter paper swing position.`;
  } else if (sig.status === 'DISMISSED') {
    status = 'BEFORE_ENTRY';
    recommendation = 'WAIT_ENTRY';
    summary = `Marked Not Interested. Current price ₹${sig.currentPrice.toFixed(2)} (${unrealizedPct >= 0 ? '+' : ''}${unrealizedPct}% vs original entry).`;
  } else if (sig.status === 'CLOSED') {
    status = unrealizedPct >= 0 ? 'IN_PROFIT' : 'IN_LOSS';
    recommendation = unrealizedPct >= 0 ? 'TARGET_REACHED' : 'EXIT_RISK';
    summary = `Swing trade closed. Price moved ${unrealizedPct >= 0 ? '+' : ''}${unrealizedPct}% relative to entry.`;
  } else {
    // Active APPROVED position
    if (sig.currentPrice >= sig.target) {
      status = 'NEAR_TARGET';
      recommendation = 'TARGET_REACHED';
      summary = `Target zone reached at ₹${sig.currentPrice.toFixed(2)} (+${unrealizedPct}%). Consider booking profits now.`;
    } else if (distToTargetPct <= 1.6) {
      status = 'NEAR_TARGET';
      recommendation = 'BOOK_PARTIAL';
      summary = `Within ${distToTargetPct}% of target ₹${sig.target.toFixed(2)}. Lock partial gains & trail SL to cost.`;
    } else if (distToSlPct <= 1.2 || sig.currentPrice <= sig.stopLoss) {
      status = 'NEAR_SL';
      recommendation = 'EXIT_RISK';
      summary = `Price approaching stop-loss ₹${sig.stopLoss.toFixed(2)} (${distToSlPct}% buffer). Monitor closely for exit.`;
    } else if (unrealizedPct >= 3.0) {
      status = 'IN_PROFIT';
      recommendation = 'TRAIL_SL';
      summary = `Strong profit (+${unrealizedPct}%, ${progressToTargetPct}% to target). Trail SL upward to protect gains.`;
    } else if (unrealizedPct >= 0) {
      status = 'IN_PROFIT';
      recommendation = 'HOLD';
      summary = `Position healthy (+${unrealizedPct}%) above entry. ${trendBias} EMA structure intact (RSI ${rsi}).`;
    } else {
      status = 'IN_LOSS';
      recommendation = trendBias === 'BEARISH' ? 'EXIT_RISK' : 'HOLD';
      summary = `Minor drawdown (${unrealizedPct}%). Still ${distToSlPct}% above SL ₹${sig.stopLoss.toFixed(2)}; ${
        trendBias === 'BEARISH' ? 'momentum weakening.' : 'structure still intact.'
      }`;
    }
  }

  return {
    status,
    unrealizedPnl,
    unrealizedPct,
    distToTargetPct,
    distToSlPct,
    progressToTargetPct,
    trendBias,
    rsi,
    ema9,
    ema21,
    recommendation,
    summary,
    updatedAt: Date.now(),
  };
}

function buildSwingSignal(spec: SwingStockSpec, badge: DataBadge, seedOffset: number): SwingStockSignal {
  const candles = generateDailyCandles(spec, seedOffset);
  const last = candles[candles.length - 1];
  const closes = candles.map((c) => c.close);
  const ema9 = calcEma(closes, 9);
  const ema21 = calcEma(closes, 21);
  const rsi = calcRsi(closes, 14);
  const currentPrice = last.close;
  const entryPrice = Number((currentPrice * 0.998).toFixed(2));
  const stopPct = Math.max(0.032, Math.min(0.052, spec.volatility * 2.4));
  const targetPct = Number((stopPct * 2.25).toFixed(3));
  const stopLoss = Number((entryPrice * (1 - stopPct)).toFixed(2));
  const target = Number((entryPrice * (1 + targetPct)).toFixed(2));

  // Position size ~₹18,000–₹24,000 per swing stock inside ₹1,00,000 virtual capital
  const qty = Math.max(1, Math.floor(20000 / entryPrice));
  const capitalRequired = Number((entryPrice * qty).toFixed(2));
  const expectedGainPct = Number((((target - entryPrice) / entryPrice) * 100).toFixed(1));
  const maxLossInr = Number(((entryPrice - stopLoss) * qty).toFixed(0));
  const riskReward = Number(((target - entryPrice) / Math.max(entryPrice - stopLoss, 0.01)).toFixed(2));

  const rand = seededRandom(seedOffset + spec.basePrice);
  const score = Math.round(78 + rand() * 16);
  const confidence = Math.round(66 + rand() * 18);
  const adx = Number((22 + rand() * 12).toFixed(1));
  const volumeSurgeX = Number((1.3 + rand() * 0.9).toFixed(2));

  const now = Date.now();
  const base: SwingStockSignal = {
    id: `swg-${crypto.randomBytes(4).toString('hex')}`,
    symbol: spec.symbol,
    companyName: spec.companyName,
    exchange: spec.exchange,
    sector: spec.sector,
    action: 'BUY',
    status: 'PENDING',
    entryPrice,
    currentPrice,
    stopLoss,
    target,
    qty,
    capitalRequired,
    expectedGainPct,
    maxLossInr,
    riskReward,
    holdingDays: spec.holdingDays,
    confidence,
    score,
    rsi,
    ema9,
    ema21,
    adx,
    volumeSurgeX,
    rationale: spec.thesis,
    keyLevels: {
      support: Number((entryPrice * 0.968).toFixed(2)),
      resistance: Number((entryPrice * 1.055).toFixed(2)),
      fibPullback: Number((entryPrice * 0.986).toFixed(2)),
    },
    candles,
    positionAnalysis: {
      status: 'BEFORE_ENTRY',
      unrealizedPnl: 0,
      unrealizedPct: 0,
      distToTargetPct: expectedGainPct,
      distToSlPct: Number((stopPct * 100).toFixed(2)),
      progressToTargetPct: 0,
      trendBias: ema9 >= ema21 ? 'BULLISH' : 'NEUTRAL',
      rsi,
      ema9,
      ema21,
      recommendation: 'WAIT_ENTRY',
      summary: '',
      updatedAt: now,
    },
    orderId: null,
    realizedPnl: null,
    costsPaid: 0,
    badge,
    telegramStatus: 'SKIPPED',
    telegramDetail: 'Automated in-app swing alert.',
    createdAt: now,
    updatedAt: now,
  };

  base.positionAnalysis = computePositionAnalysis(base);
  return base;
}

export function listSwingSignals(): SwingStockSignal[] {
  const rows = dbAll<{payload_json: string}>(
    'SELECT payload_json FROM swing_signals ORDER BY created_at DESC LIMIT 40',
  );
  return rows.map((r) => JSON.parse(r.payload_json) as SwingStockSignal);
}

export function countPendingSwingSignals(): number {
  const row = dbGet<{cnt: number}>("SELECT COUNT(*) as cnt FROM swing_signals WHERE status = 'PENDING'");
  return Number(row?.cnt ?? 0);
}

export function ensureInitialSwingSignals(badge: DataBadge): void {
  const existing = dbGet<{id: string}>('SELECT id FROM swing_signals LIMIT 1');
  if (existing) return;
  const seedBadge: DataBadge = badge === 'LIVE' ? 'LIVE' : 'SIMULATED / PAPER';
  const starterSymbols = ['RELIANCE', 'HDFCBANK', 'TCS'];
  starterSymbols.forEach((sym, idx) => {
    const spec = SWING_UNIVERSE.find((s) => s.symbol === sym);
    if (!spec) return;
    const sig = buildSwingSignal(spec, seedBadge, 100 + idx * 41);
    sig.createdAt = Date.now() - (starterSymbols.length - idx) * 600000;
    sig.updatedAt = sig.createdAt;
    dbRun(
      'INSERT INTO swing_signals (id, symbol, status, payload_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      [sig.id, sig.symbol, sig.status, JSON.stringify(sig), sig.createdAt, sig.updatedAt],
    );
  });
}

export async function generateSwingSignal(
  actor: string,
  badge: DataBadge,
  options?: {symbol?: string; sendTelegram?: boolean},
): Promise<SwingStockSignal> {
  const existing = listSwingSignals();
  const activeSymbols = new Set(
    existing.filter((s) => s.status === 'PENDING' || s.status === 'APPROVED').map((s) => s.symbol),
  );
  let spec = options?.symbol ? SWING_UNIVERSE.find((s) => s.symbol === options.symbol) : undefined;
  if (!spec) {
    const available = SWING_UNIVERSE.filter((s) => !activeSymbols.has(s.symbol));
    const pool = available.length > 0 ? available : SWING_UNIVERSE;
    spec = pool[Math.floor(Math.random() * pool.length)];
  }

  const effectiveBadge: DataBadge = badge === 'LIVE' ? 'LIVE' : 'SIMULATED / PAPER';
  const sig = buildSwingSignal(spec, effectiveBadge, Date.now() % 100000);

  if (options?.sendTelegram !== false) {
    const text = [
      `[JARVIS APEX SWING ALERT] BUY ${sig.symbol} (${sig.exchange})`,
      `Sector: ${sig.sector} | Feed: ${sig.badge}`,
      `Entry: ₹${sig.entryPrice} | SL: ₹${sig.stopLoss} | Target: ₹${sig.target} (+${sig.expectedGainPct}%)`,
      `Qty: ${sig.qty} (Capital ₹${sig.capitalRequired.toLocaleString('en-IN')}) | R:R 1:${sig.riskReward}`,
      `Score: ${sig.score}/100 | Confidence: ${sig.confidence}% | Hold: ${sig.holdingDays}`,
      `Thesis: ${sig.rationale}`,
      `Open JARVIS APEX Message Box to Approve or mark Not Interested.`,
    ].join('\n');
    const tg = await sendTelegramMessage(text);
    sig.telegramStatus = tg.status;
    sig.telegramDetail = tg.detail;
  }

  dbRun(
    'INSERT INTO swing_signals (id, symbol, status, payload_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    [sig.id, sig.symbol, sig.status, JSON.stringify(sig), sig.createdAt, sig.updatedAt],
  );

  // Mirror short summary into signal_messages inbox so notification bell sees it too
  const notifMsg = {
    id: `sig-${crypto.randomBytes(4).toString('hex')}`,
    instrumentId: 'NIFTY',
    symbol: `${sig.symbol} (SWING)`,
    side: 'LONG',
    entryPrice: sig.entryPrice,
    stopLoss: sig.stopLoss,
    target: sig.target,
    score: sig.score,
    probability: sig.confidence,
    source: 'APEX_ENGINE',
    reason: `Automated Swing Buy Alert · ${sig.holdingDays} · Open Swing Alerts tab to Approve or dismiss.`,
    badge: sig.badge,
    telegramStatus: sig.telegramStatus,
    telegramDetail: sig.telegramDetail,
    isRead: false,
    createdAt: sig.createdAt,
  };
  dbRun('INSERT INTO signal_messages (id, payload_json, is_read, created_at) VALUES (?, ?, 0, ?)', [
    notifMsg.id,
    JSON.stringify(notifMsg),
    notifMsg.createdAt,
  ]);

  appendAuditLog({
    category: 'AI',
    severity: 'INFO',
    actor,
    action: 'SWING_SIGNAL_GENERATED',
    details: `${sig.symbol} BUY @ ₹${sig.entryPrice} (SL ₹${sig.stopLoss}, TGT ₹${sig.target}, Score ${sig.score}/100, TG=${sig.telegramStatus}).`,
  });

  return sig;
}

export function advanceSwingTicks(activeReplay: boolean): void {
  if (!activeReplay) return;
  const rows = dbAll<{id: string; payload_json: string}>(
    "SELECT id, payload_json FROM swing_signals WHERE status IN ('PENDING', 'APPROVED')",
  );
  if (rows.length === 0) return;

  for (const row of rows) {
    const sig = JSON.parse(row.payload_json) as SwingStockSignal;
    const candles = sig.candles;
    if (candles.length === 0) continue;
    const last = {...candles[candles.length - 1]};
    // Smooth micro-drift (gentle positive bias for realism)
    const driftPct = (Math.random() - 0.485) * 0.0022;
    const nextPrice = Number(Math.max(10, sig.currentPrice * (1 + driftPct)).toFixed(2));
    last.close = nextPrice;
    last.high = Number(Math.max(last.high, nextPrice).toFixed(2));
    last.low = Number(Math.min(last.low, nextPrice).toFixed(2));
    candles[candles.length - 1] = last;
    sig.currentPrice = nextPrice;
    sig.ema9 = calcEma(candles.map((c) => c.close), 9);
    sig.ema21 = calcEma(candles.map((c) => c.close), 21);
    sig.rsi = calcRsi(candles.map((c) => c.close), 14);
    sig.badge = 'SIMULATED / PAPER';
    sig.positionAnalysis = computePositionAnalysis(sig);
    sig.updatedAt = Date.now();
    dbRun('UPDATE swing_signals SET payload_json = ?, updated_at = ? WHERE id = ?', [
      JSON.stringify(sig),
      sig.updatedAt,
      sig.id,
    ]);
  }
}

export function approveSwingSignal(
  id: string,
  actor: string,
  options?: {qty?: number; killSwitchActive?: boolean},
): {signal: SwingStockSignal; order: PaperOrder} {
  if (options?.killSwitchActive) {
    throw new Error('Emergency Kill Switch is ACTIVE. Disarm it before approving swing orders.');
  }
  const row = dbGet<{payload_json: string}>('SELECT payload_json FROM swing_signals WHERE id = ?', [id]);
  if (!row) throw new Error('Swing stock alert not found.');
  const sig = JSON.parse(row.payload_json) as SwingStockSignal;
  if (sig.status !== 'PENDING') {
    throw new Error(`Swing alert is already ${sig.status}.`);
  }

  const qty = options?.qty && options.qty >= 1 ? Math.round(options.qty) : sig.qty;
  const {fillPrice, costs} = calculateEquitySwingCosts('BUY', sig.currentPrice, qty, 5);
  const capitalRequired = Number((fillPrice * qty).toFixed(2));

  const accRow = dbGet<{available_balance: number}>('SELECT available_balance FROM account_state WHERE id = 1');
  const availableBalance = Number(accRow?.available_balance ?? 0);
  if (capitalRequired + costs.totalCosts > availableBalance) {
    throw new Error(
      `Insufficient available balance (₹${Math.round(availableBalance).toLocaleString('en-IN')}) for ${sig.symbol} (needs ₹${Math.round(capitalRequired + costs.totalCosts).toLocaleString('en-IN')}).`,
    );
  }

  const now = Date.now();
  const orderId = `ord-swg-${crypto.randomBytes(4).toString('hex')}`;
  const order: PaperOrder = {
    id: orderId,
    idempotencyKey: `idem-swg-${sig.id}`,
    proposalId: sig.id,
    instrumentId: 'NIFTY',
    symbol: `${sig.symbol} (${sig.exchange})`,
    side: 'LONG',
    action: 'BUY',
    lots: 1,
    qty,
    orderPrice: sig.currentPrice,
    fillPrice,
    status: 'FILLED',
    reason: `Swing alert approved (${sig.holdingDays})`,
    costs,
    badge: sig.badge,
    createdAt: now,
  };

  dbRun('INSERT INTO orders (id, idempotency_key, payload_json, status, created_at) VALUES (?, ?, ?, ?, ?)', [
    order.id,
    order.idempotencyKey,
    JSON.stringify(order),
    order.status,
    order.createdAt,
  ]);

  const nextBalance = Math.max(0, Number((availableBalance - capitalRequired - costs.totalCosts).toFixed(2)));
  dbRun('UPDATE account_state SET available_balance = ? WHERE id = 1', [nextBalance]);

  sig.status = 'APPROVED';
  sig.qty = qty;
  sig.entryPrice = fillPrice;
  sig.capitalRequired = capitalRequired;
  sig.costsPaid = costs.totalCosts;
  sig.orderId = orderId;
  sig.updatedAt = now;
  sig.positionAnalysis = computePositionAnalysis(sig);

  dbRun('UPDATE swing_signals SET status = ?, payload_json = ?, updated_at = ? WHERE id = ?', [
    sig.status,
    JSON.stringify(sig),
    now,
    sig.id,
  ]);

  appendAuditLog({
    category: 'ORDER',
    severity: 'INFO',
    actor,
    action: 'SWING_ORDER_APPROVED',
    details: `BUY ${sig.symbol} ${qty} qty @ ₹${fillPrice} (Capital ₹${capitalRequired}, Costs ₹${costs.totalCosts}, SL ₹${sig.stopLoss}, TGT ₹${sig.target}).`,
  });

  return {signal: sig, order};
}

export function dismissSwingSignal(id: string, actor: string): SwingStockSignal {
  const row = dbGet<{payload_json: string}>('SELECT payload_json FROM swing_signals WHERE id = ?', [id]);
  if (!row) throw new Error('Swing stock alert not found.');
  const sig = JSON.parse(row.payload_json) as SwingStockSignal;
  if (sig.status !== 'PENDING') {
    throw new Error(`Cannot dismiss a ${sig.status} swing alert.`);
  }
  sig.status = 'DISMISSED';
  sig.updatedAt = Date.now();
  sig.positionAnalysis = computePositionAnalysis(sig);
  dbRun('UPDATE swing_signals SET status = ?, payload_json = ?, updated_at = ? WHERE id = ?', [
    sig.status,
    JSON.stringify(sig),
    sig.updatedAt,
    sig.id,
  ]);
  appendAuditLog({
    category: 'AI',
    severity: 'INFO',
    actor,
    action: 'SWING_SIGNAL_DISMISSED',
    details: `Operator marked ${sig.symbol} swing alert as Not Interested.`,
  });
  return sig;
}

export function closeSwingSignal(id: string, actor: string, reason = 'MANUAL_SWING_EXIT'): {
  signal: SwingStockSignal;
  order: PaperOrder;
} {
  const row = dbGet<{payload_json: string}>('SELECT payload_json FROM swing_signals WHERE id = ?', [id]);
  if (!row) throw new Error('Swing stock alert not found.');
  const sig = JSON.parse(row.payload_json) as SwingStockSignal;
  if (sig.status !== 'APPROVED') {
    throw new Error('Only APPROVED active swing holdings can be closed.');
  }

  const {fillPrice, costs} = calculateEquitySwingCosts('SELL', sig.currentPrice, sig.qty, 5);
  const grossPnl = (fillPrice - sig.entryPrice) * sig.qty;
  const netPnl = Number((grossPnl - costs.totalCosts - sig.costsPaid).toFixed(2));
  const returnedCash = Number((sig.capitalRequired + grossPnl - costs.totalCosts).toFixed(2));

  const now = Date.now();
  const orderId = `ord-swg-exit-${crypto.randomBytes(4).toString('hex')}`;
  const order: PaperOrder = {
    id: orderId,
    idempotencyKey: `idem-swg-exit-${sig.id}-${now}`,
    proposalId: sig.id,
    instrumentId: 'NIFTY',
    symbol: `${sig.symbol} (${sig.exchange})`,
    side: 'LONG',
    action: 'SELL',
    lots: 1,
    qty: sig.qty,
    orderPrice: sig.currentPrice,
    fillPrice,
    status: 'FILLED',
    reason: `Swing Exit (${reason})`,
    costs,
    badge: sig.badge,
    createdAt: now,
  };
  dbRun('INSERT INTO orders (id, idempotency_key, payload_json, status, created_at) VALUES (?, ?, ?, ?, ?)', [
    order.id,
    order.idempotencyKey,
    JSON.stringify(order),
    order.status,
    order.createdAt,
  ]);

  const accRow = dbGet<{
    available_balance: number;
    realized_daily_pnl: number;
    cumulative_pnl: number;
    equity_curve_json: string;
  }>('SELECT available_balance, realized_daily_pnl, cumulative_pnl, equity_curve_json FROM account_state WHERE id = 1');

  if (accRow) {
    const nextBalance = Number((accRow.available_balance + returnedCash).toFixed(2));
    const nextDaily = Number((accRow.realized_daily_pnl + netPnl).toFixed(2));
    const nextCum = Number((accRow.cumulative_pnl + netPnl).toFixed(2));
    const curve = JSON.parse(accRow.equity_curve_json) as {time: string; equity: number; pnl: number}[];
    const istTime = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(11, 16);
    curve.push({time: istTime, equity: Number((100000 + nextCum).toFixed(2)), pnl: nextDaily});
    if (curve.length > 60) curve.shift();
    dbRun(
      'UPDATE account_state SET available_balance = ?, realized_daily_pnl = ?, cumulative_pnl = ?, equity_curve_json = ? WHERE id = 1',
      [nextBalance, nextDaily, nextCum, JSON.stringify(curve)],
    );
  }

  sig.status = 'CLOSED';
  sig.currentPrice = fillPrice;
  sig.costsPaid = Number((sig.costsPaid + costs.totalCosts).toFixed(2));
  sig.realizedPnl = netPnl;
  sig.updatedAt = now;
  sig.positionAnalysis = computePositionAnalysis(sig);

  dbRun('UPDATE swing_signals SET status = ?, payload_json = ?, updated_at = ? WHERE id = ?', [
    sig.status,
    JSON.stringify(sig),
    now,
    sig.id,
  ]);

  appendAuditLog({
    category: 'POSITION',
    severity: 'INFO',
    actor,
    action: 'SWING_POSITION_CLOSED',
    details: `Closed ${sig.symbol} ${sig.qty} qty @ ₹${fillPrice} (Net ₹${netPnl}, Reason: ${reason}).`,
  });

  return {signal: sig, order};
}

export function getLatestMonthlyPrediction(): MonthlyProfitPrediction | null {
  const row = dbGet<{payload_json: string}>(
    'SELECT payload_json FROM monthly_predictions ORDER BY created_at DESC LIMIT 1',
  );
  return row ? (JSON.parse(row.payload_json) as MonthlyProfitPrediction) : null;
}

export function buildDeterministicMonthlyPrediction(
  account: AccountState,
  swingSignals: SwingStockSignal[],
  backtests: BacktestResult[],
  badge: DataBadge,
): MonthlyProfitPrediction {
  const activeSwing = swingSignals.filter((s) => s.status === 'APPROVED');
  const pendingSwing = swingSignals.filter((s) => s.status === 'PENDING');
  const closedSwing = swingSignals.filter((s) => s.status === 'CLOSED');

  const activeSwingCapitalInr = Number(activeSwing.reduce((s, x) => s + x.capitalRequired, 0).toFixed(2));
  const deployableBase = Math.max(25000, Math.min(account.startingCapital, activeSwingCapitalInr + Math.min(account.availableBalance, 55000)));

  // Calibrate win rate & R:R from closed swing + backtests if available
  let projectedWinRatePct = 58.0;
  let avgRiskReward = 2.05;
  if (backtests.length > 0) {
    const avgBtWr = backtests.reduce((s, b) => s + b.winRatePct, 0) / backtests.length;
    projectedWinRatePct = Number(Math.max(48, Math.min(68, (avgBtWr * 0.45 + 58 * 0.55))).toFixed(1));
  }
  const activeAndPending = [...activeSwing, ...pendingSwing];
  if (activeAndPending.length > 0) {
    avgRiskReward = Number(
      (activeAndPending.reduce((s, x) => s + x.riskReward, 0) / activeAndPending.length).toFixed(2),
    );
  }
  if (closedSwing.length >= 2) {
    const wins = closedSwing.filter((c) => (c.realizedPnl ?? 0) > 0).length;
    const swingWr = (wins / closedSwing.length) * 100;
    projectedWinRatePct = Number((projectedWinRatePct * 0.7 + swingWr * 0.3).toFixed(1));
  }

  // Expected monthly expectancy across ~6 swing trades + disciplined scalp cap
  const expectedTradesPerMonth = Math.max(4, Math.min(10, 4 + activeSwing.length + Math.min(2, pendingSwing.length)));
  const avgCapitalPerTrade = deployableBase / 3;
  const riskPct = 0.036;
  const riskPerTrade = avgCapitalPerTrade * riskPct;
  const wr = projectedWinRatePct / 100;
  const lossRate = 1 - wr;
  const costDragPerTrade = 85; // delivery STT + stamp + GST + slippage estimate

  const expectedPerTrade = wr * riskPerTrade * avgRiskReward - lossRate * riskPerTrade - costDragPerTrade;
  const rawBaseMonthly = Math.round(expectedPerTrade * expectedTradesPerMonth);
  const baseInr = Math.max(-2500, Math.min(18500, rawBaseMonthly));
  const conservativeInr = Math.round(baseInr * 0.42 - 450);
  const optimisticInr = Math.round(Math.max(baseInr, 1200) * 1.62 + 650);

  const conservativePct = Number(((conservativeInr / Math.max(account.startingCapital, 1)) * 100).toFixed(2));
  const basePct = Number(((baseInr / Math.max(account.startingCapital, 1)) * 100).toFixed(2));
  const optimisticPct = Number(((optimisticInr / Math.max(account.startingCapital, 1)) * 100).toFixed(2));

  const monthlyBreakdown = [
    {
      label: 'Wk 1',
      conservative: Math.round(conservativeInr * 0.22),
      base: Math.round(baseInr * 0.24),
      optimistic: Math.round(optimisticInr * 0.21),
    },
    {
      label: 'Wk 2',
      conservative: Math.round(conservativeInr * 0.48),
      base: Math.round(baseInr * 0.50),
      optimistic: Math.round(optimisticInr * 0.47),
    },
    {
      label: 'Wk 3',
      conservative: Math.round(conservativeInr * 0.74),
      base: Math.round(baseInr * 0.76),
      optimistic: Math.round(optimisticInr * 0.73),
    },
    {
      label: 'Wk 4',
      conservative: conservativeInr,
      base: baseInr,
      optimistic: optimisticInr,
    },
  ];

  const effectiveBadge: DataBadge = badge === 'LIVE' ? 'LIVE' : 'SIMULATED / PAPER';
  const factors = [
    `Deployable Swing Capital: ₹${Math.round(deployableBase).toLocaleString('en-IN')} (${activeSwing.length} active holding${activeSwing.length === 1 ? '' : 's'}, ${pendingSwing.length} pending alert${pendingSwing.length === 1 ? '' : 's'})`,
    `Assumed Win Rate: ${projectedWinRatePct}% · Avg Risk:Reward 1:${avgRiskReward}`,
    `Estimated Cost Drag: ~₹${costDragPerTrade}/round-trip (STT, GST, stamp duty & slippage included)`,
    `Risk Discipline: Hard stop-loss per setup (~${(riskPct * 100).toFixed(1)}% of leg capital)`,
  ];

  const rationale =
    `Based on ₹${Math.round(deployableBase).toLocaleString('en-IN')} allocated across ~${expectedTradesPerMonth} high-conviction NSE swing trades with ${projectedWinRatePct}% calibrated win rate and 1:${avgRiskReward} average R:R, the base-case monthly estimate is ₹${baseInr.toLocaleString('en-IN')} (${basePct}%). Active holdings contribute ₹${Math.round(activeSwingCapitalInr).toLocaleString('en-IN')} deployed exposure.`;

  return {
    conservativeInr,
    baseInr,
    optimisticInr,
    conservativePct,
    basePct,
    optimisticPct,
    projectedWinRatePct,
    avgRiskReward,
    expectedTradesPerMonth,
    capitalAllocatedInr: Math.round(deployableBase),
    activeSwingCapitalInr: Math.round(activeSwingCapitalInr),
    monthlyBreakdown,
    factors,
    rationale,
    disclaimer:
      'Statistical simulation & model projection only. Past replay performance and AI estimates do NOT guarantee future returns.',
    provider: 'deterministic-quant',
    badge: effectiveBadge,
    generatedAt: Date.now(),
  };
}

export async function generateMonthlyProfitPrediction(
  account: AccountState,
  swingSignals: SwingStockSignal[],
  backtests: BacktestResult[],
  badge: DataBadge,
  actor: string,
): Promise<MonthlyProfitPrediction> {
  // Persist latest DB state before Python reads SQLite read-only
  const pyPred = await requestPythonMonthlyPrediction(badge);
  const pred = pyPred ?? buildDeterministicMonthlyPrediction(account, swingSignals, backtests, badge);

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (apiKey.length > 10 && apiKey !== 'MY_GEMINI_API_KEY') {
    try {
      const client = new GoogleGenAI({
        apiKey,
        httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
      });
      const interaction = await client.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are JARVIS APEX quantitative risk analyst. Summarize the provided deterministic monthly swing-profit projection in 2 concise, honest sentences. Never claim guaranteed profits and strictly reference the exact numbers provided.',
        input: JSON.stringify({
          badge: pred.badge,
          conservativeInr: pred.conservativeInr,
          baseInr: pred.baseInr,
          optimisticInr: pred.optimisticInr,
          basePct: pred.basePct,
          winRate: pred.projectedWinRatePct,
          avgRR: pred.avgRiskReward,
          activeCount: swingSignals.filter((s) => s.status === 'APPROVED').length,
          pendingCount: swingSignals.filter((s) => s.status === 'PENDING').length,
        }),
        generation_config: {thinking_level: 'low'},
      });
      const text = interaction.output_text?.trim();
      if (text) {
        pred.rationale = text.slice(0, 420);
        pred.provider = 'gemini-helium';
      }
    } catch (err) {
      console.warn('Gemini monthly forecast rationale fallback:', err);
    }
  }

  const id = `pred-${crypto.randomBytes(4).toString('hex')}`;
  dbRun('INSERT INTO monthly_predictions (id, payload_json, created_at) VALUES (?, ?, ?)', [
    id,
    JSON.stringify(pred),
    pred.generatedAt,
  ]);
  dbRun(
    'DELETE FROM monthly_predictions WHERE id NOT IN (SELECT id FROM monthly_predictions ORDER BY created_at DESC LIMIT 20)',
  );

  appendAuditLog({
    category: 'AI',
    severity: 'INFO',
    actor,
    action: 'MONTHLY_PROFIT_FORECAST_GENERATED',
    details: `Base ₹${pred.baseInr} (${pred.basePct}%), Range ₹${pred.conservativeInr}–₹${pred.optimisticInr} via ${pred.provider} (${pred.badge}).`,
  });

  return pred;
}
