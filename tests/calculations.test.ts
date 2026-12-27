import assert from 'node:assert/strict';
import {
  calcEMA,
  calcHoldingsMetrics,
  calcJournalStats,
  calcLegPayoff,
  calcMACD,
  calcMarginRequired,
  calcMaxPain,
  calcOrderCharges,
  calcPCR,
  calcPositionPnl,
  calcRSI,
  calcStrategyMetrics,
  calcSupportResistance,
  calcVWAP,
  evaluatePreTradeRisk,
  formatINR,
  getMoneyness,
  runNlScreener,
} from '../src/domain/calculations';
import type { Candle, Instrument, RiskConfig, StrategyLeg, WalletState } from '../src/types/trading';

// 1. Indian Number Formatting
assert.equal(formatINR(100000), '₹1,00,000.00');
assert.equal(formatINR(1234567.5, { decimals: 2 }), '₹12,34,567.50');
assert.equal(formatINR(-2500, { decimals: 0 }), '-₹2,500');
assert.equal(formatINR(450, { decimals: 0, showSign: true }), '+₹450');

// 2. Technical Indicators
const sampleCloses = [100, 102, 101, 103, 105, 107, 106, 108, 110, 112, 111, 114, 116, 115, 118, 120, 119, 122, 124, 123, 125, 127, 126, 129, 130, 132, 131, 134, 136, 138, 137, 140, 142, 141, 144, 145];
const ema9 = calcEMA(sampleCloses, 9);
assert.equal(ema9[7], null);
assert.ok(ema9[8] !== null && ema9[8] > 100);
assert.ok(ema9[ema9.length - 1]! > ema9[8]!);

const rsi14 = calcRSI(sampleCloses, 14);
assert.equal(rsi14[13], null);
assert.ok(rsi14[rsi14.length - 1]! > 60 && rsi14[rsi14.length - 1]! <= 100);

const macd = calcMACD(sampleCloses);
const lastMacd = macd[macd.length - 1];
assert.ok(lastMacd.macd !== null && lastMacd.signal !== null && lastMacd.histogram !== null);

const candles: Candle[] = sampleCloses.map((c, idx) => ({
  time: 1700000000 + idx * 60,
  open: c - 1,
  high: c + 2,
  low: c - 2,
  close: c,
  volume: 1000 + idx * 100,
}));
const vwap = calcVWAP(candles);
assert.equal(vwap.length, candles.length);
assert.ok(vwap[vwap.length - 1]! > 100 && vwap[vwap.length - 1]! < 150);

const sr = calcSupportResistance(candles, 10);
assert.equal(sr.support, 129);
assert.equal(sr.resistance, 147);

// 3. Option Chain Math
assert.equal(getMoneyness(24400, 24410, 'CE', 25), 'ATM');
assert.equal(getMoneyness(24300, 24410, 'CE', 25), 'ITM');
assert.equal(getMoneyness(24500, 24410, 'CE', 25), 'OTM');
assert.equal(getMoneyness(24500, 24410, 'PE', 25), 'ITM');
assert.equal(calcPCR(1000, 1250), 1.25);
assert.equal(calcPCR(0, 500), 0);

const maxPain = calcMaxPain([
  { strike: 24200, callOi: 100, putOi: 900 },
  { strike: 24300, callOi: 400, putOi: 500 },
  { strike: 24400, callOi: 900, putOi: 100 },
]);
assert.equal(maxPain, 24300);

// 4. Strategy Payoff & Metrics (Bull Call Spread)
const buyCall: StrategyLeg = { id: '1', side: 'BUY', type: 'CE', strike: 24300, lots: 1, premium: 150 };
const sellCall: StrategyLeg = { id: '2', side: 'SELL', type: 'CE', strike: 24500, lots: 1, premium: 70 };
assert.equal(calcLegPayoff(buyCall, 24600, 75), (300 - 150) * 75);
const bullSpread = calcStrategyMetrics([buyCall, sellCall], 24400, 75);
assert.equal(bullSpread.netCredit, -6000); // Debit of (150-70)*75 = 6000
assert.equal(bullSpread.maxLoss, -6000);
assert.equal(bullSpread.maxProfit, 9000); // (200 - 80)*75 = 9000
assert.ok(bullSpread.breakevens.length === 1 && Math.abs(bullSpread.breakevens[0] - 24380) <= 25);

// 5. Charges & Margin
const eqCharges = calcOrderCharges({ price: 2000, qty: 10, side: 'BUY', product: 'DELIVERY' });
assert.equal(eqCharges.brokerage, 0);
assert.ok(eqCharges.total > 20);
const optCharges = calcOrderCharges({ price: 100, qty: 75, side: 'SELL', product: 'INTRADAY', isOption: true });
assert.equal(optCharges.brokerage, 20);
assert.equal(calcMarginRequired({ price: 1000, qty: 10, side: 'BUY', product: 'INTRADAY' }), 2000);
assert.equal(calcMarginRequired({ price: 1000, qty: 10, side: 'BUY', product: 'DELIVERY' }), 10000);

// 6. Position P&L & Holdings
const pnlBuy = calcPositionPnl({ side: 'BUY', qty: 10, avgPrice: 100, ltp: 112, prevClose: 105, realizedPnl: 0 });
assert.equal(pnlBuy.unrealizedPnl, 120);
assert.equal(pnlBuy.dayPnl, 70);
const pnlSell = calcPositionPnl({ side: 'SELL', qty: 10, avgPrice: 100, ltp: 90, prevClose: 95, realizedPnl: 20 });
assert.equal(pnlSell.unrealizedPnl, 100);
assert.equal(pnlSell.totalPnl, 120);

const hm = calcHoldingsMetrics([
  { symbol: 'A', name: 'A', exchange: 'NSE', sector: 'IT', qty: 10, avgPrice: 100, ltp: 120, prevClose: 115 },
  { symbol: 'B', name: 'B', exchange: 'NSE', sector: 'Bank', qty: 10, avgPrice: 100, ltp: 80, prevClose: 85 },
]);
assert.equal(hm.invested, 2000);
assert.equal(hm.currentValue, 2000);
assert.equal(hm.totalReturns, 0);
assert.equal(hm.sectorAllocation.length, 2);

// 7. Journal Stats
const js = calcJournalStats([
  { id: '1', symbol: 'X', side: 'BUY', qty: 1, entryPrice: 100, exitPrice: 120, pnl: 200, hadStopLoss: true, followedPlan: true, closedAt: 1 },
  { id: '2', symbol: 'Y', side: 'BUY', qty: 1, entryPrice: 100, exitPrice: 90, pnl: -100, hadStopLoss: false, followedPlan: false, mistakeTag: 'NO_SL', closedAt: 2 },
]);
assert.equal(js.winRatePct, 50);
assert.equal(js.profitFactor, 2);
assert.equal(js.recurringMistakes[0].tag, 'NO_SL');

// 8. Pre-trade Risk Check
const wallet: WalletState = { availableCash: 100000, usedMargin: 0, initialCapital: 100000 };
const risk: RiskConfig = {
  dailyLossLimit: 5000,
  maxTradesPerDay: 5,
  consecutiveLossCooldownThreshold: 2,
  cooldownMinutes: 15,
  killSwitchActive: true,
  cooldownUntil: null,
  tradesToday: 5,
  consecutiveLosses: 0,
  dailyRealizedPnl: 0,
  requireStopLossWarning: true,
  defaultCapitalPctLimit: 20,
};
const riskCheck = evaluatePreTradeRisk({
  instrument: { symbol: 'BANKNIFTY', kind: 'INDEX', isExpiryToday: true },
  side: 'BUY',
  price: 1000,
  qty: 30,
  marginRequired: 30000,
  wallet,
  risk,
  unrealizedDailyPnl: 0,
});
assert.equal(riskCheck.allowed, false);
assert.ok(riskCheck.blockers.length >= 2);
assert.equal(riskCheck.missingStopLoss, true);
assert.equal(riskCheck.isExpiryDay, true);

// 9. Natural Language Screener
const mockInst: Instrument[] = [
  {
    symbol: 'SUNPHARMA', name: 'Sun Pharma', exchange: 'NSE', kind: 'EQUITY', sector: 'Pharma',
    ltp: 1850, prevClose: 1800, open: 1810, high: 1860, low: 1805, high52W: 1870, low52W: 1300,
    volume: 500000, lotSize: 350, peRatio: 35, dayChange: 50, dayChangePct: 2.78,
  },
  {
    symbol: 'TATASTEEL', name: 'Tata Steel', exchange: 'NSE', kind: 'EQUITY', sector: 'Metals',
    ltp: 150, prevClose: 155, open: 154, high: 155, low: 149, high52W: 185, low52W: 120,
    volume: 900000, lotSize: 5500, peRatio: 20, dayChange: -5, dayChangePct: -3.2,
  },
];
const screened = runNlScreener('top gainer pharma near 52w high', mockInst);
assert.equal(screened.matches.length, 1);
assert.equal(screened.matches[0].symbol, 'SUNPHARMA');

console.log('ALL JARVIS APEX PURE CALCULATION TESTS PASSED');
