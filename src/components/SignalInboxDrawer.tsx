import {
  Activity,
  BellRing,
  CandlestickChart,
  CheckCheck,
  CheckCircle2,
  MessageSquare,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import React, {useState} from 'react';
import type {
  ApexEvaluation,
  InstrumentId,
  MarketOverview,
  MonthlyProfitPrediction,
  OptionSide,
  SignalMessage,
  SwingStockSignal,
} from '../types/terminal';
import type {ScalpTicketSelection} from './ScalpProTicket';
import {HonestyBadge, formatINR, formatSignedINR} from './ui/Badges';

interface SignalInboxDrawerProps {
  open: boolean;
  onClose: () => void;
  signals: SignalMessage[];
  swingSignals: SwingStockSignal[];
  monthlyPrediction: MonthlyProfitPrediction | null;
  telegramConfigured: boolean;
  market: MarketOverview;
  evaluations: Record<InstrumentId, ApexEvaluation>;
  activeInstrument: InstrumentId;
  onDispatchSignal: (payload: {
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
  }) => Promise<void>;
  onMarkRead: () => Promise<void>;
  onClearAll: () => Promise<void>;
  onLoadTicket: (sel: ScalpTicketSelection) => void;
  onGenerateSwing: () => Promise<void>;
  onApproveSwing: (id: string, qty?: number) => Promise<void>;
  onDismissSwing: (id: string) => Promise<void>;
  onCloseSwing: (id: string) => Promise<void>;
  onOpenSwingChart: (signal: SwingStockSignal) => void;
  onOpenSwingView: () => void;
}

export const SignalInboxDrawer: React.FC<SignalInboxDrawerProps> = ({
  open,
  onClose,
  signals,
  swingSignals,
  monthlyPrediction,
  telegramConfigured,
  market,
  evaluations,
  activeInstrument,
  onDispatchSignal,
  onMarkRead,
  onClearAll,
  onLoadTicket,
  onGenerateSwing,
  onApproveSwing,
  onDismissSwing,
  onCloseSwing,
  onOpenSwingChart,
  onOpenSwingView,
}) => {
  const [tab, setTab] = useState<'swing' | 'quick'>('swing');
  const [selectedInst, setSelectedInst] = useState<InstrumentId>(activeInstrument);
  const [sendTelegram, setSendTelegram] = useState(true);
  const [busy, setBusy] = useState(false);
  const [swingBusyId, setSwingBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  if (!open) return null;

  const snap = market.instruments[selectedInst];
  const ev = evaluations[selectedInst];
  const pendingSwingCount = swingSignals.filter((s) => s.status === 'PENDING').length;

  const handleQuickSend = async (side: 'BUY CE' | 'BUY PE' | 'ALERT') => {
    setBusy(true);
    setFeedback(null);
    try {
      const isCrude = selectedInst === 'CRUDEOIL';
      const resolvedSide: SignalMessage['side'] =
        side === 'ALERT' ? 'ALERT' : isCrude ? (side === 'BUY CE' ? 'LONG' : 'SHORT') : side;

      let symbol = ev.suggestedSymbol ?? `${selectedInst} ${resolvedSide}`;
      let entry = snap.spot;
      if (!isCrude && snap.spot !== null && side !== 'ALERT') {
        const atm = Math.round(snap.spot / snap.spec.strikeStep) * snap.spec.strikeStep;
        const opt = snap.optionChain.find(
          (o) => o.strike === atm && o.side === (side === 'BUY CE' ? 'CE' : 'PE'),
        );
        if (opt) {
          symbol = opt.symbol;
          entry = opt.ltp;
        }
      }
      const sl = entry !== null ? Number((entry * (resolvedSide === 'SHORT' ? 1.01 : 0.92)).toFixed(2)) : null;
      const tgt = entry !== null ? Number((entry * (resolvedSide === 'SHORT' ? 0.98 : 1.18)).toFixed(2)) : null;

      await onDispatchSignal({
        instrumentId: selectedInst,
        symbol,
        side: resolvedSide,
        entryPrice: entry,
        stopLoss: sl,
        target: tgt,
        score: ev.strategyScore,
        probability: ev.calibratedProbability,
        source: 'MANUAL',
        reason:
          side === 'ALERT'
            ? `Test alert from JARVIS APEX terminal (${market.regime}).`
            : `Quick ${resolvedSide} signal triggered from chart/message box (${market.regime}).`,
        sendTelegram,
      });
      setFeedback({
        type: 'ok',
        text:
          telegramConfigured && sendTelegram
            ? 'Sent to in-app Message Box & Telegram.'
            : 'Saved to in-app Message Box.',
      });
    } catch (err) {
      setFeedback({type: 'err', text: err instanceof Error ? err.message : 'Failed to send signal.'});
    } finally {
      setBusy(false);
    }
  };

  const handleSwingAction = async (id: string, fn: () => Promise<void>, okText: string) => {
    setSwingBusyId(id);
    setFeedback(null);
    try {
      await fn();
      setFeedback({type: 'ok', text: okText});
    } catch (err) {
      setFeedback({type: 'err', text: err instanceof Error ? err.message : 'Action failed.'});
    } finally {
      setSwingBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="flex-1 bg-black/65 backdrop-blur-xs" onClick={onClose} />
      <div className="animate-drawer-right flex flex-col w-full max-w-[100vw] sm:max-w-[440px] h-full border-l border-[#1E222D] bg-[#131722] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1E222D] px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquare className="h-4 w-4 text-[#3B82F6] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-white truncate">
                JARVIS APEX Message Box
              </h2>
              <p className="text-[10px] font-mono text-slate-400 truncate">
                Telegram:{' '}
                <span className={telegramConfigured ? 'text-[#00C087]' : 'text-amber-300'}>
                  {telegramConfigured ? 'CONNECTED' : 'IN-APP ACTIVE'}
                </span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1A1F2E] hover:text-white"
            aria-label="Close message box"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="grid grid-cols-2 gap-1 border-b border-[#1E222D] bg-[#0B0E14] p-1.5">
          <button
            onClick={() => setTab('swing')}
            className={`rounded-lg py-1.5 text-[11px] font-semibold transition flex items-center justify-center gap-1.5 ${
              tab === 'swing'
                ? 'bg-[#00C087]/20 text-[#00C087] border border-[#00C087]/40'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Swing Alerts
            {pendingSwingCount > 0 && (
              <span className="rounded-full bg-[#00C087] px-1.5 py-0.2 font-mono text-[9px] font-bold text-[#051410]">
                {pendingSwingCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setTab('quick')}
            className={`rounded-lg py-1.5 text-[11px] font-semibold transition flex items-center justify-center gap-1.5 ${
              tab === 'quick'
                ? 'bg-[#3B82F6]/20 text-[#60A5FA] border border-[#3B82F6]/40'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            Quick Signals ({signals.length})
          </button>
        </div>

        {tab === 'swing' ? (
          <>
            {/* Compact AI Monthly Profit Prediction Card */}
            {monthlyPrediction && (
              <div className="border-b border-[#1E222D] bg-[#0D1017] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Sparkles className="h-3.5 w-3.5 text-[#00C087] shrink-0" />
                    <span className="text-[11px] font-semibold text-white truncate">
                      AI Monthly Profit Forecast
                    </span>
                  </div>
                  <HonestyBadge badge={monthlyPrediction.badge} compact />
                </div>
                <div className="grid grid-cols-3 gap-1.5 font-mono text-center tabular-nums">
                  <div className="rounded-lg border border-[#1E222D] bg-[#131722] py-1.5">
                    <div className="text-[9px] text-slate-500">Low</div>
                    <div className="text-[11px] font-semibold text-amber-300">
                      {formatSignedINR(monthlyPrediction.conservativeInr, 0)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#00C087]/35 bg-[#00C087]/10 py-1.5">
                    <div className="text-[9px] text-[#00C087]">Base</div>
                    <div className="text-[11px] font-bold text-[#00C087]">
                      {formatSignedINR(monthlyPrediction.baseInr, 0)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#3B82F6]/35 bg-[#3B82F6]/10 py-1.5">
                    <div className="text-[9px] text-[#60A5FA]">High</div>
                    <div className="text-[11px] font-semibold text-[#60A5FA]">
                      {formatSignedINR(monthlyPrediction.optimisticInr, 0)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setFeedback(null);
                      try {
                        await onGenerateSwing();
                        setFeedback({type: 'ok', text: 'New automated swing alert generated.'});
                      } catch (err) {
                        setFeedback({type: 'err', text: err instanceof Error ? err.message : 'Scan failed.'});
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="flex-1 rounded-lg bg-[#00C087]/18 border border-[#00C087]/40 py-1.5 text-[11px] font-semibold text-[#00C087] hover:bg-[#00C087]/25 disabled:opacity-40"
                  >
                    + Generate Swing Alert
                  </button>
                  <button
                    onClick={() => {
                      onClose();
                      onOpenSwingView();
                    }}
                    className="rounded-lg border border-[#1E222D] bg-[#131722] px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-[#3B82F6]/60"
                  >
                    Full Forecast
                  </button>
                </div>
                {feedback && (
                  <div className={`text-[11px] font-medium ${feedback.type === 'err' ? 'text-rose-400' : 'text-[#00C087]'}`}>
                    {feedback.text}
                  </div>
                )}
              </div>
            )}

            {/* Swing Alerts Feed */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {swingSignals.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  No swing stock alerts yet. Click <strong>+ Generate Swing Alert</strong> above.
                </div>
              ) : (
                swingSignals.map((sig) => {
                  const pa = sig.positionAnalysis;
                  const rowBusy = swingBusyId === sig.id;
                  return (
                    <div
                      key={sig.id}
                      className={`rounded-xl border p-3 space-y-2 text-xs transition ${
                        sig.status === 'PENDING'
                          ? 'border-[#00C087]/45 bg-[#111B22]'
                          : sig.status === 'APPROVED'
                            ? 'border-[#3B82F6]/45 bg-[#141C2B]'
                            : 'border-[#1E222D] bg-[#0B0E14] opacity-80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-white">{sig.symbol}</span>
                            <span className="rounded bg-[#00C087]/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#00C087]">
                              {sig.status === 'DISMISSED' ? 'NOT INTERESTED' : sig.status}
                            </span>
                            <HonestyBadge badge={sig.badge} compact />
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400 truncate">
                            {sig.sector} · Hold {sig.holdingDays} · Score {sig.score}/100
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <div className="text-xs font-bold text-white">{formatINR(sig.currentPrice)}</div>
                          <div className={`text-[10px] ${pa.unrealizedPct >= 0 ? 'text-[#00C087]' : 'text-[#FF4D4F]'}`}>
                            {pa.unrealizedPct >= 0 ? '+' : ''}
                            {pa.unrealizedPct}%
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px] tabular-nums text-center">
                        <div className="rounded bg-[#131722] border border-[#1E222D] py-1">
                          <div className="text-[9px] text-slate-500">Entry</div>
                          <div className="text-slate-100">{formatINR(sig.entryPrice)}</div>
                        </div>
                        <div className="rounded bg-[#131722] border border-[#1E222D] py-1">
                          <div className="text-[9px] text-[#FF4D4F]">SL</div>
                          <div className="text-rose-300">{formatINR(sig.stopLoss)}</div>
                        </div>
                        <div className="rounded bg-[#131722] border border-[#1E222D] py-1">
                          <div className="text-[9px] text-[#00C087]">TGT (+{sig.expectedGainPct}%)</div>
                          <div className="text-emerald-300">{formatINR(sig.target)}</div>
                        </div>
                      </div>

                      {/* Position Now Analysis mini-strip */}
                      <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] px-2.5 py-1.5 space-y-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-200">
                            <Activity className="h-3 w-3 text-[#3B82F6]" />
                            {pa.recommendation.replace('_', ' ')}
                          </span>
                          {sig.status === 'APPROVED' && (
                            <span className={`font-mono font-bold ${pa.unrealizedPnl >= 0 ? 'text-[#00C087]' : 'text-[#FF4D4F]'}`}>
                              {formatSignedINR(pa.unrealizedPnl)}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 leading-snug">{pa.summary}</p>
                      </div>

                      {/* Action Buttons directly in Message */}
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => onOpenSwingChart(sig)}
                          className="rounded-lg border border-[#3B82F6]/45 bg-[#3B82F6]/15 px-2.5 py-1.5 text-[10px] font-semibold text-[#60A5FA] hover:bg-[#3B82F6]/25 inline-flex items-center gap-1 shrink-0"
                        >
                          <CandlestickChart className="h-3 w-3" /> Chart
                        </button>
                        {sig.status === 'PENDING' && (
                          <>
                            <button
                              disabled={rowBusy}
                              onClick={() =>
                                handleSwingAction(
                                  sig.id,
                                  () => onApproveSwing(sig.id),
                                  `Bought ${sig.symbol} into paper ledger!`,
                                )
                              }
                              className="btn-glow-green flex-1 rounded-lg bg-[#00C087] py-1.5 text-[10px] font-bold text-[#051410] hover:bg-[#00d696] disabled:opacity-40 inline-flex items-center justify-center gap-1"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Approve
                            </button>
                            <button
                              disabled={rowBusy}
                              onClick={() =>
                                handleSwingAction(
                                  sig.id,
                                  () => onDismissSwing(sig.id),
                                  `Marked ${sig.symbol} as Not Interested.`,
                                )
                              }
                              className="rounded-lg border border-[#1E222D] bg-[#131722] px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 hover:border-rose-500/60 hover:text-rose-300 disabled:opacity-40 inline-flex items-center gap-1 shrink-0"
                            >
                              <XCircle className="h-3 w-3" /> Skip
                            </button>
                          </>
                        )}
                        {sig.status === 'APPROVED' && (
                          <button
                            disabled={rowBusy}
                            onClick={() =>
                              handleSwingAction(
                                sig.id,
                                () => onCloseSwing(sig.id),
                                `Closed ${sig.symbol} swing position.`,
                              )
                            }
                            className="flex-1 rounded-lg border border-rose-500/45 bg-rose-500/15 py-1.5 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-40"
                          >
                            Close &amp; Book P&amp;L
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : (
          <>
            {/* Quick Signal Composer */}
            <div className="border-b border-[#1E222D] bg-[#0B0E14] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <select
                  value={selectedInst}
                  onChange={(e) => setSelectedInst(e.target.value as InstrumentId)}
                  aria-label="Signal index"
                  className="rounded-lg border border-[#1E222D] bg-[#131722] px-2.5 py-1.5 text-xs font-semibold text-white focus:border-[#3B82F6] focus:outline-none"
                >
                  <option value="NIFTY">NIFTY 50</option>
                  <option value="BANKNIFTY">BANK NIFTY</option>
                  <option value="SENSEX">SENSEX</option>
                  <option value="CRUDEOIL">MCX CRUDE</option>
                </select>

                <button
                  onClick={() => setSendTelegram((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    sendTelegram
                      ? 'border-[#3B82F6]/45 bg-[#3B82F6]/15 text-[#60A5FA]'
                      : 'border-[#1E222D] bg-[#131722] text-slate-400'
                  }`}
                >
                  Mirror Telegram: {sendTelegram ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  disabled={busy}
                  onClick={() => handleQuickSend('BUY CE')}
                  className="btn-glow-green h-9 rounded-lg border border-[#00C087]/40 bg-[#00C087]/15 text-[11px] font-bold text-[#00C087] disabled:opacity-40 flex items-center justify-center gap-1"
                >
                  <Send className="h-3 w-3" />
                  {selectedInst === 'CRUDEOIL' ? 'LONG' : 'BUY CE'}
                </button>
                <button
                  disabled={busy}
                  onClick={() => handleQuickSend('BUY PE')}
                  className="btn-glow-red h-9 rounded-lg border border-[#FF4D4F]/40 bg-[#FF4D4F]/15 text-[11px] font-bold text-[#FF6B6D] disabled:opacity-40 flex items-center justify-center gap-1"
                >
                  <Send className="h-3 w-3" />
                  {selectedInst === 'CRUDEOIL' ? 'SHORT' : 'BUY PE'}
                </button>
                <button
                  disabled={busy}
                  onClick={() => handleQuickSend('ALERT')}
                  className="btn-tactile h-9 rounded-lg border border-[#1E222D] bg-[#131722] text-[11px] font-semibold text-slate-200 hover:border-[#3B82F6]/50 disabled:opacity-40 flex items-center justify-center gap-1"
                >
                  <BellRing className="h-3 w-3 text-[#3B82F6]" />
                  Test
                </button>
              </div>

              {feedback && (
                <div className={`text-[11px] font-medium ${feedback.type === 'err' ? 'text-rose-400' : 'text-[#00C087]'}`}>
                  {feedback.text}
                </div>
              )}
            </div>

            {/* Actions Strip */}
            <div className="flex items-center justify-between border-b border-[#1E222D] px-4 py-2 text-[11px] text-slate-400">
              <span>{signals.length} message(s)</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={onMarkRead}
                  className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Read all
                </button>
                <button
                  onClick={onClearAll}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-[#FF4D4F]"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Clear
                </button>
              </div>
            </div>

            {/* Quick Message Feed */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {signals.length === 0 ? (
                <div className="py-14 text-center text-xs text-slate-500 space-y-1">
                  <div className="text-slate-300 font-medium">No quick signals yet</div>
                  <p>
                    Tap <strong>BUY CE</strong> / <strong>BUY PE</strong> above or trigger a custom indicator crossover.
                  </p>
                </div>
              ) : (
                signals.map((sig) => {
                  const bull = sig.side === 'BUY CE' || sig.side === 'LONG';
                  const bear = sig.side === 'BUY PE' || sig.side === 'SHORT';
                  const timeStr = new Date(sig.createdAt).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  });
                  return (
                    <div
                      key={sig.id}
                      className={`rounded-xl border p-3 space-y-2 text-xs transition ${
                        sig.isRead
                          ? 'border-[#1E222D] bg-[#0B0E14]'
                          : 'border-[#3B82F6]/45 bg-[#161D2C]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`font-mono text-[11px] font-bold ${
                                bull ? 'text-[#00C087]' : bear ? 'text-[#FF4D4F]' : 'text-[#3B82F6]'
                              }`}
                            >
                              {sig.side}
                            </span>
                            <span className="font-mono font-semibold text-white truncate">
                              {sig.symbol}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                            <span>{sig.source}</span>
                            <span>·</span>
                            <span className="font-mono tabular-nums">{timeStr}</span>
                            <HonestyBadge badge={sig.badge} compact />
                          </div>
                        </div>
                        <span
                          className={`font-mono text-[9px] font-semibold shrink-0 px-1.5 py-0.5 rounded border ${
                            sig.telegramStatus === 'SENT'
                              ? 'border-[#00C087]/40 text-[#00C087] bg-[#00C087]/10'
                              : sig.telegramStatus === 'FAILED'
                                ? 'border-[#FF4D4F]/40 text-[#FF4D4F] bg-[#FF4D4F]/10'
                                : 'border-[#1E222D] text-slate-400 bg-[#131722]'
                          }`}
                          title={sig.telegramDetail}
                        >
                          TG: {sig.telegramStatus === 'NOT_CONFIGURED' ? 'ENV OFF' : sig.telegramStatus}
                        </span>
                      </div>

                      {sig.entryPrice !== null && (
                        <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] tabular-nums text-center">
                          <div className="rounded bg-[#131722] border border-[#1E222D] py-1">
                            <div className="text-[9px] text-slate-500">Entry</div>
                            <div className="text-slate-100">{formatINR(sig.entryPrice)}</div>
                          </div>
                          <div className="rounded bg-[#131722] border border-[#1E222D] py-1">
                            <div className="text-[9px] text-[#FF4D4F]">SL</div>
                            <div className="text-rose-300">{sig.stopLoss !== null ? formatINR(sig.stopLoss) : '—'}</div>
                          </div>
                          <div className="rounded bg-[#131722] border border-[#1E222D] py-1">
                            <div className="text-[9px] text-[#00C087]">TGT</div>
                            <div className="text-emerald-300">{sig.target !== null ? formatINR(sig.target) : '—'}</div>
                          </div>
                        </div>
                      )}

                      <p className="text-[11px] text-slate-300 leading-snug">{sig.reason}</p>

                      {sig.side !== 'ALERT' &&
                        sig.side !== 'EXIT' &&
                        sig.entryPrice !== null &&
                        !sig.symbol.includes('(SWING)') && (
                          <button
                            onClick={() => {
                              const ticketSide: OptionSide =
                                sig.side === 'BUY CE'
                                  ? 'CE'
                                  : sig.side === 'BUY PE'
                                    ? 'PE'
                                    : sig.side === 'SHORT'
                                      ? 'SHORT'
                                      : 'LONG';
                              onLoadTicket({
                                instrumentId: sig.instrumentId,
                                symbol: sig.symbol,
                                side: ticketSide,
                                price: sig.entryPrice!,
                              });
                              onClose();
                            }}
                            className="btn-tactile w-full rounded-lg border border-[#3B82F6]/40 bg-[#3B82F6]/12 py-1.5 text-[11px] font-semibold text-[#60A5FA] hover:bg-[#3B82F6]/20"
                          >
                            Load into ScalpPro Order Pad
                          </button>
                        )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
