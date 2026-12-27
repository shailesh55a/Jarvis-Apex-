import {
  AreaSeries,
  BarSeries,
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  type IChartApi,
  type ISeriesApi,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  type UTCTimestamp,
  createChart,
} from 'lightweight-charts';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {CustomIndicatorConfig, InstrumentId, InstrumentSnapshot, Position} from '../types/terminal';
import {
  type TimeframeId,
  aggregateCandles,
  calcBollinger,
  calcEmaSeries,
  calcHeikinAshi,
  calcRsiSeries,
  calcSmaSeries,
  calcSuperTrend,
  calcVwapSeries,
  computeCustomIndicatorSeries,
} from './ChartIndicators';
import {HonestyBadge, formatNum} from './ui/Badges';

export type ChartTypeId = 'candles' | 'hollow' | 'heikin-ashi' | 'line' | 'area' | 'bars';

export type DrawingToolId =
  | 'cursor'
  | 'trendline'
  | 'hline'
  | 'vline'
  | 'fib'
  | 'rect'
  | 'long'
  | 'short'
  | 'ruler'
  | 'text';

export type DrawingLineStyle = 'solid' | 'dashed' | 'dotted';

export interface DrawingStyleConfig {
  color: string;
  strokeWidth: number;
  fontSize: number;
  lineStyle: DrawingLineStyle;
  fillOpacity: number;
}

export interface DrawingItem {
  id: string;
  tool: Exclude<DrawingToolId, 'cursor'>;
  p1: {time: number; price: number};
  p2?: {time: number; price: number};
  label?: string;
  color?: string;
  strokeWidth?: number;
  fontSize?: number;
  lineStyle?: DrawingLineStyle;
  fillOpacity?: number;
  locked?: boolean;
}

export interface BuiltInOverlayState {
  volume: boolean;
  ema9: boolean;
  ema15: boolean;
  ema21: boolean;
  ema50: boolean;
  sma20: boolean;
  vwap: boolean;
  bollinger: boolean;
  supertrend: boolean;
  orb: boolean;
  fib382: boolean;
  positions: boolean;
  rsi: boolean;
}

export type PriceScaleModeId = 'normal' | 'log' | 'percent';

interface TradingViewPaneProps {
  instrumentId: InstrumentId;
  snap: InstrumentSnapshot;
  timeframe: TimeframeId;
  chartType: ChartTypeId;
  overlays: BuiltInOverlayState;
  customIndicators: CustomIndicatorConfig[];
  openPositions: Position[];
  activeTool: DrawingToolId;
  drawingStyle?: DrawingStyleConfig;
  selectedDrawingId?: string | null;
  onSelectDrawing?: (drawing: DrawingItem | null) => void;
  onDrawingsCountChange?: (count: number) => void;
  drawingMutation?: {
    nonce: number;
    type: 'update' | 'delete' | 'duplicate' | 'undo' | 'redo' | 'clear';
    id?: string;
    patch?: Partial<DrawingItem>;
  } | null;
  onUndoRedoStateChange?: (state: {canUndo: boolean; canRedo: boolean}) => void;
  onToolUsed?: () => void;
  keepToolSelected?: boolean;
  clearDrawingsNonce: number;
  fitNonce: number;
  snapshotNonce?: number;
  magnetEnabled?: boolean;
  drawingsVisible?: boolean;
  priceScaleMode?: PriceScaleModeId;
  onPriceScaleModeChange?: (mode: PriceScaleModeId) => void;
  customPriceLines?: {entry: number | null; sl: number | null; target: number | null};
  heightClass?: string;
  customHeightPx?: number | null;
  compact?: boolean;
  selected?: boolean;
  onSelectPane?: () => void;
}

const DEFAULT_STYLE: DrawingStyleConfig = {
  color: '#38BDF8',
  strokeWidth: 2,
  fontSize: 12,
  lineStyle: 'solid',
  fillOpacity: 0.16,
};

function lineStyleToLw(style: DrawingLineStyle): LineStyle {
  if (style === 'dashed') return LineStyle.Dashed;
  if (style === 'dotted') return LineStyle.Dotted;
  return LineStyle.Solid;
}

function dashArrayFor(style: DrawingLineStyle | undefined, fallback?: string): string | undefined {
  if (style === 'solid') return undefined;
  if (style === 'dashed') return '6 4';
  if (style === 'dotted') return '2 3';
  return fallback;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(56, 189, 248, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return `rgba(56, 189, 248, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function loadDrawings(instId: InstrumentId): DrawingItem[] {
  try {
    const raw = localStorage.getItem(`jarvis_drawings_${instId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const TradingViewPane: React.FC<TradingViewPaneProps> = ({
  instrumentId,
  snap,
  timeframe,
  chartType,
  overlays,
  customIndicators,
  openPositions,
  activeTool,
  drawingStyle = DEFAULT_STYLE,
  selectedDrawingId = null,
  onSelectDrawing,
  onDrawingsCountChange,
  drawingMutation = null,
  onUndoRedoStateChange,
  onToolUsed,
  keepToolSelected = false,
  clearDrawingsNonce,
  fitNonce,
  snapshotNonce = 0,
  magnetEnabled = false,
  drawingsVisible = true,
  priceScaleMode = 'normal',
  onPriceScaleModeChange,
  customPriceLines,
  heightClass = 'h-[360px] sm:h-[440px] lg:h-[500px]',
  customHeightPx = null,
  compact = false,
  selected = false,
  onSelectPane,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rsiContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const rsiChartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<'Candlestick' | 'Line' | 'Area' | 'Bar'> | null>(null);
  const volSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const rsiSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const builtinLinesRef = useRef<Map<string, ISeriesApi<'Line'>>>(new Map());
  const customLinesRef = useRef<Map<string, ISeriesApi<'Line'>>>(new Map());
  const priceLinesRef = useRef<ReturnType<ISeriesApi<'Candlestick'>['createPriceLine']>[]>([]);

  const lastKeyRef = useRef<string>('');
  const lastFirstTimeRef = useRef<number>(0);
  const lastBarTimeRef = useRef<number>(0);
  const lastPriceLineSigRef = useRef<string>('');
  const customSigRef = useRef<string>('');
  const syncingRangeRef = useRef(false);
  const lastMutationNonceRef = useRef<number>(0);

  const [drawings, setDrawings] = useState<DrawingItem[]>(() => loadDrawings(instrumentId));
  const undoStackRef = useRef<DrawingItem[][]>([]);
  const redoStackRef = useRef<DrawingItem[][]>([]);
  const [draftStart, setDraftStart] = useState<{time: number; price: number} | null>(null);
  const [hoverPoint, setHoverPoint] = useState<{x: number; y: number; time: number; price: number} | null>(null);
  const [hoverBar, setHoverBar] = useState<{o: number; h: number; l: number; c: number; v: number} | null>(null);
  const [dragState, setDragState] = useState<{
    id: string;
    handle: 'p1' | 'p2' | 'move';
    originTime: number;
    originPrice: number;
    initialP1: {time: number; price: number};
    initialP2?: {time: number; price: number};
    snapshotTaken: boolean;
  } | null>(null);
  const [, setRenderTick] = useState(0);
  const [autoScaleOn, setAutoScaleOn] = useState(true);
  const [localScaleMode, setLocalScaleMode] = useState<PriceScaleModeId>(priceScaleMode);

  useEffect(() => {
    setLocalScaleMode(priceScaleMode);
  }, [priceScaleMode]);

  const effectiveScaleMode = onPriceScaleModeChange ? priceScaleMode : localScaleMode;

  const handleToggleAutoScale = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    const chart = chartRef.current;
    if (!chart) return;
    setAutoScaleOn((prev) => {
      const next = !prev;
      chart.priceScale('right').applyOptions({autoScale: next});
      rsiChartRef.current?.priceScale('right').applyOptions({autoScale: next});
      return next;
    });
  }, []);

  const handleToggleLog = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    const next: PriceScaleModeId = effectiveScaleMode === 'log' ? 'normal' : 'log';
    if (onPriceScaleModeChange) {
      onPriceScaleModeChange(next);
    } else {
      setLocalScaleMode(next);
    }
  }, [effectiveScaleMode, onPriceScaleModeChange]);

  const handleZoom = useCallback((factor: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const chart = chartRef.current;
    if (!chart) return;
    const range = chart.timeScale().getVisibleLogicalRange();
    if (!range) return;
    const center = (range.from + range.to) / 2;
    const half = Math.max(4, ((range.to - range.from) / 2) * factor);
    chart.timeScale().setVisibleLogicalRange({from: center - half, to: center + half});
  }, []);

  const handleFitReset = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    const chart = chartRef.current;
    if (!chart) return;
    chart.priceScale('right').applyOptions({autoScale: true});
    chart.timeScale().fitContent();
    rsiChartRef.current?.priceScale('right').applyOptions({autoScale: true});
    rsiChartRef.current?.timeScale().fitContent();
    setAutoScaleOn(true);
  }, []);

  const handleChartPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const axisWidth = compact ? 56 : 70;
    if (e.clientX >= rect.right - axisWidth && e.clientY <= rect.bottom - 26) {
      setAutoScaleOn(false);
    }
  }, [compact]);

  const handleChartDoubleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const axisWidth = compact ? 56 : 70;
    if (e.clientX >= rect.right - axisWidth) {
      chartRef.current?.priceScale('right').applyOptions({autoScale: true});
      setAutoScaleOn(true);
    } else if (e.clientY >= rect.bottom - 28) {
      chartRef.current?.timeScale().fitContent();
    }
  }, [compact]);

  const emitHistoryState = useCallback(() => {
    onUndoRedoStateChange?.({
      canUndo: undoStackRef.current.length > 0,
      canRedo: redoStackRef.current.length > 0,
    });
  }, [onUndoRedoStateChange]);

  const commitDrawings = useCallback(
    (updater: (prev: DrawingItem[]) => DrawingItem[], recordUndo = true) => {
      setDrawings((prev) => {
        if (recordUndo) {
          undoStackRef.current = [...undoStackRef.current.slice(-24), prev];
          redoStackRef.current = [];
        }
        const next = updater(prev);
        return next;
      });
      setTimeout(emitHistoryState, 0);
    },
    [emitHistoryState],
  );

  // Sync drawings per instrument
  useEffect(() => {
    const loaded = loadDrawings(instrumentId);
    setDrawings(loaded);
    undoStackRef.current = [];
    redoStackRef.current = [];
    setDraftStart(null);
    setDragState(null);
    onSelectDrawing?.(null);
    emitHistoryState();
  }, [instrumentId]);

  useEffect(() => {
    setDraftStart(null);
  }, [activeTool]);

  useEffect(() => {
    try {
      localStorage.setItem(`jarvis_drawings_${instrumentId}`, JSON.stringify(drawings));
    } catch {
      // ignore storage quota
    }
    onDrawingsCountChange?.(drawings.length);
  }, [drawings, instrumentId, onDrawingsCountChange]);

  useEffect(() => {
    if (clearDrawingsNonce > 0) {
      commitDrawings(() => []);
      setDraftStart(null);
      onSelectDrawing?.(null);
    }
  }, [clearDrawingsNonce]);

  // Handle external edits from ChartsView floating Drawing Editor bar
  useEffect(() => {
    if (!drawingMutation || drawingMutation.nonce === lastMutationNonceRef.current) return;
    lastMutationNonceRef.current = drawingMutation.nonce;

    if (drawingMutation.type === 'clear') {
      commitDrawings(() => []);
      onSelectDrawing?.(null);
    } else if (drawingMutation.type === 'undo') {
      const prev = undoStackRef.current.pop();
      if (prev) {
        redoStackRef.current = [...redoStackRef.current.slice(-24), drawings];
        setDrawings(prev);
        onSelectDrawing?.(null);
        emitHistoryState();
      }
    } else if (drawingMutation.type === 'redo') {
      const next = redoStackRef.current.pop();
      if (next) {
        undoStackRef.current = [...undoStackRef.current.slice(-24), drawings];
        setDrawings(next);
        onSelectDrawing?.(null);
        emitHistoryState();
      }
    } else if (drawingMutation.type === 'update' && drawingMutation.id && drawingMutation.patch) {
      const targetId = drawingMutation.id;
      const patch = drawingMutation.patch;
      commitDrawings((prev) => {
        const updated = prev.map((d) => (d.id === targetId ? {...d, ...patch} : d));
        const found = updated.find((d) => d.id === targetId) ?? null;
        setTimeout(() => onSelectDrawing?.(found), 0);
        return updated;
      });
    } else if (drawingMutation.type === 'delete' && drawingMutation.id) {
      const targetId = drawingMutation.id;
      commitDrawings((prev) => prev.filter((d) => d.id !== targetId));
      onSelectDrawing?.(null);
    } else if (drawingMutation.type === 'duplicate' && drawingMutation.id) {
      const source = drawings.find((d) => d.id === drawingMutation.id);
      if (source) {
        const priceShift = Math.max(0.5, source.p1.price * 0.0025);
        const clone: DrawingItem = {
          ...source,
          id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          p1: {time: source.p1.time, price: Number((source.p1.price + priceShift).toFixed(2))},
          p2: source.p2
            ? {time: source.p2.time, price: Number((source.p2.price + priceShift).toFixed(2))}
            : undefined,
          locked: false,
        };
        commitDrawings((prev) => [...prev, clone]);
        onSelectDrawing?.(clone);
      }
    }
  }, [drawingMutation, drawings, commitDrawings, emitHistoryState, onSelectDrawing]);

  const sortedBars = useMemo(() => {
    if (snap.candles.length === 0) return [];
    const byTime = new Map<number, (typeof snap.candles)[number]>();
    for (const c of snap.candles) byTime.set(c.time, c);
    const base = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
    const agg = aggregateCandles(base, timeframe);
    return chartType === 'heikin-ashi' ? calcHeikinAshi(agg) : agg;
  }, [snap.candles, timeframe, chartType]);

  // Create main chart (recreate only if chartType changes so series API matches)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: {type: ColorType.Solid, color: '#FFFFFF'},
        textColor: '#5B6675',
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: compact ? 9 : 10,
      },
      grid: {
        vertLines: {color: '#F1F3F6'},
        horzLines: {color: '#F1F3F6'},
      },
      rightPriceScale: {
        borderColor: '#E5E7EB',
        autoScale: true,
        minimumWidth: compact ? 52 : 66,
        scaleMargins: {top: 0.12, bottom: overlays.volume ? 0.22 : 0.08},
      },
      timeScale: {
        borderColor: '#E5E7EB',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: compact ? 3 : 8,
        barSpacing: compact ? 6 : 9,
        minBarSpacing: 1.5,
        fixLeftEdge: false,
        fixRightEdge: false,
      },
      crosshair: {
        vertLine: {color: '#3B82F6', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#1B2430'},
        horzLine: {color: '#3B82F6', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#1B2430'},
      },
      width: el.clientWidth || 320,
      height: el.clientHeight || 360,
      handleScroll: {mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true},
      handleScale: {
        axisPressedMouseMove: {time: true, price: true},
        axisDoubleClickReset: {time: true, price: true},
        mouseWheel: true,
        pinch: true,
      },
      kineticScroll: {touch: true, mouse: true},
    });

    let mainSeries: ISeriesApi<'Candlestick' | 'Line' | 'Area' | 'Bar'>;
    if (chartType === 'candles' || chartType === 'heikin-ashi') {
      mainSeries = chart.addSeries(CandlestickSeries, {
        upColor: '#16A34A',
        downColor: '#DC2626',
        borderVisible: false,
        wickUpColor: '#16A34A',
        wickDownColor: '#DC2626',
      });
    } else if (chartType === 'hollow') {
      mainSeries = chart.addSeries(CandlestickSeries, {
        upColor: 'transparent',
        downColor: '#DC2626',
        borderUpColor: '#16A34A',
        borderDownColor: '#DC2626',
        wickUpColor: '#16A34A',
        wickDownColor: '#DC2626',
      });
    } else if (chartType === 'bars') {
      mainSeries = chart.addSeries(BarSeries, {
        upColor: '#16A34A',
        downColor: '#DC2626',
      });
    } else if (chartType === 'area') {
      mainSeries = chart.addSeries(AreaSeries, {
        lineColor: '#38BDF8',
        topColor: 'rgba(56, 189, 248, 0.28)',
        bottomColor: 'rgba(56, 189, 248, 0.01)',
        lineWidth: 2,
      });
    } else {
      mainSeries = chart.addSeries(LineSeries, {
        color: '#38BDF8',
        lineWidth: 2,
      });
    }

    const volSeries = chart.addSeries(HistogramSeries, {
      priceFormat: {type: 'volume'},
      priceScaleId: '',
    });
    volSeries.priceScale().applyOptions({scaleMargins: {top: 0.84, bottom: 0}});

    const builtinDefs: {key: string; color: string; width: 1 | 2; style?: LineStyle}[] = [
      {key: 'ema9', color: '#22D3EE', width: 1},
      {key: 'ema15', color: '#F59E0B', width: 1},
      {key: 'ema21', color: '#A855F7', width: 1},
      {key: 'ema50', color: '#FB7185', width: 2},
      {key: 'sma20', color: '#38BDF8', width: 1, style: LineStyle.Dashed},
      {key: 'vwap', color: '#E879F9', width: 2, style: LineStyle.Dashed},
      {key: 'bbUpper', color: '#64748B', width: 1, style: LineStyle.Dotted},
      {key: 'bbLower', color: '#64748B', width: 1, style: LineStyle.Dotted},
      {key: 'supertrend', color: '#16A34A', width: 2},
    ];
    const bMap = new Map<string, ISeriesApi<'Line'>>();
    for (const d of builtinDefs) {
      bMap.set(
        d.key,
        chart.addSeries(LineSeries, {
          color: d.color,
          lineWidth: d.width,
          lineStyle: d.style ?? LineStyle.Solid,
          priceLineVisible: false,
          lastValueVisible: false,
        }),
      );
    }

    chartRef.current = chart;
    mainSeriesRef.current = mainSeries;
    volSeriesRef.current = volSeries;
    builtinLinesRef.current = bMap;
    customLinesRef.current = new Map();
    priceLinesRef.current = [];
    lastKeyRef.current = '';
    lastFirstTimeRef.current = 0;
    lastBarTimeRef.current = 0;
    lastPriceLineSigRef.current = '';
    customSigRef.current = '';

    chart.subscribeCrosshairMove((param) => {
      if (!param.point || !param.seriesData) {
        setHoverBar(null);
        return;
      }
      const d = param.seriesData.get(mainSeries) as {open?: number; high?: number; low?: number; close?: number; value?: number} | undefined;
      const v = param.seriesData.get(volSeries) as {value?: number} | undefined;
      if (d) {
        const val = d.close ?? d.value ?? 0;
        setHoverBar({
          o: d.open ?? val,
          h: d.high ?? val,
          l: d.low ?? val,
          c: val,
          v: v?.value ?? 0,
        });
      }
    });

    const onRangeChange = () => {
      setRenderTick((t) => (t + 1) % 100000);
      if (rsiChartRef.current && !syncingRangeRef.current) {
        const range = chart.timeScale().getVisibleLogicalRange();
        if (range) {
          syncingRangeRef.current = true;
          rsiChartRef.current.timeScale().setVisibleLogicalRange(range);
          syncingRangeRef.current = false;
        }
      }
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRangeChange);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
          chart.applyOptions({
            width: Math.floor(entry.contentRect.width),
            height: Math.floor(entry.contentRect.height),
          });
          setRenderTick((t) => (t + 1) % 100000);
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRangeChange);
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      volSeriesRef.current = null;
      builtinLinesRef.current.clear();
      customLinesRef.current.clear();
    };
  }, [chartType, compact]);

  // Keep right price scale margin & mode synced when toggled dynamically
  useEffect(() => {
    const mode =
      effectiveScaleMode === 'log'
        ? PriceScaleMode.Logarithmic
        : effectiveScaleMode === 'percent'
          ? PriceScaleMode.Percentage
          : PriceScaleMode.Normal;
    chartRef.current?.priceScale('right').applyOptions({
      mode,
      scaleMargins: {top: 0.12, bottom: overlays.volume ? 0.22 : 0.08},
    });
  }, [overlays.volume, effectiveScaleMode, chartType]);

  // Reset zoom on user Fit / Reset button click
  useEffect(() => {
    if (fitNonce > 0) {
      chartRef.current?.priceScale('right').applyOptions({autoScale: true});
      chartRef.current?.timeScale().fitContent();
      rsiChartRef.current?.priceScale('right').applyOptions({autoScale: true});
      rsiChartRef.current?.timeScale().fitContent();
      setAutoScaleOn(true);
    }
  }, [fitNonce]);

  // Chart snapshot download via lightweight-charts takeScreenshot()
  useEffect(() => {
    if (snapshotNonce > 0 && chartRef.current) {
      try {
        const canvas = chartRef.current.takeScreenshot();
        const url = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = url;
        link.download = `JARVIS-${instrumentId}-${timeframe}.png`;
        link.click();
      } catch {
        // non-blocking if canvas tainted
      }
    }
  }, [snapshotNonce, instrumentId, timeframe]);

  // Optional lower RSI(14) sub-chart
  useEffect(() => {
    if (!overlays.rsi || compact) {
      if (rsiChartRef.current) {
        rsiChartRef.current.remove();
        rsiChartRef.current = null;
        rsiSeriesRef.current = null;
      }
      return;
    }
    const el = rsiContainerRef.current;
    if (!el) return;

    const rsiChart = createChart(el, {
      layout: {
        background: {type: ColorType.Solid, color: '#FFFFFF'},
        textColor: '#5B6675',
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: 9,
      },
      grid: {vertLines: {color: '#F1F3F6'}, horzLines: {color: '#F1F3F6'}},
      rightPriceScale: {borderColor: '#E5E7EB', autoScale: true, minimumWidth: 66, scaleMargins: {top: 0.1, bottom: 0.1}},
      timeScale: {borderColor: '#E5E7EB', timeVisible: true, secondsVisible: false, minBarSpacing: 1.5, fixLeftEdge: false, fixRightEdge: false},
      width: el.clientWidth || 320,
      height: 110,
      handleScroll: {mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true},
      handleScale: {
        axisPressedMouseMove: {time: true, price: true},
        axisDoubleClickReset: {time: true, price: true},
        mouseWheel: true,
        pinch: true,
      },
      kineticScroll: {touch: true, mouse: true},
    });
    const rsiLine = rsiChart.addSeries(LineSeries, {
      color: '#A78BFA',
      lineWidth: 2,
      priceLineVisible: false,
    });
    rsiLine.createPriceLine({price: 70, color: '#DC2626', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: '70'});
    rsiLine.createPriceLine({price: 30, color: '#16A34A', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: '30'});
    rsiLine.createPriceLine({price: 50, color: '#475569', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: ''});

    rsiChart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      if (chartRef.current && !syncingRangeRef.current) {
        const range = rsiChart.timeScale().getVisibleLogicalRange();
        if (range) {
          syncingRangeRef.current = true;
          chartRef.current.timeScale().setVisibleLogicalRange(range);
          syncingRangeRef.current = false;
        }
      }
    });

    rsiChartRef.current = rsiChart;
    rsiSeriesRef.current = rsiLine;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          rsiChart.applyOptions({width: Math.floor(entry.contentRect.width)});
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      rsiChart.remove();
      rsiChartRef.current = null;
      rsiSeriesRef.current = null;
    };
  }, [overlays.rsi, compact]);

  // Feed data & smooth in-place tick updates
  useEffect(() => {
    const chart = chartRef.current;
    const ms = mainSeriesRef.current;
    const vs = volSeriesRef.current;
    if (!chart || !ms || !vs) return;

    if (sortedBars.length === 0) {
      if (lastKeyRef.current !== 'EMPTY') {
        ms.setData([]);
        vs.setData([]);
        for (const s of builtinLinesRef.current.values()) s.setData([]);
        for (const s of customLinesRef.current.values()) s.setData([]);
        rsiSeriesRef.current?.setData([]);
        for (const pl of priceLinesRef.current) {
          try {
            ms.removePriceLine(pl);
          } catch {
            // ignore
          }
        }
        priceLinesRef.current = [];
        lastPriceLineSigRef.current = '';
        lastKeyRef.current = 'EMPTY';
        lastFirstTimeRef.current = 0;
        lastBarTimeRef.current = 0;
      }
      return;
    }

    const closes = sortedBars.map((c) => c.close);
    const e9 = calcEmaSeries(closes, 9);
    const e15 = calcEmaSeries(closes, 15);
    const e21 = calcEmaSeries(closes, 21);
    const e50 = calcEmaSeries(closes, 50);
    const sma20 = calcSmaSeries(closes, 20);
    const vwapArr = calcVwapSeries(sortedBars);
    const bb = calcBollinger(closes, 20, 2);
    const stArr = calcSuperTrend(sortedBars, 10, 3);
    const rsiArr = overlays.rsi && !compact ? calcRsiSeries(closes, 14) : [];

    const nextCustomSig = customIndicators
      .map((c) => `${c.id}:${c.formula}:${c.period}:${c.multiplier}:${c.color}:${c.lineStyle}:${c.enabled}`)
      .join('|');
    const customStructureChanged = customSigRef.current !== nextCustomSig;
    if (customStructureChanged) {
      for (const s of customLinesRef.current.values()) {
        try {
          chart.removeSeries(s);
        } catch {
          // ignore
        }
      }
      customLinesRef.current.clear();
      for (const cfg of customIndicators) {
        if (!cfg.enabled) continue;
        const series = chart.addSeries(LineSeries, {
          color: cfg.color,
          lineWidth: 2,
          lineStyle: lineStyleToLw(cfg.lineStyle),
          priceLineVisible: false,
          lastValueVisible: false,
        });
        customLinesRef.current.set(cfg.id, series);
      }
      customSigRef.current = nextCustomSig;
    }

    const key = `${instrumentId}|${timeframe}|${chartType}`;
    const firstTime = sortedBars[0].time;
    const lastBar = sortedBars[sortedBars.length - 1];
    const bucketJump = Math.abs(firstTime - lastFirstTimeRef.current) > (timeframe === '1m' ? 120 : 1200);
    const needsFullLoad =
      lastKeyRef.current !== key ||
      lastFirstTimeRef.current === 0 ||
      bucketJump ||
      lastBar.time < lastBarTimeRef.current ||
      customStructureChanged;

    const toMainPoint = (c: (typeof sortedBars)[number]) =>
      chartType === 'line' || chartType === 'area'
        ? {time: c.time as UTCTimestamp, value: c.close}
        : {time: c.time as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close};

    const setLine = (name: string, arr: number[]) => {
      const s = builtinLinesRef.current.get(name);
      if (!s) return;
      if (needsFullLoad) {
        s.setData(sortedBars.map((c, i) => ({time: c.time as UTCTimestamp, value: Number(arr[i].toFixed(2))})));
      } else {
        const lastIdx = sortedBars.length - 1;
        s.update({time: lastBar.time as UTCTimestamp, value: Number(arr[lastIdx].toFixed(2))});
      }
    };

    if (needsFullLoad) {
      ms.setData(sortedBars.map(toMainPoint) as never);
      vs.setData(sortedBars.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(0,192,135,0.28)' : 'rgba(255,77,79,0.28)',
      })));
      if (overlays.rsi && !compact && rsiSeriesRef.current) {
        rsiSeriesRef.current.setData(
          sortedBars.map((c, i) => ({time: c.time as UTCTimestamp, value: Number(rsiArr[i].toFixed(2))})),
        );
      }
      if (lastKeyRef.current !== key || bucketJump || lastFirstTimeRef.current === 0) {
        chart.timeScale().fitContent();
        rsiChartRef.current?.timeScale().fitContent();
      }
      lastKeyRef.current = key;
    } else {
      ms.update(toMainPoint(lastBar) as never);
      vs.update({
        time: lastBar.time as UTCTimestamp,
        value: lastBar.volume,
        color: lastBar.close >= lastBar.open ? 'rgba(0,192,135,0.28)' : 'rgba(255,77,79,0.28)',
      });
      if (overlays.rsi && !compact && rsiSeriesRef.current) {
        const lastIdx = sortedBars.length - 1;
        rsiSeriesRef.current.update({time: lastBar.time as UTCTimestamp, value: Number(rsiArr[lastIdx].toFixed(2))});
      }
    }

    setLine('ema9', e9);
    setLine('ema15', e15);
    setLine('ema21', e21);
    setLine('ema50', e50);
    setLine('sma20', sma20);
    setLine('vwap', vwapArr);
    setLine('bbUpper', bb.upper);
    setLine('bbLower', bb.lower);
    setLine('supertrend', stArr);

    for (const cfg of customIndicators) {
      if (!cfg.enabled) continue;
      const series = customLinesRef.current.get(cfg.id);
      if (!series) continue;
      const vals = computeCustomIndicatorSeries(sortedBars, cfg);
      if (needsFullLoad) {
        series.setData(sortedBars.map((c, i) => ({time: c.time as UTCTimestamp, value: Number(vals[i].toFixed(2))})));
      } else {
        const lastIdx = sortedBars.length - 1;
        series.update({time: lastBar.time as UTCTimestamp, value: Number(vals[lastIdx].toFixed(2))});
      }
    }

    vs.applyOptions({visible: overlays.volume});
    builtinLinesRef.current.get('ema9')?.applyOptions({visible: overlays.ema9});
    builtinLinesRef.current.get('ema15')?.applyOptions({visible: overlays.ema15});
    builtinLinesRef.current.get('ema21')?.applyOptions({visible: overlays.ema21});
    builtinLinesRef.current.get('ema50')?.applyOptions({visible: overlays.ema50});
    builtinLinesRef.current.get('sma20')?.applyOptions({visible: overlays.sma20});
    builtinLinesRef.current.get('vwap')?.applyOptions({visible: overlays.vwap});
    builtinLinesRef.current.get('bbUpper')?.applyOptions({visible: overlays.bollinger});
    builtinLinesRef.current.get('bbLower')?.applyOptions({visible: overlays.bollinger});
    builtinLinesRef.current.get('supertrend')?.applyOptions({visible: overlays.supertrend});

    lastFirstTimeRef.current = firstTime;
    lastBarTimeRef.current = lastBar.time;

    const pos = openPositions.find((p) => p.instrumentId === instrumentId && p.status === 'OPEN');
    const r1 = (v: number | null | undefined) => (v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(1) : 'n');
    const customEntry = customPriceLines?.entry ?? null;
    const customSl = customPriceLines?.sl ?? null;
    const customTgt = customPriceLines?.target ?? null;
    const sig = [
      instrumentId,
      chartType,
      overlays.orb ? `${r1(snap.orbHigh)}|${r1(snap.orbLow)}` : 'no-orb',
      overlays.fib382 ? r1(snap.fib382Level) : 'no-fib',
      overlays.positions ? `${r1(customEntry)}|${r1(customSl)}|${r1(customTgt)}` : 'no-custom',
      overlays.positions && pos && instrumentId === 'CRUDEOIL'
        ? `${r1(pos.entryPrice)}|${r1(pos.stopLoss)}|${r1(pos.target)}`
        : 'no-pos',
    ].join('|');

    if (lastPriceLineSigRef.current !== sig) {
      for (const pl of priceLinesRef.current) {
        try {
          ms.removePriceLine(pl);
        } catch {
          // ignore
        }
      }
      priceLinesRef.current = [];

      const addPl = (price: number | null, color: string, title: string, style = LineStyle.Dashed) => {
        if (price === null || !Number.isFinite(price)) return;
        priceLinesRef.current.push(ms.createPriceLine({price, color, lineWidth: 1, lineStyle: style, axisLabelVisible: true, title}));
      };
      if (overlays.orb) {
        addPl(snap.orbHigh, '#16A34A', 'ORB H', LineStyle.Dotted);
        addPl(snap.orbLow, '#DC2626', 'ORB L', LineStyle.Dotted);
      }
      if (overlays.fib382) {
        addPl(snap.fib382Level, '#38BDF8', 'Fib 38.2%', LineStyle.Dashed);
      }
      if (overlays.positions && (customEntry !== null || customSl !== null || customTgt !== null)) {
        addPl(customEntry, '#E2E8F0', 'Entry', LineStyle.Solid);
        addPl(customSl, '#DC2626', 'SL', LineStyle.Dashed);
        addPl(customTgt, '#16A34A', 'Target', LineStyle.Dashed);
      } else if (overlays.positions && pos && instrumentId === 'CRUDEOIL') {
        addPl(pos.entryPrice, '#E2E8F0', 'Entry', LineStyle.Solid);
        addPl(pos.stopLoss, '#DC2626', 'SL', LineStyle.Dashed);
        addPl(pos.target, '#16A34A', 'Target', LineStyle.Dashed);
      }
      lastPriceLineSigRef.current = sig;
    }
  }, [sortedBars, instrumentId, timeframe, chartType, overlays, customIndicators, openPositions, snap.orbHigh, snap.orbLow, snap.fib382Level, compact, customPriceLines]);

  // Coordinate mapping for editable TradingView SVG drawing overlay
  const pointToData = useCallback((clientX: number, clientY: number) => {
    const el = containerRef.current;
    const chart = chartRef.current;
    const ms = mainSeriesRef.current;
    if (!el || !chart || !ms) return null;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const rawPrice = ms.coordinateToPrice(y);
    const time = chart.timeScale().coordinateToTime(x);
    if (rawPrice === null || time === null) return null;
    let price = Number(rawPrice);
    if (magnetEnabled && sortedBars.length > 0) {
      const tNum = Number(time);
      const nearest = sortedBars.reduce((best, c) =>
        Math.abs(c.time - tNum) < Math.abs(best.time - tNum) ? c : best,
      );
      const candidates = [nearest.open, nearest.high, nearest.low, nearest.close];
      price = candidates.reduce((best, val) =>
        Math.abs(val - price) < Math.abs(best - price) ? val : best,
      );
    }
    return {x, y, time: Number(time), price};
  }, [magnetEnabled, sortedBars]);

  const toXY = useCallback((pt: {time: number; price: number}) => {
    const chart = chartRef.current;
    const ms = mainSeriesRef.current;
    if (!chart || !ms) return null;
    const x = chart.timeScale().timeToCoordinate(pt.time as UTCTimestamp);
    const y = ms.priceToCoordinate(pt.price);
    if (x === null || y === null) return null;
    return {x, y};
  }, []);

  // Dragging handles / moving selected drawings smoothly
  const beginDrag = (
    e: React.PointerEvent,
    d: DrawingItem,
    handle: 'p1' | 'p2' | 'move',
  ) => {
    e.stopPropagation();
    if (activeTool !== 'cursor') return;
    onSelectDrawing?.(d);
    if (d.locked) return;
    const dp = pointToData(e.clientX, e.clientY);
    if (!dp) return;
    setDragState({
      id: d.id,
      handle,
      originTime: dp.time,
      originPrice: dp.price,
      initialP1: {...d.p1},
      initialP2: d.p2 ? {...d.p2} : undefined,
      snapshotTaken: false,
    });
  };

  useEffect(() => {
    if (!dragState) return;
    const onMove = (e: PointerEvent) => {
      const dp = pointToData(e.clientX, e.clientY);
      if (!dp) return;
      const dt = dp.time - dragState.originTime;
      const dPrice = dp.price - dragState.originPrice;
      setDrawings((prev) => {
        if (!dragState.snapshotTaken) {
          undoStackRef.current = [...undoStackRef.current.slice(-24), prev];
          redoStackRef.current = [];
          dragState.snapshotTaken = true;
        }
        return prev.map((d) => {
          if (d.id !== dragState.id) return d;
          if (dragState.handle === 'p1') {
            return {...d, p1: {time: dp.time, price: Number(dp.price.toFixed(2))}};
          }
          if (dragState.handle === 'p2') {
            return {...d, p2: {time: dp.time, price: Number(dp.price.toFixed(2))}};
          }
          return {
            ...d,
            p1: {
              time: dragState.initialP1.time + dt,
              price: Number((dragState.initialP1.price + dPrice).toFixed(2)),
            },
            p2: dragState.initialP2
              ? {
                  time: dragState.initialP2.time + dt,
                  price: Number((dragState.initialP2.price + dPrice).toFixed(2)),
                }
              : undefined,
          };
        });
      });
    };
    const onUp = () => {
      setDragState(null);
      emitHistoryState();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragState, pointToData, emitHistoryState]);

  const handleOverlayClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeTool === 'cursor') {
      onSelectDrawing?.(null);
      return;
    }
    const dp = pointToData(e.clientX, e.clientY);
    if (!dp) return;

    if (activeTool === 'hline' || activeTool === 'vline' || activeTool === 'text') {
      const next: DrawingItem = {
        id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        tool: activeTool,
        p1: {time: dp.time, price: Number(dp.price.toFixed(2))},
        label: activeTool === 'text' ? `${snap.spec.name} @ ${formatNum(dp.price, 1)}` : undefined,
        color: drawingStyle.color,
        strokeWidth: drawingStyle.strokeWidth,
        fontSize: drawingStyle.fontSize,
        lineStyle: drawingStyle.lineStyle,
        fillOpacity: drawingStyle.fillOpacity,
      };
      commitDrawings((prev) => [...prev, next]);
      onSelectDrawing?.(next);
      if (!keepToolSelected) onToolUsed?.();
      return;
    }

    if (!draftStart) {
      setDraftStart({time: dp.time, price: Number(dp.price.toFixed(2))});
    } else {
      const next: DrawingItem = {
        id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        tool: activeTool,
        p1: draftStart,
        p2: {time: dp.time, price: Number(dp.price.toFixed(2))},
        color: drawingStyle.color,
        strokeWidth: drawingStyle.strokeWidth,
        fontSize: drawingStyle.fontSize,
        lineStyle: drawingStyle.lineStyle,
        fillOpacity: drawingStyle.fillOpacity,
      };
      commitDrawings((prev) => [...prev, next]);
      onSelectDrawing?.(next);
      setDraftStart(null);
      if (!keepToolSelected) onToolUsed?.();
    }
  };

  const handleOverlayMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeTool === 'cursor') return;
    const dp = pointToData(e.clientX, e.clientY);
    if (dp) setHoverPoint(dp);
  };

  const lastBar = sortedBars[sortedBars.length - 1];
  const displayOhlc = hoverBar ?? (lastBar ? {o: lastBar.open, h: lastBar.high, l: lastBar.low, c: lastBar.close, v: lastBar.volume} : null);
  const upBar = displayOhlc ? displayOhlc.c >= displayOhlc.o : true;

  const renderHandles = (d: DrawingItem, a: {x: number; y: number}, b: {x: number; y: number} | null) => {
    if (selectedDrawingId !== d.id) return null;
    const stroke = d.locked ? '#FBBF24' : '#FFFFFF';
    const fill = d.locked ? '#F59E0B' : (d.color ?? '#38BDF8');
    return (
      <g className="pointer-events-auto">
        <circle
          cx={a.x}
          cy={a.y}
          r={6}
          fill={fill}
          stroke={stroke}
          strokeWidth={2}
          className={d.locked ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'}
          onPointerDown={(e) => beginDrag(e, d, 'p1')}
        />
        {b && (
          <circle
            cx={b.x}
            cy={b.y}
            r={6}
            fill={fill}
            stroke={stroke}
            strokeWidth={2}
            className={d.locked ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'}
            onPointerDown={(e) => beginDrag(e, d, 'p2')}
          />
        )}
      </g>
    );
  };

  const renderDrawing = (d: DrawingItem, isDraft = false) => {
    const a = toXY(d.p1);
    const b = d.p2 ? toXY(d.p2) : null;
    if (!a) return null;

    const opacity = isDraft ? 0.72 : 0.96;
    const color = d.color ?? '#38BDF8';
    const sw = d.strokeWidth ?? 2;
    const fs = d.fontSize ?? 11;
    const fillOp = d.fillOpacity ?? 0.16;
    const dash = dashArrayFor(d.lineStyle);
    const isSel = selectedDrawingId === d.id && !isDraft;
    const interactiveClass = !isDraft && activeTool === 'cursor'
      ? `pointer-events-auto ${d.locked ? 'cursor-pointer' : 'cursor-move'}`
      : 'pointer-events-none';

    const selectOnly = (e: React.MouseEvent) => {
      if (isDraft || activeTool !== 'cursor') return;
      e.stopPropagation();
      onSelectDrawing?.(d);
    };

    if (d.tool === 'hline') {
      const labelTxt = d.label ? `${d.label} · ${formatNum(d.p1.price)}` : formatNum(d.p1.price);
      const pillW = Math.max(76, labelTxt.length * (fs * 0.62) + 14);
      return (
        <g key={d.id} opacity={opacity} className={interactiveClass} onClick={selectOnly} onPointerDown={(e) => !isDraft && beginDrag(e, d, 'move')}>
          {/* Wide invisible hit target for easy click/drag */}
          <line x1={0} y1={a.y} x2="100%" y2={a.y} stroke="transparent" strokeWidth={14} />
          <line x1={0} y1={a.y} x2="100%" y2={a.y} stroke={color} strokeWidth={isSel ? sw + 1 : sw} strokeDasharray={dash ?? '5 3'} />
          <rect x={8} y={a.y - fs - 7} width={pillW} height={fs + 7} rx={4} fill="#0F172A" stroke={isSel ? '#FFFFFF' : color} strokeWidth={isSel ? 1.5 : 1} />
          <text x={14} y={a.y - 5} fill={color} fontSize={fs} fontWeight={600} fontFamily="Inter, system-ui, sans-serif">
            {labelTxt}
          </text>
          {isSel && renderHandles(d, {x: 100, y: a.y}, null)}
        </g>
      );
    }
    if (d.tool === 'vline') {
      return (
        <g key={d.id} opacity={opacity} className={interactiveClass} onClick={selectOnly} onPointerDown={(e) => !isDraft && beginDrag(e, d, 'move')}>
          <line x1={a.x} y1={0} x2={a.x} y2="100%" stroke="transparent" strokeWidth={14} />
          <line x1={a.x} y1={0} x2={a.x} y2="100%" stroke={d.color ?? '#A855F7'} strokeWidth={isSel ? sw + 1 : sw} strokeDasharray={dash ?? '4 4'} />
          {isSel && renderHandles(d, {x: a.x, y: 80}, null)}
        </g>
      );
    }
    if (d.tool === 'text') {
      const text = d.label ?? formatNum(d.p1.price);
      const boxW = Math.max(96, text.length * (fs * 0.65) + 18);
      const boxH = fs + 12;
      return (
        <g key={d.id} opacity={opacity} className={interactiveClass} onClick={selectOnly} onPointerDown={(e) => !isDraft && beginDrag(e, d, 'move')}>
          <rect x={a.x} y={a.y - boxH} width={boxW} height={boxH} rx={6} fill={hexToRgba('#0F172A', 0.92)} stroke={isSel ? '#FFFFFF' : color} strokeWidth={isSel ? Math.max(2, sw) : Math.max(1, sw * 0.7)} />
          <text x={a.x + 9} y={a.y - 7} fill={color === '#38BDF8' ? '#1B2430' : color} fontSize={fs} fontWeight={600} fontFamily="Inter, system-ui, sans-serif">
            {text}
          </text>
          {isSel && renderHandles(d, a, null)}
        </g>
      );
    }
    if (!b) return null;

    if (d.tool === 'trendline') {
      return (
        <g key={d.id} opacity={opacity} className={interactiveClass} onClick={selectOnly} onPointerDown={(e) => !isDraft && beginDrag(e, d, 'move')}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={16} />
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={sw} strokeDasharray={dash} />
          {d.label && (
            <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 8} textAnchor="middle" fill={color} fontSize={fs} fontWeight={600} fontFamily="Inter, system-ui, sans-serif">
              {d.label}
            </text>
          )}
          <circle cx={a.x} cy={a.y} r={isSel ? 6 : 3.5} fill={color} stroke={isSel ? '#FFF' : 'none'} strokeWidth={isSel ? 2 : 0} className={!isDraft && activeTool === 'cursor' && !d.locked ? 'pointer-events-auto cursor-grab' : ''} onPointerDown={(e) => !isDraft && beginDrag(e, d, 'p1')} />
          <circle cx={b.x} cy={b.y} r={isSel ? 6 : 3.5} fill={color} stroke={isSel ? '#FFF' : 'none'} strokeWidth={isSel ? 2 : 0} className={!isDraft && activeTool === 'cursor' && !d.locked ? 'pointer-events-auto cursor-grab' : ''} onPointerDown={(e) => !isDraft && beginDrag(e, d, 'p2')} />
        </g>
      );
    }
    if (d.tool === 'rect') {
      const rx = Math.min(a.x, b.x);
      const ry = Math.min(a.y, b.y);
      const rw = Math.max(4, Math.abs(b.x - a.x));
      const rh = Math.max(4, Math.abs(b.y - a.y));
      return (
        <g key={d.id} opacity={opacity} className={interactiveClass} onClick={selectOnly} onPointerDown={(e) => !isDraft && beginDrag(e, d, 'move')}>
          <rect
            x={rx}
            y={ry}
            width={rw}
            height={rh}
            rx={3}
            fill={hexToRgba(color, fillOp)}
            stroke={isSel ? '#FFFFFF' : color}
            strokeWidth={sw}
            strokeDasharray={dash}
          />
          {d.label && (
            <text x={rx + 8} y={ry + fs + 6} fill={color} fontSize={fs} fontWeight={600} fontFamily="Inter, system-ui, sans-serif">
              {d.label}
            </text>
          )}
          {renderHandles(d, a, b)}
        </g>
      );
    }
    if (d.tool === 'fib' && d.p2) {
      const levels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
      const colors = ['#94A3B8', '#FBBF24', '#38BDF8', '#16A34A', '#E879F9', '#FB7185', '#94A3B8'];
      const x1 = Math.min(a.x, b.x);
      const x2 = Math.max(a.x, b.x, x1 + 90);
      return (
        <g key={d.id} opacity={opacity} className={interactiveClass} onClick={selectOnly} onPointerDown={(e) => !isDraft && beginDrag(e, d, 'move')}>
          <rect x={x1} y={Math.min(a.y, b.y)} width={x2 - x1} height={Math.max(4, Math.abs(b.y - a.y))} fill={hexToRgba(color, Math.min(0.18, fillOp * 0.5))} stroke="transparent" />
          {levels.map((lv, idx) => {
            const y = a.y + (b.y - a.y) * lv;
            const pVal = d.p1.price + (d.p2!.price - d.p1.price) * lv;
            return (
              <g key={lv}>
                <line
                  x1={x1}
                  y1={y}
                  x2={x2}
                  y2={y}
                  stroke={colors[idx]}
                  strokeWidth={lv === 0.382 || lv === 0.618 ? Math.max(1.8, sw * 0.9) : Math.max(1, sw * 0.6)}
                  strokeDasharray={lv === 0 || lv === 1 ? undefined : dash ?? '4 3'}
                />
                <text x={x1 + 5} y={y - 3} fill={colors[idx]} fontSize={Math.max(9, fs - 1)} fontWeight={600} fontFamily="Inter, system-ui, sans-serif">
                  {(lv * 100).toFixed(1)}% ({formatNum(pVal, 1)})
                </text>
              </g>
            );
          })}
          {renderHandles(d, a, b)}
        </g>
      );
    }
    if ((d.tool === 'long' || d.tool === 'short') && d.p2) {
      const x = Math.min(a.x, b.x);
      const w = Math.max(70, Math.abs(b.x - a.x));
      const isLong = d.tool === 'long';
      const targetY = b.y;
      const slY = a.y + (a.y - b.y) * 0.45;
      const rr = Math.abs(targetY - a.y) / Math.max(Math.abs(slY - a.y), 1);
      return (
        <g key={d.id} opacity={opacity} className={interactiveClass} onClick={selectOnly} onPointerDown={(e) => !isDraft && beginDrag(e, d, 'move')}>
          <rect
            x={x}
            y={Math.min(a.y, targetY)}
            width={w}
            height={Math.max(4, Math.abs(targetY - a.y))}
            fill={hexToRgba('#16A34A', fillOp)}
            stroke={isSel ? '#FFFFFF' : '#16A34A'}
            strokeWidth={sw * 0.8}
          />
          <rect
            x={x}
            y={Math.min(a.y, slY)}
            width={w}
            height={Math.max(4, Math.abs(slY - a.y))}
            fill={hexToRgba('#DC2626', fillOp)}
            stroke={isSel ? '#FFFFFF' : '#DC2626'}
            strokeWidth={sw * 0.8}
          />
          <text x={x + 6} y={a.y - 5} fill="#1B2430" fontSize={fs} fontWeight={700} fontFamily="Inter, system-ui, sans-serif">
            {d.label ? `${d.label} · ` : ''}{isLong ? 'LONG' : 'SHORT'} R:R 1:{rr.toFixed(2)}
          </text>
          {renderHandles(d, a, b)}
        </g>
      );
    }
    if (d.tool === 'ruler' && d.p2) {
      const diff = d.p2.price - d.p1.price;
      const pct = d.p1.price > 0 ? (diff / d.p1.price) * 100 : 0;
      const barCount = Math.max(
        1,
        sortedBars.filter((bar) => {
          const lo = Math.min(d.p1.time, d.p2!.time);
          const hi = Math.max(d.p1.time, d.p2!.time);
          return bar.time >= lo && bar.time <= hi;
        }).length,
      );
      const pos = diff >= 0;
      const rx = Math.min(a.x, b.x);
      const ry = Math.min(a.y, b.y);
      const rText = `${pos ? '+' : ''}${diff.toFixed(1)} (${pct.toFixed(2)}%) · ${barCount}b`;
      const pillW = Math.max(132, rText.length * (fs * 0.62) + 18);
      return (
        <g key={d.id} opacity={opacity} className={interactiveClass} onClick={selectOnly} onPointerDown={(e) => !isDraft && beginDrag(e, d, 'move')}>
          <rect
            x={rx}
            y={ry}
            width={Math.max(4, Math.abs(b.x - a.x))}
            height={Math.max(4, Math.abs(b.y - a.y))}
            fill={hexToRgba(pos ? '#16A34A' : '#DC2626', fillOp)}
            stroke={pos ? '#16A34A' : '#DC2626'}
            strokeWidth={sw * 0.8}
            strokeDasharray="3 3"
          />
          <rect x={(a.x + b.x) / 2 - pillW / 2} y={(a.y + b.y) / 2 - (fs + 10) / 2} width={pillW} height={fs + 10} rx={5} fill="#0F172A" stroke={pos ? '#16A34A' : '#DC2626'} />
          <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 + fs * 0.35} textAnchor="middle" fill={pos ? '#16A34A' : '#DC2626'} fontSize={fs} fontWeight={600} fontFamily="Inter, system-ui, sans-serif">
            {rText}
          </text>
          {renderHandles(d, a, b)}
        </g>
      );
    }
    return null;
  };

  return (
    <div
      onClick={onSelectPane}
      className={`rounded-xl border bg-[#F6F7F9] overflow-hidden flex flex-col min-w-0 transition ${
        selected ? 'border-[#38BDF8]/70' : 'border-[#E5E7EB]'
      }`}
    >
      {/* TradingView Top OHLCV Legend Header */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-[#E5E7EB] bg-[#F6F7F9] px-2.5 sm:px-3 py-1.5 text-[10px] sm:text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display font-bold text-[#1B2430] whitespace-nowrap">{snap.spec.name}</span>
          <span className="font-mono text-[10px] text-[#1B2430] font-semibold">{timeframe}</span>
          <HonestyBadge badge={snap.badge} compact />
        </div>
        {displayOhlc && (
          <div className="flex flex-wrap items-center gap-x-2 font-mono tabular-nums text-[10px]">
            <span className="text-[#5B6675]">O <strong className={upBar ? 'text-[#16A34A]' : 'text-[#DC2626]'}>{formatNum(displayOhlc.o, 1)}</strong></span>
            <span className="text-[#5B6675]">H <strong className={upBar ? 'text-[#16A34A]' : 'text-[#DC2626]'}>{formatNum(displayOhlc.h, 1)}</strong></span>
            <span className="text-[#5B6675]">L <strong className={upBar ? 'text-[#16A34A]' : 'text-[#DC2626]'}>{formatNum(displayOhlc.l, 1)}</strong></span>
            <span className="text-[#5B6675]">C <strong className={upBar ? 'text-[#16A34A]' : 'text-[#DC2626]'}>{formatNum(displayOhlc.c, 1)}</strong></span>
            {!compact && <span className="text-[#6B7686]">V {Math.round(displayOhlc.v / 1000)}k</span>}
          </div>
        )}
      </div>

      {/* Main Chart + Interactive Editable SVG Drawing Overlay */}
      <div
        className={`relative w-full ${customHeightPx ? '' : heightClass}`}
        style={customHeightPx ? {height: `${customHeightPx}px`} : undefined}
      >
        <div
          ref={containerRef}
          onPointerDown={handleChartPointerDown}
          onDoubleClick={handleChartDoubleClick}
          className="w-full h-full touch-none select-none"
        />

        {/* Shaded 15m ORB High/Low Opening Range Zone */}
        {snap.badge !== 'UNAVAILABLE' && overlays.orb && snap.orbHigh !== null && snap.orbLow !== null && (() => {
          const ms = mainSeriesRef.current;
          if (!ms) return null;
          const yH = ms.priceToCoordinate(snap.orbHigh);
          const yL = ms.priceToCoordinate(snap.orbLow);
          if (yH === null || yL === null) return null;
          const top = Math.min(yH, yL);
          const h = Math.max(2, Math.abs(yL - yH));
          return (
            <div
              className="pointer-events-none absolute left-0 right-14 bg-[#4F46E5]/10 border-y border-[#4F46E5]/30 z-0"
              style={{top, height: h}}
            />
          );
        })()}

        {snap.badge !== 'UNAVAILABLE' && ((drawingsVisible && drawings.length > 0) || activeTool !== 'cursor') && (
          <svg
            onClick={handleOverlayClick}
            onMouseMove={handleOverlayMove}
            className={`absolute inset-0 w-full h-full z-10 ${
              activeTool === 'cursor' ? 'pointer-events-none' : 'cursor-crosshair'
            }`}
          >
            {drawingsVisible && drawings.map((d) => renderDrawing(d))}
            {draftStart && hoverPoint && activeTool !== 'cursor' && activeTool !== 'hline' && activeTool !== 'vline' && activeTool !== 'text' &&
              renderDrawing({
                id: 'draft',
                tool: activeTool,
                p1: draftStart,
                p2: {time: hoverPoint.time, price: hoverPoint.price},
                color: drawingStyle.color,
                strokeWidth: drawingStyle.strokeWidth,
                fontSize: drawingStyle.fontSize,
                lineStyle: drawingStyle.lineStyle,
                fillOpacity: drawingStyle.fillOpacity,
              }, true)}
          </svg>
        )}

        {activeTool !== 'cursor' && !compact && (
          <div className="pointer-events-none absolute top-2 left-2 z-20 rounded-md bg-white/95 border border-[#38BDF8]/50 px-2.5 py-1 text-[10px] font-mono text-[#1B2430] shadow-lg">
            {draftStart ? 'Click second point to finish · Esc cancels' : `Draw ${activeTool.toUpperCase()} — click on chart`}
          </div>
        )}

        {/* Floating TradingView-style Axis Stretch & Zoom Controls */}
        {snap.badge !== 'UNAVAILABLE' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute bottom-7 ${compact ? 'right-14' : 'right-[72px]'} z-20 flex items-center gap-0.5 rounded-md border border-[#E5E7EB] bg-white/95 p-0.5 text-[11px]`}
          >
            <button
              type="button"
              onClick={handleToggleAutoScale}
              title={autoScaleOn ? 'Auto-scale ON (drag price axis vertically to stretch)' : 'Manual stretch active — click to snap back to Auto'}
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
              onClick={handleToggleLog}
              title="Toggle Logarithmic price scale"
              className={`rounded px-1.5 py-0.5 font-semibold transition ${
                effectiveScaleMode === 'log'
                  ? 'bg-[#EEF2FF] text-[#4F46E5] border border-[#4F46E5]'
                  : 'text-[#5B6675] hover:bg-[#F1F3F6] hover:text-[#1B2430] border border-transparent'
              }`}
            >
              L
            </button>
            <button
              type="button"
              onClick={(e) => handleZoom(0.75, e)}
              title="Zoom in bars"
              className="rounded px-1.5 py-0.5 text-[#334155] hover:bg-[#F1F3F6] hover:text-[#1B2430] transition"
            >
              +
            </button>
            <button
              type="button"
              onClick={(e) => handleZoom(1.33, e)}
              title="Zoom out bars"
              className="rounded px-1.5 py-0.5 text-[#334155] hover:bg-[#F1F3F6] hover:text-[#1B2430] transition"
            >
              −
            </button>
            {!compact && (
              <button
                type="button"
                onClick={handleFitReset}
                title="Reset zoom and auto-fit chart"
                className="rounded px-1.5 py-0.5 text-[#334155] hover:bg-[#F1F3F6] hover:text-[#1B2430] transition"
              >
                Fit
              </button>
            )}
          </div>
        )}

        {snap.badge === 'UNAVAILABLE' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/95 text-center px-4">
            <HonestyBadge badge="UNAVAILABLE" compact />
            <div className="mt-2 font-display text-xs sm:text-sm font-semibold text-[#1B2430]">
              Feed Disconnected
            </div>
            <p className="mt-1 max-w-xs text-[11px] text-[#5B6675]">
              Tap <strong className="text-[#16A34A]">Play</strong> in the top bar to stream {snap.spec.name}.
            </p>
          </div>
        )}
      </div>

      {/* Optional Lower RSI(14) Sub-Chart Pane */}
      {overlays.rsi && !compact && snap.badge !== 'UNAVAILABLE' && (
        <div className="border-t border-[#E5E7EB] bg-[#F6F7F9]">
          <div className="px-3 py-1 text-[10px] font-mono text-[#1B2430] bg-[#F6F7F9]">
            RSI (14)
          </div>
          <div ref={rsiContainerRef} className="w-full h-[110px] touch-none select-none" />
        </div>
      )}
    </div>
  );
};
