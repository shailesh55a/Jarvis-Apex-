import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Lock,
  Shield,
  ShieldAlert,
  Sparkles,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import type {ApexEvaluation, InstrumentId, MarketOverview, OptionSide, RiskRulesConfig} from '../types/terminal';
import {HonestyBadge, formatINR, formatNum} from './ui/Badges';

export interface ScalpTicketSelection {
  instrumentId: InstrumentId;
  symbol: string;
  side: OptionSide;
  price: number;
}

interface ScalpProTicketProps {
  market: MarketOverview;
  rules: RiskRulesConfig;
  evaluations: Record<InstrumentId, ApexEvaluation>;
  selection: ScalpTicketSelection | null;
  activeInstrument: InstrumentId;
  onSelectInstrument: (id: InstrumentId) => void;
  onSubmitOrder: (payload: {
    instrumentId: InstrumentId;
    symbol: string;
    side: OptionSide;
    lots: number;
    entryPrice: number;
    stopLoss: number;
    target: number;
    trailingEnabled: boolean;
  }) => Promise<void>;
  onKillSwitch: () => void;
  killSwitchActive: boolean;
  onCloseDrawer?: () => void;
}

export const ScalpProTicket: React.FC<ScalpProTicketProps> = ({
  market,
  rules,
  evaluations,
  selection,
  activeInstrument,
  onSelectInstrument,
  onSubmitOrder,
  onKillSwitch,
  killSwitchActive,
  onCloseDrawer,
}) => {
  const instId = selection?.instrumentId ?? activeInstrument;
  const snap = market.instruments[instId];
  const isCrude = instId === 'CRUDEOIL';
  const defaultSide: OptionSide = isCrude ? 'LONG' : 'CE';

  const [side, setSide] = useState<OptionSide>(selection?.side ?? defaultSide);
  const [lots, setLots] = useState<number>(1);
  const [priceLockedFib, setPriceLockedFib] = useState(false);
  const [rrMult, setRrMult] = useState<number>(2.4);
  const [customSlPts, setCustomSlPts] = useState<string>('');
  const [customTgtPts, setCustomTgtPts] = useState<string>('');
  const [trailingEnabled, setTrailingEnabled] = useState(true);
  const [trailSlStep, setTrailSlStep] = useState(5);
  const [trailGainStep, setTrailGainStep] = useState(10);
  const [chargesOpen, setChargesOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; msg: string} | null>(null);

  useEffect(() => {
    if (selection) {
      setSide(selection.side);
    } else {
      setSide(isCrude ? 'LONG' : 'CE');
    }
    setFeedback(null);
    setCustomSlPts('');
    setCustomTgtPts('');
  }, [selection, isCrude, instId]);

  const atmOption = useMemo(() => {
    if (isCrude || snap.spot === null) return null;
    const atmStrike = Math.round(snap.spot / snap.spec.strikeStep) * snap.spec.strikeStep;
    const wantSide = side === 'PE' ? 'PE' : 'CE';
    return snap.optionChain.find((o) => o.strike === atmStrike && o.side === wantSide) ?? null;
  }, [isCrude, snap, side]);

  const ev = evaluations[instId];

  const symbol = selection && selection.instrumentId === instId && selection.side === side
    ? selection.symbol
    : isCrude
      ? `CRUDEOIL FUT ${side === 'SHORT' ? 'SHORT' : 'LONG'}`
      : atmOption?.symbol ?? `${instId} ATM ${side === 'PE' ? 'PE' : 'CE'}`;

  const marketPrice = selection && selection.instrumentId === instId && selection.side === side
    ? selection.price
    : isCrude
      ? (snap.spot ?? 0)
      : (atmOption?.ltp ?? 0);

  const fibPrice = ev.fibEntryPrice && ev.fibEntryPrice > 0
    ? ev.fibEntryPrice
    : marketPrice > 0
      ? Number((marketPrice * (side === 'SHORT' ? 1.003 : 0.992)).toFixed(2))
      : 0;
  const entryPrice = priceLockedFib && fibPrice > 0 ? fibPrice : marketPrice;

  const qty = lots * snap.spec.lotSize;
  const maxSlPts = qty > 0 ? Math.max(0.5, Number((rules.maxRiskPerTrade / qty).toFixed(2))) : 5;
  const defaultSlPts = isCrude
    ? Math.min(maxSlPts, 5)
    : Math.min(maxSlPts, Math.max(1, Number((entryPrice * 0.08).toFixed(2))));

  const parsedSlPts = customSlPts.trim() !== '' && Number(customSlPts) > 0 ? Number(customSlPts) : defaultSlPts;
  const parsedTgtPts = customTgtPts.trim() !== '' && Number(customTgtPts) > 0 ? Number(customTgtPts) : parsedSlPts * rrMult;

  const stopLoss = entryPrice > 0
    ? Number((side === 'SHORT' ? entryPrice + parsedSlPts : Math.max(0.5, entryPrice - parsedSlPts)).toFixed(2))
    : 0;
  const target = entryPrice > 0
    ? Number((side === 'SHORT' ? Math.max(1, entryPrice - parsedTgtPts) : entryPrice + parsedTgtPts).toFixed(2))
    : 0;

  const capitalRequired = isCrude ? Math.min(rules.maxCapitalPerTrade, 24000 * lots) : entryPrice * qty;
  const riskAmount = Math.abs(entryPrice - stopLoss) * qty;
  const rewardAmount = Math.abs(target - entryPrice) * qty;
  const rrRatio = entryPrice > 0 && Math.abs(entryPrice - stopLoss) > 0
    ? (Math.abs(target - entryPrice) / Math.abs(entryPrice - stopLoss)).toFixed(2)
    : '—';

  const brokerage = entryPrice > 0 ? 20 : 0;
  const stt = entryPrice > 0 ? Number((capitalRequired * (isCrude ? 0.0001 : 0.000625)).toFixed(2)) : 0;
  const exchangeFee = entryPrice > 0 ? Number((capitalRequired * (isCrude ? 0.000026 : 0.0005)).toFixed(2)) : 0;
  const sebiFee = entryPrice > 0 ? Number((capitalRequired * 0.000001).toFixed(2)) : 0;
  const stampDuty = entryPrice > 0 ? Number((capitalRequired * 0.00003).toFixed(2)) : 0;
  const gst = entryPrice > 0 ? Number(((brokerage + exchangeFee + sebiFee) * 0.18).toFixed(2)) : 0;
  const totalCharges = Number((brokerage + stt + exchangeFee + sebiFee + stampDuty + gst).toFixed(2));

  const exceedsCapital = capitalRequired > rules.maxCapitalPerTrade;
  const exceedsRisk = riskAmount > rules.maxRiskPerTrade;
  const feedBlocked = market.feedMode === 'UNAVAILABLE';
  const eiaBlocked = isCrude && market.eiaBlackoutActive;

  const canPlace = !feedBlocked && !killSwitchActive && !eiaBlocked && !exceedsCapital && !exceedsRisk && entryPrice > 0 && !submitting;

  const autoSizeLots = () => {
    if (entryPrice <= 0) return;
    if (isCrude) {
      setLots(1);
      setCustomSlPts('5');
      setFeedback({type: 'ok', msg: 'Auto-sized: 1 MCX lot (capital ≤ ₹25k, risk ≤ ₹500).'});
      return;
    }
    const perLotCap = entryPrice * snap.spec.lotSize;
    const estSlPerUnit = Math.max(1, entryPrice * 0.08);
    const maxByCap = Math.floor(rules.maxCapitalPerTrade / Math.max(perLotCap, 1));
    const maxByRisk = Math.floor(rules.maxRiskPerTrade / Math.max(estSlPerUnit * snap.spec.lotSize, 1));
    const fit = Math.max(1, Math.min(5, Math.min(maxByCap, maxByRisk)));
    setLots(fit);
    setCustomSlPts('');
    setFeedback({type: 'ok', msg: `Auto-sized to ${fit} lot(s) within ₹${rules.maxCapitalPerTrade} & ₹${rules.maxRiskPerTrade} risk.`});
  };

  const applyAiPreset = () => {
    const bull = ev.direction !== 'BEARISH';
    if (isCrude) {
      setSide(bull ? 'LONG' : 'SHORT');
    } else {
      setSide(bull ? 'CE' : 'PE');
    }
    setPriceLockedFib(true);
    setRrMult(2.5);
    setCustomSlPts('');
    setCustomTgtPts('');
    setFeedback({type: 'ok', msg: `JARVIS APEX preset applied: ${bull ? 'Bullish' : 'Bearish'} · 38.2% Fib · R:R 1:2.5`});
  };

  const handlePlace = async () => {
    if (!canPlace) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await onSubmitOrder({
        instrumentId: instId,
        symbol,
        side,
        lots,
        entryPrice,
        stopLoss,
        target,
        trailingEnabled,
      });
      setFeedback({type: 'ok', msg: `Filled ${symbol} · ${qty} qty @ ₹${formatNum(entryPrice)}`});
    } catch (err) {
      setFeedback({type: 'err', msg: err instanceof Error ? err.message : 'Order blocked.'});
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#131722] text-slate-100">
      <div className="flex items-center justify-between border-b border-[#1E222D] px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6C3DF4]/22 border border-violet-400/50">
            <Zap className="h-3.5 w-3.5 text-amber-300" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-xs sm:text-sm font-semibold text-white truncate">ScalpPro 1-Tap</h2>
            <p className="text-[10px] text-slate-400 truncate">JARVIS APEX Quant Execution</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <HonestyBadge badge={market.badge} compact />
          {onCloseDrawer && (
            <button
              onClick={onCloseDrawer}
              className="rounded-md p-1.5 text-slate-400 hover:bg-[#1A1F2E] hover:text-white"
              aria-label="Close ticket"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
        {/* Instrument Switch */}
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#0B0E14] p-1 border border-[#1E222D]">
          {(['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL'] as InstrumentId[]).map((id) => (
            <button
              key={id}
              onClick={() => {
                setFeedback(null);
                onSelectInstrument(id);
              }}
              className={`rounded-md py-1.5 text-[10px] font-semibold transition whitespace-nowrap ${
                instId === id
                  ? 'bg-[#6C3DF4] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {id === 'BANKNIFTY' ? 'BANKN' : id === 'CRUDEOIL' ? 'CRUDE' : id}
            </button>
          ))}
        </div>

        {/* Side Toggle + JARVIS APEX Preset */}
        <div className="grid grid-cols-2 gap-2">
          {(isCrude ? (['LONG', 'SHORT'] as OptionSide[]) : (['CE', 'PE'] as OptionSide[])).map((opt) => {
            const bullish = opt === 'CE' || opt === 'LONG';
            const active = side === opt;
            return (
              <button
                key={opt}
                onClick={() => {
                  setSide(opt);
                  setFeedback(null);
                }}
                className={`btn-tactile h-10 rounded-lg border text-xs font-bold transition ${
                  active
                    ? bullish
                      ? 'border-[#00C087] bg-[#00C087]/20 text-[#00D19A]'
                      : 'border-[#FF4D4F] bg-[#FF4D4F]/20 text-[#FF6B6D]'
                    : 'border-[#1E222D] bg-[#0B0E14] text-slate-400 hover:text-white'
                }`}
              >
                {bullish ? (isCrude ? 'LONG FUT' : 'BUY CE') : (isCrude ? 'SHORT FUT' : 'BUY PE')}
              </button>
            );
          })}
        </div>

        {/* Active Contract + Price Lock + JARVIS APEX Setup */}
        <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold text-white truncate">{symbol}</span>
            <span className="font-mono text-sm font-bold text-white tabular-nums">
              {entryPrice > 0 ? formatINR(entryPrice) : '—'}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-[#1E222D]">
            <button
              onClick={() => setPriceLockedFib((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold border transition ${
                priceLockedFib
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                  : 'border-[#1E222D] bg-[#131722] text-slate-300 hover:text-white'
              }`}
              title="Toggle 38.2% Fib Limit vs Market price"
            >
              {priceLockedFib ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              {priceLockedFib ? '38.2% Fib' : 'Market'}
            </button>
            <button
              onClick={applyAiPreset}
              className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-500/12 px-2 py-1 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/22 transition"
              title="Apply JARVIS APEX recommended side, Fib entry & 1:2.5 R:R"
            >
              <Sparkles className="h-3 w-3" /> AI Setup
            </button>
            <span className="text-[10px] font-mono text-slate-400">
              Lot {snap.spec.lotSize}
            </span>
          </div>
        </div>

        {/* Flexible Lot Presets + Auto-Lot Sizer */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-300 font-medium">Lots ({qty} Qty)</span>
            <button
              onClick={autoSizeLots}
              className="inline-flex items-center gap-1 rounded-md border border-[#00C087]/40 bg-[#00C087]/12 px-2 py-0.5 text-[10px] font-semibold text-[#00D19A] hover:bg-[#00C087]/20"
            >
              <Calculator className="h-3 w-3" /> Auto-Size
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setLots((l) => Math.max(1, l - 1))}
              className="h-8 w-8 rounded-lg border border-[#1E222D] bg-[#0B0E14] text-slate-200 font-semibold hover:bg-[#1A1F2E]"
            >
              −
            </button>
            <input
              type="number"
              min={1}
              max={10}
              value={lots}
              onChange={(e) => setLots(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
              className="h-8 flex-1 rounded-lg border border-[#1E222D] bg-[#0B0E14] text-center font-mono text-xs font-semibold text-white tabular-nums"
            />
            <button
              onClick={() => setLots((l) => Math.min(10, l + 1))}
              className="h-8 w-8 rounded-lg border border-[#1E222D] bg-[#0B0E14] text-slate-200 font-semibold hover:bg-[#1A1F2E]"
            >
              +
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {[1, 2, 3, 5].map((preset) => (
              <button
                key={preset}
                onClick={() => setLots(preset)}
                className={`rounded-md border py-1 font-mono text-[10px] font-semibold transition ${
                  lots === preset
                    ? 'border-[#6C3DF4] bg-[#6C3DF4]/22 text-white'
                    : 'border-[#1E222D] bg-[#0B0E14] text-slate-400 hover:text-white'
                }`}
              >
                {preset}L
              </button>
            ))}
          </div>
        </div>

        {/* Flexible SL / Target Points Editor + R:R Presets */}
        <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] p-2.5 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[9.5px] text-rose-400 font-semibold mb-0.5">SL pts (₹{formatNum(stopLoss, 1)})</label>
              <input
                type="number"
                step={0.5}
                min={0.5}
                placeholder={String(defaultSlPts)}
                value={customSlPts}
                onChange={(e) => setCustomSlPts(e.target.value)}
                className="w-full rounded border border-[#1E222D] bg-[#131722] px-2 py-1 font-mono text-[11px] text-rose-300 placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[9.5px] text-emerald-400 font-semibold mb-0.5">TGT pts (₹{formatNum(target, 1)})</label>
              <input
                type="number"
                step={0.5}
                min={0.5}
                placeholder={String(Number((parsedSlPts * rrMult).toFixed(1)))}
                value={customTgtPts}
                onChange={(e) => setCustomTgtPts(e.target.value)}
                className="w-full rounded border border-[#1E222D] bg-[#131722] px-2 py-1 font-mono text-[11px] text-emerald-300 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {[1.5, 2, 2.5, 3].map((r) => (
              <button
                key={r}
                onClick={() => {
                  setRrMult(r);
                  setCustomTgtPts('');
                }}
                className={`rounded py-0.5 font-mono text-[9.5px] font-semibold border transition ${
                  rrMult === r && customTgtPts === ''
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-[#1E222D] bg-[#131722] text-slate-400 hover:text-white'
                }`}
              >
                1:{r}
              </button>
            ))}
          </div>
        </div>

        {/* Shield Trailing Stop-Loss + Step Input */}
        <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] p-2.5 space-y-2">
          <button
            onClick={() => setTrailingEnabled((v) => !v)}
            className="w-full flex items-center justify-between text-[11px]"
          >
            <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
              <Shield className={`h-3.5 w-3.5 ${trailingEnabled ? 'text-[#00C087]' : 'text-slate-500'}`} />
              Trailing Stop-Loss
            </span>
            <span className={`font-mono font-bold text-[10px] ${trailingEnabled ? 'text-[#00D19A]' : 'text-slate-500'}`}>
              {trailingEnabled ? 'ON' : 'OFF'}
            </span>
          </button>
          {trailingEnabled && (
            <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
              <span>SL +</span>
              <input
                type="number"
                min={1}
                max={50}
                value={trailSlStep}
                onChange={(e) => setTrailSlStep(Math.max(1, Number(e.target.value) || 5))}
                className="w-11 rounded border border-[#1E222D] bg-[#131722] px-1 py-0.5 text-center font-mono text-white"
              />
              <span>per</span>
              <input
                type="number"
                min={2}
                max={100}
                value={trailGainStep}
                onChange={(e) => setTrailGainStep(Math.max(2, Number(e.target.value) || 10))}
                className="w-11 rounded border border-[#1E222D] bg-[#131722] px-1 py-0.5 text-center font-mono text-white"
              />
              <span>pts gain</span>
            </div>
          )}
        </div>

        {/* Itemized Indian F&O Charges Preview */}
        <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] p-2.5 space-y-1.5 text-[11px]">
          <button
            onClick={() => setChargesOpen((v) => !v)}
            className="w-full flex items-center justify-between text-slate-300 font-medium"
          >
            <span>Indian F&amp;O Charges Preview</span>
            <span className="font-mono text-amber-300 tabular-nums">{formatINR(totalCharges)}</span>
          </button>
          {chargesOpen && (
            <div className="pt-1.5 border-t border-[#1E222D] grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
              <span>Brokerage (flat)</span><span className="text-right text-slate-200">{formatINR(brokerage)}</span>
              <span>{isCrude ? 'CTT' : 'STT'}</span><span className="text-right text-slate-200">{formatINR(stt)}</span>
              <span>Exchange Txn</span><span className="text-right text-slate-200">{formatINR(exchangeFee)}</span>
              <span>Stamp + SEBI</span><span className="text-right text-slate-200">{formatINR(stampDuty + sebiFee)}</span>
              <span>GST (18%)</span><span className="text-right text-slate-200">{formatINR(gst)}</span>
            </div>
          )}
        </div>

        {/* Capital / Risk / Reward Summary */}
        <div className="space-y-1 text-[11px] font-mono tabular-nums">
          <div className="flex justify-between">
            <span className="font-sans text-slate-400">Capital</span>
            <span className={exceedsCapital ? 'text-[#FF5A5F] font-semibold' : 'text-slate-200'}>
              {formatINR(capitalRequired, 0)} / {formatINR(rules.maxCapitalPerTrade, 0)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="font-sans text-slate-400">Max Risk / Reward</span>
            <span>
              <span className={exceedsRisk ? 'text-[#FF5A5F] font-semibold' : 'text-rose-300'}>-{formatINR(riskAmount, 0)}</span>
              <span className="text-slate-500 mx-1">/</span>
              <span className="text-emerald-300">+{formatINR(rewardAmount, 0)}</span>
            </span>
          </div>
        </div>

        {(feedBlocked || eiaBlocked || killSwitchActive || exceedsCapital || exceedsRisk) && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[10px] text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
            <span>
              {killSwitchActive
                ? 'Kill Switch engaged. Disarm inside Risk Center.'
                : feedBlocked
                  ? 'Feed is UNAVAILABLE. Press Play in top header to paper-trade.'
                  : eiaBlocked
                    ? 'MCX Crude EIA Blackout active.'
                    : exceedsCapital
                      ? `Capital exceeds ₹${rules.maxCapitalPerTrade}. Tap Auto-Size.`
                      : `Risk exceeds ₹${rules.maxRiskPerTrade}. Lower SL or Lots.`}
            </span>
          </div>
        )}

        {feedback && (
          <div className={`rounded-lg border px-2.5 py-2 text-[11px] ${
            feedback.type === 'ok'
              ? 'border-[#00C087]/35 bg-[#00C087]/10 text-emerald-300'
              : 'border-[#FF4D4F]/35 bg-[#FF4D4F]/10 text-rose-300'
          }`}>
            {feedback.msg}
          </div>
        )}
      </div>

      {/* BOTH_APPROVAL Bar + Execute CTA */}
      <div className="border-t border-[#1E222D] p-3 space-y-2 bg-[#0D1017]">
        <div className="flex items-center justify-between rounded-lg border border-[#1E222D] bg-[#131722] px-2.5 py-1.5 text-[10px]">
          <span className="inline-flex items-center gap-1.5 text-[#00D19A] font-semibold">
            <CheckCircle2 className="h-3.5 w-3.5" /> BOTH_APPROVAL Ready
          </span>
          <span className="font-mono font-bold text-sky-400 tabular-nums">R:R 1:{rrRatio}</span>
        </div>

        <button
          disabled={!canPlace}
          onClick={handlePlace}
          className={`btn-sheen w-full h-10 rounded-xl text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed transition ${
            side === 'PE' || side === 'SHORT'
              ? 'btn-glow-red bg-[#FF4D4F] hover:bg-[#FF6466] text-white'
              : 'btn-glow-green bg-[#00C087] hover:bg-[#00D19A] text-[#051410]'
          }`}
        >
          {submitting
            ? 'Validating & Filling...'
            : `Execute Paper ${side === 'SHORT' ? 'SHORT' : side === 'LONG' ? 'LONG' : `BUY ${side}`}`}
        </button>

        <button
          onClick={onKillSwitch}
          className="btn-tactile w-full h-8 rounded-lg border border-[#FF4D4F]/45 bg-[#FF4D4F]/12 text-[11px] font-semibold text-[#FF7D61] hover:bg-[#FF4D4F]/22 flex items-center justify-center gap-1.5 transition"
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          {killSwitchActive ? 'Kill Switch Active' : 'Emergency Kill Switch'}
        </button>
      </div>
    </div>
  );
};
