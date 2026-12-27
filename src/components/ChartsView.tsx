import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  BarChart2,
  Bookmark,
  Camera,
  CandlestickChart,
  ChevronDown,
  Columns2,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  FunctionSquare,
  GripHorizontal,
  Layers,
  LayoutGrid,
  LineChart,
  Lock,
  Magnet,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  Percent,
  Pin,
  Plus,
  Redo2,
  RotateCcw,
  Ruler,
  Save,
  Send,
  Sparkles,
  Square,
  Trash2,
  TrendingUp,
  Type,
  Undo2,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {
  ApexEvaluation,
  CustomIndicatorConfig,
  CustomIndicatorFormula,
  InstrumentId,
  MarketOverview,
  OptionSide,
  Position,
  SignalMessage,
  ViewId,
} from '../types/terminal';
import {type TimeframeId, aggregateCandles, computeCustomIndicatorSeries} from './ChartIndicators';
import type {ScalpTicketSelection} from './ScalpProTicket';
import {type PinnedWatchItem, type WatchlistGroups, WatchlistPanel} from './WatchlistPanel';
import {
  type BuiltInOverlayState,
  type ChartTypeId,
  type DrawingItem,
  type DrawingLineStyle,
  type DrawingStyleConfig,
  type DrawingToolId,
  type PriceScaleModeId,
  TradingViewPane,
} from './TradingViewPane';
import {HonestyBadge, formatNum} from './ui/Badges';

export interface SaveIndicatorPayload {
  id?: string;
  name: string;
  formula: CustomIndicatorFormula;
  period: number;
  multiplier: number;
  color: string;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  enabled: boolean;
  signalRule: 'NONE' | 'CROSS_ABOVE_PRICE' | 'CROSS_BELOW_PRICE';
}

export interface DispatchSignalPayload {
  instrumentId: InstrumentId;
  symbol: string;
  side: SignalMessage['side'];
  entryPrice?: number | null;
  stopLoss?: number | null;
  target?: number | null;
  score?: number | null;
  probability?: number | null;
  source: SignalMessage['source'];
  reason: string;
  sendTelegram: boolean;
}

interface ChartsViewProps {
  market: MarketOverview;
  activeInstrument: InstrumentId;
  onSelectInstrument: (id: InstrumentId) => void;
  evaluation: ApexEvaluation;
  evaluations: Record<InstrumentId, ApexEvaluation>;
  openPositions: Position[];
  customIndicators: CustomIndicatorConfig[];
  telegramConfigured: boolean;
  onSaveIndicator: (payload: SaveIndicatorPayload) => Promise<void>;
  onDeleteIndicator: (id: string) => Promise<void>;
  onDispatchSignal: (payload: DispatchSignalPayload) => Promise<void>;
  onLoadTicket: (sel: ScalpTicketSelection) => void;
  compactHeader?: boolean;
  dedicatedSection?: boolean;
  zenMode?: boolean;
  onToggleZenMode?: () => void;
  onExitSection?: () => void;
  onOpenSignals?: () => void;
  unreadSignals?: number;
  watchlists?: WatchlistGroups;
  activeWatchlistTab?: 1 | 2 | 3 | 4 | 5;
  onChangeWatchlistTab?: (tab: 1 | 2 | 3 | 4 | 5) => void;
  onPinItem?: (item: PinnedWatchItem) => void;
  onUnpinItem?: (symbol: string) => void;
  onNavigate?: (view: ViewId) => void;
}

const ALL_INDICES: InstrumentId[] = ['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL'];
const TIMEFRAMES: TimeframeId[] = ['1m', '3m', '5m', '15m', '1H', '1D'];

const CHART_TYPES: {id: ChartTypeId; label: string; icon: React.ComponentType<{className?: string}>; color: string}[] = [
  {id: 'candles', label: 'Candles', icon: CandlestickChart, color: 'text-emerald-400'},
  {id: 'line', label: 'Line', icon: TrendingUp, color: 'text-sky-400'},
  {id: 'heikin-ashi', label: 'Heikin-Ashi', icon: BarChart2, color: 'text-amber-400'},
  {id: 'area', label: 'Area', icon: LineChart, color: 'text-violet-400'},
];

const DRAWING_TOOLS: {
  id: DrawingToolId;
  label: string;
  icon: React.ComponentType<{className?: string; strokeWidth?: number}>;
  accent: string;
}[] = [
  {id: 'cursor', label: 'Select / Move / Resize', icon: Crosshair, accent: 'text-sky-300'},
  {id: 'trendline', label: 'Trendline (Click 2 points)', icon: TrendingUp, accent: 'text-cyan-300'},
  {id: 'hline', label: 'Horizontal S/R Line', icon: Minus, accent: 'text-blue-400'},
  {id: 'fib', label: 'Fibonacci Retracement (0–100%)', icon: Percent, accent: 'text-amber-300'},
  {id: 'rect', label: 'Demand / Supply Zone Box', icon: Square, accent: 'text-violet-300'},
  {id: 'long', label: 'Long R:R Position Box', icon: ArrowUpRight, accent: 'text-emerald-400'},
  {id: 'text', label: 'Price Callout Text', icon: Type, accent: 'text-fuchsia-300'},
  {id: 'ruler', label: 'Measure Points, % & Bars', icon: Ruler, accent: 'text-rose-300'},
];

const BUILTIN_ITEMS: {key: keyof BuiltInOverlayState; label: string; desc: string; swatch: string}[] = [
  {key: 'ema9', label: 'EMA 9', desc: 'Cyan fast momentum line', swatch: '#22D3EE'},
  {key: 'ema15', label: 'EMA 15', desc: 'Amber pullback line', swatch: '#F59E0B'},
  {key: 'ema21', label: 'EMA 21', desc: 'Purple swing baseline', swatch: '#A855F7'},
  {key: 'vwap', label: 'VWAP (Dashed)', desc: 'Magenta dashed intraday anchor', swatch: '#E879F9'},
  {key: 'orb', label: '15m ORB High / Low', desc: 'Opening Range shaded zone', swatch: '#6C3DF4'},
  {key: 'fib382', label: '38.2% Fib Pullback Limit', desc: 'Blue dashed Gate 15 trigger', swatch: '#38BDF8'},
  {key: 'positions', label: 'Entry / SL / Target Lines', desc: 'Editable horizontal price lines', swatch: '#E2E8F0'},
  {key: 'volume', label: 'Volume', desc: 'Histogram inside main pane', swatch: '#00C087'},
  {key: 'ema50', label: 'EMA 50', desc: 'Macro trend filter', swatch: '#FB7185'},
  {key: 'sma20', label: 'SMA 20', desc: 'Simple 20-bar mean', swatch: '#38BDF8'},
  {key: 'bollinger', label: 'Bollinger Bands (20, 2)', desc: 'Upper & lower envelopes', swatch: '#64748B'},
  {key: 'supertrend', label: 'SuperTrend (10, 3)', desc: 'ATR trailing breakout line', swatch: '#00C087'},
  {key: 'rsi', label: 'RSI (14) Sub-Pane', desc: 'Synced oscillator below chart', swatch: '#A78BFA'},
];

const DRAWING_COLORS = ['#38BDF8', '#00D19A', '#FF5A5F', '#A855F7', '#FBBF24', '#E879F9', '#FB7185', '#F8FAFC'];
const INDICATOR_SWATCHES = ['#E879F9', '#22D3EE', '#00C087', '#F59E0B', '#FB7185', '#A855F7', '#38BDF8'];
const HEIGHT_PRESETS: {label: string; px: number | null}[] = [
  {label: 'S', px: 340},
  {label: 'M', px: 480},
  {label: 'L', px: 640},
  {label: 'XL', px: 820},
  {label: 'FIT', px: null},
];

const TEMPLATE_STORAGE_KEY = 'jarvis_chart_template_v2';

function loadTemplate(): {
  timeframe?: TimeframeId;
  chartType?: ChartTypeId;
  overlays?: BuiltInOverlayState;
  largeTools?: boolean;
  customHeightPx?: number | null;
  priceScaleMode?: PriceScaleModeId;
} {
  try {
    const raw = localStorage.getItem(TEMPLATE_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) ?? {};
  } catch {
    return {};
  }
}

export const ChartsView: React.FC<ChartsViewProps> = ({
  market,
  activeInstrument,
  onSelectInstrument,
  evaluation,
  evaluations,
  openPositions,
  customIndicators,
  telegramConfigured,
  onSaveIndicator,
  onDeleteIndicator,
  onDispatchSignal,
  onLoadTicket,
  compactHeader = false,
  dedicatedSection = false,
  zenMode = false,
  onToggleZenMode,
  onExitSection,
  onOpenSignals,
  unreadSignals = 0,
  watchlists,
  activeWatchlistTab = 1,
  onChangeWatchlistTab,
  onPinItem,
  onUnpinItem,
  onNavigate,
}) => {
  const savedTpl = useMemo(() => loadTemplate(), []);

  const [timeframe, setTimeframe] = useState<TimeframeId>(savedTpl.timeframe ?? '5m');
  const [chartType, setChartType] = useState<ChartTypeId>(savedTpl.chartType ?? 'candles');
  const [layout, setLayout] = useState<'1' | '2' | '4'>('1');
  const [priceScaleMode, setPriceScaleMode] = useState<PriceScaleModeId>(savedTpl.priceScaleMode ?? 'normal');
  const [largeTools, setLargeTools] = useState<boolean>(savedTpl.largeTools ?? false);
  const [customHeightPx, setCustomHeightPx] = useState<number | null>(savedTpl.customHeightPx ?? null);

  const [activeTool, setActiveTool] = useState<DrawingToolId>('cursor');
  const [keepToolSelected, setKeepToolSelected] = useState(false);
  const [drawingStyle, setDrawingStyle] = useState<DrawingStyleConfig>({
    color: '#38BDF8',
    strokeWidth: 2,
    fontSize: 12,
    lineStyle: 'solid',
    fillOpacity: 0.16,
  });
  const [selectedDrawing, setSelectedDrawing] = useState<DrawingItem | null>(null);
  const [drawingCount, setDrawingCount] = useState(0);
  const [historyState, setHistoryState] = useState({canUndo: false, canRedo: false});
  const [drawingMutation, setDrawingMutation] = useState<{
    nonce: number;
    type: 'update' | 'delete' | 'duplicate' | 'undo' | 'redo' | 'clear';
    id?: string;
    patch?: Partial<DrawingItem>;
  } | null>(null);
  const [labelDraft, setLabelDraft] = useState('');

  const [magnetEnabled, setMagnetEnabled] = useState(false);
  const [drawingsVisible, setDrawingsVisible] = useState(true);
  const [clearDrawingsNonce, setClearDrawingsNonce] = useState(0);
  const [fitNonce, setFitNonce] = useState(0);
  const [snapshotNonce, setSnapshotNonce] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [sidePanel, setSidePanel] = useState<'none' | 'watchlist' | 'chain'>('none');
  const [aiCardOpen, setAiCardOpen] = useState(false);
  const [symbolMenuOpen, setSymbolMenuOpen] = useState(false);
  const [indicatorsPopoverOpen, setIndicatorsPopoverOpen] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [sendingSignal, setSendingSignal] = useState(false);
  const [signalNote, setSignalNote] = useState<string | null>(null);

  // Editable Entry / SL / Target horizontal lines
  const [customEntry, setCustomEntry] = useState<string>('');
  const [customSl, setCustomSl] = useState<string>('');
  const [customTarget, setCustomTarget] = useState<string>('');

  const [overlays, setOverlays] = useState<BuiltInOverlayState>(
    savedTpl.overlays ?? {
      volume: true,
      ema9: true,
      ema15: true,
      ema21: true,
      ema50: false,
      sma20: false,
      vwap: true,
      bollinger: false,
      supertrend: false,
      orb: true,
      fib382: true,
      positions: true,
      rsi: false,
    },
  );

  // Custom Indicator Builder state
  const [newName, setNewName] = useState('');
  const [newFormula, setNewFormula] = useState<CustomIndicatorFormula>('EMA');
  const [newPeriod, setNewPeriod] = useState(14);
  const [newMultiplier, setNewMultiplier] = useState(1);
  const [newColor, setNewColor] = useState('#E879F9');
  const [newLineStyle, setNewLineStyle] = useState<'solid' | 'dashed' | 'dotted'>('solid');
  const [newSignalRule, setNewSignalRule] = useState<'NONE' | 'CROSS_ABOVE_PRICE' | 'CROSS_BELOW_PRICE'>(
    'CROSS_ABOVE_PRICE',
  );
  const [savingInd, setSavingInd] = useState(false);

  const activeSnap = market.instruments[activeInstrument];
  const lastCrossoverRef = useRef<Record<string, number>>({});
  const onDispatchRef = useRef(onDispatchSignal);
  onDispatchRef.current = onDispatchSignal;
  const chartAreaRef = useRef<HTMLDivElement | null>(null);

  // Sync label draft when selecting a drawing
  useEffect(() => {
    setLabelDraft(selectedDrawing?.label ?? '');
  }, [selectedDrawing?.id, selectedDrawing?.label]);

  // Escape cancels active drawing tool or deselects drawing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveTool('cursor');
        setSelectedDrawing(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        setDrawingMutation({nonce: Date.now(), type: 'undo'});
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const flashNote = useCallback((text: string) => {
    setSignalNote(text);
    setTimeout(() => setSignalNote((cur) => (cur === text ? null : cur)), 3200);
  }, []);

  const mutateSelected = (patch: Partial<DrawingItem>) => {
    if (selectedDrawing) {
      setDrawingMutation({nonce: Date.now() + Math.random(), type: 'update', id: selectedDrawing.id, patch});
    }
    setDrawingStyle((prev) => ({
      color: patch.color ?? prev.color,
      strokeWidth: patch.strokeWidth ?? prev.strokeWidth,
      fontSize: patch.fontSize ?? prev.fontSize,
      lineStyle: patch.lineStyle ?? prev.lineStyle,
      fillOpacity: patch.fillOpacity ?? prev.fillOpacity,
    }));
  };

  // Drag-to-resize chart height handle
  const startHeightResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const baseHeight = customHeightPx ?? chartAreaRef.current?.getBoundingClientRect().height ?? 480;
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(260, Math.min(960, Math.round(baseHeight + (ev.clientY - startY))));
      setCustomHeightPx(next);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleSaveTemplate = () => {
    try {
      localStorage.setItem(
        TEMPLATE_STORAGE_KEY,
        JSON.stringify({timeframe, chartType, overlays, largeTools, customHeightPx, priceScaleMode}),
      );
      flashNote('Chart template saved locally (layout, indicators, tool size & height).');
    } catch {
      flashNote('Could not save template.');
    }
  };

  const customPriceLines = useMemo(() => {
    const parse = (s: string) => {
      const n = Number(s);
      return s.trim() !== '' && Number.isFinite(n) && n > 0 ? n : null;
    };
    return {entry: parse(customEntry), sl: parse(customSl), target: parse(customTarget)};
  }, [customEntry, customSl, customTarget]);

  const visibleInstruments: InstrumentId[] = useMemo(() => {
    if (layout === '1') return [activeInstrument];
    if (layout === '2') {
      const peer: InstrumentId = activeInstrument === 'NIFTY' ? 'BANKNIFTY' : 'NIFTY';
      return [activeInstrument, peer];
    }
    return ALL_INDICES;
  }, [layout, activeInstrument]);

  // Debounced auto-crossover alert watcher for user custom indicators
  useEffect(() => {
    if (market.badge === 'UNAVAILABLE') return;
    const alertIndicators = customIndicators.filter((c) => c.enabled && c.signalRule !== 'NONE');
    if (alertIndicators.length === 0) return;

    const bars = aggregateCandles(activeSnap.candles, timeframe);
    if (bars.length < 3) return;
    const prevBar = bars[bars.length - 2];
    const currBar = bars[bars.length - 1];
    const now = Date.now();

    for (const cfg of alertIndicators) {
      const series = computeCustomIndicatorSeries(bars, cfg);
      if (series.length < 3) continue;
      const prevInd = series[series.length - 2];
      const currInd = series[series.length - 1];
      const crossedAbove = prevBar.close <= prevInd && currBar.close > currInd;
      const crossedBelow = prevBar.close >= prevInd && currBar.close < currInd;
      const shouldFire =
        (cfg.signalRule === 'CROSS_ABOVE_PRICE' && crossedAbove) ||
        (cfg.signalRule === 'CROSS_BELOW_PRICE' && crossedBelow);
      if (!shouldFire) continue;
      const cdKey = `${activeInstrument}:${cfg.id}`;
      if (now - (lastCrossoverRef.current[cdKey] ?? 0) < 45_000) continue;
      lastCrossoverRef.current[cdKey] = now;

      const isCrude = activeInstrument === 'CRUDEOIL';
      const bull = cfg.signalRule === 'CROSS_ABOVE_PRICE';
      const side: SignalMessage['side'] = isCrude ? (bull ? 'LONG' : 'SHORT') : bull ? 'BUY CE' : 'BUY PE';
      let symbol = evaluations[activeInstrument].suggestedSymbol ?? `${activeInstrument} ${side}`;
      let entry: number | null = currBar.close;
      if (!isCrude && activeSnap.spot !== null) {
        const atm = Math.round(activeSnap.spot / activeSnap.spec.strikeStep) * activeSnap.spec.strikeStep;
        const opt = activeSnap.optionChain.find((o) => o.strike === atm && o.side === (bull ? 'CE' : 'PE'));
        if (opt) {
          symbol = opt.symbol;
          entry = opt.ltp;
        }
      }
      void onDispatchRef.current({
        instrumentId: activeInstrument,
        symbol,
        side,
        entryPrice: entry,
        stopLoss: entry !== null ? Number((entry * (side === 'SHORT' ? 1.01 : 0.92)).toFixed(2)) : null,
        target: entry !== null ? Number((entry * (side === 'SHORT' ? 0.98 : 1.18)).toFixed(2)) : null,
        score: evaluations[activeInstrument].strategyScore,
        probability: evaluations[activeInstrument].calibratedProbability,
        source: 'CUSTOM_INDICATOR',
        reason: `${cfg.name} (${cfg.formula} ${cfg.period}) ${bull ? 'bullish breakout' : 'bearish breakdown'} on ${timeframe}.`,
        sendTelegram: true,
      }).catch(() => {});
    }
  }, [activeSnap.candles, activeSnap.spot, activeSnap.optionChain, activeSnap.spec.strikeStep, activeInstrument, customIndicators, evaluations, market.badge, timeframe]);

  const toggleOverlay = (key: keyof BuiltInOverlayState) => {
    setOverlays((prev) => ({...prev, [key]: !prev[key]}));
  };

  const resolveAtmTicket = (desired: 'CE' | 'PE'): ScalpTicketSelection => {
    const isCrude = activeInstrument === 'CRUDEOIL';
    const side: OptionSide = isCrude ? (desired === 'CE' ? 'LONG' : 'SHORT') : desired;
    let symbol = `${activeInstrument} ${side}`;
    let price = activeSnap.spot ?? 0;
    if (!isCrude && activeSnap.spot !== null) {
      const atm = Math.round(activeSnap.spot / activeSnap.spec.strikeStep) * activeSnap.spec.strikeStep;
      const opt = activeSnap.optionChain.find((o) => o.strike === atm && o.side === desired);
      if (opt) {
        symbol = opt.symbol;
        price = opt.ltp;
      }
    }
    return {instrumentId: activeInstrument, symbol, side, price};
  };

  const handleQuickSignal = async (desired: 'CE' | 'PE') => {
    setSendingSignal(true);
    try {
      const t = resolveAtmTicket(desired);
      const sigSide: SignalMessage['side'] = t.side === 'CE' ? 'BUY CE' : t.side === 'PE' ? 'BUY PE' : t.side;
      const entry = t.price > 0 ? t.price : activeSnap.spot;
      const sl = entry !== null ? Number((entry * (sigSide === 'SHORT' ? 1.01 : 0.92)).toFixed(2)) : null;
      const tgt = entry !== null ? Number((entry * (sigSide === 'SHORT' ? 0.98 : 1.18)).toFixed(2)) : null;
      await onDispatchSignal({
        instrumentId: activeInstrument,
        symbol: t.symbol,
        side: sigSide,
        entryPrice: entry,
        stopLoss: sl,
        target: tgt,
        score: evaluation.strategyScore,
        probability: evaluation.calibratedProbability,
        source: 'MANUAL',
        reason: `Chart quick ${sigSide} signal on ${activeSnap.spec.name} (${timeframe}, ${market.regime}).`,
        sendTelegram: true,
      });
      flashNote(telegramConfigured ? `${sigSide} sent to Telegram & Inbox` : `${sigSide} saved to Inbox`);
    } catch (err) {
      flashNote(err instanceof Error ? err.message : 'Signal failed');
    } finally {
      setSendingSignal(false);
    }
  };

  const handlePlotAiLevels = () => {
    const spot = activeSnap.spot;
    if (!spot) {
      flashNote('Start Play Replay to plot AI Entry / SL / Target levels.');
      return;
    }
    const bull = evaluation.direction !== 'BEARISH';
    const entry = Number((activeSnap.fib382Level ?? spot).toFixed(1));
    const step = activeInstrument === 'BANKNIFTY' ? 95 : activeInstrument === 'SENSEX' ? 140 : activeInstrument === 'CRUDEOIL' ? 22 : 45;
    const sl = Number((bull ? entry - step : entry + step).toFixed(1));
    const tgt = Number((bull ? entry + step * 2.2 : entry - step * 2.2).toFixed(1));
    setCustomEntry(String(entry));
    setCustomSl(String(sl));
    setCustomTarget(String(tgt));
    setOverlays((prev) => ({...prev, positions: true, fib382: true}));
    flashNote(`Plotted AI ${bull ? 'Bullish' : 'Bearish'} levels: E ${entry} / SL ${sl} / T ${tgt}`);
  };

  const handleCreateCustomIndicator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSavingInd(true);
    try {
      await onSaveIndicator({
        name: newName.trim(),
        formula: newFormula,
        period: newPeriod,
        multiplier: newMultiplier,
        color: newColor,
        lineStyle: newLineStyle,
        enabled: true,
        signalRule: newSignalRule,
      });
      setNewName('');
      flashNote(`Indicator "${newName.trim()}" added.`);
    } finally {
      setSavingInd(false);
    }
  };

  const enabledCount =
    Object.values(overlays).filter(Boolean).length +
    customIndicators.filter((c) => c.enabled).length;

  const biasedSide: 'CE' | 'PE' = evaluation.direction === 'BEARISH' ? 'PE' : 'CE';

  const paneHeightClass =
    fullscreen || zenMode
      ? layout === '4' ? 'h-[40vh]' : 'h-[calc(100vh-10.5rem)] min-h-[420px]'
      : dedicatedSection
        ? layout === '4'
          ? 'h-[34vh] min-h-[250px]'
          : layout === '2'
            ? 'h-[calc(100vh-13rem)] min-h-[380px]'
            : 'h-[calc(100vh-13rem)] min-h-[420px]'
        : compactHeader
          ? layout === '4' ? 'h-[230px]' : 'h-[430px] xl:h-[520px]'
          : layout === '4'
            ? 'h-[260px] sm:h-[290px]'
            : layout === '2'
              ? 'h-[340px] sm:h-[420px]'
              : 'h-[400px] sm:h-[500px] lg:h-[560px]';

  const miniChainInst: InstrumentId = activeInstrument === 'CRUDEOIL' ? 'NIFTY' : activeInstrument;
  const miniChainSnap = market.instruments[miniChainInst];
  const miniChainRows = useMemo(() => {
    const strikes = Array.from(new Set(miniChainSnap.optionChain.map((o) => o.strike))).sort((a, b) => a - b);
    const all = strikes.map((strike) => ({
      strike,
      ce: miniChainSnap.optionChain.find((o) => o.strike === strike && o.side === 'CE'),
      pe: miniChainSnap.optionChain.find((o) => o.strike === strike && o.side === 'PE'),
    }));
    const atmIdx = all.findIndex((r) => r.ce?.moneyness === 'ATM' || r.pe?.moneyness === 'ATM');
    if (atmIdx < 0) return all.slice(0, 11);
    return all.slice(Math.max(0, atmIdx - 5), atmIdx + 6);
  }, [miniChainSnap.optionChain]);

  const showEditorBar = activeTool !== 'cursor' || selectedDrawing !== null;
  const activeColor = selectedDrawing?.color ?? drawingStyle.color;
  const activeStroke = selectedDrawing?.strokeWidth ?? drawingStyle.strokeWidth;
  const activeFont = selectedDrawing?.fontSize ?? drawingStyle.fontSize;
  const activeLineStyle = selectedDrawing?.lineStyle ?? drawingStyle.lineStyle;
  const activeFillOp = selectedDrawing?.fillOpacity ?? drawingStyle.fillOpacity;

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-50 bg-[#0B0E14] p-2.5 sm:p-3 overflow-y-auto flex flex-col gap-2'
          : 'space-y-2 min-w-0'
      }
    >
      {/* JARVIS APEX Pro Chart Top Toolbar */}
      <div className="relative rounded-xl border border-[#1E222D] bg-[#131722] p-2 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Symbol Dropdown + Timeframes + Chart Type + Indicators + AI Scan */}
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <div className="relative">
              <button
                onClick={() => setSymbolMenuOpen((v) => !v)}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-[#2B3347] bg-[#0B0E14] px-2.5 py-1.5 text-xs font-semibold text-white hover:border-sky-400/70 transition whitespace-nowrap"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span>{activeSnap.spec.name}</span>
                {activeSnap.spot !== null && (
                  <span className={`font-mono text-[10px] tabular-nums ${(activeSnap.changePct ?? 0) >= 0 ? 'text-[#00D19A]' : 'text-[#FF5A5F]'}`}>
                    {formatNum(activeSnap.spot, activeInstrument === 'CRUDEOIL' ? 0 : 1)}
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5 text-sky-400" />
              </button>
              {symbolMenuOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setSymbolMenuOpen(false)} />
                  <div className="absolute left-0 mt-1.5 z-40 w-56 rounded-xl border border-[#1E222D] bg-[#131722] p-1.5 shadow-2xl">
                    {ALL_INDICES.map((id) => {
                      const s = market.instruments[id];
                      const up = (s.changePct ?? 0) >= 0;
                      return (
                        <button
                          key={id}
                          onClick={() => {
                            onSelectInstrument(id);
                            setSymbolMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                            activeInstrument === id
                              ? 'bg-[#6C3DF4]/22 text-white'
                              : 'text-slate-300 hover:bg-[#1A1F2E]'
                          }`}
                        >
                          <div className="text-left">
                            <div className="font-semibold">{s.spec.name}</div>
                            <div className="text-[10px] text-slate-500">{s.spec.exchange} · Lot {s.spec.lotSize}</div>
                          </div>
                          <div className="text-right font-mono tabular-nums">
                            <div className="text-white text-[11px]">{s.spot !== null ? formatNum(s.spot, 1) : '—'}</div>
                            <div className={`text-[10px] ${up ? 'text-[#00D19A]' : 'text-[#FF5A5F]'}`}>
                              {s.changePct !== null ? `${up ? '+' : ''}${s.changePct}%` : 'OFFLINE'}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Timeframe Selector */}
            <div className="inline-flex items-center rounded-lg border border-[#1E222D] bg-[#0B0E14] p-0.5">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  className={`rounded px-2 py-1 font-mono text-[10px] font-semibold transition ${
                    timeframe === tf ? 'bg-[#6C3DF4] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>

            {/* Chart Type Switcher */}
            <div className="inline-flex items-center rounded-lg border border-[#1E222D] bg-[#0B0E14] p-0.5">
              {CHART_TYPES.map((ct) => {
                const Icon = ct.icon;
                const active = chartType === ct.id;
                return (
                  <button
                    key={ct.id}
                    onClick={() => setChartType(ct.id)}
                    title={ct.label}
                    aria-label={ct.label}
                    className={`rounded px-2 py-1 text-[10px] font-medium flex items-center gap-1 transition ${
                      active ? 'bg-[#1E293B] text-white' : `${ct.color} opacity-75 hover:opacity-100`
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden 2xl:inline">{ct.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Indicators Popover Button */}
            <div className="relative">
              <button
                onClick={() => setIndicatorsPopoverOpen((v) => !v)}
                className={`btn-tactile inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  indicatorsPopoverOpen
                    ? 'border-violet-400 bg-[#6C3DF4]/22 text-white'
                    : 'border-[#1E222D] bg-[#0B0E14] text-slate-200 hover:border-violet-400/60'
                }`}
                title="Indicators & Overlays"
              >
                <Activity className="h-3.5 w-3.5 text-fuchsia-400" />
                <span>Indicators ({enabledCount})</span>
              </button>

              {indicatorsPopoverOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setIndicatorsPopoverOpen(false)} />
                  <div className="absolute left-0 mt-1.5 z-40 w-[305px] sm:w-[340px] max-h-[70vh] overflow-y-auto rounded-xl border border-[#1E222D] bg-[#131722] p-3 shadow-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xs font-semibold text-white">Chart Overlays &amp; Indicators</span>
                      <button
                        onClick={() => {
                          setIndicatorsPopoverOpen(false);
                          setCustomModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-violet-300 hover:text-violet-200"
                      >
                        <FunctionSquare className="h-3 w-3" /> Custom Builder
                      </button>
                    </div>
                    <div className="space-y-1">
                      {BUILTIN_ITEMS.map((item) => {
                        const on = overlays[item.key];
                        return (
                          <label
                            key={item.key}
                            className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-[#1A1F2E] cursor-pointer text-[11px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={on}
                                onChange={() => toggleOverlay(item.key)}
                                className="accent-[#6C3DF4] rounded"
                              />
                              <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{backgroundColor: item.swatch}} />
                              <div className="min-w-0">
                                <div className="font-medium text-slate-100 truncate">{item.label}</div>
                                <div className="text-[10px] text-slate-500 truncate">{item.desc}</div>
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>

                    {/* Editable Entry / SL / Target Price Lines */}
                    <div className="border-t border-[#1E222D] pt-2.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold text-slate-300">Custom Entry / SL / Target</span>
                        {(customEntry || customSl || customTarget) && (
                          <button
                            onClick={() => {
                              setCustomEntry('');
                              setCustomSl('');
                              setCustomTarget('');
                            }}
                            className="text-[10px] text-rose-400 hover:underline"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <input
                          type="number"
                          placeholder="Entry"
                          value={customEntry}
                          onChange={(e) => setCustomEntry(e.target.value)}
                          className="rounded border border-[#1E222D] bg-[#0B0E14] px-2 py-1 font-mono text-[10px] text-white placeholder:text-slate-500"
                        />
                        <input
                          type="number"
                          placeholder="Stop-Loss"
                          value={customSl}
                          onChange={(e) => setCustomSl(e.target.value)}
                          className="rounded border border-[#1E222D] bg-[#0B0E14] px-2 py-1 font-mono text-[10px] text-rose-300 placeholder:text-slate-500"
                        />
                        <input
                          type="number"
                          placeholder="Target"
                          value={customTarget}
                          onChange={(e) => setCustomTarget(e.target.value)}
                          className="rounded border border-[#1E222D] bg-[#0B0E14] px-2 py-1 font-mono text-[10px] text-emerald-300 placeholder:text-slate-500"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* JARVIS APEX Instant Scan Button */}
            <button
              onClick={() => setAiCardOpen((v) => !v)}
              className={`btn-tactile inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition whitespace-nowrap ${
                aiCardOpen
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
              }`}
              title="JARVIS APEX instant setup scan & 1-click level plotter"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>AI Scan</span>
            </button>
          </div>

          {/* Right: Quick Buy CE/PE + Size Presets + Layout + Scale + Save + Snapshot + Reset + Fullscreen */}
          <div className="flex flex-wrap items-center gap-1.5">
            <HonestyBadge badge={activeSnap.badge} compact />
            <button
              onClick={() => onLoadTicket(resolveAtmTicket('CE'))}
              className="btn-glow-green btn-sheen rounded-lg bg-[#00C087] px-2.5 py-1.5 text-[11px] font-bold text-[#051410] hover:bg-[#00D19A] transition whitespace-nowrap"
              title="Load ATM CE / Long into ScalpPro (Shift+B)"
            >
              {activeInstrument === 'CRUDEOIL' ? 'LONG' : 'BUY CE'}
            </button>
            <button
              onClick={() => onLoadTicket(resolveAtmTicket('PE'))}
              className="btn-glow-red btn-sheen rounded-lg bg-[#FF4D4F] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#FF6466] transition whitespace-nowrap"
              title="Load ATM PE / Short into ScalpPro (Shift+S)"
            >
              {activeInstrument === 'CRUDEOIL' ? 'SHORT' : 'BUY PE'}
            </button>

            {/* Quick Chart Height Presets */}
            <div className="hidden md:inline-flex items-center rounded-lg border border-[#1E222D] bg-[#0B0E14] p-0.5" title="Chart height preset">
              {HEIGHT_PRESETS.map((hp) => {
                const active = customHeightPx === hp.px;
                return (
                  <button
                    key={hp.label}
                    onClick={() => setCustomHeightPx(hp.px)}
                    className={`rounded px-1.5 py-1 font-mono text-[9.5px] font-bold transition ${
                      active ? 'bg-sky-500/25 text-sky-300' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {hp.label}
                  </button>
                );
              })}
            </div>

            {/* Price Scale Mode (NORM / LOG / %) */}
            <div className="hidden lg:inline-flex items-center rounded-lg border border-[#1E222D] bg-[#0B0E14] p-0.5" title="Price scale mode">
              {(['normal', 'log', 'percent'] as PriceScaleModeId[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setPriceScaleMode(m)}
                  className={`rounded px-1.5 py-1 font-mono text-[9.5px] font-bold uppercase transition ${
                    priceScaleMode === m ? 'bg-violet-500/25 text-violet-200' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m === 'normal' ? 'ABS' : m === 'percent' ? '%' : 'LOG'}
                </button>
              ))}
            </div>

            {/* Multi-Chart Grid */}
            <div className="inline-flex items-center rounded-lg border border-[#1E222D] bg-[#0B0E14] p-0.5">
              <button
                onClick={() => setLayout('1')}
                title="Single chart"
                className={`rounded px-1.5 py-1 text-[10px] font-semibold ${layout === '1' ? 'bg-[#6C3DF4]/30 text-white' : 'text-cyan-400 hover:text-white'}`}
              >
                <Square className="h-3 w-3" />
              </button>
              <button
                onClick={() => setLayout('2')}
                title="2-Chart side-by-side"
                className={`rounded px-1.5 py-1 text-[10px] font-semibold ${layout === '2' ? 'bg-[#6C3DF4]/30 text-white' : 'text-sky-400 hover:text-white'}`}
              >
                <Columns2 className="h-3 w-3" />
              </button>
              <button
                onClick={() => setLayout('4')}
                title="4-Chart grid (All Indices)"
                className={`rounded px-1.5 py-1 text-[10px] font-semibold ${layout === '4' ? 'bg-[#6C3DF4]/30 text-white' : 'text-violet-400 hover:text-white'}`}
              >
                <LayoutGrid className="h-3 w-3" />
              </button>
            </div>

            <button
              onClick={handleSaveTemplate}
              className="btn-tactile rounded-lg border border-[#1E222D] bg-[#0B0E14] p-1.5 text-emerald-400 hover:border-emerald-400/60 transition"
              title="Save chart template (indicators, timeframe, height, tool size)"
              aria-label="Save chart template"
            >
              <Save className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={() => {
                setSnapshotNonce((n) => n + 1);
                flashNote(`Snapshot captured: ${activeSnap.spec.name} (${timeframe})`);
              }}
              className="btn-tactile rounded-lg border border-[#1E222D] bg-[#0B0E14] p-1.5 text-sky-400 hover:border-sky-400/60 transition"
              title="Snapshot chart state (PNG)"
              aria-label="Snapshot chart"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={() => {
                setFitNonce((n) => n + 1);
                flashNote('Zoom & price scale reset');
              }}
              className="btn-tactile rounded-lg border border-[#1E222D] bg-[#0B0E14] p-1.5 text-amber-300 hover:border-amber-400/60 transition"
              title="Reset zoom & scale"
              aria-label="Reset zoom"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              disabled={sendingSignal}
              onClick={() => handleQuickSignal(biasedSide)}
              className="btn-tactile rounded-lg border border-cyan-500/45 bg-cyan-500/12 px-2 py-1.5 text-[10px] font-semibold text-cyan-300 hover:bg-cyan-500/22 disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap"
              title="Dispatch quick buy signal to Telegram & in-app Message Box"
            >
              <Send className="h-3 w-3" />
              <span className="hidden sm:inline">Signal</span>
            </button>

            <button
              onClick={() => setFullscreen((v) => !v)}
              className="btn-tactile rounded-lg border border-[#1E222D] bg-[#0B0E14] p-1.5 text-violet-300 hover:border-violet-400/60"
              title={fullscreen ? 'Exit fullscreen' : 'Fullscreen chart'}
              aria-label="Toggle fullscreen chart"
            >
              {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Floating Flexible Drawing Style & Size Editor Bar */}
        {showEditorBar && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#1E222D] pt-2 text-[11px]">
            <span className="font-mono text-[10px] font-bold text-sky-300 whitespace-nowrap">
              {selectedDrawing ? `EDIT ${selectedDrawing.tool.toUpperCase()}` : `DRAW ${activeTool.toUpperCase()}`}
            </span>

            {/* Color Swatches */}
            <div className="flex items-center gap-1">
              {DRAWING_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => mutateSelected({color: hex})}
                  className={`h-4 w-4 rounded-full border transition ${
                    activeColor.toLowerCase() === hex.toLowerCase() ? 'border-white scale-115' : 'border-transparent opacity-80 hover:opacity-100'
                  }`}
                  style={{backgroundColor: hex}}
                  title={`Color ${hex}`}
                />
              ))}
            </div>

            {/* Stroke Width (Bigger/Smaller Lines) */}
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-[#1E222D] bg-[#0B0E14] p-0.5" title="Stroke width">
              {[1, 2, 3, 4, 6].map((w) => (
                <button
                  key={w}
                  onClick={() => mutateSelected({strokeWidth: w})}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                    activeStroke === w ? 'bg-sky-500/25 text-sky-300' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {w}px
                </button>
              ))}
            </div>

            {/* Font Size (Bigger/Smaller Labels) */}
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-[#1E222D] bg-[#0B0E14] p-0.5" title="Text / label size">
              {[10, 12, 14, 18, 22].map((fs) => (
                <button
                  key={fs}
                  onClick={() => mutateSelected({fontSize: fs})}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                    activeFont === fs ? 'bg-fuchsia-500/25 text-fuchsia-300' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {fs}
                </button>
              ))}
            </div>

            {/* Line Style */}
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-[#1E222D] bg-[#0B0E14] p-0.5">
              {(['solid', 'dashed', 'dotted'] as DrawingLineStyle[]).map((ls) => (
                <button
                  key={ls}
                  onClick={() => mutateSelected({lineStyle: ls})}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold capitalize ${
                    activeLineStyle === ls ? 'bg-[#6C3DF4]/30 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {ls}
                </button>
              ))}
            </div>

            {/* Fill Opacity */}
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-[#1E222D] bg-[#0B0E14] p-0.5" title="Zone fill opacity">
              {[0.1, 0.2, 0.35].map((op) => (
                <button
                  key={op}
                  onClick={() => mutateSelected({fillOpacity: op})}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                    Math.abs(activeFillOp - op) < 0.03 ? 'bg-emerald-500/25 text-emerald-300' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {Math.round(op * 100)}%
                </button>
              ))}
            </div>

            {/* Keep tool active toggle */}
            {activeTool !== 'cursor' && (
              <button
                onClick={() => setKeepToolSelected((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${
                  keepToolSelected ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-[#1E222D] bg-[#0B0E14] text-slate-400 hover:text-white'
                }`}
                title="Keep drawing tool active to place multiple shapes"
              >
                <Pin className="h-3 w-3" /> Stay
              </button>
            )}

            {/* Selected Drawing Actions: Inline Label + Lock + Duplicate + Delete */}
            {selectedDrawing && (
              <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                <input
                  value={labelDraft}
                  onChange={(e) => setLabelDraft(e.target.value)}
                  onBlur={() => mutateSelected({label: labelDraft.trim() || undefined})}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') mutateSelected({label: labelDraft.trim() || undefined});
                  }}
                  placeholder="Edit label text…"
                  className="w-36 rounded-md border border-[#1E222D] bg-[#0B0E14] px-2 py-1 text-[10px] text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <button
                  onClick={() => mutateSelected({locked: !selectedDrawing.locked})}
                  className={`rounded-md border p-1 ${
                    selectedDrawing.locked ? 'border-amber-400 bg-amber-500/20 text-amber-300' : 'border-[#1E222D] bg-[#0B0E14] text-slate-300 hover:text-white'
                  }`}
                  title={selectedDrawing.locked ? 'Unlock drawing' : 'Lock drawing position'}
                >
                  {selectedDrawing.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                </button>
                <button
                  onClick={() => setDrawingMutation({nonce: Date.now(), type: 'duplicate', id: selectedDrawing.id})}
                  className="rounded-md border border-[#1E222D] bg-[#0B0E14] p-1 text-sky-400 hover:border-sky-400/60"
                  title="Duplicate drawing"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => setDrawingMutation({nonce: Date.now(), type: 'delete', id: selectedDrawing.id})}
                  className="rounded-md border border-rose-500/40 bg-rose-500/12 p-1 text-rose-400 hover:bg-rose-500/25"
                  title="Delete selected drawing"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => setSelectedDrawing(null)}
                  className="rounded-md p-1 text-slate-400 hover:text-white"
                  title="Done editing"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* JARVIS APEX Instant Setup Card inside Charts */}
        {aiCardOpen && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-amber-500/30 bg-amber-500/5 -mx-2 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
              <span className="inline-flex items-center gap-1 font-display font-bold text-amber-300">
                <Sparkles className="h-3.5 w-3.5" /> JARVIS APEX Setup
              </span>
              <span className="text-slate-300 font-mono text-[11px] tabular-nums">
                {activeSnap.spec.name} · <strong className={evaluation.direction === 'BEARISH' ? 'text-rose-400' : 'text-emerald-400'}>{evaluation.direction}</strong>
                {' '}· Score <strong className="text-white">{evaluation.strategyScore}/100</strong>
                {' '}· Prob <strong className="text-sky-300">{evaluation.calibratedProbability}%</strong>
              </span>
              <span className="text-[11px] text-slate-400">
                {evaluation.eligibleForProposal
                  ? '15-gate criteria met for proposal.'
                  : evaluation.blockReasons[0] ?? 'Monitoring market regime.'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={handlePlotAiLevels}
                className="btn-tactile rounded-lg border border-sky-400/50 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/25"
              >
                Plot E/SL/T
              </button>
              <button
                onClick={() => onLoadTicket(resolveAtmTicket(biasedSide))}
                className="btn-tactile rounded-lg bg-[#00C087] px-2.5 py-1 text-[11px] font-bold text-[#051410] hover:bg-[#00D19A]"
              >
                Trade {biasedSide}
              </button>
              <button
                onClick={() => setAiCardOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Status Feedback Line */}
        {signalNote && (
          <div className="text-[11px] font-mono text-[#00D19A] border-t border-[#1E222D]/70 pt-1.5 px-1">
            {signalNote}
          </div>
        )}
      </div>

      {/* Main Chart Body: Resizable Left Drawing Tools Rail (Compact/Large) + Chart Grid + Upstox Side Dock */}
      <div className="flex flex-col sm:flex-row gap-2 min-w-0 flex-1">
        <div
          className={`flex sm:flex-col items-center gap-1 rounded-xl border border-[#1E222D] bg-[#131722] p-1 overflow-x-auto sm:overflow-x-visible no-scrollbar shrink-0 transition-all ${
            largeTools ? 'sm:w-[52px]' : 'sm:w-[40px]'
          }`}
        >
          {/* Toggle Bigger/Smaller Tool Icons */}
          <button
            onClick={() => {
              setLargeTools((v) => !v);
              flashNote(!largeTools ? 'Large editing tools enabled' : 'Compact editing tools enabled');
            }}
            title={largeTools ? 'Make drawing toolbar smaller' : 'Make drawing toolbar bigger for easier editing'}
            aria-label="Toggle drawing toolbar size"
            className={`flex shrink-0 items-center justify-center rounded-md border border-[#1E222D] bg-[#0B0E14] text-amber-300 hover:border-amber-400/60 transition ${
              largeTools ? 'h-9 w-9' : 'h-7 w-7'
            }`}
          >
            {largeTools ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-3.5 w-3.5" />}
          </button>

          {DRAWING_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                onClick={() => setActiveTool(tool.id)}
                title={tool.label}
                aria-label={tool.label}
                className={`flex shrink-0 items-center justify-center rounded-md border transition ${
                  largeTools ? 'h-9 w-9' : 'h-7 w-7'
                } ${
                  active
                    ? 'border-[#6C3DF4] bg-[#6C3DF4]/28 text-white shadow-[0_0_12px_-4px_rgba(108,61,244,0.85)]'
                    : `border-transparent ${tool.accent} opacity-80 hover:opacity-100 hover:bg-[#1A1F2E]`
                }`}
              >
                <Icon className={largeTools ? 'h-[19px] w-[19px]' : 'h-[15px] w-[15px]'} strokeWidth={1.8} />
              </button>
            );
          })}

          <div className="w-px h-5 sm:w-6 sm:h-px bg-[#1E222D] mx-0.5 sm:my-0.5 shrink-0" />

          {/* Undo / Redo */}
          <button
            disabled={!historyState.canUndo}
            onClick={() => setDrawingMutation({nonce: Date.now(), type: 'undo'})}
            title="Undo drawing (Ctrl+Z)"
            aria-label="Undo drawing"
            className={`flex shrink-0 items-center justify-center rounded-md text-sky-300 hover:bg-[#1A1F2E] disabled:opacity-30 transition ${
              largeTools ? 'h-9 w-9' : 'h-7 w-7'
            }`}
          >
            <Undo2 className={largeTools ? 'h-[18px] w-[18px]' : 'h-[15px] w-[15px]'} strokeWidth={1.8} />
          </button>
          <button
            disabled={!historyState.canRedo}
            onClick={() => setDrawingMutation({nonce: Date.now(), type: 'redo'})}
            title="Redo drawing"
            aria-label="Redo drawing"
            className={`flex shrink-0 items-center justify-center rounded-md text-sky-300 hover:bg-[#1A1F2E] disabled:opacity-30 transition ${
              largeTools ? 'h-9 w-9' : 'h-7 w-7'
            }`}
          >
            <Redo2 className={largeTools ? 'h-[18px] w-[18px]' : 'h-[15px] w-[15px]'} strokeWidth={1.8} />
          </button>

          <button
            onClick={() => {
              setMagnetEnabled((v) => !v);
              flashNote(!magnetEnabled ? 'Magnet ON — snapping to Candle OHLC' : 'Magnet OFF');
            }}
            title="Magnet: Snap drawings to Candle OHLC"
            aria-label="Toggle magnet snap"
            className={`flex shrink-0 items-center justify-center rounded-md border transition ${
              largeTools ? 'h-9 w-9' : 'h-7 w-7'
            } ${
              magnetEnabled
                ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                : 'border-transparent text-blue-400 opacity-75 hover:opacity-100 hover:bg-[#1A1F2E]'
            }`}
          >
            <Magnet className={largeTools ? 'h-[18px] w-[18px]' : 'h-[15px] w-[15px]'} strokeWidth={1.8} />
          </button>
          <button
            onClick={() => setDrawingsVisible((v) => !v)}
            title={drawingsVisible ? 'Hide all drawings' : 'Show all drawings'}
            aria-label="Toggle drawings visibility"
            className={`flex shrink-0 items-center justify-center rounded-md border transition ${
              largeTools ? 'h-9 w-9' : 'h-7 w-7'
            } ${
              !drawingsVisible
                ? 'border-amber-400/60 bg-amber-500/18 text-amber-300'
                : 'border-transparent text-emerald-400 opacity-80 hover:opacity-100 hover:bg-[#1A1F2E]'
            }`}
          >
            {drawingsVisible ? (
              <Eye className={largeTools ? 'h-[18px] w-[18px]' : 'h-[15px] w-[15px]'} strokeWidth={1.8} />
            ) : (
              <EyeOff className={largeTools ? 'h-[18px] w-[18px]' : 'h-[15px] w-[15px]'} strokeWidth={1.8} />
            )}
          </button>
          <button
            onClick={() => {
              setClearDrawingsNonce((n) => n + 1);
              flashNote('Cleared chart drawings');
            }}
            title={`Clear all drawings (${drawingCount})`}
            aria-label="Clear all drawings"
            className={`relative flex shrink-0 items-center justify-center rounded-md text-rose-400 hover:bg-rose-500/18 transition ${
              largeTools ? 'h-9 w-9' : 'h-7 w-7'
            }`}
          >
            <Trash2 className={largeTools ? 'h-[18px] w-[18px]' : 'h-[15px] w-[15px]'} strokeWidth={1.8} />
          </button>
        </div>

        {/* Chart Grid + Drag-to-Resize Bottom Grip Handle */}
        <div ref={chartAreaRef} className="flex-1 min-w-0 flex flex-col gap-1">
          <div
            className={`grid gap-2.5 ${
              layout === '4'
                ? 'grid-cols-1 md:grid-cols-2'
                : layout === '2'
                  ? 'grid-cols-1 lg:grid-cols-2'
                  : 'grid-cols-1'
            }`}
          >
            {visibleInstruments.map((instId) => (
              <TradingViewPane
                key={instId}
                instrumentId={instId}
                snap={market.instruments[instId]}
                timeframe={timeframe}
                chartType={chartType}
                overlays={overlays}
                customIndicators={customIndicators}
                openPositions={openPositions}
                activeTool={activeTool}
                drawingStyle={drawingStyle}
                selectedDrawingId={instId === activeInstrument ? (selectedDrawing?.id ?? null) : null}
                onSelectDrawing={instId === activeInstrument ? setSelectedDrawing : undefined}
                onDrawingsCountChange={instId === activeInstrument ? setDrawingCount : undefined}
                drawingMutation={instId === activeInstrument ? drawingMutation : null}
                onUndoRedoStateChange={instId === activeInstrument ? setHistoryState : undefined}
                keepToolSelected={keepToolSelected}
                magnetEnabled={magnetEnabled}
                drawingsVisible={drawingsVisible}
                priceScaleMode={priceScaleMode}
                customPriceLines={instId === activeInstrument ? customPriceLines : undefined}
                onToolUsed={() => {
                  if (activeTool !== 'cursor') setActiveTool('cursor');
                }}
                clearDrawingsNonce={clearDrawingsNonce}
                fitNonce={fitNonce}
                snapshotNonce={instId === activeInstrument ? snapshotNonce : 0}
                heightClass={paneHeightClass}
                customHeightPx={layout === '4' ? (customHeightPx ? Math.max(240, Math.round(customHeightPx * 0.56)) : null) : customHeightPx}
                compact={layout === '4'}
                selected={activeInstrument === instId && layout !== '1'}
                onSelectPane={() => {
                  if (activeInstrument !== instId) onSelectInstrument(instId);
                }}
              />
            ))}
          </div>

          {/* Drag-to-Resize Chart Height Handle */}
          <button
            type="button"
            onPointerDown={startHeightResize}
            title="Drag up or down to resize chart height"
            className="w-full h-3.5 flex items-center justify-center rounded-md border border-transparent hover:border-[#2B3347] hover:bg-[#131722] text-slate-500 hover:text-sky-400 cursor-ns-resize transition select-none"
          >
            <GripHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Optional In-Chart Slide-In Side Panel (Watchlist or Mini Option Chain) */}
        {dedicatedSection && sidePanel !== 'none' && (
          <div className="w-full sm:w-[295px] xl:w-[320px] shrink-0 rounded-xl border border-[#1E222D] bg-[#131722] overflow-hidden flex flex-col max-h-[65vh] sm:max-h-[calc(100vh-8.2rem)]">
            <div className="flex items-center justify-between border-b border-[#1E222D] px-3 py-2 bg-[#0D1017]">
              <span className="font-display text-xs font-semibold text-white">
                {sidePanel === 'watchlist' ? 'Watchlist Drawer' : `${miniChainSnap.spec.name} Chain`}
              </span>
              <button
                onClick={() => setSidePanel('none')}
                className="rounded p-1 text-slate-400 hover:bg-[#1A1F2E] hover:text-white"
                aria-label="Close side panel"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {sidePanel === 'watchlist' && watchlists && onChangeWatchlistTab && onPinItem && onUnpinItem && onNavigate ? (
              <div className="flex-1 min-h-0 overflow-hidden">
                <WatchlistPanel
                  market={market}
                  activeTab={activeWatchlistTab}
                  onChangeTab={onChangeWatchlistTab}
                  watchlists={watchlists}
                  onPinItem={onPinItem}
                  onUnpinItem={onUnpinItem}
                  onSelectInstrument={onSelectInstrument}
                  onNavigate={onNavigate}
                  onLoadTicket={onLoadTicket}
                  compact
                />
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {miniChainRows.length === 0 ? (
                  <div className="py-10 text-center text-[11px] text-slate-500">
                    Option chain unavailable. Click <strong>Play</strong> in header.
                  </div>
                ) : (
                  miniChainRows.map(({strike, ce, pe}) => {
                    const isAtm = ce?.moneyness === 'ATM' || pe?.moneyness === 'ATM';
                    return (
                      <div
                        key={strike}
                        className={`grid grid-cols-3 items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-mono tabular-nums ${
                          isAtm ? 'border-[#6C3DF4]/60 bg-[#6C3DF4]/14' : 'border-[#1E222D] bg-[#0B0E14]'
                        }`}
                      >
                        <button
                          disabled={!ce}
                          onClick={() =>
                            ce && onLoadTicket({instrumentId: miniChainInst, symbol: ce.symbol, side: 'CE', price: ce.ltp})
                          }
                          className="rounded bg-[#00C087]/15 border border-[#00C087]/40 px-1.5 py-1 text-center font-semibold text-[#00D19A] hover:bg-[#00C087]/25 disabled:opacity-30"
                        >
                          {ce ? formatNum(ce.ltp, 1) : '—'}
                        </button>
                        <div className="text-center">
                          <div className="font-bold text-white text-[11px]">{strike}</div>
                          {isAtm && <div className="text-[8px] font-sans text-violet-300 font-bold">ATM</div>}
                        </div>
                        <button
                          disabled={!pe}
                          onClick={() =>
                            pe && onLoadTicket({instrumentId: miniChainInst, symbol: pe.symbol, side: 'PE', price: pe.ltp})
                          }
                          className="rounded bg-[#FF4D4F]/15 border border-[#FF4D4F]/40 px-1.5 py-1 text-center font-semibold text-[#FF6B6D] hover:bg-[#FF4D4F]/25 disabled:opacity-30"
                        >
                          {pe ? formatNum(pe.ltp, 1) : '—'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* Upstox Dedicated Charts Right-Side Floating/Docked Button Rail */}
        {dedicatedSection && (
          <div className="flex sm:flex-col items-center justify-between sm:justify-start gap-1.5 rounded-xl border border-[#1E222D] bg-[#131722] p-1.5 sm:w-[50px] overflow-x-auto sm:overflow-x-visible no-scrollbar shrink-0">
            <button
              onClick={() => onLoadTicket(resolveAtmTicket('CE'))}
              title={activeInstrument === 'CRUDEOIL' ? 'Open Long Ticket (Shift+B)' : 'Buy CE Ticket (Shift+B)'}
              className="btn-glow-green h-8 px-2 sm:w-full sm:px-0 rounded-lg bg-[#00C087] text-[#051410] font-mono text-[10px] font-extrabold hover:bg-[#00D19A] transition shrink-0"
            >
              {activeInstrument === 'CRUDEOIL' ? 'L' : 'CE'}
            </button>
            <button
              onClick={() => onLoadTicket(resolveAtmTicket('PE'))}
              title={activeInstrument === 'CRUDEOIL' ? 'Open Short Ticket (Shift+S)' : 'Buy PE Ticket (Shift+S)'}
              className="btn-glow-red h-8 px-2 sm:w-full sm:px-0 rounded-lg bg-[#FF4D4F] text-white font-mono text-[10px] font-extrabold hover:bg-[#FF6466] transition shrink-0"
            >
              {activeInstrument === 'CRUDEOIL' ? 'S' : 'PE'}
            </button>

            <div className="w-px h-5 sm:w-6 sm:h-px bg-[#1E222D] shrink-0" />

            <button
              onClick={() => setSidePanel((p) => (p === 'watchlist' ? 'none' : 'watchlist'))}
              title="Toggle Watchlist Drawer inside Charts"
              aria-label="Toggle Watchlist Drawer"
              className={`h-8 w-8 rounded-lg border flex items-center justify-center transition shrink-0 ${
                sidePanel === 'watchlist'
                  ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                  : 'border-transparent text-amber-300/80 hover:bg-[#1A1F2E] hover:text-amber-200'
              }`}
            >
              <Bookmark className="h-4 w-4" strokeWidth={1.8} />
            </button>

            <button
              onClick={() => setSidePanel((p) => (p === 'chain' ? 'none' : 'chain'))}
              title="Toggle Mini Option Chain inside Charts"
              aria-label="Toggle Option Chain Drawer"
              className={`h-8 w-8 rounded-lg border flex items-center justify-center transition shrink-0 ${
                sidePanel === 'chain'
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                  : 'border-transparent text-cyan-400/80 hover:bg-[#1A1F2E] hover:text-cyan-200'
              }`}
            >
              <Layers className="h-4 w-4" strokeWidth={1.8} />
            </button>

            <button
              onClick={() => setAiCardOpen((v) => !v)}
              title="JARVIS APEX Instant Setup Scanner"
              aria-label="Toggle AI Scanner"
              className={`h-8 w-8 rounded-lg border flex items-center justify-center transition shrink-0 ${
                aiCardOpen
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-transparent text-amber-300 hover:bg-[#1A1F2E]'
              }`}
            >
              <Sparkles className="h-4 w-4" strokeWidth={1.8} />
            </button>

            {onOpenSignals && (
              <button
                onClick={onOpenSignals}
                title="Open Signal Message Box & Telegram Alerts"
                aria-label="Open Signals"
                className="relative h-8 w-8 rounded-lg text-sky-400 hover:bg-[#1A1F2E] flex items-center justify-center transition shrink-0"
              >
                <MessageSquare className="h-4 w-4" strokeWidth={1.8} />
                {unreadSignals > 0 && (
                  <span className="absolute top-0.5 right-0.5 h-2 w-2 rounded-full bg-[#00C087]" />
                )}
              </button>
            )}

            <button
              onClick={() => setCustomModalOpen(true)}
              title="Custom Indicator Builder"
              aria-label="Custom Indicator Builder"
              className="h-8 w-8 rounded-lg text-violet-400 hover:bg-[#1A1F2E] flex items-center justify-center transition shrink-0"
            >
              <FunctionSquare className="h-4 w-4" strokeWidth={1.8} />
            </button>

            {onToggleZenMode && (
              <button
                onClick={onToggleZenMode}
                title={zenMode ? 'Exit Full-Window Focus Mode (Esc)' : 'Full-Window Focus Mode (Hide App Chrome)'}
                aria-label="Toggle Focus Mode"
                className={`h-8 w-8 rounded-lg border flex items-center justify-center transition shrink-0 ${
                  zenMode
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                    : 'border-transparent text-emerald-400/80 hover:bg-[#1A1F2E] hover:text-emerald-200'
                }`}
              >
                {zenMode ? (
                  <Minimize2 className="h-4 w-4" strokeWidth={1.8} />
                ) : (
                  <Maximize2 className="h-4 w-4" strokeWidth={1.8} />
                )}
              </button>
            )}

            {onExitSection && (
              <button
                onClick={onExitSection}
                title="Back to Command Center"
                aria-label="Exit Charts section"
                className="h-8 w-8 rounded-lg text-slate-300 hover:bg-[#1A1F2E] hover:text-white flex items-center justify-center transition shrink-0 sm:mt-auto"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={1.8} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Custom Indicator Builder Modal */}
      {customModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-xs" onClick={() => setCustomModalOpen(false)} />
          <div className="relative z-10 w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-[#1E222D] bg-[#131722] text-slate-100 shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#1E222D] bg-[#131722] px-4 py-3">
              <div>
                <h3 className="font-display text-sm font-bold text-white">My Custom Indicator Builder</h3>
                <p className="text-[11px] text-slate-400">Saved persistently in SQLite with optional Telegram crossover alerts.</p>
              </div>
              <button
                onClick={() => setCustomModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1A1F2E] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="space-y-2">
                {customIndicators.map((ci) => (
                  <div
                    key={ci.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E222D] bg-[#0B0E14] px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-3 w-3 rounded-full shrink-0" style={{backgroundColor: ci.color}} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{ci.name}</div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {ci.formula}({ci.period}) × {ci.multiplier} · {ci.lineStyle} · {ci.signalRule}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() =>
                          onSaveIndicator({
                            id: ci.id,
                            name: ci.name,
                            formula: ci.formula,
                            period: ci.period,
                            multiplier: ci.multiplier,
                            color: ci.color,
                            lineStyle: ci.lineStyle,
                            enabled: !ci.enabled,
                            signalRule: ci.signalRule,
                          })
                        }
                        className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold ${
                          ci.enabled
                            ? 'border-[#00C087]/40 bg-[#00C087]/15 text-[#00D19A]'
                            : 'border-[#1E222D] bg-[#131722] text-slate-400'
                        }`}
                      >
                        {ci.enabled ? 'ON' : 'OFF'}
                      </button>
                      <button
                        onClick={() => onDeleteIndicator(ci.id)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleCreateCustomIndicator} className="border-t border-[#1E222D] pt-4 space-y-3">
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Plus className="h-3.5 w-3.5 text-violet-400" /> Create Custom Indicator
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Fast Trigger EMA"
                    className="rounded-lg border border-[#1E222D] bg-[#0B0E14] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#6C3DF4] focus:outline-none"
                  />
                  <select
                    value={newFormula}
                    onChange={(e) => setNewFormula(e.target.value as CustomIndicatorFormula)}
                    className="rounded-lg border border-[#1E222D] bg-[#0B0E14] px-3 py-2 text-xs text-white"
                  >
                    <option value="EMA">EMA</option>
                    <option value="SMA">SMA</option>
                    <option value="BOLLINGER_MID">Bollinger Upper</option>
                    <option value="DONCHIAN_MID">Donchian Mid</option>
                    <option value="SUPERTREND">SuperTrend</option>
                    <option value="VWAP_OFFSET">VWAP Offset</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input
                    type="number"
                    min={2}
                    max={200}
                    value={newPeriod}
                    onChange={(e) => setNewPeriod(Number(e.target.value))}
                    className="rounded-lg border border-[#1E222D] bg-[#0B0E14] px-2.5 py-1.5 font-mono text-xs text-white"
                    aria-label="Period"
                  />
                  <input
                    type="number"
                    step={0.1}
                    min={0.1}
                    max={10}
                    value={newMultiplier}
                    onChange={(e) => setNewMultiplier(Number(e.target.value))}
                    className="rounded-lg border border-[#1E222D] bg-[#0B0E14] px-2.5 py-1.5 font-mono text-xs text-white"
                    aria-label="Multiplier"
                  />
                  <select
                    value={newLineStyle}
                    onChange={(e) => setNewLineStyle(e.target.value as 'solid' | 'dashed' | 'dotted')}
                    className="rounded-lg border border-[#1E222D] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="solid">Solid</option>
                    <option value="dashed">Dashed</option>
                    <option value="dotted">Dotted</option>
                  </select>
                  <select
                    value={newSignalRule}
                    onChange={(e) =>
                      setNewSignalRule(e.target.value as 'NONE' | 'CROSS_ABOVE_PRICE' | 'CROSS_BELOW_PRICE')
                    }
                    className="rounded-lg border border-[#1E222D] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="CROSS_ABOVE_PRICE">Cross Above (CE)</option>
                    <option value="CROSS_BELOW_PRICE">Cross Below (PE)</option>
                    <option value="NONE">Visual Only</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {INDICATOR_SWATCHES.map((hex) => (
                      <button
                        type="button"
                        key={hex}
                        onClick={() => setNewColor(hex)}
                        className={`h-5 w-5 rounded-full border-2 ${newColor === hex ? 'border-white scale-110' : 'border-transparent'}`}
                        style={{backgroundColor: hex}}
                      />
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={savingInd || !newName.trim()}
                    className="btn-glow-violet rounded-lg bg-[#6C3DF4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5B2EE5] disabled:opacity-40"
                  >
                    {savingInd ? 'Saving…' : 'Save Indicator'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
