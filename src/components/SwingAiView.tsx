import {
  Activity,
  CandlestickChart,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import React, {useState} from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {MonthlyProfitPrediction, SwingStockSignal} from '../types/terminal';
import {HonestyBadge, formatINR, formatSignedINR} from './ui/Badges';

interface SwingAiViewProps {
  swingSignals: SwingStockSignal[];
  monthlyPrediction: MonthlyProfitPrediction | null;
  telegramConfigured: boolean;
  onGenerateSwing: () => Promise<void>;
  onApproveSwing: (id: string, qty?: number) => Promise<void>;
  onDismissSwing: (id: string) => Promise<void>;
  onCloseSwing: (id: string) => Promise<void>;
  onRefreshPrediction: () => Promise<void>;
  onOpenSwingChart: (signal: SwingStockSignal) => void;
}

export const SwingAiView: React.FC<SwingAiViewProps> = ({
  swingSignals,
  monthlyPrediction,
  telegramConfigured,
  onGenerateSwing,
  onApproveSwing,
  onDismissSwing,
  onCloseSwing,
  onRefreshPrediction,
  onOpenSwingChart,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'HISTORY'>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [forecasting, setForecasting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const pendingCount = swingSignals.filter((s) => s.status === 'PENDING').length;
  const approvedCount = swingSignals.filter((s) => s.status === 'APPROVED').length;
  const historyCount = swingSignals.filter((s) => s.status === 'CLOSED' || s.status === 'DISMISSED').length;

  const filtered = swingSignals.filter((s) => {
    if (filter === 'PENDING') return s.status === 'PENDING';
    if (filter === 'APPROVED') return s.status === 'APPROVED';
    if (filter === 'HISTORY') return s.status === 'CLOSED' || s.status === 'DISMISSED';
    return true;
  });

  const handleScan = async () => {
    setScanning(true);
    setActionError(null);
    try {
      await onGenerateSwing();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to generate swing alert.');
    } finally {
      setScanning(false);
    }
  };

  const handleForecast = async () => {
    setForecasting(true);
    setActionError(null);
    try {
      await onRefreshPrediction();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to refresh AI forecast.');
    } finally {
      setForecasting(false);
    }
  };

  const runRowAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5 w-full min-w-0">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-lg sm:text-xl font-semibold text-white">
              JARVIS APEX Swing AI &amp; Monthly Profit Intelligence
            </h1>
            {monthlyPrediction && <HonestyBadge badge={monthlyPrediction.badge} compact />}
          </div>
          <p className="text-[11px] sm:text-xs text-slate-400">
            Automated swing stock buy alerts · Live position analysis · Inline charts · AI monthly return projections
            {telegramConfigured ? ' · Telegram mirroring ON' : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            onClick={handleForecast}
            disabled={forecasting}
            className="flex-1 sm:flex-none rounded-xl border border-[#3B82F6]/45 bg-[#3B82F6]/15 px-3 py-2 text-xs font-semibold text-[#60A5FA] hover:bg-[#3B82F6]/25 disabled:opacity-45 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${forecasting ? 'animate-spin' : ''}`} />
            {forecasting ? 'Forecasting...' : 'Refresh AI Forecast'}
          </button>
          <button
            onClick={handleScan}
            disabled={scanning}
            className="btn-glow-green flex-1 sm:flex-none rounded-xl bg-[#00C087] px-3.5 py-2 text-xs font-bold text-[#051410] hover:bg-[#00d696] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {scanning ? 'Scanning NSE...' : 'Generate Swing Alert'}
          </button>
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
          {actionError}
        </div>
      )}

      {/* AI Monthly Profit Prediction Intelligence Panel */}
      {monthlyPrediction && (
        <div className="rounded-2xl border border-[#1E222D] bg-[#131722] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#00C087]" />
              <h2 className="font-display text-sm sm:text-base font-semibold text-white">
                AI Monthly Profit Prediction (Next 30 Days)
              </h2>
            </div>
            <span className="font-mono text-[10px] text-slate-400">
              Engine: {monthlyPrediction.provider} · Updated{' '}
              {new Date(monthlyPrediction.generatedAt).toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>

          {/* 3 Scenario KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
            <div className="rounded-xl border border-[#1E222D] bg-[#0B0E14] p-3.5">
              <div className="text-[11px] text-slate-400">Conservative Case</div>
              <div
                className={`mt-1 font-mono text-lg sm:text-xl font-bold tabular-nums ${
                  monthlyPrediction.conservativeInr >= 0 ? 'text-amber-300' : 'text-[#FF4D4F]'
                }`}
              >
                {formatSignedINR(monthlyPrediction.conservativeInr, 0)}
              </div>
              <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                {monthlyPrediction.conservativePct >= 0 ? '+' : ''}
                {monthlyPrediction.conservativePct}% of virtual capital
              </div>
            </div>
            <div className="rounded-xl border border-[#00C087]/40 bg-[#00C087]/8 p-3.5">
              <div className="text-[11px] text-[#00C087] font-semibold">Base Expected Projection</div>
              <div
                className={`mt-1 font-mono text-xl sm:text-2xl font-bold tabular-nums ${
                  monthlyPrediction.baseInr >= 0 ? 'text-[#00C087]' : 'text-[#FF4D4F]'
                }`}
              >
                {formatSignedINR(monthlyPrediction.baseInr, 0)}
              </div>
              <div className="text-[11px] font-mono text-emerald-300/90 tabular-nums">
                {monthlyPrediction.basePct >= 0 ? '+' : ''}
                {monthlyPrediction.basePct}% · ~{monthlyPrediction.expectedTradesPerMonth} swing setups
              </div>
            </div>
            <div className="rounded-xl border border-[#3B82F6]/35 bg-[#3B82F6]/8 p-3.5">
              <div className="text-[11px] text-[#60A5FA] font-semibold">Optimistic Trend Case</div>
              <div className="mt-1 font-mono text-lg sm:text-xl font-bold tabular-nums text-[#60A5FA]">
                {formatSignedINR(monthlyPrediction.optimisticInr, 0)}
              </div>
              <div className="text-[11px] font-mono text-sky-300/80 tabular-nums">
                +{monthlyPrediction.optimisticPct}% if trending breadth holds
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            {/* Bar Chart */}
            <div className="lg:col-span-7 h-52 sm:h-56 w-full rounded-xl border border-[#1E222D] bg-[#0B0E14] p-2.5">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyPrediction.monthlyBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E222D" />
                  <XAxis dataKey="label" tick={{fill: '#94A3B8', fontSize: 11}} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{fill: '#94A3B8', fontSize: 10}}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#131722',
                      borderColor: '#1E222D',
                      borderRadius: 10,
                      fontSize: 11,
                    }}
                    formatter={(val: unknown) => formatSignedINR(Number(val), 0)}
                  />
                  <Legend wrapperStyle={{fontSize: 11}} />
                  <Bar dataKey="conservative" name="Conservative" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="base" name="Base Case" fill="#00C087" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="optimistic" name="Optimistic" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Intelligence Summary & Assumptions */}
            <div className="lg:col-span-5 space-y-2.5 text-xs">
              <p className="text-slate-200 leading-relaxed">{monthlyPrediction.rationale}</p>
              <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] p-2">
                  <div className="text-[10px] text-slate-500 font-sans">Win Rate Assumed</div>
                  <div className="text-white font-semibold">{monthlyPrediction.projectedWinRatePct}%</div>
                </div>
                <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] p-2">
                  <div className="text-[10px] text-slate-500 font-sans">Avg Risk : Reward</div>
                  <div className="text-[#00C087] font-semibold">1 : {monthlyPrediction.avgRiskReward}</div>
                </div>
                <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] p-2">
                  <div className="text-[10px] text-slate-500 font-sans">Active Swing Cap</div>
                  <div className="text-sky-300 font-semibold">{formatINR(monthlyPrediction.activeSwingCapitalInr, 0)}</div>
                </div>
                <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] p-2">
                  <div className="text-[10px] text-slate-500 font-sans">Model Capital Base</div>
                  <div className="text-slate-200 font-semibold">{formatINR(monthlyPrediction.capitalAllocatedInr, 0)}</div>
                </div>
              </div>
              <ul className="space-y-1 text-[11px] text-slate-400">
                {monthlyPrediction.factors.map((f) => (
                  <li key={f}>• {f}</li>
                ))}
              </ul>
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-200">
                {monthlyPrediction.disclaimer}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-xl border border-[#1E222D] bg-[#131722] p-1 w-full sm:w-auto">
          {[
            {id: 'ALL' as const, label: `All (${swingSignals.length})`},
            {id: 'PENDING' as const, label: `Pending (${pendingCount})`},
            {id: 'APPROVED' as const, label: `Active (${approvedCount})`},
            {id: 'HISTORY' as const, label: `History (${historyCount})`},
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={`flex-1 sm:flex-none rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition ${
                filter === t.id
                  ? 'bg-[#5D20D3] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-slate-400">
          Tap <strong className="text-slate-200">View Chart</strong> on any stock for candlestick &amp; live Position Now Analysis
        </span>
      </div>

      {/* Swing Stock Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#1E222D] bg-[#131722] py-12 text-center text-xs text-slate-500">
          No swing stock alerts in this tab. Click <strong>Generate Swing Alert</strong> above to scan a fresh NSE setup.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {filtered.map((sig) => {
            const pa = sig.positionAnalysis;
            const isBusy = busyId === sig.id;
            return (
              <div
                key={sig.id}
                className="rounded-2xl border border-[#1E222D] bg-[#131722] p-4 space-y-3 min-w-0 overflow-hidden"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-sm font-bold text-white">{sig.symbol}</span>
                      <span className="rounded bg-[#00C087]/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#00C087]">
                        BUY SWING
                      </span>
                      <HonestyBadge badge={sig.badge} compact />
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                      {sig.companyName} · {sig.sector} · {sig.holdingDays}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-sm font-bold text-white">{formatINR(sig.currentPrice)}</div>
                    <div className={`text-[10px] font-semibold ${pa.unrealizedPct >= 0 ? 'text-[#00C087]' : 'text-[#FF4D4F]'}`}>
                      {pa.unrealizedPct >= 0 ? '+' : ''}
                      {pa.unrealizedPct}% vs entry
                    </div>
                  </div>
                </div>

                {/* Price Metrics */}
                <div className="grid grid-cols-4 gap-1.5 text-center font-mono text-[10px] sm:text-[11px] tabular-nums">
                  <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] py-1.5 px-1">
                    <div className="text-[9px] text-slate-500">Entry</div>
                    <div className="text-slate-100 font-semibold truncate">{formatINR(sig.entryPrice)}</div>
                  </div>
                  <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] py-1.5 px-1">
                    <div className="text-[9px] text-[#FF4D4F]">SL</div>
                    <div className="text-rose-300 font-semibold truncate">{formatINR(sig.stopLoss)}</div>
                  </div>
                  <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] py-1.5 px-1">
                    <div className="text-[9px] text-[#00C087]">Target</div>
                    <div className="text-emerald-300 font-semibold truncate">{formatINR(sig.target)}</div>
                  </div>
                  <div className="rounded-lg border border-[#1E222D] bg-[#0B0E14] py-1.5 px-1">
                    <div className="text-[9px] text-sky-400">Gain</div>
                    <div className="text-sky-300 font-semibold truncate">+{sig.expectedGainPct}%</div>
                  </div>
                </div>

                {/* Position Now Analysis Strip */}
                <div className="rounded-xl border border-[#1E222D] bg-[#0B0E14] p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-200">
                      <Activity className="h-3 w-3 text-[#3B82F6]" />
                      Position Now: {pa.recommendation.replace('_', ' ')}
                    </span>
                    <span className="font-mono text-slate-400">
                      Score {sig.score}/100 · Conf {sig.confidence}% · R:R 1:{sig.riskReward}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">{pa.summary}</p>
                  {sig.status === 'APPROVED' && (
                    <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-[#1E222D]">
                      <span className="text-slate-400">{sig.qty} shares ({formatINR(sig.capitalRequired, 0)})</span>
                      <span className={pa.unrealizedPnl >= 0 ? 'text-[#00C087] font-bold' : 'text-[#FF4D4F] font-bold'}>
                        Live P&amp;L: {formatSignedINR(pa.unrealizedPnl)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => onOpenSwingChart(sig)}
                    className="flex-1 min-w-[110px] h-9 rounded-lg border border-[#3B82F6]/45 bg-[#3B82F6]/15 px-2.5 text-[11px] font-semibold text-[#60A5FA] hover:bg-[#3B82F6]/25 inline-flex items-center justify-center gap-1.5"
                  >
                    <CandlestickChart className="h-3.5 w-3.5" /> View Chart
                  </button>
                  {sig.status === 'PENDING' && (
                    <>
                      <button
                        disabled={isBusy}
                        onClick={() => runRowAction(sig.id, () => onApproveSwing(sig.id))}
                        className="btn-glow-green flex-1 min-w-[120px] h-9 rounded-lg bg-[#00C087] px-2.5 text-[11px] font-bold text-[#051410] hover:bg-[#00d696] disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Buy
                      </button>
                      <button
                        disabled={isBusy}
                        onClick={() => runRowAction(sig.id, () => onDismissSwing(sig.id))}
                        className="h-9 rounded-lg border border-[#1E222D] bg-[#0B0E14] px-3 text-[11px] font-medium text-slate-300 hover:border-rose-500/60 hover:text-rose-300 disabled:opacity-40 inline-flex items-center justify-center gap-1"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Not Interested
                      </button>
                    </>
                  )}
                  {sig.status === 'APPROVED' && (
                    <button
                      disabled={isBusy}
                      onClick={() => runRowAction(sig.id, () => onCloseSwing(sig.id))}
                      className="flex-1 min-w-[110px] h-9 rounded-lg border border-rose-500/45 bg-rose-500/15 px-2.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-40"
                    >
                      Close &amp; Book P&amp;L
                    </button>
                  )}
                  {(sig.status === 'CLOSED' || sig.status === 'DISMISSED') && (
                    <span className="h-9 inline-flex items-center px-2.5 font-mono text-[10px] text-slate-400">
                      {sig.status === 'DISMISSED'
                        ? 'MARKED NOT INTERESTED'
                        : `CLOSED ${sig.realizedPnl !== null ? formatSignedINR(sig.realizedPnl) : ''}`}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
