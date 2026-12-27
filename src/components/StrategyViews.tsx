import {CheckCircle2, RefreshCw, Sparkles, XCircle} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {apiRequest} from '../lib/api';
import type {
  AccountState,
  ApexEvaluation,
  InstrumentId,
  MarketOverview,
  MorningConfirmationRecord,
  OvernightReport,
  PaperOrder,
  Position,
  RiskRulesConfig,
  TradeProposal,
} from '../types/terminal';
import {GateStatusText, HonestyBadge, formatINR, formatNum, formatSignedINR} from './ui/Badges';

/* 6. JARVIS INTELLIGENCE (Overnight + Morning Confirmation + Dash AI Rule Guardrail Box) */
export const IntelligenceView: React.FC<{
  market: MarketOverview;
  overnightReport: OvernightReport | null;
  morningLogs: MorningConfirmationRecord[];
  rules: RiskRulesConfig;
  onRefresh: () => Promise<void>;
}> = ({market, overnightReport, morningLogs, rules, onRefresh}) => {
  const [generating, setGenerating] = useState(false);
  const [dashText, setDashText] = useState('');
  const [dashPreview, setDashPreview] = useState<{
    provider: string;
    summary: string;
    patch: Record<string, unknown>;
    rejectedAttempts: string[];
    constraintJson: Record<string, unknown>;
  } | null>(null);
  const [dashBusy, setDashBusy] = useState(false);
  const [dashMsg, setDashMsg] = useState<string | null>(null);

  const [mornPredicted, setMornPredicted] = useState('GAP_UP: Wait for 15m ORB breakout above VWAP');
  const [mornActual, setMornActual] = useState('Opened +0.28% and confirmed EMA ribbon');
  const [mornMatch, setMornMatch] = useState<'MATCH' | 'PARTIAL' | 'MISMATCH'>('MATCH');

  const handleGenerateOvernight = async () => {
    setGenerating(true);
    try {
      await apiRequest('/api/intelligence/overnight', {method: 'POST'});
      await onRefresh();
    } finally {
      setGenerating(false);
    }
  };

  const handleParseDash = async () => {
    if (!dashText.trim()) return;
    setDashBusy(true);
    setDashMsg(null);
    try {
      const res = await apiRequest<typeof dashPreview>('/api/risk/dash-parse', {
        method: 'POST',
        body: JSON.stringify({text: dashText}),
      });
      setDashPreview(res);
    } catch (err) {
      setDashMsg(err instanceof Error ? err.message : 'Parse failed.');
    } finally {
      setDashBusy(false);
    }
  };

  const handleApplyDash = async () => {
    if (!dashPreview) return;
    setDashBusy(true);
    try {
      await apiRequest('/api/risk/dash-apply', {
        method: 'POST',
        body: JSON.stringify({
          naturalText: dashText,
          patch: dashPreview.patch,
          constraintJson: dashPreview.constraintJson,
        }),
      });
      setDashMsg('Validated rule applied to deterministic Risk Supervisor and logged to SHA-256 audit chain.');
      setDashPreview(null);
      setDashText('');
      await onRefresh();
    } catch (err) {
      setDashMsg(err instanceof Error ? err.message : 'Apply failed.');
    } finally {
      setDashBusy(false);
    }
  };

  const handleLogMorning = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/intelligence/morning-log', {
      method: 'POST',
      body: JSON.stringify({
        predictedScenario: mornPredicted,
        actualOpening: mornActual,
        orbConfirmed: market.feedMode === 'REPLAY_SIMULATOR',
        vwapAligned: market.regime === 'TRENDING_BULL' || market.regime === 'TRENDING_BEAR',
        emaAligned: market.regime === 'TRENDING_BULL' || market.regime === 'TRENDING_BEAR',
        vixOk: (market.indiaVix ?? 99) <= 21,
        optionLiquidityOk: market.feedMode === 'REPLAY_SIMULATOR',
        outcomeMatch: mornMatch,
        notes: `Logged during ${market.regime} (${market.badge}).`,
      }),
    });
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-100">JARVIS Intelligence</h1>
          <p className="text-xs text-slate-400">
            Overnight research · Morning opening confirmation · Dash AI natural-language rule guardrails
          </p>
        </div>
        <div className="flex items-center gap-2">
          <HonestyBadge badge={market.badge} />
          <button
            onClick={handleGenerateOvernight}
            disabled={generating}
            className="btn-glow-violet btn-sheen rounded-xl bg-[#6C3DF4] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#5B2EE5] disabled:opacity-50"
          >
            {generating ? 'Generating...' : 'Generate Overnight Report'}
          </button>
        </div>
      </div>

      {/* Dash AI Natural-Language Rule Guardrail Box */}
      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              Dash AI Natural-Language Rule Guardrail Box
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Converts plain-English rules into validated JSON constraints clamped to hard risk ceilings (₹500 max risk, 3 trades/day, ₹2,200 daily loss).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            'Block if VIX > 18',
            'Max 2 consecutive losses',
            'MCX EIA Blackout ON',
            'Lock profit at ₹1,500 realized',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setDashText(preset)}
              className="rounded-lg border border-[#1E222D] bg-[#0B0E14] px-2.5 py-1 text-[10px] font-medium text-slate-300 hover:border-[#5D20D3] hover:text-white transition"
            >
              {preset}
            </button>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={dashText}
            onChange={(e) => setDashText(e.target.value)}
            placeholder="e.g., Limit max 2 trades, risk per trade 350, require ADX above 25 and spread below 0.12"
            className="flex-1 rounded-lg border border-[#1F2937] bg-[#0B0F17] px-3 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            onClick={handleParseDash}
            disabled={dashBusy || dashText.trim().length < 3}
            className="btn-glow-green rounded-xl border border-[#00C896]/40 bg-[#00C896]/15 px-4 py-2.5 text-xs font-semibold text-[#00C896] hover:bg-[#00C896]/25 disabled:opacity-40 whitespace-nowrap"
          >
            {dashBusy ? 'Validating...' : 'Parse to JSON Rule'}
          </button>
        </div>

        {dashPreview && (
          <div className="rounded-lg border border-[#1F2937] bg-[#0B0F17] p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-200">{dashPreview.summary}</span>
              <span className="font-mono text-[10px] text-slate-400">Provider: {dashPreview.provider}</span>
            </div>
            {dashPreview.rejectedAttempts.length > 0 && (
              <div className="rounded border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                {dashPreview.rejectedAttempts.join(' · ')}
              </div>
            )}
            <pre className="overflow-x-auto rounded bg-[#111827] p-2.5 font-mono text-[11px] text-emerald-300 border border-[#1F2937]">
              {JSON.stringify(dashPreview.constraintJson, null, 2)}
            </pre>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDashPreview(null)}
                className="rounded-md border border-[#1F2937] px-3 py-1.5 text-xs text-slate-400 hover:text-slate-100"
              >
                Discard
              </button>
              <button
                onClick={handleApplyDash}
                className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Apply Guardrail Rule
              </button>
            </div>
          </div>
        )}
        {dashMsg && <p className="text-xs text-emerald-400">{dashMsg}</p>}
        {rules.customRules.length > 0 && (
          <div className="border-t border-[#1F2937] pt-3 space-y-1.5">
            <div className="text-[11px] text-slate-400">Active Custom Dash AI Guardrails ({rules.customRules.length})</div>
            {rules.customRules.slice(0, 4).map((r) => (
              <div key={r.id} className="text-xs text-slate-300 flex items-center justify-between gap-2">
                <span className="truncate">• {r.naturalText}</span>
                <span className="font-mono text-[10px] text-emerald-400 shrink-0">ACTIVE</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Overnight Report */}
      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-100">Overnight Next-Session Intelligence Report</h2>
          {overnightReport && (
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span>{overnightReport.gapScenario}</span>
              <span aria-hidden="true">·</span>
              <span>Confidence {overnightReport.confidenceScore}%</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{overnightReport.provider}</span>
            </div>
          )}
        </div>
        {!overnightReport ? (
          <p className="text-xs text-slate-500">
            No overnight report generated yet. Click <strong>Generate Overnight Report</strong> above to analyze global cues, S/R levels, event risks, and missing data flags.
          </p>
        ) : (
          <div className="space-y-3 text-xs">
            <p className="text-slate-200 leading-relaxed">{overnightReport.summary}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#1F2937]">
              <div>
                <div className="text-[11px] text-emerald-400 font-medium mb-1">CE Activation Trigger</div>
                <p className="text-slate-300">{overnightReport.ceTrigger}</p>
              </div>
              <div>
                <div className="text-[11px] text-rose-400 font-medium mb-1">PE Activation Trigger</div>
                <p className="text-slate-300">{overnightReport.peTrigger}</p>
              </div>
            </div>
            {overnightReport.missingDataFlags.length > 0 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                Missing / Unverified Data: {overnightReport.missingDataFlags.join(' · ')}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Morning Confirmation Tracker */}
      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-5 space-y-4">
        <h2 className="font-display text-sm font-semibold text-slate-100">Morning First-Trade Confirmation &amp; Accuracy Log</h2>
        <form onSubmit={handleLogMorning} className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <input
            value={mornPredicted}
            onChange={(e) => setMornPredicted(e.target.value)}
            placeholder="Predicted scenario"
            className="rounded-lg border border-[#1F2937] bg-[#0B0F17] px-3 py-2 text-xs text-slate-100"
          />
          <input
            value={mornActual}
            onChange={(e) => setMornActual(e.target.value)}
            placeholder="Actual opening behavior"
            className="rounded-lg border border-[#1F2937] bg-[#0B0F17] px-3 py-2 text-xs text-slate-100"
          />
          <select
            value={mornMatch}
            onChange={(e) => setMornMatch(e.target.value as 'MATCH' | 'PARTIAL' | 'MISMATCH')}
            className="rounded-lg border border-[#1F2937] bg-[#0B0F17] px-3 py-2 text-xs text-slate-100"
          >
            <option value="MATCH">MATCH</option>
            <option value="PARTIAL">PARTIAL</option>
            <option value="MISMATCH">MISMATCH</option>
          </select>
          <button type="submit" className="rounded-lg bg-[#151D2E] border border-[#1F2937] px-3 py-2 text-xs font-semibold text-emerald-400 hover:border-emerald-500">
            Log Confirmation
          </button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1F2937] text-slate-400">
              <tr>
                <th className="py-2 pr-3 font-medium">Date</th>
                <th className="py-2 pr-3 font-medium">Predicted</th>
                <th className="py-2 pr-3 font-medium">Actual Opening</th>
                <th className="py-2 pr-3 font-medium">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937]">
              {morningLogs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 pr-3 font-mono text-slate-400 whitespace-nowrap">{l.date}</td>
                  <td className="py-2.5 pr-3 text-slate-200">{l.predictedScenario}</td>
                  <td className="py-2.5 pr-3 text-slate-300">{l.actualOpening}</td>
                  <td className={`py-2.5 font-mono text-[11px] font-semibold ${
                    l.outcomeMatch === 'MATCH' ? 'text-emerald-400' : l.outcomeMatch === 'MISMATCH' ? 'text-rose-400' : 'text-amber-300'
                  }`}>
                    {l.outcomeMatch}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* 7. APEX ULTRA (Live 15-Gate Matrix + Bolt/Zing AI Setup Cards with Two-Tier Timers) */
export const ApexUltraView: React.FC<{
  market: MarketOverview;
  evaluations: Record<InstrumentId, ApexEvaluation>;
  proposals: TradeProposal[];
  activeInstrument: InstrumentId;
  onSelectInstrument: (id: InstrumentId) => void;
  onRefresh: () => Promise<void>;
}> = ({market, evaluations, proposals, activeInstrument, onSelectInstrument, onRefresh}) => {
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [gateFilter, setGateFilter] = useState<'ALL' | 'PASS' | 'FAIL' | 'WARNING' | 'DATA_UNAVAILABLE'>('ALL');
  const [msg, setMsg] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const ev = evaluations[activeInstrument];
  const snap = market.instruments[activeInstrument];

  const handleGenerateProposal = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await apiRequest('/api/proposals', {
        method: 'POST',
        body: JSON.stringify({instrumentId: activeInstrument}),
      });
      setMsg({type: 'ok', text: `Proposal created with 60s TTL & 20s Gate 15 Fibonacci window.`});
      await onRefresh();
    } catch (err) {
      setMsg({type: 'err', text: err instanceof Error ? err.message : 'Proposal blocked.'});
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async (id: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await apiRequest(`/api/proposals/${id}/approve`, {method: 'POST'});
      setMsg({type: 'ok', text: 'Pre-fill revalidation passed. Paper order executed!'});
      await onRefresh();
    } catch (err) {
      setMsg({type: 'err', text: err instanceof Error ? err.message : 'Approval rejected.'});
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (id: string) => {
    await apiRequest(`/api/proposals/${id}/reject`, {method: 'POST'});
    await onRefresh();
  };

  const activeProposals = proposals.filter((p) => p.status === 'PENDING');
  const filteredGates = gateFilter === 'ALL'
    ? ev.gates
    : ev.gates.filter((g) => g.status === gateFilter);

  const renderRing = (remaining: number, total: number, label: string, color: string) => {
    const r = 16;
    const c = 2 * Math.PI * r;
    const frac = Math.max(0, Math.min(1, remaining / Math.max(total, 1)));
    return (
      <div className="flex flex-col items-center">
        <svg width="40" height="40" viewBox="0 0 40 40" className="-rotate-90">
          <circle cx="20" cy="20" r={r} fill="none" stroke="#1E222D" strokeWidth="3" />
          <circle
            cx="20"
            cy="20"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="3"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - frac)}
            strokeLinecap="round"
          />
        </svg>
        <span className="-mt-[27px] font-mono text-[9px] font-bold text-white tabular-nums">{remaining}s</span>
        <span className="mt-[13px] text-[9px] font-mono text-slate-400">{label}</span>
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5 w-full min-w-0 max-w-full overflow-x-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
        <div className="min-w-0">
          <h1 className="font-display text-lg sm:text-xl font-semibold text-slate-100">APEX ULTRA — 15-Gate Matrix</h1>
          <p className="text-[11px] sm:text-xs text-slate-400">Fail-closed evaluation · Score ≥ 88 · Prob ≥ 70% · Two-tier 60s / 20s Fib timers</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
          <HonestyBadge badge={ev.badge} compact />
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-lg border border-[#1F2937] bg-[#111827] p-1 w-full sm:w-auto">
            {(['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL'] as InstrumentId[]).map((id) => (
              <button
                key={id}
                onClick={() => onSelectInstrument(id)}
                className={`flex-1 sm:flex-none rounded-md px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium transition whitespace-nowrap ${
                  activeInstrument === id ? 'bg-[#151D2E] text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {id === 'BANKNIFTY' ? 'BANKN' : id === 'CRUDEOIL' ? 'CRUDE' : id}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Score & Action Summary */}
      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-3.5 sm:p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3.5 sm:gap-4 w-full min-w-0 overflow-hidden">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-start sm:items-center gap-3.5 sm:gap-6 min-w-0">
          <div className="min-w-0">
            <div className="text-[11px] text-slate-400">Strategy Score</div>
            <div className={`font-mono text-xl sm:text-2xl font-bold tabular-nums ${ev.strategyScore >= 88 ? 'text-emerald-400' : 'text-slate-200'}`}>
              {ev.strategyScore}/100
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-400">Calibrated Prob</div>
            <div className={`font-mono text-xl sm:text-2xl font-bold tabular-nums ${ev.calibratedProbability >= 70 ? 'text-emerald-400' : 'text-slate-200'}`}>
              {ev.calibratedProbability}%
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 min-w-0">
            <div className="text-[11px] text-slate-400">Suggested Contract</div>
            <div className="font-mono text-sm font-semibold text-slate-100 mt-0.5 break-words">
              {ev.suggestedSymbol ?? 'NO TRADE'}
            </div>
            <div className="text-[11px] text-slate-400 tabular-nums break-words">
              {ev.suggestedEntry ? `Entry ${ev.suggestedEntry} · SL ${ev.suggestedSl} · TGT ${ev.suggestedTarget}` : ev.blockReasons[0]}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full xl:w-auto min-w-0">
          <button
            onClick={() => onRefresh()}
            title="Recalculate 15-Gate Matrix"
            className="h-9 px-3 rounded-xl border border-[#1E222D] bg-[#0B0E14] text-xs font-medium text-slate-200 hover:border-[#5D20D3] inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Recalc
          </button>
          <button
            disabled={!ev.eligibleForProposal || busy}
            onClick={handleGenerateProposal}
            className="btn-glow-violet btn-sheen flex-1 xl:flex-none min-w-0 rounded-xl bg-[#5D20D3] px-3 sm:px-4 py-2.5 text-[11px] sm:text-xs font-semibold text-white hover:bg-[#4F19B5] disabled:opacity-40 disabled:cursor-not-allowed text-center leading-tight"
          >
            {busy ? 'Generating...' : (
              <>
                <span className="sm:hidden">Generate AI Proposal</span>
                <span className="hidden sm:inline">Generate AI Proposal (BOTH_APPROVAL)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {msg && (
        <div className={`rounded-lg border px-3 py-2 text-xs break-words ${
          msg.type === 'ok' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
        }`}>
          {msg.text}
        </div>
      )}

      {/* Bolt/Zing-Style AI Setup Cards with Two-Tier Timers */}
      {activeProposals.length > 0 && (
        <div className="space-y-3 min-w-0">
          <h2 className="font-display text-sm font-semibold text-slate-100">Active AI Trade Proposal Cards</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4 min-w-0">
            {activeProposals.map((p) => {
              const ttlLeft = Math.max(0, Math.ceil((p.expiresAt - now) / 1000));
              const fibLeft = Math.max(0, Math.ceil((p.fibExpiresAt - now) / 1000));
              const isBull = p.side === 'CE' || p.side === 'LONG';
              return (
                <div key={p.id} className="rounded-xl border border-[#1F2937] bg-[#111827] p-3.5 sm:p-4 space-y-3 min-w-0 overflow-hidden">
                  <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className={`font-mono text-sm font-bold break-all ${isBull ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {p.symbol}
                        </span>
                        <HonestyBadge badge={p.badge} compact />
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums break-words">
                        Score {p.strategyScore}/100 · Prob {p.calibratedProbability}% · R:R 1:{p.riskReward} · Qty {p.qty}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                      {renderRing(ttlLeft, 60, 'TTL', ttlLeft > 15 ? '#3B82F6' : '#EB5B3C')}
                      {renderRing(fibLeft, 20, 'FIB', fibLeft > 0 ? '#F59E0B' : '#EB5B3C')}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-center font-mono text-[11px] sm:text-xs tabular-nums">
                    <div className="rounded bg-[#0B0F17] p-1.5 sm:p-2 border border-[#1F2937] min-w-0">
                      <div className="text-[9px] sm:text-[10px] text-slate-500">Fib Limit</div>
                      <div className="text-slate-100 font-semibold truncate">{formatINR(p.entryPrice)}</div>
                    </div>
                    <div className="rounded bg-[#0B0F17] p-1.5 sm:p-2 border border-[#1F2937] min-w-0">
                      <div className="text-[9px] sm:text-[10px] text-rose-400 truncate">SL (₹{Math.round(p.riskAmount)})</div>
                      <div className="text-rose-300 font-semibold truncate">{formatINR(p.stopLoss)}</div>
                    </div>
                    <div className="rounded bg-[#0B0F17] p-1.5 sm:p-2 border border-[#1F2937] min-w-0">
                      <div className="text-[9px] sm:text-[10px] text-emerald-400">Target</div>
                      <div className="text-emerald-300 font-semibold truncate">{formatINR(p.target)}</div>
                    </div>
                  </div>

                  {p.aiExplanation && (
                    <div className="rounded-lg bg-[#0B0F17] border border-[#1F2937] p-2.5 text-[11px] text-slate-300 space-y-1 min-w-0">
                      <div className="flex flex-wrap justify-between gap-1 text-slate-500 font-mono text-[10px]">
                        <span>AI Rationale ({p.aiExplanation.provider})</span>
                        <span>{p.aiExplanation.latencyMs}ms</span>
                      </div>
                      <p className="break-words">{p.aiExplanation.directionalRationale}</p>
                    </div>
                  )}

                  <div className="flex flex-wrap sm:flex-nowrap gap-2 min-w-0">
                    <button
                      disabled={busy || fibLeft === 0}
                      onClick={() => handleApprove(p.id)}
                      className="btn-glow-green btn-sheen flex-1 min-w-[140px] h-9 rounded-lg bg-[#00B889] px-2.5 text-[11px] sm:text-xs font-semibold text-[#051410] hover:bg-[#00CE9A] disabled:opacity-40 flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{fibLeft === 0 ? 'Fib Elapsed' : 'Approve & Execute'}</span>
                    </button>
                    <button
                      onClick={() => handleReject(p.id)}
                      className="h-9 rounded-lg border border-[#1F2937] bg-[#0B0F17] px-3 text-[11px] sm:text-xs font-medium text-slate-300 hover:border-rose-500 hover:text-rose-300 flex items-center justify-center gap-1 shrink-0"
                    >
                      <XCircle className="h-3.5 w-3.5 shrink-0" /> Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Gate 13 Heavyweights strip */}
      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-3.5 sm:p-4 overflow-hidden">
        <div className="text-xs font-medium text-slate-200 mb-2">
          Gate 13 Constituent Basket ({activeInstrument})
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {snap.heavyweights.map((h) => (
            <div key={h.symbol} className="rounded-lg border border-[#1F2937] bg-[#0B0F17] px-2.5 sm:px-3 py-2 flex items-center justify-between gap-1.5 min-w-0">
              <span className="font-mono font-semibold text-slate-200 truncate">{h.symbol}</span>
              <span className={`font-mono text-[10px] sm:text-[11px] tabular-nums shrink-0 ${
                snap.badge === 'UNAVAILABLE' ? 'text-slate-500' : h.aboveVwap ? 'text-emerald-400' : 'text-rose-400'
              }`}>
                {snap.badge === 'UNAVAILABLE' ? '—' : h.aboveVwap ? '> VWAP' : '< VWAP'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 15-Gate Matrix Table with Filter Pills */}
      <div className="rounded-xl border border-[#1E222D] bg-[#131722] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E222D] px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1">
            {(['ALL', 'PASS', 'FAIL', 'WARNING', 'DATA_UNAVAILABLE'] as const).map((st) => {
              const cnt = st === 'ALL' ? ev.gates.length : ev.gates.filter((g) => g.status === st).length;
              return (
                <button
                  key={st}
                  onClick={() => setGateFilter(st)}
                  className={`rounded-md px-2 py-1 text-[10px] font-mono font-semibold transition ${
                    gateFilter === st
                      ? 'bg-[#5D20D3] text-white'
                      : 'bg-[#0B0E14] text-slate-400 hover:text-white'
                  }`}
                >
                  {st === 'ALL' ? `ALL (${cnt})` : `${st.replace('_', ' ')} (${cnt})`}
                </button>
              );
            })}
          </div>
          <button
            onClick={() => onRefresh()}
            className="text-[10px] text-slate-400 hover:text-white inline-flex items-center gap-1"
          >
            <RefreshCw className="h-3 w-3" /> Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1E222D] text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Gate</th>
                <th className="px-4 py-2.5 font-medium">Observed</th>
                <th className="px-4 py-2.5 font-medium">Threshold</th>
                <th className="px-4 py-2.5 font-medium">Summary</th>
                <th className="px-4 py-2.5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222D]">
              {filteredGates.map((g) => (
                <tr key={g.gateNumber} className="hover:bg-[#151D2E]/50">
                  <td className="px-4 py-2.5 font-medium text-slate-100 whitespace-nowrap">
                    <span className="font-mono text-slate-500 mr-2">{String(g.gateNumber).padStart(2, '0')}</span>
                    {g.name}
                  </td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-slate-200 whitespace-nowrap">{g.observedValue}</td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-slate-400 whitespace-nowrap">{g.threshold}</td>
                  <td className="px-4 py-2.5 text-slate-300">{g.summary}</td>
                  <td className="px-4 py-2.5 text-right"><GateStatusText status={g.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* 8. POSITIONS */
export const PositionsView: React.FC<{
  positions: Position[];
  onClosePosition: (id: string, fraction: number) => Promise<void>;
  onKillSwitch: () => void;
}> = ({positions, onClosePosition, onKillSwitch}) => {
  const open = positions.filter((p) => p.status === 'OPEN');
  const closed = positions.filter((p) => p.status === 'CLOSED');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-100">Positions</h1>
          <p className="text-xs text-slate-400">Live MTM · Trailing SL · Partial (50%) &amp; Full Exit · Emergency Close</p>
        </div>
        <button
          onClick={onKillSwitch}
          className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
        >
          Emergency Close All (Kill Switch)
        </button>
      </div>

      <div className="rounded-xl border border-[#1F2937] bg-[#111827] overflow-hidden">
        <div className="border-b border-[#1F2937] px-4 py-3 text-sm font-semibold text-slate-100">
          Open Positions ({open.length})
        </div>
        {open.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-slate-500">No open positions right now.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1F2937] text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Contract</th>
                  <th className="px-4 py-2.5 font-medium text-right">Qty</th>
                  <th className="px-4 py-2.5 font-medium text-right">Entry / LTP</th>
                  <th className="px-4 py-2.5 font-medium text-right">Trailing SL / TGT</th>
                  <th className="px-4 py-2.5 font-medium text-right">Unrealized MTM</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2937] font-mono tabular-nums">
                {open.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-sans">
                      <div className="font-mono font-semibold text-slate-100">{p.symbol}</div>
                      <HonestyBadge badge={p.badge} compact />
                    </td>
                    <td className="px-4 py-3 text-right text-slate-200">{p.qty}</td>
                    <td className="px-4 py-3 text-right text-slate-200">{formatNum(p.entryPrice)} / {formatNum(p.currentPrice)}</td>
                    <td className="px-4 py-3 text-right text-slate-300">
                      <span className="text-rose-400">{formatNum(p.stopLoss)}</span> / <span className="text-emerald-400">{formatNum(p.target)}</span>
                    </td>
                    <td className={`px-4 py-3 text-right font-semibold ${p.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatSignedINR(p.unrealizedPnl)}
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => onClosePosition(p.id, 0.5)}
                        className="rounded border border-[#1F2937] bg-[#0B0F17] px-2.5 py-1 text-[11px] font-sans text-amber-300 hover:border-amber-500"
                      >
                        Exit 50%
                      </button>
                      <button
                        onClick={() => onClosePosition(p.id, 1)}
                        className="rounded border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-sans text-rose-300 hover:bg-rose-500/25"
                      >
                        Full Exit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {closed.length > 0 && (
        <div className="rounded-xl border border-[#1F2937] bg-[#111827] overflow-hidden">
          <div className="border-b border-[#1F2937] px-4 py-3 text-sm font-semibold text-slate-100">
            Closed Positions ({closed.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1F2937] text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Contract</th>
                  <th className="px-4 py-2.5 font-medium">Exit Reason</th>
                  <th className="px-4 py-2.5 font-medium text-right">Costs</th>
                  <th className="px-4 py-2.5 font-medium text-right">Net Realized</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2937] font-mono tabular-nums">
                {closed.slice(0, 20).map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 text-slate-200">{p.symbol}</td>
                    <td className="px-4 py-2.5 font-sans text-slate-400">{p.exitReason}</td>
                    <td className="px-4 py-2.5 text-right text-slate-400">{formatINR(p.costsPaid)}</td>
                    <td className={`px-4 py-2.5 text-right font-semibold ${p.realizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatSignedINR(p.realizedPnl)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

/* 9. ORDERS */
export const OrdersView: React.FC<{
  orders: PaperOrder[];
  proposals: TradeProposal[];
}> = ({orders, proposals}) => {
  const [tab, setTab] = useState<'filled' | 'pending' | 'rejected'>('filled');
  const pendingProps = proposals.filter((p) => p.status === 'PENDING');
  const rejectedProps = proposals.filter((p) => p.status !== 'PENDING' && p.status !== 'FILLED');
  const filledOrders = orders.filter((o) => o.status === 'FILLED');

  return (
    <div className="space-y-4 sm:space-y-5 w-full min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h1 className="font-display text-lg sm:text-xl font-semibold text-slate-100">Orders</h1>
          <p className="text-[11px] sm:text-xs text-slate-400">
            Pending Fib limits, filled paper orders with ₹20 brokerage/STT/GST/slippage &amp; rejected proposals
          </p>
        </div>
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-xl border border-[#1E222D] bg-[#131722] p-1 w-full sm:w-auto">
          {[
            {id: 'filled' as const, label: `Filled (${filledOrders.length})`},
            {id: 'pending' as const, label: `Pending Fib (${pendingProps.length})`},
            {id: 'rejected' as const, label: `Rejected/Exp (${rejectedProps.length})`},
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex-1 sm:flex-none rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition ${
                tab === t.id
                  ? 'bg-[#3B82F6]/20 text-[#60A5FA] border border-[#3B82F6]/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'filled' && (
        <div className="rounded-xl border border-[#1E222D] bg-[#131722] overflow-hidden">
          {filledOrders.length === 0 ? (
            <div className="px-4 py-12 text-center text-xs text-slate-500">
              No filled paper orders yet. Approve a Bolt/Zing AI proposal or execute via ScalpPro.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1E222D] text-slate-400">
                  <tr>
                    <th className="px-3 sm:px-4 py-2.5 font-medium whitespace-nowrap">Order</th>
                    <th className="px-3 sm:px-4 py-2.5 font-medium text-right whitespace-nowrap">Qty</th>
                    <th className="px-3 sm:px-4 py-2.5 font-medium text-right whitespace-nowrap">Fill</th>
                    <th className="px-3 sm:px-4 py-2.5 font-medium text-right whitespace-nowrap">Brok</th>
                    <th className="px-3 sm:px-4 py-2.5 font-medium text-right whitespace-nowrap">STT/CTT</th>
                    <th className="px-3 sm:px-4 py-2.5 font-medium text-right whitespace-nowrap">Exch/SEBI/Stamp/GST</th>
                    <th className="px-3 sm:px-4 py-2.5 font-medium text-right whitespace-nowrap">Slippage</th>
                    <th className="px-3 sm:px-4 py-2.5 font-medium text-right whitespace-nowrap">Total Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E222D] font-mono tabular-nums">
                  {filledOrders.map((o) => {
                    const taxes = o.costs.exchangeCharges + o.costs.sebiFee + o.costs.stampDuty + o.costs.gst;
                    return (
                      <tr key={o.id} className="hover:bg-[#1A1F2E]/50">
                        <td className="px-3 sm:px-4 py-2.5 whitespace-nowrap">
                          <div className="text-slate-100 font-semibold">{o.action} {o.symbol}</div>
                          <div className="font-sans text-[10px] text-slate-500">{o.reason}</div>
                        </td>
                        <td className="px-3 sm:px-4 py-2.5 text-right text-slate-200">{o.qty}</td>
                        <td className="px-3 sm:px-4 py-2.5 text-right text-slate-100">{formatINR(o.fillPrice)}</td>
                        <td className="px-3 sm:px-4 py-2.5 text-right text-slate-300">{formatINR(o.costs.brokerage)}</td>
                        <td className="px-3 sm:px-4 py-2.5 text-right text-slate-300">{formatINR(o.costs.sttOrCtt)}</td>
                        <td className="px-3 sm:px-4 py-2.5 text-right text-slate-400">{formatINR(taxes)}</td>
                        <td className="px-3 sm:px-4 py-2.5 text-right text-amber-300">{formatINR(o.costs.slippage)}</td>
                        <td className="px-3 sm:px-4 py-2.5 text-right text-rose-300 font-semibold">{formatINR(o.costs.totalCosts)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'pending' && (
        <div className="rounded-xl border border-[#1E222D] bg-[#131722] overflow-hidden">
          {pendingProps.length === 0 ? (
            <div className="px-4 py-12 text-center text-xs text-slate-500">
              No pending Fibonacci limit proposals right now.
            </div>
          ) : (
            <div className="divide-y divide-[#1E222D]">
              {pendingProps.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                  <div>
                    <div className="font-mono font-semibold text-slate-100">{p.symbol}</div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      Fib Limit {formatINR(p.entryPrice)} · SL {formatINR(p.stopLoss)} · TGT {formatINR(p.target)} · Qty {p.qty}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-amber-300">PENDING ({p.strategyScore}/100)</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'rejected' && (
        <div className="rounded-xl border border-[#1E222D] bg-[#131722] overflow-hidden">
          {rejectedProps.length === 0 ? (
            <div className="px-4 py-12 text-center text-xs text-slate-500">
              No rejected or expired proposals recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-[#1E222D]">
              {rejectedProps.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-slate-100">{p.symbol}</span>
                    <span className="ml-2 text-slate-400">{p.reason}</span>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-rose-400 shrink-0">{p.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* 10. PORTFOLIO */
export const PortfolioView: React.FC<{
  account: AccountState;
  rules: RiskRulesConfig;
}> = ({account, rules}) => {
  const totalEquity = account.startingCapital + account.cumulativePnl + account.unrealizedPnl;
  const marginPct = Math.min(100, (account.investedAmount / Math.max(account.startingCapital, 1)) * 100);
  const allocationData = [
    {name: 'Available Cash', value: Math.max(0, Math.round(account.availableBalance)), color: '#00C087'},
    {name: 'Invested Margin', value: Math.max(0, Math.round(account.investedAmount)), color: '#3B82F6'},
  ];

  return (
    <div className="space-y-4 sm:space-y-5 w-full min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h1 className="font-display text-lg sm:text-xl font-semibold text-slate-100">Portfolio</h1>
          <p className="text-[11px] sm:text-xs text-slate-400">Capital allocation donut, margin utilization &amp; live equity curve</p>
        </div>
        <HonestyBadge badge={account.badge} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-3.5 sm:p-4">
          <div className="text-[11px] text-slate-400">Total Equity</div>
          <div className="mt-1 font-mono text-base sm:text-xl font-semibold tabular-nums text-slate-100">
            {formatINR(totalEquity, 0)}
          </div>
        </div>
        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-3.5 sm:p-4">
          <div className="text-[11px] text-slate-400">Available Cash</div>
          <div className="mt-1 font-mono text-base sm:text-xl font-semibold tabular-nums text-[#00C087]">
            {formatINR(account.availableBalance, 0)}
          </div>
        </div>
        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-3.5 sm:p-4">
          <div className="text-[11px] text-slate-400">Margin Utilization</div>
          <div className="mt-1 font-mono text-base sm:text-xl font-semibold tabular-nums text-[#3B82F6]">
            {marginPct.toFixed(1)}%
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#0B0E14]">
            <div className="h-full rounded-full bg-[#3B82F6] transition-all duration-300" style={{width: `${marginPct}%`}} />
          </div>
        </div>
        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-3.5 sm:p-4">
          <div className="text-[11px] text-slate-400">Per-Trade Cap</div>
          <div className="mt-1 font-mono text-base sm:text-xl font-semibold tabular-nums text-slate-100">
            {formatINR(rules.maxCapitalPerTrade, 0)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Capital Allocation Donut */}
        <div className="rounded-xl border border-[#1E222D] bg-[#131722] p-4 flex flex-col justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-100 mb-2">Capital Allocation</h2>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={allocationData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={82}
                  paddingAngle={3}
                  stroke="none"
                >
                  {allocationData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v) => formatINR(Number(v), 0)}
                  contentStyle={{backgroundColor: '#0B0E14', borderColor: '#1E222D', fontSize: '12px'}}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 text-xs pt-2 border-t border-[#1E222D]">
            {allocationData.map((d) => (
              <div key={d.name} className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full" style={{backgroundColor: d.color}} />
                  {d.name}
                </span>
                <span className="font-mono tabular-nums text-slate-100">{formatINR(d.value, 0)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Equity Curve */}
        <div className="lg:col-span-2 rounded-xl border border-[#1E222D] bg-[#131722] p-4">
          <h2 className="font-display text-sm font-semibold text-slate-100 mb-3">Equity Curve (Paper Ledger)</h2>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={account.equityCurve}>
                <defs>
                  <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00C087" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#00C087" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" stroke="#64748B" fontSize={11} />
                <YAxis domain={['auto', 'auto']} stroke="#64748B" fontSize={11} />
                <Tooltip contentStyle={{backgroundColor: '#0B0E14', borderColor: '#1E222D', fontSize: '12px'}} />
                <Area type="monotone" dataKey="equity" stroke="#00C087" strokeWidth={2} fill="url(#eqGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
