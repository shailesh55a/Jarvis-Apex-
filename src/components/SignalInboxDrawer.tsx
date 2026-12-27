import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  LineChart,
  MessageSquare,
  Send,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { formatINR, formatIST } from '../domain/calculations';
import { useApexStore } from '../store/useApexStore';
import type { AutoSignal } from '../types/trading';
import { Badge, EmptyState } from './ui/Common';

const SIGNAL_INDICES = ['NIFTY 50', 'BANKNIFTY', 'SENSEX', 'FINNIFTY', 'CRUDEOIL', 'NATURALGAS'];

export const SignalInboxDrawer: React.FC = () => {
  const navigate = useNavigate();
  const {
    signalInboxOpen,
    setSignalInboxOpen,
    autoSignals,
    generateLiveSignal,
    approveAutoSignal,
    dismissAutoSignal,
    risk,
    integrationStatus,
    pushToast,
  } = useApexStore();

  const [selectedUnderlying, setSelectedUnderlying] = useState('NIFTY 50');
  const [generating, setGenerating] = useState(false);
  const [edits, setEdits] = useState<
    Record<string, { entryPrice: string; stopLoss: string; target: string; lots: string }>
  >({});

  if (!signalInboxOpen) return null;

  const getEdit = (sig: AutoSignal) =>
    edits[sig.id] ?? {
      entryPrice: String(sig.entryPrice),
      stopLoss: String(sig.stopLoss),
      target: String(sig.target),
      lots: String(sig.lots),
    };

  const setField = (sig: AutoSignal, field: 'entryPrice' | 'stopLoss' | 'target' | 'lots', val: string) => {
    const cur = getEdit(sig);
    setEdits((prev) => ({
      ...prev,
      [sig.id]: { ...cur, [field]: val },
    }));
  };

  const handleGenerate = async () => {
    setGenerating(true);
    await generateLiveSignal(selectedUnderlying, 15);
    setGenerating(false);
  };

  const handleApprove = (sig: AutoSignal) => {
    const e = getEdit(sig);
    const res = approveAutoSignal(sig.id, {
      entryPrice: Number(e.entryPrice) > 0 ? Number(e.entryPrice) : sig.entryPrice,
      stopLoss: Number(e.stopLoss) > 0 ? Number(e.stopLoss) : sig.stopLoss,
      target: Number(e.target) > 0 ? Number(e.target) : sig.target,
      lots: Math.max(1, Math.round(Number(e.lots) || sig.lots)),
    });
    if (!res.ok) {
      pushToast(res.error ?? 'Signal blocked by risk limit', 'loss');
      return;
    }
    setSignalInboxOpen(false);
    navigate(`/instrument/${encodeURIComponent(sig.underlying)}`);
  };

  const pendingCount = autoSignals.filter((s) => s.status === 'PENDING').length;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75">
      <div className="w-full max-w-[430px] max-h-[90vh] flex flex-col rounded-t-2xl bg-[#13171F] border-t border-x border-[#2A313C] animate-sheet-up pb-safe">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#2A313C] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-[#14B8A6]/15 border border-[#14B8A6]/40 flex items-center justify-center text-[#14B8A6]">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-bold text-white">Live Signals</h2>
                <Badge tone="paper">PAPER</Badge>
                {pendingCount > 0 && <Badge tone="gain">{pendingCount} LIVE</Badge>}
              </div>
              <p className="text-[10px] text-[#94A3B8]">
                Trades today: {risk.tradesToday}/{risk.maxTradesPerDay} · Telegram:{' '}
                <span className={integrationStatus.telegramConfigured ? 'text-[#22C55E]' : 'text-[#F59E0B]'}>
                  {integrationStatus.telegramConfigured ? 'Connected' : 'In-App Only'}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSignalInboxOpen(false)}
            aria-label="Close signals inbox"
            className="w-11 h-11 rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Auto-Signal Generator Bar */}
        <div className="px-3.5 py-3 bg-[#1A1F27] border-b border-[#2A313C] space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {SIGNAL_INDICES.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => setSelectedUnderlying(sym)}
                className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold border shrink-0 cursor-pointer ${
                  selectedUnderlying === sym
                    ? 'bg-[#14B8A6] text-[#0F1217] border-[#14B8A6]'
                    : 'bg-[#0F1217] text-[#94A3B8] border-[#2A313C]'
                }`}
              >
                {sym}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="w-full min-h-[44px] rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#052E16] text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            {generating
              ? `Scanning ${selectedUnderlying}...`
              : `Find 15-Pt Option Signal (${selectedUnderlying} · 2 Lots)`}
          </button>
        </div>

        {/* Signal Feed */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {autoSignals.length === 0 ? (
            <EmptyState
              title="No live signals yet"
              description="Tap the green button above to scan NIFTY 50, BANKNIFTY, CRUDEOIL, or NATURALGAS for a 2-lot, +15 pt setup with auto Stop-Loss."
              icon={<Send className="w-5 h-5" />}
            />
          ) : (
            autoSignals.map((sig) => {
              const e = getEdit(sig);
              const isPending = sig.status === 'PENDING';
              const isApproved = sig.status === 'APPROVED';
              const profitEst =
                (Number(e.target) - Number(e.entryPrice)) *
                Math.max(1, Number(e.lots) || sig.lots) *
                sig.lotSize;

              return (
                <div
                  key={sig.id}
                  className={`p-3.5 rounded-xl border space-y-2.5 ${
                    isPending
                      ? sig.optionType === 'CE'
                        ? 'bg-[#22C55E]/8 border-[#22C55E]/45'
                        : 'bg-[#EF4444]/8 border-[#EF4444]/45'
                      : 'bg-[#1A1F27] border-[#2A313C]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge tone={sig.optionType === 'CE' ? 'gain' : 'loss'}>
                          BUY NOW · {sig.optionType}
                        </Badge>
                        <span className="text-sm font-extrabold text-white">
                          {sig.optionSymbol}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#CBD5E1] mt-1">{sig.reason}</p>
                      <p className="text-[10px] text-[#64748B] mt-0.5">
                        {formatIST(sig.createdAt)} · Confidence {sig.confidence}% · Lot {sig.lotSize} · Telegram:{' '}
                        {sig.telegramStatus === 'SENT'
                          ? 'Sent ✓'
                          : sig.telegramStatus === 'NOT_CONFIGURED'
                            ? 'Not configured on server'
                            : sig.telegramStatus}
                      </p>
                    </div>
                    <Badge
                      tone={
                        isApproved ? 'gain' : sig.status === 'DISMISSED' ? 'neutral' : 'warning'
                      }
                    >
                      {sig.status}
                    </Badge>
                  </div>

                  {/* Editable Entry / Stop-Loss / Target / Lots */}
                  <div className="grid grid-cols-4 gap-1.5">
                    <label className="block">
                      <span className="text-[9px] uppercase text-[#94A3B8] font-semibold">
                        Limit ₹
                      </span>
                      <input
                        type="number"
                        step={0.5}
                        disabled={!isPending}
                        value={e.entryPrice}
                        onChange={(ev) => setField(sig, 'entryPrice', ev.target.value)}
                        className="mt-0.5 w-full min-h-[38px] px-1.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-[11px] font-bold text-white tabular-nums disabled:opacity-60"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[9px] uppercase text-[#FCA5A5] font-semibold">
                        Stop-Loss
                      </span>
                      <input
                        type="number"
                        step={0.5}
                        disabled={!isPending}
                        value={e.stopLoss}
                        onChange={(ev) => setField(sig, 'stopLoss', ev.target.value)}
                        className="mt-0.5 w-full min-h-[38px] px-1.5 rounded-lg bg-[#0F1217] border border-[#EF4444]/40 text-[11px] font-bold text-[#FCA5A5] tabular-nums disabled:opacity-60"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[9px] uppercase text-[#4ADE80] font-semibold">
                        Target ₹
                      </span>
                      <input
                        type="number"
                        step={0.5}
                        disabled={!isPending}
                        value={e.target}
                        onChange={(ev) => setField(sig, 'target', ev.target.value)}
                        className="mt-0.5 w-full min-h-[38px] px-1.5 rounded-lg bg-[#0F1217] border border-[#22C55E]/40 text-[11px] font-bold text-[#4ADE80] tabular-nums disabled:opacity-60"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[9px] uppercase text-[#94A3B8] font-semibold">
                        Lots
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        disabled={!isPending}
                        value={e.lots}
                        onChange={(ev) => setField(sig, 'lots', ev.target.value)}
                        className="mt-0.5 w-full min-h-[38px] px-1.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-[11px] font-bold text-white tabular-nums disabled:opacity-60"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#CBD5E1] tabular-nums">
                    <span>
                      Qty: {Math.max(1, Number(e.lots) || sig.lots) * sig.lotSize}
                    </span>
                    <span>
                      Est. Target P&L:{' '}
                      <strong className={profitEst >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
                        {formatINR(profitEst, { decimals: 0, showSign: true })}
                      </strong>
                    </span>
                  </div>

                  {isPending ? (
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleApprove(sig)}
                        className="col-span-2 min-h-[44px] rounded-xl bg-[#22C55E] text-[#052E16] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Approve & Plot
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissAutoSignal(sig.id)}
                        className="min-h-[44px] rounded-xl bg-[#252C38] border border-[#2A313C] text-xs font-semibold text-[#FCA5A5] flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        Skip
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSignalInboxOpen(false);
                        navigate(`/instrument/${encodeURIComponent(sig.underlying)}`);
                      }}
                      className="w-full min-h-[40px] rounded-lg bg-[#252C38] border border-[#2A313C] text-xs font-semibold text-[#14B8A6] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LineChart className="w-3.5 h-3.5" />
                      Open {sig.underlying} Chart
                    </button>
                  )}
                </div>
              );
            })
          )}
          <p className="text-[10px] text-[#64748B] text-center">
            Approving places a simulated paper order and draws Long/Short SL &amp; Target boxes on the chart. Not financial advice.
          </p>
        </div>
      </div>
    </div>
  );
};
