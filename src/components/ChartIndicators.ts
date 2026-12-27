import type {Candle, CustomIndicatorConfig} from '../types/terminal';

export type TimeframeId = '1m' | '3m' | '5m' | '15m' | '1H' | '1D';

export function aggregateCandles(candles: Candle[], tf: TimeframeId): Candle[] {
  if (candles.length === 0 || tf === '1m') return candles;
  const bucketSec =
    tf === '3m' ? 180
      : tf === '5m' ? 300
        : tf === '15m' ? 900
          : tf === '1H' ? 3600
            : 86400;

  const map = new Map<number, Candle>();
  for (const c of candles) {
    const bucket = Math.floor(c.time / bucketSec) * bucketSec;
    const existing = map.get(bucket);
    if (!existing) {
      map.set(bucket, {
        time: bucket,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }
  return Array.from(map.values()).sort((a, b) => a.time - b.time);
}

export function calcHeikinAshi(candles: Candle[]): Candle[] {
  if (candles.length === 0) return [];
  const out: Candle[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const prev = i > 0 ? out[i - 1] : null;
    const haOpen = prev ? (prev.open + prev.close) / 2 : (c.open + c.close) / 2;
    const haHigh = Math.max(c.high, haOpen, haClose);
    const haLow = Math.min(c.low, haOpen, haClose);
    out.push({
      time: c.time,
      open: Number(haOpen.toFixed(2)),
      high: Number(haHigh.toFixed(2)),
      low: Number(haLow.toFixed(2)),
      close: Number(haClose.toFixed(2)),
      volume: c.volume,
    });
  }
  return out;
}

export function calcEmaSeries(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (Math.max(1, period) + 1);
  const out: number[] = [values[0]];
  for (let i = 1; i < values.length; i++) {
    out.push(values[i] * k + out[i - 1] * (1 - k));
  }
  return out;
}

export function calcSmaSeries(values: number[], period: number): number[] {
  const out: number[] = [];
  const p = Math.max(1, period);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= p) sum -= values[i - p];
    out.push(sum / Math.min(i + 1, p));
  }
  return out;
}

export function calcBollinger(values: number[], period = 20, mult = 2): {
  mid: number[];
  upper: number[];
  lower: number[];
} {
  const mid = calcSmaSeries(values, period);
  const upper: number[] = [];
  const lower: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = values.slice(start, i + 1);
    const mean = mid[i];
    const variance = slice.reduce((acc, v) => acc + (v - mean) ** 2, 0) / slice.length;
    const sd = Math.sqrt(variance);
    upper.push(mean + mult * sd);
    lower.push(mean - mult * sd);
  }
  return {mid, upper, lower};
}

export function calcVwapSeries(candles: Candle[]): number[] {
  const out: number[] = [];
  let cumPV = 0;
  let cumV = 0;
  for (const c of candles) {
    const typ = (c.high + c.low + c.close) / 3;
    const v = Math.max(1, c.volume);
    cumPV += typ * v;
    cumV += v;
    out.push(cumPV / cumV);
  }
  return out;
}

export function calcDonchianMid(candles: Candle[], period: number): number[] {
  const out: number[] = [];
  const p = Math.max(2, period);
  for (let i = 0; i < candles.length; i++) {
    const start = Math.max(0, i - p + 1);
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = start; j <= i; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low < lo) lo = candles[j].low;
    }
    out.push((hi + lo) / 2);
  }
  return out;
}

export function calcSuperTrend(candles: Candle[], period = 10, mult = 3): number[] {
  if (candles.length === 0) return [];
  const tr: number[] = [candles[0].high - candles[0].low];
  for (let i = 1; i < candles.length; i++) {
    const prevClose = candles[i - 1].close;
    tr.push(
      Math.max(
        candles[i].high - candles[i].low,
        Math.abs(candles[i].high - prevClose),
        Math.abs(candles[i].low - prevClose),
      ),
    );
  }
  const atr = calcEmaSeries(tr, period);
  const out: number[] = [];
  let prevFinalUpper = candles[0].high;
  let prevFinalLower = candles[0].low;
  let bull = true;

  for (let i = 0; i < candles.length; i++) {
    const hl2 = (candles[i].high + candles[i].low) / 2;
    const basicUpper = hl2 + mult * atr[i];
    const basicLower = hl2 - mult * atr[i];
    const prevClose = i > 0 ? candles[i - 1].close : candles[i].close;

    const finalUpper = i === 0 || basicUpper < prevFinalUpper || prevClose > prevFinalUpper
      ? basicUpper
      : prevFinalUpper;
    const finalLower = i === 0 || basicLower > prevFinalLower || prevClose < prevFinalLower
      ? basicLower
      : prevFinalLower;

    if (bull && candles[i].close < finalLower) bull = false;
    else if (!bull && candles[i].close > finalUpper) bull = true;

    prevFinalUpper = finalUpper;
    prevFinalLower = finalLower;
    out.push(bull ? finalLower : finalUpper);
  }
  return out;
}

export function calcRsiSeries(closes: number[], period = 14): number[] {
  if (closes.length === 0) return [];
  const out: number[] = [50];
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = Math.max(0, diff);
    const loss = Math.max(0, -diff);
    if (i <= period) {
      avgGain += gain / period;
      avgLoss += loss / period;
    } else {
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
    }
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    out.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + rs));
  }
  return out;
}

export function computeCustomIndicatorSeries(
  candles: Candle[],
  cfg: CustomIndicatorConfig,
): number[] {
  if (candles.length === 0) return [];
  const closes = candles.map((c) => c.close);
  switch (cfg.formula) {
    case 'EMA':
      return calcEmaSeries(closes, cfg.period).map((v) => v * cfg.multiplier);
    case 'SMA':
      return calcSmaSeries(closes, cfg.period).map((v) => v * cfg.multiplier);
    case 'BOLLINGER_MID':
      return calcBollinger(closes, cfg.period, cfg.multiplier).upper;
    case 'DONCHIAN_MID':
      return calcDonchianMid(candles, cfg.period);
    case 'SUPERTREND':
      return calcSuperTrend(candles, cfg.period, cfg.multiplier);
    case 'VWAP_OFFSET': {
      const vwap = calcVwapSeries(candles);
      const offsetFactor = 1 + (cfg.multiplier - 1) * 0.01;
      return vwap.map((v) => v * offsetFactor);
    }
    default:
      return calcEmaSeries(closes, cfg.period);
  }
}
