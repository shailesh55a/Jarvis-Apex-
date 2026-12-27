import {
  Activity,
  CheckCircle2,
  ShieldAlert,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type UTCTimestamp,
  createChart,
} from 'lightweight-charts';
import React, {useEffect, useRef, useState} from 'react';
import type {SwingStockSignal} from '../types/terminal';
import {HonestyBadge, formatINR, formatSignedINR} from './ui/Badges';

interface SwingStockChartModalProps {
  signal: SwingStockSignal | null;
  onClose: () => void;
  onApprove: (id: string, qty?: number) => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
  onClosePosition: (id: string) => Promise<void>;
}

function computeEmaSeries(candles: SwingStockSignal['candles'], period: number) {
  const k = 2 / (period + 1);
  let ema = candles[0]?.close ?? 0;
  return candles.map((c, idx) => {
    ema = idx === 0 ? c.close : c.close * k + ema * (1 - k);
    return {time: c.time as UTCTimestamp, value: Number(ema.toFixed(2))};
  });
}

export const SwingStockChartModal: React.FC<SwingStockChartModalProps> = ({
  signal,
  onClose,
  onApprove,
  onDismiss,
  onClosePosition,
}) => {
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<{
    update: (bar: {time: UTCTimestamp; open: number; high: number; low: number; close: number}) => void;
  } | null>(null);
  const [showEma9, setShowEma9] = useState(true);
  const [showEma21, setShowEma21] = useState(true);
  const [qtyInput, setQtyInput] = useState<number>(signal?.qty ?? 1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (signal) {
      setQtyInput(signal.qty);
      setError(null);
    }
  }, [signal?.id, signal?.qty]);

  useEffect(() => {
    if (!signal || !chartContainerRef.current) return;
    const container = chartContainerRef.current;

    const chart = createChart(container, {
      layout: {
        background: {type: ColorType.Solid, color: '#0B0E14'},
        textColor: '#94A3B8',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: {color: '#171C28'},
        horzLines: {color: '#171C28'},
      },
      rightPriceScale: {
        borderColor: '#1E222D',
      },
      timeScale: {
        borderColor: '#1E222D',
        timeVisible: false,
      },
      crosshair: {
        vertLine: {color: '#3B82F6', labelBackgroundColor: '#1E293B'},
        horzLine: {color: '#3B82F6', labelBackgroundColor: '#1E293B'},
      },
      width: container.clientWidth || 640,
      height: Math.max(280, container.clientHeight || 340),
    });
    chartRef.current = chart;

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#00C087',
      downColor: '#FF4D4F',
      borderVisible: false,
      wickUpColor: '#00C087',
      wickDownColor: '#FF4D4F',
    });
    candleSeriesRef.current = candleSeries;
    candleSeries.setData(
      signal.candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );

    const volSeries = chart.addSeries(HistogramSeries, {
      priceFormat: {type: 'volume'},
      priceScaleId: '',
    });
    chart.priceScale('').applyOptions({
      scaleMargins: {top: 0.8, bottom: 0},
    });
    volSeries.setData(
      signal.candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(0, 192, 135, 0.25)' : 'rgba(255, 77, 79, 0.25)',
      })),
    );

    if (showEma9 && signal.candles.length > 1) {
      const ema9Series = chart.addSeries(LineSeries, {
        color: '#22D3EE',
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      ema9Series.setData(computeEmaSeries(signal.candles, 9));
    }

    if (showEma21 && signal.candles.length > 1) {
      const ema21Series = chart.addSeries(LineSeries, {
        color: '#A855F7',
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      ema21Series.setData(computeEmaSeries(signal.candles, 21));
    }

    candleSeries.createPriceLine({
      price: signal.entryPrice,
      color: '#3B82F6',
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: 'Entry',
    });
    candleSeries.createPriceLine({
      price: signal.stopLoss,
      color: '#FF4D4F',
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: 'SL',
    });
    candleSeries.createPriceLine({
      price: signal.target,
      color: '#00C087',
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: 'Target',
    });

    chart.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (!chartContainerRef.current) return;
      chart.applyOptions({
        width: chartContainerRef.current.clientWidth,
        height: Math.max(280, chartContainerRef.current.clientHeight),
      });
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      candleSeriesRef.current = null;
      chart.remove();
      chartRef.current = null;
    };
  }, [signal?.id, signal?.entryPrice, signal?.stopLoss, signal?.target, showEma9, showEma21]);

  useEffect(() => {
    if (!signal || !candleSeriesRef.current || signal.candles.length === 0) return;
    const last = signal.candles[signal.candles.length - 1];
    try {
      candleSeriesRef.current.update({
        time: last.time as UTCTimestamp,
        open: last.open,
        high: last.high,
        low: last.low,
        close: last.close,
      });
    } catch {
      // ignore if chart recreating
    }
  }, [signal?.currentPrice, signal?.updatedAt]);

  if (!signal) return null;

  const pa = signal.positionAnalysis;
  const isPending = signal.status === 'PENDING';
  const isApproved = signal.status === 'APPROVED';
  const estCapital = Math.round(qtyInput * signal.currentPrice);
  const estLoss = Math.round(Math.max(0, signal.currentPrice - signal.stopLoss) * qtyInput);
  const estProfit = Math.round(Math.max(0, signal.target - signal.currentPrice) * qtyInput);

  const recBadgeColor =
    pa.recommendation === 'TARGET_REACHED' || pa.recommendation === 'BOOK_PARTIAL'
      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
      : pa.recommendation === 'TRAIL_SL'
        ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
        : pa.recommendation === 'EXIT_RISK'
          ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
          : pa.recommendation === 'HOLD'
            ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
            : 'border-amber-500/40 bg-amber-500/15 text-amber-300';

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 flex flex-col w-full max-w-4xl max-h-[94vh] rounded-2xl border border-[#1E222D] bg-[#131722] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E222D] bg-[#0D1017] px-4 py-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#00C087] shrink-0" />
              <span className="font-display text-sm sm:text-base font-bold text-white">
                {signal.symbol}
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                {signal.exchange} · {signal.sector}
              </span>
              <HonestyBadge badge={signal.badge} compact />
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                  signal.status === 'APPROVED'
                    ? 'border-[#00C087]/40 bg-[#00C087]/15 text-[#00C087]'
                    : signal.status === 'PENDING'
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                      : signal.status === 'CLOSED'
                        ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                        : 'border-slate-600 bg-slate-800 text-slate-400'
                }`}
              >
                {signal.status === 'DISMISSED' ? 'NOT INTERESTED' : signal.status}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">{signal.companyName} · Hold: {signal.holdingDays}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowEma9((v) => !v)}
              className={`rounded-md border px-2 py-1 font-mono text-[10px] font-semibold transition ${
                showEma9
                  ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
                  : 'border-[#1E222D] text-slate-500'
              }`}
            >
              EMA 9
            </button>
            <button
              onClick={() => setShowEma21((v) => !v)}
              className={`rounded-md border px-2 py-1 font-mono text-[10px] font-semibold transition ${
                showEma21
                  ? 'border-purple-500/50 bg-purple-500/15 text-purple-300'
                  : 'border-[#1E222D] text-slate-500'
              }`}
            >
              EMA 21
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1A1F2E] hover:text-white"
              aria-label="Close stock chart"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3.5">
          {/* Chart Container */}
          <div className="rounded-xl border border-[#1E222D] bg-[#0B0E14] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E222D] px-3 py-2 text-[11px] font-mono tabular-nums">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-slate-400">
                  LTP <strong className="text-white">{formatINR(signal.currentPrice)}</strong>
                </span>
                <span className="text-[#3B82F6]">
                  Entry <strong>{formatINR(signal.entryPrice)}</strong>
                </span>
                <span className="text-[#FF4D4F]">
                  SL <strong>{formatINR(signal.stopLoss)}</strong>
                </span>
                <span className="text-[#00C087]">
                  TGT <strong>{formatINR(signal.target)}</strong>
                </span>
              </div>
              <span className="text-[10px] text-slate-400">
                Daily (60D) · R:R 1:{signal.riskReward} · Score {signal.score}/100
              </span>
            </div>
            <div ref={chartContainerRef} className="w-full h-[290px] sm:h-[340px]" />
          </div>

          {/* Position Now Analysis Panel */}
          <div className="rounded-xl border border-[#1E222D] bg-[#0B0E14] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#3B82F6]" />
                <h3 className="font-display text-xs sm:text-sm font-semibold text-white">
                  Position Now Analysis
                </h3>
              </div>
              <span className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold ${recBadgeColor}`}>
                {pa.recommendation.replace('_', ' ')}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
              <div className="rounded-lg border border-[#1E222D] bg-[#131722] p-2.5">
                <div className="text-[10px] text-slate-400 font-sans">Current Move</div>
                <div className={`text-sm font-bold ${pa.unrealizedPct >= 0 ? 'text-[#00C087]' : 'text-[#FF4D4F]'}`}>
                  {pa.unrealizedPct >= 0 ? '+' : ''}
                  {pa.unrealizedPct}%
                </div>
                {isApproved && (
                  <div className={`text-[10px] ${pa.unrealizedPnl >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {formatSignedINR(pa.unrealizedPnl)}
                  </div>
                )}
              </div>
              <div className="rounded-lg border border-[#1E222D] bg-[#131722] p-2.5">
                <div className="text-[10px] text-slate-400 font-sans">To Target</div>
                <div className="text-sm font-bold text-[#00C087]">+{Math.max(0, pa.distToTargetPct)}%</div>
                <div className="text-[10px] text-slate-500">Progress {pa.progressToTargetPct}%</div>
              </div>
              <div className="rounded-lg border border-[#1E222D] bg-[#131722] p-2.5">
                <div className="text-[10px] text-slate-400 font-sans">SL Buffer</div>
                <div className="text-sm font-bold text-amber-300">{pa.distToSlPct}%</div>
                <div className="text-[10px] text-slate-500">SL {formatINR(signal.stopLoss)}</div>
              </div>
              <div className="rounded-lg border border-[#1E222D] bg-[#131722] p-2.5">
                <div className="text-[10px] text-slate-400 font-sans">Trend / RSI</div>
                <div className={`text-sm font-bold ${pa.trendBias === 'BULLISH' ? 'text-[#00C087]' : pa.trendBias === 'BEARISH' ? 'text-[#FF4D4F]' : 'text-amber-300'}`}>
                  {pa.trendBias}
                </div>
                <div className="text-[10px] text-slate-500">RSI {pa.rsi} · Vol {signal.volumeSurgeX}x</div>
              </div>
            </div>

            {/* Progress bar Entry -> Target */}
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] font-mono text-slate-400">
                <span>SL {formatINR(signal.stopLoss)}</span>
                <span>Entry {formatINR(signal.entryPrice)}</span>
                <span>Target {formatINR(signal.target)}</span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#1E222D] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    pa.unrealizedPct >= 0 ? 'bg-gradient-to-r from-[#3B82F6] to-[#00C087]' : 'bg-[#FF4D4F]'
                  }`}
                  style={{width: `${Math.max(4, pa.progressToTargetPct)}%`}}
                />
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{pa.summary}</p>
            <p className="text-[11px] text-slate-400 border-t border-[#1E222D] pt-2">
              <strong className="text-slate-200">Thesis:</strong> {signal.rationale}
            </p>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="border-t border-[#1E222D] bg-[#0D1017] px-4 py-3">
          {isPending && (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
                <label className="text-slate-400 flex items-center gap-1.5">
                  Qty
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={qtyInput}
                    onChange={(e) => setQtyInput(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 rounded border border-[#1E222D] bg-[#131722] px-2 py-1 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
                  />
                </label>
                <span className="text-slate-400">
                  Cap <strong className="text-white">{formatINR(estCapital, 0)}</strong>
                </span>
                <span className="text-rose-400">Risk {formatINR(estLoss, 0)}</span>
                <span className="text-[#00C087]">Reward +{formatINR(estProfit, 0)}</span>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  disabled={busy}
                  onClick={() => runAction(() => onDismiss(signal.id))}
                  className="flex-1 sm:flex-none rounded-lg border border-[#1E222D] bg-[#131722] px-3 py-2 text-xs font-semibold text-slate-300 hover:border-rose-500/60 hover:text-rose-300 inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <XCircle className="h-3.5 w-3.5" /> Not Interested
                </button>
                <button
                  disabled={busy}
                  onClick={() => runAction(() => onApprove(signal.id, qtyInput))}
                  className="btn-glow-green flex-1 sm:flex-none rounded-lg bg-[#00C087] px-4 py-2 text-xs font-bold text-[#051410] hover:bg-[#00d696] inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Buy
                </button>
              </div>
            </div>
          )}

          {isApproved && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-mono tabular-nums text-slate-300">
                Holding <strong className="text-white">{signal.qty}</strong> shares @{' '}
                {formatINR(signal.entryPrice)} · Live P&amp;L:{' '}
                <strong className={pa.unrealizedPnl >= 0 ? 'text-[#00C087]' : 'text-[#FF4D4F]'}>
                  {formatSignedINR(pa.unrealizedPnl)}
                </strong>
              </div>
              <button
                disabled={busy}
                onClick={() => runAction(() => onClosePosition(signal.id))}
                className="rounded-lg border border-rose-500/50 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-40"
              >
                Close &amp; Book P&amp;L
              </button>
            </div>
          )}

          {!isPending && !isApproved && (
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>
                Status: <strong className="text-slate-200">{signal.status === 'DISMISSED' ? 'Not Interested' : 'Closed'}</strong>
                {signal.realizedPnl !== null && (
                  <>
                    {' '}· Realized{' '}
                    <strong className={signal.realizedPnl >= 0 ? 'text-[#00C087]' : 'text-[#FF4D4F]'}>
                      {formatSignedINR(signal.realizedPnl)}
                    </strong>
                  </>
                )}
              </span>
              <button
                onClick={onClose}
                className="rounded-lg border border-[#1E222D] px-3 py-1.5 text-xs text-slate-200 hover:bg-[#1A1F2E]"
              >
                Close Window
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
