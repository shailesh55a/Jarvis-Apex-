import {
  Activity,
  CheckCircle2,
  GripHorizontal,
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
  PriceScaleMode,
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
  const [autoScaleOn, setAutoScaleOn] = useState(true);
  const [logScale, setLogScale] = useState(false);
  const [chartHeight, setChartHeight] = useState<number>(330);
  const [isResizing, setIsResizing] = useState(false);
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
        background: {type: ColorType.Solid, color: '#FFFFFF'},
        textColor: '#5B6675',
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: 11,
      },
      grid: {
        vertLines: {color: '#F1F3F6'},
        horzLines: {color: '#F1F3F6'},
      },
      rightPriceScale: {
        borderColor: '#E5E7EB',
        autoScale: true,
        minimumWidth: 66,
        scaleMargins: {top: 0.1, bottom: 0.18},
      },
      timeScale: {
        borderColor: '#E5E7EB',
        timeVisible: false,
        rightOffset: 6,
        minBarSpacing: 1.5,
        fixLeftEdge: false,
        fixRightEdge: false,
      },
      crosshair: {
        vertLine: {color: '#4F46E5', labelBackgroundColor: '#1B2430'},
        horzLine: {color: '#4F46E5', labelBackgroundColor: '#1B2430'},
      },
      handleScroll: {mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true},
      handleScale: {
        axisPressedMouseMove: {time: true, price: true},
        axisDoubleClickReset: {time: true, price: true},
        mouseWheel: true,
        pinch: true,
      },
      kineticScroll: {touch: true, mouse: true},
      width: container.clientWidth || 640,
      height: Math.max(220, container.clientHeight || 330),
    });
    chartRef.current = chart;

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#16A34A',
      downColor: '#DC2626',
      borderVisible: false,
      wickUpColor: '#16A34A',
      wickDownColor: '#DC2626',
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
      color: '#4F46E5',
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: 'Entry',
    });
    candleSeries.createPriceLine({
      price: signal.stopLoss,
      color: '#DC2626',
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: 'SL',
    });
    candleSeries.createPriceLine({
      price: signal.target,
      color: '#16A34A',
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
        height: Math.max(220, chartContainerRef.current.clientHeight),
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
    chartRef.current?.priceScale('right').applyOptions({
      mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
    });
  }, [logScale, signal?.id]);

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
      ? 'border-emerald-500/40 bg-emerald-500/15 text-[#16A34A]'
      : pa.recommendation === 'TRAIL_SL'
        ? 'border-[#D1D5DB] bg-[#F1F3F6] text-[#1B2430]'
        : pa.recommendation === 'EXIT_RISK'
          ? 'border-rose-500/40 bg-rose-500/15 text-[#DC2626]'
          : pa.recommendation === 'HOLD'
            ? 'border-blue-500/40 bg-blue-500/15 text-[#4F46E5]'
            : 'border-amber-500/40 bg-amber-500/15 text-[#92400E]';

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
      <div className="absolute inset-0 bg-[#1B2430]/35 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 flex flex-col w-full max-w-4xl max-h-[94vh] rounded-2xl border border-[#E5E7EB] bg-white shadow-lg overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] bg-[#F6F7F9] px-4 py-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#16A34A] shrink-0" />
              <span className="font-display text-sm sm:text-base font-bold text-[#1B2430]">
                {signal.symbol}
              </span>
              <span className="font-mono text-[10px] text-[#5B6675]">
                {signal.exchange} · {signal.sector}
              </span>
              <HonestyBadge badge={signal.badge} compact />
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                  signal.status === 'APPROVED'
                    ? 'border-[#16A34A]/40 bg-[#16A34A]/15 text-[#16A34A]'
                    : signal.status === 'PENDING'
                      ? 'border-amber-500/40 bg-amber-500/15 text-[#92400E]'
                      : signal.status === 'CLOSED'
                        ? 'border-blue-500/40 bg-blue-500/15 text-[#4F46E5]'
                        : 'border-[#D1D5DB] bg-[#F1F3F6] text-[#5B6675]'
                }`}
              >
                {signal.status === 'DISMISSED' ? 'NOT INTERESTED' : signal.status}
              </span>
            </div>
            <p className="text-[11px] text-[#5B6675] truncate">{signal.companyName} · Hold: {signal.holdingDays}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowEma9((v) => !v)}
              className={`rounded-md border px-2 py-1 font-mono text-[10px] font-semibold transition ${
                showEma9
                  ? 'border-[#D1D5DB] bg-[#F1F3F6] text-[#1B2430]'
                  : 'border-[#E5E7EB] text-[#6B7686]'
              }`}
            >
              EMA 9
            </button>
            <button
              onClick={() => setShowEma21((v) => !v)}
              className={`rounded-md border px-2 py-1 font-mono text-[10px] font-semibold transition ${
                showEma21
                  ? 'border-[#D1D5DB] bg-[#F1F3F6] text-[#1B2430]'
                  : 'border-[#E5E7EB] text-[#6B7686]'
              }`}
            >
              EMA 21
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#5B6675] hover:bg-[#F1F3F6] hover:text-[#1B2430]"
              aria-label="Close stock chart"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3.5">
          {/* Chart Container */}
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F6F7F9] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] px-3 py-2 text-[11px] font-mono tabular-nums">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[#5B6675]">
                  LTP <strong className="text-[#1B2430]">{formatINR(signal.currentPrice)}</strong>
                </span>
                <span className="text-[#4F46E5]">
                  Entry <strong>{formatINR(signal.entryPrice)}</strong>
                </span>
                <span className="text-[#DC2626]">
                  SL <strong>{formatINR(signal.stopLoss)}</strong>
                </span>
                <span className="text-[#16A34A]">
                  TGT <strong>{formatINR(signal.target)}</strong>
                </span>
              </div>
              <span className="text-[10px] text-[#5B6675]">
                Daily (60D) · R:R 1:{signal.riskReward} · Score {signal.score}/100
              </span>
            </div>
            <div className="relative" style={{height: `${chartHeight}px`}}>
              <div
                ref={chartContainerRef}
                onPointerDown={(e) => {
                  const el = chartContainerRef.current;
                  if (!el) return;
                  const rect = el.getBoundingClientRect();
                  if (e.clientX >= rect.right - 70 && e.clientY <= rect.bottom - 26) {
                    setAutoScaleOn(false);
                  }
                }}
                onDoubleClick={(e) => {
                  const el = chartContainerRef.current;
                  if (!el) return;
                  const rect = el.getBoundingClientRect();
                  if (e.clientX >= rect.right - 70) {
                    chartRef.current?.priceScale('right').applyOptions({autoScale: true});
                    setAutoScaleOn(true);
                  } else if (e.clientY >= rect.bottom - 28) {
                    chartRef.current?.timeScale().fitContent();
                  }
                }}
                className="w-full h-full touch-none select-none"
              />
              <div className="absolute bottom-7 right-[72px] z-20 flex items-center gap-0.5 rounded-md border border-[#E5E7EB] bg-white/95 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    const next = !autoScaleOn;
                    setAutoScaleOn(next);
                    chartRef.current?.priceScale('right').applyOptions({autoScale: next});
                  }}
                  title="Toggle Auto-scale (drag price axis vertically to stretch)"
                  className={`rounded px-1.5 py-0.5 font-semibold transition ${
                    autoScaleOn
                      ? 'bg-[#EEF2FF] text-[#4F46E5] border border-[#4F46E5]'
                      : 'text-[#5B6675] hover:bg-[#F1F3F6] hover:text-[#1B2430] border border-transparent'
                  }`}
                >
                  A
                </button>
                <button
                  type="button"
                  onClick={() => setLogScale((v) => !v)}
                  title="Toggle Logarithmic price scale"
                  className={`rounded px-1.5 py-0.5 font-semibold transition ${
                    logScale
                      ? 'bg-[#EEF2FF] text-[#4F46E5] border border-[#4F46E5]'
                      : 'text-[#5B6675] hover:bg-[#F1F3F6] hover:text-[#1B2430] border border-transparent'
                  }`}
                >
                  L
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const chart = chartRef.current;
                    const range = chart?.timeScale().getVisibleLogicalRange();
                    if (!chart || !range) return;
                    const c = (range.from + range.to) / 2;
                    const h = Math.max(4, ((range.to - range.from) / 2) * 0.75);
                    chart.timeScale().setVisibleLogicalRange({from: c - h, to: c + h});
                  }}
                  title="Zoom in"
                  className="rounded px-1.5 py-0.5 text-[#334155] hover:bg-[#F1F3F6] hover:text-[#1B2430] transition"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const chart = chartRef.current;
                    const range = chart?.timeScale().getVisibleLogicalRange();
                    if (!chart || !range) return;
                    const c = (range.from + range.to) / 2;
                    const h = Math.max(4, ((range.to - range.from) / 2) * 1.33);
                    chart.timeScale().setVisibleLogicalRange({from: c - h, to: c + h});
                  }}
                  title="Zoom out"
                  className="rounded px-1.5 py-0.5 text-[#334155] hover:bg-[#F1F3F6] hover:text-[#1B2430] transition"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => {
                    chartRef.current?.priceScale('right').applyOptions({autoScale: true});
                    chartRef.current?.timeScale().fitContent();
                    setAutoScaleOn(true);
                  }}
                  title="Fit & reset chart"
                  className="rounded px-1.5 py-0.5 text-[#334155] hover:bg-[#F1F3F6] hover:text-[#1B2430] transition"
                >
                  Fit
                </button>
              </div>
            </div>
            <button
              type="button"
              onDoubleClick={() => setChartHeight(330)}
              onPointerDown={(e) => {
                e.preventDefault();
                const btn = e.currentTarget;
                try {
                  btn.setPointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                const startY = e.clientY;
                const base = chartHeight;
                setIsResizing(true);
                const onMove = (ev: PointerEvent) => {
                  setChartHeight(Math.max(220, Math.min(680, Math.round(base + (ev.clientY - startY)))));
                };
                const onUp = (ev: PointerEvent) => {
                  setIsResizing(false);
                  try {
                    btn.releasePointerCapture(ev.pointerId);
                  } catch {
                    // ignore
                  }
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                  window.removeEventListener('pointercancel', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
                window.addEventListener('pointercancel', onUp);
              }}
              title="Drag to stretch chart height · Double-click to reset"
              className={`w-full h-5 sm:h-4 flex items-center justify-center gap-2 border-t cursor-ns-resize transition select-none touch-none ${
                isResizing
                  ? 'border-[#D1D5DB] bg-[#F1F3F6] text-[#1B2430]'
                  : 'border-[#E5E7EB] bg-[#F6F7F9] text-[#6B7686] hover:text-[#1B2430]'
              }`}
            >
              <span className={`h-1 w-8 rounded-full ${isResizing ? 'bg-[#F1F3F6]' : 'bg-slate-600'}`} />
              <GripHorizontal className="h-3 w-3" />
              {isResizing && <span className="font-mono text-[10px] font-semibold">{chartHeight}px</span>}
            </button>
          </div>

          {/* Position Now Analysis Panel */}
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F6F7F9] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#4F46E5]" />
                <h3 className="font-display text-xs sm:text-sm font-semibold text-[#1B2430]">
                  Position Now Analysis
                </h3>
              </div>
              <span className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold ${recBadgeColor}`}>
                {pa.recommendation.replace('_', ' ')}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
              <div className="rounded-lg border border-[#E5E7EB] bg-white p-2.5">
                <div className="text-[10px] text-[#5B6675] font-sans">Current Move</div>
                <div className={`text-sm font-bold ${pa.unrealizedPct >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                  {pa.unrealizedPct >= 0 ? '+' : ''}
                  {pa.unrealizedPct}%
                </div>
                {isApproved && (
                  <div className={`text-[10px] ${pa.unrealizedPnl >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                    {formatSignedINR(pa.unrealizedPnl)}
                  </div>
                )}
              </div>
              <div className="rounded-lg border border-[#E5E7EB] bg-white p-2.5">
                <div className="text-[10px] text-[#5B6675] font-sans">To Target</div>
                <div className="text-sm font-bold text-[#16A34A]">+{Math.max(0, pa.distToTargetPct)}%</div>
                <div className="text-[10px] text-[#6B7686]">Progress {pa.progressToTargetPct}%</div>
              </div>
              <div className="rounded-lg border border-[#E5E7EB] bg-white p-2.5">
                <div className="text-[10px] text-[#5B6675] font-sans">SL Buffer</div>
                <div className="text-sm font-bold text-[#92400E]">{pa.distToSlPct}%</div>
                <div className="text-[10px] text-[#6B7686]">SL {formatINR(signal.stopLoss)}</div>
              </div>
              <div className="rounded-lg border border-[#E5E7EB] bg-white p-2.5">
                <div className="text-[10px] text-[#5B6675] font-sans">Trend / RSI</div>
                <div className={`text-sm font-bold ${pa.trendBias === 'BULLISH' ? 'text-[#16A34A]' : pa.trendBias === 'BEARISH' ? 'text-[#DC2626]' : 'text-[#92400E]'}`}>
                  {pa.trendBias}
                </div>
                <div className="text-[10px] text-[#6B7686]">RSI {pa.rsi} · Vol {signal.volumeSurgeX}x</div>
              </div>
            </div>

            {/* Progress bar Entry -> Target */}
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] font-mono text-[#5B6675]">
                <span>SL {formatINR(signal.stopLoss)}</span>
                <span>Entry {formatINR(signal.entryPrice)}</span>
                <span>Target {formatINR(signal.target)}</span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#262B36] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    pa.unrealizedPct >= 0 ? 'bg-[#4F46E5]' : 'bg-[#DC2626]'
                  }`}
                  style={{width: `${Math.max(4, pa.progressToTargetPct)}%`}}
                />
              </div>
            </div>

            <p className="text-xs text-[#334155] leading-relaxed">{pa.summary}</p>
            <p className="text-[11px] text-[#5B6675] border-t border-[#E5E7EB] pt-2">
              <strong className="text-[#1B2430]">Thesis:</strong> {signal.rationale}
            </p>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-[#DC2626]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="border-t border-[#E5E7EB] bg-[#F6F7F9] px-4 py-3">
          {isPending && (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
                <label className="text-[#5B6675] flex items-center gap-1.5">
                  Qty
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={qtyInput}
                    onChange={(e) => setQtyInput(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 rounded border border-[#E5E7EB] bg-white px-2 py-1 text-xs text-[#1B2430] focus:border-[#4F46E5] focus:outline-none"
                  />
                </label>
                <span className="text-[#5B6675]">
                  Cap <strong className="text-[#1B2430]">{formatINR(estCapital, 0)}</strong>
                </span>
                <span className="text-[#DC2626]">Risk {formatINR(estLoss, 0)}</span>
                <span className="text-[#16A34A]">Reward +{formatINR(estProfit, 0)}</span>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  disabled={busy}
                  onClick={() => runAction(() => onDismiss(signal.id))}
                  className="flex-1 sm:flex-none rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#334155] hover:border-rose-500/60 hover:text-[#DC2626] inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <XCircle className="h-3.5 w-3.5" /> Not Interested
                </button>
                <button
                  disabled={busy}
                  onClick={() => runAction(() => onApprove(signal.id, qtyInput))}
                  className=" flex-1 sm:flex-none rounded-lg bg-[#16A34A] px-4 py-2 text-xs font-bold text-[#1B2430] hover:bg-[#15803D] inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Buy
                </button>
              </div>
            </div>
          )}

          {isApproved && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-mono tabular-nums text-[#334155]">
                Holding <strong className="text-[#1B2430]">{signal.qty}</strong> shares @{' '}
                {formatINR(signal.entryPrice)} · Live P&amp;L:{' '}
                <strong className={pa.unrealizedPnl >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}>
                  {formatSignedINR(pa.unrealizedPnl)}
                </strong>
              </div>
              <button
                disabled={busy}
                onClick={() => runAction(() => onClosePosition(signal.id))}
                className="rounded-lg border border-rose-500/50 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-[#DC2626] hover:bg-rose-500/25 disabled:opacity-40"
              >
                Close &amp; Book P&amp;L
              </button>
            </div>
          )}

          {!isPending && !isApproved && (
            <div className="flex items-center justify-between text-xs text-[#5B6675]">
              <span>
                Status: <strong className="text-[#1B2430]">{signal.status === 'DISMISSED' ? 'Not Interested' : 'Closed'}</strong>
                {signal.realizedPnl !== null && (
                  <>
                    {' '}· Realized{' '}
                    <strong className={signal.realizedPnl >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}>
                      {formatSignedINR(signal.realizedPnl)}
                    </strong>
                  </>
                )}
              </span>
              <button
                onClick={onClose}
                className="rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-xs text-[#1B2430] hover:bg-[#F1F3F6]"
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
