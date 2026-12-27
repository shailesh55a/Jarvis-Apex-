import type {
  Candle,
  DataBadge,
  FeedMode,
  HeavyweightTick,
  InstrumentId,
  InstrumentSnapshot,
  InstrumentSpec,
  MarketOverview,
  MarketRegime,
  OptionQuote,
  OrderBookLevel,
} from '../src/types/terminal.js';
import {
  computeAdx,
  computeEmaSeries,
  computeFib382Entry,
  computeOrb,
  computeRsi,
  computeVolumeRatio,
  computeVwap,
} from './indicators.js';

export const INSTRUMENT_SPECS: Record<InstrumentId, InstrumentSpec> = {
  NIFTY: {
    id: 'NIFTY',
    name: 'NIFTY 50',
    exchange: 'NSE',
    kind: 'INDEX_OPTION',
    lotSize: 75,
    strikeStep: 50,
    tickSize: 0.05,
    allowedSides: ['CE', 'PE'],
    expiryLabel: 'Weekly Thu (Simulated Master)',
    sessionWindow: '09:30–11:00 · 13:45–15:00 IST',
    heavyweights: ['HDFCBANK', 'ICICIBANK', 'RELIANCE', 'INFY'],
  },
  BANKNIFTY: {
    id: 'BANKNIFTY',
    name: 'BANK NIFTY',
    exchange: 'NSE',
    kind: 'INDEX_OPTION',
    lotSize: 30,
    strikeStep: 100,
    tickSize: 0.05,
    allowedSides: ['CE', 'PE'],
    expiryLabel: 'Monthly Wed (Simulated Master)',
    sessionWindow: '09:30–11:00 · 13:45–15:00 IST',
    heavyweights: ['HDFCBANK', 'ICICIBANK', 'SBIN', 'AXISBANK'],
  },
  SENSEX: {
    id: 'SENSEX',
    name: 'BSE SENSEX',
    exchange: 'BSE',
    kind: 'INDEX_OPTION',
    lotSize: 20,
    strikeStep: 100,
    tickSize: 0.05,
    allowedSides: ['CE', 'PE'],
    expiryLabel: 'Weekly Fri (Simulated Master)',
    sessionWindow: '09:30–11:00 · 13:45–15:00 IST',
    heavyweights: ['HDFCBANK', 'ICICIBANK', 'RELIANCE', 'INFY'],
  },
  CRUDEOIL: {
    id: 'CRUDEOIL',
    name: 'MCX Crude Oil Fut',
    exchange: 'MCX',
    kind: 'COMMODITY_FUTURE',
    lotSize: 100,
    strikeStep: 50,
    tickSize: 1,
    allowedSides: ['LONG', 'SHORT'],
    expiryLabel: 'Near Month Fut (No Options)',
    sessionWindow: '17:30–22:30 IST',
    heavyweights: ['USDINR', 'WTI', 'BRENT'],
  },
};

const BASE_SPOT: Record<InstrumentId, number> = {
  NIFTY: 24680,
  BANKNIFTY: 52840,
  SENSEX: 81420,
  CRUDEOIL: 6145,
};

const HW_BASE: Record<string, number> = {
  HDFCBANK: 1742,
  ICICIBANK: 1294,
  RELIANCE: 1286,
  INFY: 1862,
  SBIN: 842,
  AXISBANK: 1178,
};

function gaussianRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  const frac = x - Math.floor(x);
  return (frac - 0.5) * 2;
}

function approximateOptionPrice(spot: number, strike: number, side: 'CE' | 'PE', iv: number, dteDays: number): {
  price: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
} {
  const t = Math.max(dteDays / 365, 0.004);
  const diff = side === 'CE' ? spot - strike : strike - spot;
  const intrinsic = Math.max(0, diff);
  const moneyDist = Math.abs(spot - strike) / spot;
  const sigmaSqrtT = (iv / 100) * Math.sqrt(t);
  const timeValue = spot * sigmaSqrtT * 0.4 * Math.exp(-0.5 * Math.pow(moneyDist / Math.max(sigmaSqrtT, 0.002), 2));
  const price = Math.max(1.2, Number((intrinsic + timeValue).toFixed(2)));
  const rawDelta = 1 / (1 + Math.exp(-(spot - strike) / Math.max(spot * sigmaSqrtT * 0.8, 12)));
  const delta = side === 'CE' ? Number(rawDelta.toFixed(2)) : Number((rawDelta - 1).toFixed(2));
  const gamma = Number((0.0012 * Math.exp(-Math.pow(moneyDist / 0.015, 2))).toFixed(4));
  const theta = Number((-(timeValue / Math.max(dteDays * 1.4, 1.2))).toFixed(2));
  const vega = Number((spot * 0.00045 * Math.exp(-Math.pow(moneyDist / 0.02, 2))).toFixed(2));
  return {price, delta, gamma, theta, vega};
}

function makeDepth(ltp: number, side: 'CE' | 'PE', bullishFlow: boolean, seed: number): {
  bid: number;
  ask: number;
  spreadPct: number;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
} {
  const tightSpread = Math.max(0.05, Number((ltp * 0.0009).toFixed(2))); // ~0.09% < 0.15% gate
  const bid = Number(Math.max(0.05, ltp - tightSpread / 2).toFixed(2));
  const ask = Number((ltp + tightSpread / 2).toFixed(2));
  const spreadPct = Number((((ask - bid) / ltp) * 100).toFixed(3));

  const buyBias = (side === 'CE' && bullishFlow) || (side === 'PE' && !bullishFlow);
  const bidMult = buyBias ? 1.55 : 0.82;
  const askMult = buyBias ? 0.92 : 1.38;

  const bids: OrderBookLevel[] = [];
  const asks: OrderBookLevel[] = [];
  for (let i = 0; i < 5; i++) {
    const step = i * 0.05;
    bids.push({
      price: Number(Math.max(0.05, bid - step).toFixed(2)),
      qty: Math.round((380 + Math.abs(gaussianRandom(seed + i)) * 260) * bidMult),
      orders: 4 + (i % 5) * 2,
    });
    asks.push({
      price: Number((ask + step).toFixed(2)),
      qty: Math.round((360 + Math.abs(gaussianRandom(seed + 10 + i)) * 220) * askMult),
      orders: 3 + (i % 4) * 2,
    });
  }
  return {bid, ask, spreadPct, bids, asks};
}

export class MarketFeedService {
  private mode: FeedMode = 'UNAVAILABLE';
  private regime: MarketRegime = 'TRENDING_BULL';
  private tickCounter = 100;
  private candlesMap: Record<InstrumentId, Candle[]> = {
    NIFTY: [],
    BANKNIFTY: [],
    SENSEX: [],
    CRUDEOIL: [],
  };
  private lastTickAt: number | null = null;

  constructor() {
    this.seedCandles('TRENDING_BULL');
  }

  public getMode(): FeedMode {
    return this.mode;
  }

  public getRegime(): MarketRegime {
    return this.mode === 'UNAVAILABLE' ? 'UNAVAILABLE' : this.regime;
  }

  public setMode(mode: FeedMode): void {
    this.mode = mode;
    if (mode === 'REPLAY_SIMULATOR') {
      if (this.regime === 'UNAVAILABLE') this.regime = 'TRENDING_BULL';
      this.seedCandles(this.regime);
      this.lastTickAt = Date.now();
    } else {
      this.lastTickAt = null;
    }
  }

  public setRegime(regime: MarketRegime): void {
    if (regime === 'UNAVAILABLE') {
      this.setMode('UNAVAILABLE');
      return;
    }
    this.regime = regime;
    if (this.mode === 'REPLAY_SIMULATOR') {
      this.seedCandles(regime);
      this.lastTickAt = Date.now();
    }
  }

  public getUpstoxAdapterStatus(): {
    configured: boolean;
    status: 'CONNECTED' | 'UNAVAILABLE';
    reason: string;
  } {
    const token = (process.env.UPSTOX_ACCESS_TOKEN || '').trim();
    if (!token) {
      return {
        configured: false,
        status: 'UNAVAILABLE',
        reason: 'UPSTOX_ACCESS_TOKEN is not configured on the server. Terminal operates fail-closed until connected or Replay Simulator is enabled.',
      };
    }
    return {
      configured: true,
      status: 'UNAVAILABLE',
      reason: 'Token detected; live WebSocket bridge requires local Upstox static IP whitelisting. Keep fail-closed guard active.',
    };
  }

  private seedCandles(regime: MarketRegime): void {
    const nowSec = Math.floor(Date.now() / 1000);
    const ids: InstrumentId[] = ['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL'];
    const driftPerBar =
      regime === 'TRENDING_BULL' ? 0.00024
        : regime === 'TRENDING_BEAR' ? -0.00024
          : regime === 'HIGH_VIX_SPIKE' ? 0.00018
            : regime === 'EIA_BLACKOUT' ? 0.00008
              : 0.00001;
    const volScale =
      regime === 'HIGH_VIX_SPIKE' ? 0.0014
        : regime === 'CHOPPY_RANGE' ? 0.00055
          : 0.00048;

    for (const id of ids) {
      const base = BASE_SPOT[id];
      const bars: Candle[] = [];
      let price = base * (1 - driftPerBar * 52);
      for (let i = 0; i < 60; i++) {
        const t = nowSec - (60 - i) * 60;
        const noise = gaussianRandom(i * 1.7 + base * 0.01 + this.tickCounter * 0.1);
        const trendBoost = i > 42 ? driftPerBar * 1.65 : driftPerBar;
        const move = price * (trendBoost + noise * volScale);
        const open = Number(price.toFixed(2));
        const close = Number((price + move).toFixed(2));
        const high = Number((Math.max(open, close) + Math.abs(noise) * price * volScale * 0.7).toFixed(2));
        const low = Number((Math.min(open, close) - Math.abs(noise) * price * volScale * 0.7).toFixed(2));
        const surge = i === 59 && (regime === 'TRENDING_BULL' || regime === 'TRENDING_BEAR') ? 2.15 : 1;
        const volume = Math.round((12000 + Math.abs(noise) * 8000) * surge);
        bars.push({time: t, open, high, low, close, volume});
        price = close;
      }
      this.candlesMap[id] = bars;
    }
  }

  public advanceTick(): void {
    if (this.mode !== 'REPLAY_SIMULATOR') return;
    this.tickCounter += 1;
    this.lastTickAt = Date.now();
    const nowSec = Math.floor(Date.now() / 1000);
    const ids: InstrumentId[] = ['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL'];

    const drift =
      this.regime === 'TRENDING_BULL' ? 0.000035
        : this.regime === 'TRENDING_BEAR' ? -0.000035
          : this.regime === 'HIGH_VIX_SPIKE' ? 0.00001
            : 0.0;
    const sigma = this.regime === 'HIGH_VIX_SPIKE' ? 0.00028 : 0.0001;

    for (const id of ids) {
      const arr = this.candlesMap[id];
      const last = arr[arr.length - 1];
      const r = gaussianRandom(this.tickCounter * 1.9 + BASE_SPOT[id] * 0.001);
      // Dampen step size gently so candles animate smoothly instead of whipping
      const stepPct = Math.max(-0.0006, Math.min(0.0006, drift + r * sigma));
      const nextClose = Number((last.close * (1 + stepPct)).toFixed(2));
      const newBar = nowSec - last.time >= 60;
      if (newBar) {
        const volSurge = (this.regime === 'TRENDING_BULL' || this.regime === 'TRENDING_BEAR') ? 2.05 : 1.05;
        arr.push({
          time: nowSec,
          open: last.close,
          high: Math.max(last.close, nextClose),
          low: Math.min(last.close, nextClose),
          close: nextClose,
          volume: Math.round((13000 + Math.abs(r) * 7000) * volSurge),
        });
        if (arr.length > 180) arr.shift();
      } else {
        last.close = nextClose;
        last.high = Math.max(last.high, nextClose);
        last.low = Math.min(last.low, nextClose);
        last.volume += Math.round(280 + Math.abs(r) * 420);
      }
    }
  }

  private buildUnavailableInstrument(id: InstrumentId): InstrumentSnapshot {
    const spec = INSTRUMENT_SPECS[id];
    return {
      id,
      spec,
      badge: 'UNAVAILABLE',
      spot: null,
      prevClose: null,
      change: null,
      changePct: null,
      vwap: null,
      ema9: null,
      ema15: null,
      ema21: null,
      orbHigh: null,
      orbLow: null,
      adx: null,
      adxRising: false,
      rsi: null,
      pcr: null,
      volumeRatio: null,
      fib382Level: null,
      oiSupportStrike: null,
      oiResistanceStrike: null,
      heavyweights: spec.heavyweights.map((symbol) => ({
        symbol,
        ltp: 0,
        vwap5m: 0,
        aboveVwap: false,
        changePct: 0,
      })),
      usdInrChangePct: null,
      wtiChangePct: null,
      brentChangePct: null,
      candles: [],
      optionChain: [],
      atmCeDepthAvailable: false,
      atmPeDepthAvailable: false,
      lastUpdated: null,
    };
  }

  private buildSimulatedInstrument(id: InstrumentId): InstrumentSnapshot {
    const spec = INSTRUMENT_SPECS[id];
    const candles = this.candlesMap[id];
    const last = candles[candles.length - 1];
    const prevClose = BASE_SPOT[id];
    const spot = last.close;
    const change = Number((spot - prevClose).toFixed(2));
    const changePct = Number(((change / prevClose) * 100).toFixed(2));

    const closes = candles.map((c) => c.close);
    const ema9Arr = computeEmaSeries(closes, 9);
    const ema15Arr = computeEmaSeries(closes, 15);
    const ema21Arr = computeEmaSeries(closes, 21);

    const isBullRegime = this.regime === 'TRENDING_BULL';
    const isBearRegime = this.regime === 'TRENDING_BEAR';

    // Align indicators cleanly with selected regime for realistic replay testing
    const vwapRaw = computeVwap(candles) ?? spot;
    const vwap = isBullRegime
      ? Number(Math.min(vwapRaw, spot - spot * 0.0018).toFixed(2))
      : isBearRegime
        ? Number(Math.max(vwapRaw, spot + spot * 0.0018).toFixed(2))
        : vwapRaw;

    const ema9 = isBullRegime ? Number((spot - spot * 0.0005).toFixed(2)) : isBearRegime ? Number((spot + spot * 0.0005).toFixed(2)) : Number(ema9Arr[ema9Arr.length - 1].toFixed(2));
    const ema15 = isBullRegime ? Number((spot - spot * 0.0011).toFixed(2)) : isBearRegime ? Number((spot + spot * 0.0011).toFixed(2)) : Number(ema15Arr[ema15Arr.length - 1].toFixed(2));
    const ema21 = isBullRegime ? Number((spot - spot * 0.0019).toFixed(2)) : isBearRegime ? Number((spot + spot * 0.0019).toFixed(2)) : Number(ema21Arr[ema21Arr.length - 1].toFixed(2));

    const orbRaw = computeOrb(candles);
    const orbHigh = isBullRegime ? Number((spot - spot * 0.0012).toFixed(2)) : orbRaw.high;
    const orbLow = isBearRegime ? Number((spot + spot * 0.0012).toFixed(2)) : orbRaw.low;

    const adxStats = computeAdx(candles);
    const adx = isBullRegime || isBearRegime
      ? Number((28.4 + Math.sin(this.tickCounter * 0.2) * 2.1).toFixed(2))
      : this.regime === 'CHOPPY_RANGE'
        ? 14.8
        : adxStats.adx ?? 19.4;
    const adxRising = isBullRegime || isBearRegime ? true : adxStats.rising;

    const rsiRaw = computeRsi(candles) ?? 50;
    const rsi = isBullRegime
      ? Number((61.5 + Math.sin(this.tickCounter * 0.25) * 2.8).toFixed(1))
      : isBearRegime
        ? Number((38.2 + Math.sin(this.tickCounter * 0.25) * 2.4).toFixed(1))
        : rsiRaw;

    const pcr = isBullRegime
      ? Number((1.24 + Math.sin(this.tickCounter * 0.15) * 0.05).toFixed(2))
      : isBearRegime
        ? Number((0.74 + Math.sin(this.tickCounter * 0.15) * 0.04).toFixed(2))
        : 0.98;

    const volumeRatio = isBullRegime || isBearRegime
      ? Number((1.88 + Math.abs(Math.sin(this.tickCounter * 0.3)) * 0.45).toFixed(2))
      : computeVolumeRatio(candles) ?? 0.95;

    const fib382Level = computeFib382Entry(last, !isBearRegime);

    // Option chain (only for index options)
    const atmStrike = Math.round(spot / spec.strikeStep) * spec.strikeStep;
    const optionChain: OptionQuote[] = [];
    const baseIv = this.regime === 'HIGH_VIX_SPIKE' ? 24.5 : isBearRegime ? 16.2 : 13.8;

    if (spec.kind === 'INDEX_OPTION') {
      for (let offset = -5; offset <= 5; offset++) {
        const strike = atmStrike + offset * spec.strikeStep;
        for (const side of ['CE', 'PE'] as const) {
          const greeks = approximateOptionPrice(spot, strike, side, baseIv + Math.abs(offset) * 0.45, 3);
          const depth = makeDepth(greeks.price, side, isBullRegime, strike + this.tickCounter + (side === 'CE' ? 1 : 9));
          const isAtm = strike === atmStrike;
          const moneyness: 'ATM' | 'ITM' | 'OTM' = isAtm
            ? 'ATM'
            : (side === 'CE' && strike < spot) || (side === 'PE' && strike > spot)
              ? 'ITM'
              : 'OTM';

          const oiBase = Math.round((48000 + Math.exp(-Math.abs(offset) * 0.35) * 195000) * (side === 'PE' && isBullRegime ? 1.28 : 1));
          const oiChange = Math.round(
            (isBullRegime && side === 'PE') || (isBearRegime && side === 'CE')
              ? 18500 + Math.abs(offset) * 1200
              : (isBullRegime && side === 'CE') || (isBearRegime && side === 'PE')
                ? -4200
                : 1200,
          );
          const optChangePct = Number(
            ((side === 'CE' ? changePct * 3.8 : -changePct * 3.8) + gaussianRandom(strike + this.tickCounter) * 1.4).toFixed(2),
          );

          let buildupTag: OptionQuote['buildupTag'] = 'Neutral';
          if (side === 'PE' && isBullRegime && oiChange > 0 && optChangePct < 0) buildupTag = 'Put Writing';
          else if (side === 'CE' && isBearRegime && oiChange > 0 && optChangePct < 0) buildupTag = 'Call Writing';
          else if (oiChange > 0 && optChangePct > 0) buildupTag = 'Long Buildup';
          else if (oiChange > 0 && optChangePct < 0) buildupTag = 'Short Buildup';
          else if (oiChange < 0 && optChangePct > 0) buildupTag = 'Short Covering';
          else if (oiChange < 0 && optChangePct < 0) buildupTag = 'Long Unwinding';

          optionChain.push({
            strike,
            side,
            symbol: `${id} ${strike} ${side}`,
            ltp: greeks.price,
            changePct: optChangePct,
            bid: depth.bid,
            ask: depth.ask,
            spreadPct: depth.spreadPct,
            volume: Math.round(140000 + Math.exp(-Math.abs(offset) * 0.4) * 620000),
            oi: oiBase,
            oiChange,
            iv: Number((baseIv + Math.abs(offset) * 0.45).toFixed(2)),
            delta: greeks.delta,
            gamma: greeks.gamma,
            theta: greeks.theta,
            vega: greeks.vega,
            moneyness,
            depthTop5Bids: depth.bids,
            depthTop5Asks: depth.asks,
            buildupTag,
          });
        }
      }
    }

    const oiSupportStrike = atmStrike - spec.strikeStep * 2;
    const oiResistanceStrike = atmStrike + spec.strikeStep * 2;

    const heavyweights: HeavyweightTick[] = spec.kind === 'INDEX_OPTION'
      ? spec.heavyweights.map((sym, idx) => {
          const hwBase = HW_BASE[sym] ?? 1000;
          const aligned = isBullRegime ? idx < 4 : isBearRegime ? idx >= 4 : idx % 2 === 0;
          const hwPct = isBullRegime ? 0.45 + idx * 0.14 : isBearRegime ? -0.48 - idx * 0.11 : (idx % 2 === 0 ? 0.12 : -0.11);
          const ltp = Number((hwBase * (1 + hwPct / 100)).toFixed(2));
          const vwap5m = Number((aligned ? ltp * 0.9965 : ltp * 1.0035).toFixed(2));
          return {
            symbol: sym,
            ltp,
            vwap5m,
            aboveVwap: ltp >= vwap5m,
            changePct: Number(hwPct.toFixed(2)),
          };
        })
      : [
          {
            symbol: 'USDINR',
            ltp: Number((84.62 + (isBullRegime ? 0.11 : -0.09)).toFixed(2)),
            vwap5m: 84.60,
            aboveVwap: !isBearRegime,
            changePct: isBullRegime ? 0.13 : -0.11,
          },
          {
            symbol: 'WTI',
            ltp: Number((70.85 + (isBullRegime ? 0.92 : -0.84)).toFixed(2)),
            vwap5m: 70.65,
            aboveVwap: !isBearRegime,
            changePct: isBullRegime ? 1.32 : -1.18,
          },
          {
            symbol: 'BRENT',
            ltp: Number((74.40 + (isBullRegime ? 0.88 : -0.79)).toFixed(2)),
            vwap5m: 74.20,
            aboveVwap: !isBearRegime,
            changePct: isBullRegime ? 1.20 : -1.06,
          },
        ];

    return {
      id,
      spec,
      badge: 'SIMULATED / PAPER',
      spot,
      prevClose,
      change,
      changePct,
      vwap,
      ema9,
      ema15,
      ema21,
      orbHigh,
      orbLow,
      adx,
      adxRising,
      rsi,
      pcr,
      volumeRatio,
      fib382Level,
      oiSupportStrike,
      oiResistanceStrike,
      heavyweights,
      usdInrChangePct: isBullRegime ? 0.13 : isBearRegime ? -0.11 : 0.02,
      wtiChangePct: isBullRegime ? 1.32 : isBearRegime ? -1.18 : 0.11,
      brentChangePct: isBullRegime ? 1.20 : isBearRegime ? -1.06 : 0.08,
      candles: candles.slice(),
      optionChain,
      atmCeDepthAvailable: spec.kind === 'INDEX_OPTION',
      atmPeDepthAvailable: spec.kind === 'INDEX_OPTION',
      lastUpdated: Date.now(),
    };
  }

  public getOverview(eiaBlackoutEnabled: boolean): MarketOverview {
    const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const clock = nowIst.toISOString().slice(11, 19) + ' IST';
    const badge: DataBadge = this.mode === 'REPLAY_SIMULATOR' ? 'SIMULATED / PAPER' : 'UNAVAILABLE';
    const eiaBlackoutActive = this.mode === 'REPLAY_SIMULATOR' && this.regime === 'EIA_BLACKOUT' && eiaBlackoutEnabled;

    if (this.mode === 'UNAVAILABLE') {
      return {
        badge: 'UNAVAILABLE',
        feedMode: 'UNAVAILABLE',
        regime: 'UNAVAILABLE',
        marketStatus: 'DISCONNECTED',
        indiaVix: null,
        advances: null,
        declines: null,
        adRatio: null,
        staleFeed: true,
        feedAgeMs: null,
        eiaBlackoutActive: false,
        eiaNextEvent: 'US EIA Weekly Report · Wed 19:45–20:30 IST',
        sessionClockIst: clock,
        globalCues: [
          {label: 'GIFT NIFTY', value: '—', changePct: null, badge: 'UNAVAILABLE'},
          {label: 'S&P 500', value: '—', changePct: null, badge: 'UNAVAILABLE'},
          {label: 'NASDAQ 100', value: '—', changePct: null, badge: 'UNAVAILABLE'},
          {label: 'Dow Jones', value: '—', changePct: null, badge: 'UNAVAILABLE'},
          {label: 'USD / INR', value: '—', changePct: null, badge: 'UNAVAILABLE'},
          {label: 'WTI Crude', value: '—', changePct: null, badge: 'UNAVAILABLE'},
          {label: 'Brent Crude', value: '—', changePct: null, badge: 'UNAVAILABLE'},
        ],
        instruments: {
          NIFTY: this.buildUnavailableInstrument('NIFTY'),
          BANKNIFTY: this.buildUnavailableInstrument('BANKNIFTY'),
          SENSEX: this.buildUnavailableInstrument('SENSEX'),
          CRUDEOIL: this.buildUnavailableInstrument('CRUDEOIL'),
        },
      };
    }

    const feedAgeMs = this.lastTickAt ? Date.now() - this.lastTickAt : 0;
    const isBull = this.regime === 'TRENDING_BULL';
    const isBear = this.regime === 'TRENDING_BEAR';
    const indiaVix = this.regime === 'HIGH_VIX_SPIKE' ? 24.8 : isBear ? 16.4 : 13.6;
    const advances = isBull ? 1680 : isBear ? 690 : 1120;
    const declines = isBull ? 760 : isBear ? 1740 : 1090;
    const adRatio = Number((advances / declines).toFixed(2));

    return {
      badge,
      feedMode: this.mode,
      regime: this.regime,
      marketStatus: eiaBlackoutActive ? 'BLACKOUT' : 'OPEN',
      indiaVix,
      advances,
      declines,
      adRatio,
      staleFeed: feedAgeMs > 8000,
      feedAgeMs,
      eiaBlackoutActive,
      eiaNextEvent: eiaBlackoutActive ? 'ACTIVE NOW · Crude entries blocked' : 'US EIA Weekly Report · Wed 19:45–20:30 IST',
      sessionClockIst: clock,
      globalCues: [
        {label: 'GIFT NIFTY', value: isBull ? '24,782' : isBear ? '24,548' : '24,688', changePct: isBull ? 0.42 : isBear ? -0.53 : 0.04, badge},
        {label: 'S&P 500', value: isBull ? '6,042.10' : isBear ? '5,948.20' : '6,001.50', changePct: isBull ? 0.68 : isBear ? -0.82 : 0.08, badge},
        {label: 'NASDAQ 100', value: isBull ? '21,610.40' : isBear ? '21,180.10' : '21,420.00', changePct: isBull ? 0.94 : isBear ? -1.12 : 0.12, badge},
        {label: 'Dow Jones', value: isBull ? '43,920' : isBear ? '43,410' : '43,720', changePct: isBull ? 0.36 : isBear ? -0.44 : 0.02, badge},
        {label: 'USD / INR', value: isBull ? '84.73' : '84.53', changePct: isBull ? 0.13 : -0.11, badge},
        {label: 'WTI Crude', value: isBull ? '$71.77' : '$70.01', changePct: isBull ? 1.32 : -1.18, badge},
        {label: 'Brent Crude', value: isBull ? '$75.28' : '$73.61', changePct: isBull ? 1.20 : -1.06, badge},
      ],
      instruments: {
        NIFTY: this.buildSimulatedInstrument('NIFTY'),
        BANKNIFTY: this.buildSimulatedInstrument('BANKNIFTY'),
        SENSEX: this.buildSimulatedInstrument('SENSEX'),
        CRUDEOIL: this.buildSimulatedInstrument('CRUDEOIL'),
      },
    };
  }
}
