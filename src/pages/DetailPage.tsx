import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  HistogramSeries,
  LineSeries,
  type IChartApi,
  type SeriesMarker,
  type UTCTimestamp,
} from 'lightweight-charts';
import {
  ArrowLeft,
  BellPlus,
  Eraser,
  Minus,
  MousePointer2,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  buildIndicatorSnapshot,
  calcEMA,
  calcMACD,
  calcRSI,
  calcSupportResistance,
  calcVWAP,
  formatINR,
} from '../domain/calculations';
import { computeSimpleGlowSignals } from '../domain/signalEngine';
import { marketDataService } from '../services/marketDataService';
import { useApexStore } from '../store/useApexStore';
import type { Candle, Timeframe } from '../types/trading';
import { Badge, ChangeText, ErrorState, FlashPrice, Skeleton } from '../components/ui/Common';
import { OptionChainPage } from './OptionChainPage';
import { StrategyBuilderPage } from './StrategyBuilderPage';

type DetailTab = 'CHAIN' | 'FUTURES' | 'STRATEGIES' | 'CONSTITUENTS';
type DrawTool = 'CURSOR' | 'TREND' | 'HLINE' | 'LONG_BOX' | 'SHORT_BOX';

interface SvgDrawing {
  id: string;
  tool: Exclude<DrawTool, 'CURSOR'>;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const CHART_INDICES = ['NIFTY 50', 'BANKNIFTY', 'SENSEX', 'FINNIFTY', 'CRUDEOIL', 'NATURALGAS'];

export const DetailPage: React.FC = () => {
  const { symbol } = useParams<{ symbol: string }>();
  const decoded = symbol ? decodeURIComponent(symbol) : 'NIFTY 50';
  const navigate = useNavigate();

  const {
    instruments,
    flashMap,
    openOrderTicket,
    addPriceAlert,
    chartPositions,
    updateChartPosition,
    removeChartPosition,
    customIndicators,
    addCustomIndicator,
    toggleCustomIndicator,
    deleteCustomIndicator,
    generateLiveSignal,
    setSignalInboxOpen,
  } = useApexStore();

  const inst = instruments.find((i) => i.symbol === decoded) ?? instruments[0];
  const activePositions = useMemo(
    () => chartPositions.filter((p) => p.symbol === decoded && p.active),
    [chartPositions, decoded],
  );

  const [timeframe, setTimeframe] = useState<Timeframe>('5m');
  const [candles, setCandles] = useState<Candle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<DetailTab>('CHAIN');

  // Simple Glow default ON, clutter lines default OFF so chart stays ultra clean
  const [showSimpleGlow, setShowSimpleGlow] = useState(true);
  const [showEma, setShowEma] = useState(false);
  const [showVwap, setShowVwap] = useState(false);
  const [showSr, setShowSr] = useState(false);
  const [showRsi, setShowRsi] = useState(false);
  const [showMacd, setShowMacd] = useState(false);
  const [showIndPanel, setShowIndPanel] = useState(false);

  // Custom indicator form
  const [newIndName, setNewIndName] = useState('My Scalper');
  const [newFast, setNewFast] = useState('5');
  const [newSlow, setNewSlow] = useState('13');
  const [newBuyColor, setNewBuyColor] = useState('#22C55E');
  const [newSellColor, setNewSellColor] = useState('#EF4444');

  // Drawing tools state
  const [drawTool, setDrawTool] = useState<DrawTool>('CURSOR');
  const [drawings, setDrawings] = useState<SvgDrawing[]>([]);
  const [draftDraw, setDraftDraw] = useState<SvgDrawing | null>(null);

  // Inline SL/Target edit buffer for active chart positions
  const [posEdits, setPosEdits] = useState<Record<string, { entry: string; sl: string; target: string }>>({});

  const mainChartRef = useRef<HTMLDivElement | null>(null);
  const oscChartRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    marketDataService
      .getCandles(decoded, timeframe)
      .then((data) => {
        if (cancelled) return;
        setCandles(data);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to fetch chart data.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [decoded, timeframe]);

  const activeCustomInd = customIndicators.find((i) => i.enabled);
  const glowResult = useMemo(
    () =>
      computeSimpleGlowSignals(
        candles,
        activeCustomInd?.fastPeriod ?? 5,
        activeCustomInd?.slowPeriod ?? 13,
      ),
    [candles, activeCustomInd],
  );

  const indicators = useMemo(() => buildIndicatorSnapshot(candles), [candles]);

  // Render main candlestick chart + glowing signal candles + auto Long/Short SL/Target lines
  useEffect(() => {
    if (!mainChartRef.current || candles.length === 0) return;

    const chart: IChartApi = createChart(mainChartRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#11151C' },
        textColor: '#94A3B8',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: '#1C222D' },
        horzLines: { color: '#1C222D' },
      },
      rightPriceScale: { borderColor: '#2A313C' },
      timeScale: {
        borderColor: '#2A313C',
        timeVisible: timeframe !== '1D',
      },
      crosshair: {
        vertLine: { color: '#14B8A6', width: 1, style: 2 },
        horzLine: { color: '#14B8A6', width: 1, style: 2 },
      },
      width: mainChartRef.current.clientWidth,
      height: 290,
    });

    const buyColor = activeCustomInd?.buyColor ?? '#22C55E';
    const sellColor = activeCustomInd?.sellColor ?? '#EF4444';

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#16A34A',
      downColor: '#DC2626',
      borderVisible: true,
      borderUpColor: '#16A34A',
      borderDownColor: '#DC2626',
      wickUpColor: '#22C55E',
      wickDownColor: '#EF4444',
    });

    candleSeries.setData(
      candles.map((c) => {
        const sig = showSimpleGlow ? glowResult.glowMap.get(c.time) : undefined;
        if (sig === 'BUY') {
          return {
            time: c.time as UTCTimestamp,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
            color: '#4ADE80',
            borderColor: '#BBF7D0',
            wickColor: '#4ADE80',
          };
        }
        if (sig === 'SELL') {
          return {
            time: c.time as UTCTimestamp,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
            color: '#F87171',
            borderColor: '#FECACA',
            wickColor: '#F87171',
          };
        }
        return {
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        };
      }),
    );

    // One clean BUY (green) / SELL (red) marker per signal
    if (showSimpleGlow && glowResult.signals.length > 0) {
      const markers: SeriesMarker<UTCTimestamp>[] = glowResult.signals.map((s) =>
        s.side === 'BUY'
          ? {
              time: s.time as UTCTimestamp,
              position: 'belowBar',
              color: buyColor,
              shape: 'arrowUp',
              text: 'BUY',
            }
          : {
              time: s.time as UTCTimestamp,
              position: 'aboveBar',
              color: sellColor,
              shape: 'arrowDown',
              text: 'SELL',
            },
      );
      createSeriesMarkers(candleSeries, markers);
    }

    // Auto-plotted Long / Short position price lines (Entry / SL / Target)
    activePositions.forEach((pos) => {
      candleSeries.createPriceLine({
        price: pos.entryPrice,
        color: '#14B8A6',
        lineWidth: 2,
        lineStyle: 0,
        axisLabelVisible: true,
        title: `${pos.side} ${pos.lots}L`,
      });
      candleSeries.createPriceLine({
        price: pos.target,
        color: '#22C55E',
        lineWidth: 2,
        lineStyle: 2,
        axisLabelVisible: true,
        title: 'TGT',
      });
      candleSeries.createPriceLine({
        price: pos.stopLoss,
        color: '#EF4444',
        lineWidth: 2,
        lineStyle: 2,
        axisLabelVisible: true,
        title: 'SL',
      });
    });

    const closes = candles.map((c) => c.close);

    if (showEma) {
      const ema9 = calcEMA(closes, 9);
      const ema21 = calcEMA(closes, 21);
      const s9 = chart.addSeries(LineSeries, { color: '#14B8A6', lineWidth: 1, title: 'EMA9' });
      s9.setData(
        candles
          .map((c, i) => (ema9[i] !== null ? { time: c.time as UTCTimestamp, value: ema9[i]! } : null))
          .filter((x): x is { time: UTCTimestamp; value: number } => x !== null),
      );
      const s21 = chart.addSeries(LineSeries, { color: '#F59E0B', lineWidth: 1, title: 'EMA21' });
      s21.setData(
        candles
          .map((c, i) => (ema21[i] !== null ? { time: c.time as UTCTimestamp, value: ema21[i]! } : null))
          .filter((x): x is { time: UTCTimestamp; value: number } => x !== null),
      );
    }

    if (showVwap) {
      const vwap = calcVWAP(candles);
      const sv = chart.addSeries(LineSeries, { color: '#A855F7', lineWidth: 1, lineStyle: 2, title: 'VWAP' });
      sv.setData(
        candles
          .map((c, i) => (vwap[i] !== null ? { time: c.time as UTCTimestamp, value: vwap[i]! } : null))
          .filter((x): x is { time: UTCTimestamp; value: number } => x !== null),
      );
    }

    if (showSr) {
      const sr = calcSupportResistance(candles, 25);
      if (sr.support !== null) {
        candleSeries.createPriceLine({
          price: sr.support,
          color: '#22C55E',
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: 'S',
        });
      }
      if (sr.resistance !== null) {
        candleSeries.createPriceLine({
          price: sr.resistance,
          color: '#EF4444',
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: 'R',
        });
      }
    }

    chart.timeScale().fitContent();

    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width && width > 0) chart.applyOptions({ width });
    });
    ro.observe(mainChartRef.current);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [candles, timeframe, showSimpleGlow, showEma, showVwap, showSr, glowResult, activeCustomInd, activePositions]);

  // Render RSI or MACD sub-chart
  useEffect(() => {
    if (!oscChartRef.current || candles.length === 0 || (!showRsi && !showMacd)) return;

    const chart = createChart(oscChartRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#11151C' },
        textColor: '#94A3B8',
        fontSize: 9,
      },
      grid: {
        vertLines: { color: '#1C222D' },
        horzLines: { color: '#1C222D' },
      },
      rightPriceScale: { borderColor: '#2A313C' },
      timeScale: { borderColor: '#2A313C', timeVisible: timeframe !== '1D' },
      width: oscChartRef.current.clientWidth,
      height: 105,
    });

    const closes = candles.map((c) => c.close);
    if (showMacd) {
      const m = calcMACD(closes);
      const hist = chart.addSeries(HistogramSeries, { color: '#14B8A6' });
      hist.setData(
        candles
          .map((c, i) =>
            m[i].histogram !== null
              ? {
                  time: c.time as UTCTimestamp,
                  value: m[i].histogram!,
                  color: m[i].histogram! >= 0 ? 'rgba(34,197,94,0.65)' : 'rgba(239,68,68,0.65)',
                }
              : null,
          )
          .filter((x): x is { time: UTCTimestamp; value: number; color: string } => x !== null),
      );
      const ml = chart.addSeries(LineSeries, { color: '#14B8A6', lineWidth: 1 });
      ml.setData(
        candles
          .map((c, i) => (m[i].macd !== null ? { time: c.time as UTCTimestamp, value: m[i].macd! } : null))
          .filter((x): x is { time: UTCTimestamp; value: number } => x !== null),
      );
      const sl = chart.addSeries(LineSeries, { color: '#F59E0B', lineWidth: 1 });
      sl.setData(
        candles
          .map((c, i) => (m[i].signal !== null ? { time: c.time as UTCTimestamp, value: m[i].signal! } : null))
          .filter((x): x is { time: UTCTimestamp; value: number } => x !== null),
      );
    } else if (showRsi) {
      const rsi = calcRSI(closes, 14);
      const rs = chart.addSeries(LineSeries, { color: '#14B8A6', lineWidth: 2 });
      rs.setData(
        candles
          .map((c, i) => (rsi[i] !== null ? { time: c.time as UTCTimestamp, value: rsi[i]! } : null))
          .filter((x): x is { time: UTCTimestamp; value: number } => x !== null),
      );
      rs.createPriceLine({ price: 70, color: '#EF4444', lineStyle: 2, lineWidth: 1, axisLabelVisible: false });
      rs.createPriceLine({ price: 30, color: '#22C55E', lineStyle: 2, lineWidth: 1, axisLabelVisible: false });
    }

    chart.timeScale().fitContent();
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width && width > 0) chart.applyOptions({ width });
    });
    ro.observe(oscChartRef.current);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [candles, timeframe, showRsi, showMacd]);

  // SVG Drawing Overlay handlers
  const handleDrawPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drawTool === 'CURSOR') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const item: SvgDrawing = {
      id: `d-${Date.now()}`,
      tool: drawTool,
      x1: x,
      y1: y,
      x2: drawTool === 'HLINE' ? rect.width : x,
      y2: drawTool === 'HLINE' ? y : y,
    };
    setDraftDraw(item);
  };

  const handleDrawPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draftDraw) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setDraftDraw((prev) =>
      prev
        ? {
            ...prev,
            x2: prev.tool === 'HLINE' ? rect.width : x,
            y2: prev.tool === 'HLINE' ? prev.y1 : y,
          }
        : null,
    );
  };

  const handleDrawPointerUp = () => {
    if (!draftDraw) return;
    setDrawings((prev) => [...prev, draftDraw]);
    setDraftDraw(null);
    setDrawTool('CURSOR');
  };

  const handleCreateCustomInd = () => {
    if (!newIndName.trim()) return;
    addCustomIndicator({
      name: newIndName.trim().slice(0, 24),
      fastPeriod: Math.max(2, Math.min(50, Number(newFast) || 5)),
      slowPeriod: Math.max(3, Math.min(100, Number(newSlow) || 13)),
      buyColor: newBuyColor,
      sellColor: newSellColor,
      enabled: true,
    });
    setNewIndName('');
  };

  if (!inst) {
    return <Skeleton className="h-64 w-full" />;
  }

  const allDrawings = draftDraw ? [...drawings, draftDraw] : drawings;

  return (
    <div className="space-y-3">
      {/* Fast Index Switcher Bar (NIFTY, BANKNIFTY, SENSEX, FINNIFTY, CRUDEOIL, NATURALGAS) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {CHART_INDICES.map((sym) => (
          <button
            key={sym}
            type="button"
            onClick={() => navigate(`/instrument/${encodeURIComponent(sym)}`)}
            className={`min-h-[38px] px-2.5 rounded-lg text-[11px] font-bold border shrink-0 cursor-pointer ${
              decoded === sym
                ? 'bg-[#14B8A6] text-[#0F1217] border-[#14B8A6]'
                : 'bg-[#1A1F27] text-[#94A3B8] border-[#2A313C]'
            }`}
          >
            {sym}
          </button>
        ))}
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="w-10 h-10 rounded-xl bg-[#1A1F27] border border-[#2A313C] flex items-center justify-center text-[#CBD5E1] shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="text-base font-bold text-white">{inst.symbol}</h1>
              <Badge tone="neutral">{inst.exchange}</Badge>
              <Badge
                tone={
                  glowResult.latestBias === 'BUY'
                    ? 'gain'
                    : glowResult.latestBias === 'SELL'
                      ? 'loss'
                      : 'neutral'
                }
                className={
                  glowResult.latestBias === 'BUY'
                    ? 'glow-buy-badge'
                    : glowResult.latestBias === 'SELL'
                      ? 'glow-sell-badge'
                      : ''
                }
              >
                {glowResult.latestBias === 'BUY'
                  ? '● GREEN BUY'
                  : glowResult.latestBias === 'SELL'
                    ? '● RED SELL'
                    : 'NEUTRAL'}
              </Badge>
            </div>
            <p className="text-[11px] text-[#94A3B8] truncate">{inst.name}</p>
          </div>
        </div>
        <div className="text-right shrink-0">
          <FlashPrice
            value={inst.ltp}
            flash={flashMap[inst.symbol]}
            className="text-base font-bold text-white p-0"
          />
          <ChangeText
            change={inst.dayChange}
            pct={inst.dayChangePct}
            compact
            className="block text-[11px] font-semibold"
          />
        </div>
      </div>

      {/* 1-Tap Auto Option Signal & Alert Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={async () => {
            setSignalInboxOpen(true);
            await generateLiveSignal(inst.symbol, 15);
          }}
          className="min-h-[44px] rounded-xl bg-[#22C55E] text-[#052E16] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          Get 15-Pt Option Signal
        </button>
        <button
          type="button"
          onClick={() =>
            addPriceAlert(inst.symbol, 'ABOVE', Number((inst.ltp * 1.01).toFixed(2)), 'Quick chart alert')
          }
          className="min-h-[44px] rounded-xl bg-[#1A1F27] border border-[#2A313C] text-xs font-semibold text-[#E2E8F0] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <BellPlus className="w-4 h-4 text-[#F59E0B]" />
          Set Alert +1%
        </button>
      </div>

      {/* Chart Container with Drawing Toolbar & Custom Indicator Controls */}
      <div className="rounded-xl bg-[#1A1F27] border border-[#2A313C] overflow-hidden">
        {/* Timeframe + Simple Signal Toggle */}
        <div className="flex items-center justify-between px-2 py-1.5 border-b border-[#2A313C]">
          <div className="flex items-center gap-1">
            {(['1m', '5m', '15m', '1D'] as Timeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                  timeframe === tf ? 'bg-[#14B8A6] text-[#0F1217]' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowIndPanel((v) => !v)}
            className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
              showIndPanel
                ? 'bg-[#14B8A6]/15 text-[#14B8A6] border-[#14B8A6]/50'
                : 'text-[#CBD5E1] border-[#2A313C]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Indicators
          </button>
        </div>

        {/* Drawing Toolbar */}
        <div className="flex items-center justify-between px-2 py-1.5 bg-[#131820] border-b border-[#2A313C]/80 overflow-x-auto no-scrollbar gap-1">
          {([
            { id: 'CURSOR', label: 'Pan', icon: MousePointer2 },
            { id: 'TREND', label: 'Line', icon: TrendingUp },
            { id: 'HLINE', label: 'H-Line', icon: Minus },
            { id: 'LONG_BOX', label: 'Long', icon: TrendingUp },
            { id: 'SHORT_BOX', label: 'Short', icon: TrendingDown },
          ] as { id: DrawTool; label: string; icon: React.ComponentType<{ className?: string }> }[]).map(
            ({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setDrawTool(id)}
                className={`min-h-[34px] px-2 rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer border ${
                  drawTool === id
                    ? id === 'LONG_BOX'
                      ? 'bg-[#22C55E]/20 text-[#4ADE80] border-[#22C55E]/50'
                      : id === 'SHORT_BOX'
                        ? 'bg-[#EF4444]/20 text-[#FCA5A5] border-[#EF4444]/50'
                        : 'bg-[#14B8A6]/20 text-[#2DD4BF] border-[#14B8A6]/50'
                    : 'bg-transparent text-[#94A3B8] border-transparent hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ),
          )}
          <button
            type="button"
            onClick={() => setDrawings([])}
            aria-label="Clear drawings"
            className="min-h-[34px] px-2 rounded-lg text-[10px] font-semibold text-[#94A3B8] hover:text-[#EF4444] flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>

        {/* Collapsible Indicator Picker & Custom Indicator Builder */}
        {showIndPanel && (
          <div className="p-3 bg-[#141922] border-b border-[#2A313C] space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Simple Glow (Green/Red)', active: showSimpleGlow, toggle: () => setShowSimpleGlow((v) => !v) },
                { label: 'EMA 9/21', active: showEma, toggle: () => setShowEma((v) => !v) },
                { label: 'VWAP', active: showVwap, toggle: () => setShowVwap((v) => !v) },
                { label: 'S/R Lines', active: showSr, toggle: () => setShowSr((v) => !v) },
                {
                  label: 'RSI',
                  active: showRsi && !showMacd,
                  toggle: () => {
                    setShowRsi((v) => !v);
                    setShowMacd(false);
                  },
                },
                {
                  label: 'MACD',
                  active: showMacd,
                  toggle: () => {
                    setShowMacd((v) => !v);
                    setShowRsi(false);
                  },
                },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.toggle}
                  className={`min-h-[32px] px-2.5 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                    item.active
                      ? 'bg-[#14B8A6]/15 text-[#14B8A6] border-[#14B8A6]/45'
                      : 'text-[#94A3B8] border-[#2A313C]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Custom Indicator List */}
            <div className="space-y-1.5 pt-2 border-t border-[#2A313C]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                My Custom Signal Indicators
              </p>
              {customIndicators.map((ci) => (
                <div
                  key={ci.id}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => toggleCustomIndicator(ci.id)}
                    className="flex items-center gap-2 text-left cursor-pointer"
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: ci.buyColor }} />
                    <span className={ci.enabled ? 'text-white font-semibold' : 'text-[#64748B]'}>
                      {ci.name} ({ci.fastPeriod}/{ci.slowPeriod})
                    </span>
                  </button>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9px] text-[#94A3B8]">{ci.enabled ? 'ON' : 'OFF'}</span>
                    {customIndicators.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteCustomIndicator(ci.id)}
                        aria-label="Delete custom indicator"
                        className="text-[#64748B] hover:text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {/* Create New Custom Indicator */}
              <div className="grid grid-cols-12 gap-1.5 pt-1">
                <input
                  type="text"
                  value={newIndName}
                  onChange={(e) => setNewIndName(e.target.value)}
                  placeholder="Name"
                  className="col-span-4 min-h-[36px] px-2 rounded-lg bg-[#0F1217] border border-[#2A313C] text-[11px] text-white"
                />
                <input
                  type="number"
                  value={newFast}
                  onChange={(e) => setNewFast(e.target.value)}
                  placeholder="Fast"
                  className="col-span-2 min-h-[36px] px-1.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-[11px] text-white tabular-nums"
                />
                <input
                  type="number"
                  value={newSlow}
                  onChange={(e) => setNewSlow(e.target.value)}
                  placeholder="Slow"
                  className="col-span-2 min-h-[36px] px-1.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-[11px] text-white tabular-nums"
                />
                <input
                  type="color"
                  value={newBuyColor}
                  onChange={(e) => setNewBuyColor(e.target.value)}
                  aria-label="Buy signal color"
                  className="col-span-1 h-[36px] rounded bg-transparent cursor-pointer"
                />
                <input
                  type="color"
                  value={newSellColor}
                  onChange={(e) => setNewSellColor(e.target.value)}
                  aria-label="Sell signal color"
                  className="col-span-1 h-[36px] rounded bg-transparent cursor-pointer"
                />
                <button
                  type="button"
                  onClick={handleCreateCustomInd}
                  aria-label="Add custom indicator"
                  className="col-span-2 min-h-[36px] rounded-lg bg-[#14B8A6] text-[#0F1217] flex items-center justify-center font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Chart Canvas + Interactive SVG Drawing Layer */}
        {loading ? (
          <div className="p-3">
            <Skeleton className="h-[290px] w-full rounded-lg" />
          </div>
        ) : error ? (
          <div className="p-3">
            <ErrorState message={error} onRetry={() => setTimeframe(timeframe)} />
          </div>
        ) : (
          <div className="relative">
            <div ref={mainChartRef} className="w-full h-[290px]" />
            <svg
              onPointerDown={handleDrawPointerDown}
              onPointerMove={handleDrawPointerMove}
              onPointerUp={handleDrawPointerUp}
              className={`absolute inset-0 w-full h-[290px] ${
                drawTool === 'CURSOR' ? 'pointer-events-none' : 'pointer-events-auto cursor-crosshair'
              }`}
            >
              {allDrawings.map((d) => {
                if (d.tool === 'TREND' || d.tool === 'HLINE') {
                  return (
                    <line
                      key={d.id}
                      x1={d.x1}
                      y1={d.y1}
                      x2={d.x2}
                      y2={d.y2}
                      stroke={d.tool === 'HLINE' ? '#F59E0B' : '#14B8A6'}
                      strokeWidth={2}
                      strokeDasharray={d.tool === 'HLINE' ? '5 3' : undefined}
                    />
                  );
                }
                const top = Math.min(d.y1, d.y2);
                const left = Math.min(d.x1, d.x2);
                const w = Math.max(40, Math.abs(d.x2 - d.x1));
                const h = Math.max(24, Math.abs(d.y2 - d.y1));
                const isLong = d.tool === 'LONG_BOX';
                return (
                  <g key={d.id}>
                    <rect
                      x={left}
                      y={top}
                      width={w}
                      height={h * 0.58}
                      fill={isLong ? 'rgba(34,197,94,0.22)' : 'rgba(239,68,68,0.22)'}
                      stroke={isLong ? '#22C55E' : '#EF4444'}
                      strokeWidth={1.2}
                    />
                    <rect
                      x={left}
                      y={top + h * 0.58}
                      width={w}
                      height={h * 0.42}
                      fill={isLong ? 'rgba(239,68,68,0.2)' : 'rgba(34,197,94,0.2)'}
                      stroke={isLong ? '#EF4444' : '#22C55E'}
                      strokeWidth={1.2}
                    />
                    <text
                      x={left + 4}
                      y={top + 12}
                      fill="#F8FAFC"
                      fontSize="9"
                      fontWeight="700"
                    >
                      {isLong ? 'LONG POS' : 'SHORT POS'}
                    </text>
                  </g>
                );
              })}
            </svg>

            {drawTool !== 'CURSOR' && (
              <div className="absolute top-2 left-2 px-2 py-1 rounded-md bg-[#14B8A6] text-[#0F1217] text-[10px] font-bold pointer-events-none">
                Drag on chart to draw {drawTool.replace('_', ' ')}
              </div>
            )}

            {(showRsi || showMacd) && (
              <div className="border-t border-[#2A313C]">
                <div className="px-2.5 py-1 flex items-center justify-between text-[10px] text-[#94A3B8] bg-[#12161D]">
                  <span>{showMacd ? 'MACD (12, 26, 9)' : 'RSI (14)'}</span>
                  <span className="tabular-nums text-white font-semibold">
                    {showMacd
                      ? indicators.macd
                        ? `${indicators.macd.macd.toFixed(2)} / ${indicators.macd.signal.toFixed(2)}`
                        : '—'
                      : indicators.rsi14 !== null
                        ? indicators.rsi14.toFixed(1)
                        : '—'}
                  </span>
                </div>
                <div ref={oscChartRef} className="w-full h-[105px]" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Auto-Plotted Active Chart Positions (Editable Entry / SL / Target like Upstox) */}
      {activePositions.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#14B8A6]">
            Active Chart Positions ({activePositions.length}) — Editable Entry / SL / Target
          </p>
          {activePositions.map((pos) => {
            const buf = posEdits[pos.id] ?? {
              entry: String(pos.entryPrice),
              sl: String(pos.stopLoss),
              target: String(pos.target),
            };
            const ptsToTarget = Math.abs(pos.target - pos.entryPrice).toFixed(1);
            const ptsToSl = Math.abs(pos.entryPrice - pos.stopLoss).toFixed(1);
            return (
              <div
                key={pos.id}
                className="p-3 rounded-xl bg-[#1A1F27] border border-[#14B8A6]/45 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Badge tone={pos.side === 'LONG' ? 'gain' : 'loss'}>{pos.side}</Badge>
                    <span className="text-xs font-bold text-white">{pos.optionSymbol}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeChartPosition(pos.id)}
                    aria-label="Remove position from chart"
                    className="text-[#94A3B8] hover:text-[#EF4444] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <label className="block">
                    <span className="text-[9px] text-[#94A3B8] uppercase">Entry</span>
                    <input
                      type="number"
                      step={0.5}
                      value={buf.entry}
                      onChange={(e) =>
                        setPosEdits((p) => ({ ...p, [pos.id]: { ...buf, entry: e.target.value } }))
                      }
                      className="mt-0.5 w-full min-h-[36px] px-2 rounded-lg bg-[#0F1217] border border-[#14B8A6]/40 text-[11px] font-bold text-white tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[9px] text-[#FCA5A5] uppercase">SL (-{ptsToSl}p)</span>
                    <input
                      type="number"
                      step={0.5}
                      value={buf.sl}
                      onChange={(e) =>
                        setPosEdits((p) => ({ ...p, [pos.id]: { ...buf, sl: e.target.value } }))
                      }
                      className="mt-0.5 w-full min-h-[36px] px-2 rounded-lg bg-[#0F1217] border border-[#EF4444]/40 text-[11px] font-bold text-[#FCA5A5] tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[9px] text-[#4ADE80] uppercase">TGT (+{ptsToTarget}p)</span>
                    <input
                      type="number"
                      step={0.5}
                      value={buf.target}
                      onChange={(e) =>
                        setPosEdits((p) => ({ ...p, [pos.id]: { ...buf, target: e.target.value } }))
                      }
                      className="mt-0.5 w-full min-h-[36px] px-2 rounded-lg bg-[#0F1217] border border-[#22C55E]/40 text-[11px] font-bold text-[#4ADE80] tabular-nums"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    updateChartPosition(pos.id, {
                      entryPrice: Number(buf.entry) || pos.entryPrice,
                      stopLoss: Number(buf.sl) || pos.stopLoss,
                      target: Number(buf.target) || pos.target,
                    })
                  }
                  className="w-full min-h-[38px] rounded-lg bg-[#14B8A6]/20 border border-[#14B8A6]/45 text-xs font-bold text-[#2DD4BF] cursor-pointer"
                >
                  Update SL / Target on Chart
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Buy / Sell CTA (Default 2 Lots for Index) */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() =>
            openOrderTicket({
              symbol: inst.symbol,
              name: inst.name,
              exchange: inst.exchange,
              kind: inst.kind,
              side: 'BUY',
              price: inst.ltp,
              lotSize: inst.kind === 'INDEX' ? inst.lotSize : 1,
              qty: inst.kind === 'INDEX' ? inst.lotSize * 2 : 1,
              product: 'INTRADAY',
            })
          }
          className="min-h-[48px] rounded-xl bg-[#22C55E] text-[#052E16] text-sm font-bold hover:bg-[#16A34A] cursor-pointer"
        >
          BUY {inst.kind === 'INDEX' ? '(2L)' : ''}
        </button>
        <button
          type="button"
          onClick={() =>
            openOrderTicket({
              symbol: inst.symbol,
              name: inst.name,
              exchange: inst.exchange,
              kind: inst.kind,
              side: 'SELL',
              price: inst.ltp,
              lotSize: inst.kind === 'INDEX' ? inst.lotSize : 1,
              qty: inst.kind === 'INDEX' ? inst.lotSize * 2 : 1,
              product: 'INTRADAY',
            })
          }
          className="min-h-[48px] rounded-xl bg-[#EF4444] text-white text-sm font-bold hover:bg-[#DC2626] cursor-pointer"
        >
          SELL {inst.kind === 'INDEX' ? '(2L)' : ''}
        </button>
      </div>

      {/* Sub-tabs: Option Chain, Futures, Strategies, Constituents */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
        {([
          { id: 'CHAIN', label: 'Chain' },
          { id: 'FUTURES', label: 'Futures' },
          { id: 'STRATEGIES', label: 'Strategies' },
          { id: 'CONSTITUENTS', label: 'Weights' },
        ] as { id: DetailTab; label: string }[]).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[40px] rounded-lg text-[11px] font-semibold cursor-pointer ${
              tab === t.id ? 'bg-[#14B8A6] text-[#0F1217]' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'CHAIN' && <OptionChainPage embeddedUnderlying={inst.symbol} />}

      {tab === 'FUTURES' && (
        <div className="space-y-2">
          {['30 Jan 2027', '27 Feb 2027', '27 Mar 2027'].map((exp, i) => {
            const basis = (inst.futuresBasis ?? inst.ltp * 0.004) * (1 + i * 0.75);
            const futPrice = Number((inst.ltp + basis).toFixed(2));
            return (
              <div
                key={exp}
                className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] flex items-center justify-between"
              >
                <div>
                  <p className="text-sm font-bold text-white">
                    {inst.symbol} FUT · {exp.slice(3, 6).toUpperCase()}
                  </p>
                  <p className="text-[11px] text-[#94A3B8] tabular-nums">
                    Basis +{basis.toFixed(1)} · Lot {inst.lotSize}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openOrderTicket({
                      symbol: `${inst.symbol} ${exp.slice(3, 6).toUpperCase()} FUT`,
                      name: `${inst.name} Future (${exp})`,
                      exchange: inst.exchange === 'MCX' ? 'MCX' : 'NFO',
                      kind: 'FUTURE',
                      side: 'BUY',
                      price: futPrice,
                      lotSize: inst.lotSize,
                      qty: inst.lotSize * 2,
                      product: 'INTRADAY',
                      expiry: exp,
                    })
                  }
                  className="min-h-[44px] px-3 rounded-lg bg-[#252C38] border border-[#2A313C] text-right cursor-pointer"
                >
                  <span className="block text-sm font-bold tabular-nums text-white">
                    {formatINR(futPrice)}
                  </span>
                  <span className="block text-[10px] text-[#14B8A6]">Trade 2L</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'STRATEGIES' && (
        <StrategyBuilderPage
          embeddedUnderlying={inst.kind === 'INDEX' ? inst.symbol : 'NIFTY 50'}
        />
      )}

      {tab === 'CONSTITUENTS' && (
        <div className="rounded-xl bg-[#1A1F27] border border-[#2A313C] divide-y divide-[#2A313C]/70 overflow-hidden">
          {(inst.constituents && inst.constituents.length > 0
            ? inst.constituents
            : [
                {
                  symbol: inst.symbol,
                  name: `${inst.sector} benchmark`,
                  weightPct: 100,
                  ltp: inst.ltp,
                  changePct: inst.dayChangePct,
                },
              ]
          ).map((c) => (
            <button
              key={c.symbol}
              type="button"
              onClick={() => navigate(`/instrument/${encodeURIComponent(c.symbol)}`)}
              className="w-full min-h-[54px] px-3 py-2 flex items-center justify-between hover:bg-[#212732] cursor-pointer text-left"
            >
              <div>
                <p className="text-sm font-semibold text-white">{c.symbol}</p>
                <p className="text-[11px] text-[#94A3B8]">
                  {c.name} · Wt {c.weightPct}%
                </p>
              </div>
              <div className="text-right tabular-nums">
                <p className="text-sm font-semibold text-white">{formatINR(c.ltp)}</p>
                <p className={`text-[11px] font-medium ${c.changePct >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                  {c.changePct >= 0 ? '+' : ''}
                  {c.changePct.toFixed(2)}%
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
