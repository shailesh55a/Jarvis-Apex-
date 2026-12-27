import type {Candle} from '../src/types/terminal.js';

export function computeEmaSeries(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const out: number[] = [values[0]];
  for (let i = 1; i < values.length; i++) {
    out.push(values[i] * k + out[i - 1] * (1 - k));
  }
  return out;
}

export function computeVwap(candles: Candle[]): number | null {
  if (candles.length === 0) return null;
  let pv = 0;
  let vol = 0;
  for (const c of candles) {
    const typical = (c.high + c.low + c.close) / 3;
    pv += typical * c.volume;
    vol += c.volume;
  }
  return vol > 0 ? Number((pv / vol).toFixed(2)) : null;
}

export function computeRsi(candles: Candle[], period = 14): number | null {
  if (candles.length < period + 1) return null;
  let gains = 0;
  let losses = 0;
  for (let i = candles.length - period; i < candles.length; i++) {
    const delta = candles[i].close - candles[i - 1].close;
    if (delta >= 0) gains += delta;
    else losses += Math.abs(delta);
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return Number((100 - 100 / (1 + rs)).toFixed(2));
}

export function computeAdx(candles: Candle[], period = 14): {adx: number | null; rising: boolean} {
  if (candles.length < period + 4) return {adx: null, rising: false};
  const slice = candles.slice(-(period + 4));
  const dxList: number[] = [];

  for (let i = 1; i < slice.length; i++) {
    const prev = slice[i - 1];
    const curr = slice[i];
    const upMove = curr.high - prev.high;
    const downMove = prev.low - curr.low;
    const plusDm = upMove > downMove && upMove > 0 ? upMove : 0;
    const minusDm = downMove > upMove && downMove > 0 ? downMove : 0;
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prev.close),
      Math.abs(curr.low - prev.close),
    );
    if (tr === 0) continue;
    const plusDi = (plusDm / tr) * 100;
    const minusDi = (minusDm / tr) * 100;
    const denom = plusDi + minusDi;
    dxList.push(denom > 0 ? (Math.abs(plusDi - minusDi) / denom) * 100 : 0);
  }

  if (dxList.length < 4) return {adx: null, rising: false};
  const recent = dxList.slice(-period);
  const adx = recent.reduce((a, b) => a + b, 0) / recent.length;
  const prevWindow = dxList.slice(-period - 2, -2);
  const prevAdx = prevWindow.length > 0 ? prevWindow.reduce((a, b) => a + b, 0) / prevWindow.length : adx;
  return {
    adx: Number(adx.toFixed(2)),
    rising: adx > prevAdx,
  };
}

export function computeOrb(candles: Candle[]): {high: number | null; low: number | null} {
  if (candles.length < 15) return {high: null, low: null};
  const first15 = candles.slice(0, 15);
  let high = -Infinity;
  let low = Infinity;
  for (const c of first15) {
    if (c.high > high) high = c.high;
    if (c.low < low) low = c.low;
  }
  return {
    high: Number(high.toFixed(2)),
    low: Number(low.toFixed(2)),
  };
}

export function computeVolumeRatio(candles: Candle[], lookback = 20): number | null {
  if (candles.length < lookback + 1) return null;
  const last = candles[candles.length - 1];
  const base = candles.slice(-lookback - 1, -1);
  const avg = base.reduce((sum, c) => sum + c.volume, 0) / base.length;
  return avg > 0 ? Number((last.volume / avg).toFixed(2)) : null;
}

export function computeFib382Entry(candle: Candle, bullish: boolean): number {
  const range = Math.max(candle.high - candle.low, 0.05);
  return bullish
    ? Number((candle.high - range * 0.382).toFixed(2))
    : Number((candle.low + range * 0.382).toFixed(2));
}
