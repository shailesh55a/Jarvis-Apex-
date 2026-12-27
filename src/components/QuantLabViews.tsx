import {Download, RefreshCw, ShieldAlert, ShieldCheck} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {Area, AreaChart, Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {apiRequest} from '../lib/api';
import type {
  AccountState,
  AuditLogEntry,
  BacktestResult,
  EiaBlackoutWindow,
  InstrumentId,
  MarketOverview,
  ModelVersion,
  Position,
  RiskRulesConfig,
  TerminalBootstrap,
} from '../types/terminal';
import {HonestyBadge, formatINR, formatSignedINR} from './ui/Badges';

/* 11. BACKTESTING */
export const BacktestingView: React.FC<{
  backtests: BacktestResult[];
  onRefresh: () => Promise<void>;
}> = ({backtests, onRefresh}) => {
  const [instrumentId, setInstrumentId] = useState<InstrumentId>('NIFTY');
  const [regimeFilter, setRegimeFilter] = useState('ALL');
  const [tradesSample, setTradesSample] = useState(120);
  const [minScoreThreshold, setMinScoreThreshold] = useState(88);
  const [slippageBps, setSlippageBps] = useState(6);
  const [running, setRunning] = useState(false);

  const active = backtests[0] ?? null;

  const handleRun = async () => {
    setRunning(true);
    try {
      await apiRequest('/api/backtests/run', {
        method: 'POST',
        body: JSON.stringify({instrumentId, regimeFilter, tradesSample, minScoreThreshold, slippageBps}),
      });
      await onRefresh();
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-[#1B2430]">Backtesting</h1>
          <p className="text-xs text-[#5B6675]">Event-driven historical replay with Indian F&amp;O/MCX costs, slippage &amp; zero look-ahead bias</p>
        </div>
        <HonestyBadge badge="SIMULATED / PAPER" />
      </div>

      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4 grid grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label className="text-[11px] text-[#5B6675]">Instrument</label>
          <select value={instrumentId} onChange={(e) => setInstrumentId(e.target.value as InstrumentId)} className="mt-1 w-full rounded-lg border border-[#1F2937] bg-[#0B0F17] px-2.5 py-2 text-xs">
            <option value="NIFTY">NIFTY</option>
            <option value="BANKNIFTY">BANKNIFTY</option>
            <option value="SENSEX">SENSEX</option>
            <option value="CRUDEOIL">CRUDEOIL</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] text-[#5B6675]">Regime</label>
          <select value={regimeFilter} onChange={(e) => setRegimeFilter(e.target.value)} className="mt-1 w-full rounded-lg border border-[#1F2937] bg-[#0B0F17] px-2.5 py-2 text-xs">
            <option value="ALL">All Regimes</option>
            <option value="TRENDING_BULL">Trending Bull</option>
            <option value="TRENDING_BEAR">Trending Bear</option>
            <option value="CHOPPY_RANGE">Choppy Range</option>
            <option value="HIGH_VIX_SPIKE">High VIX</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] text-[#5B6675]">Trades Sample</label>
          <input type="number" min={30} max={240} value={tradesSample} onChange={(e) => setTradesSample(Number(e.target.value) || 120)} className="mt-1 w-full rounded-lg border border-[#1F2937] bg-[#0B0F17] px-2.5 py-2 text-xs font-mono" />
        </div>
        <div>
          <label className="text-[11px] text-[#5B6675]">Min Score</label>
          <input type="number" min={70} max={96} value={minScoreThreshold} onChange={(e) => setMinScoreThreshold(Number(e.target.value) || 88)} className="mt-1 w-full rounded-lg border border-[#1F2937] bg-[#0B0F17] px-2.5 py-2 text-xs font-mono" />
        </div>
        <div>
          <label className="text-[11px] text-[#5B6675]">Slippage (bps)</label>
          <input type="number" min={0} max={30} value={slippageBps} onChange={(e) => setSlippageBps(Number(e.target.value) || 6)} className="mt-1 w-full rounded-lg border border-[#1F2937] bg-[#0B0F17] px-2.5 py-2 text-xs font-mono" />
        </div>
        <button onClick={handleRun} disabled={running} className=" h-[34px] rounded-lg bg-[#4F46E5] px-4 text-xs font-semibold text-white hover:bg-[#4338CA] disabled:opacity-50">
          {running ? 'Running...' : 'Run Replay'}
        </button>
      </div>

      {!active ? (
        <div className="rounded-xl border border-[#1F2937] bg-[#111827] px-4 py-12 text-center text-xs text-[#6B7686]">
          No backtest runs saved yet. Click <strong>Run Replay</strong> above to evaluate walk-forward expectancy after Indian transaction costs.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-3.5">
              <div className="text-[11px] text-[#5B6675]">Net P&amp;L (after costs)</div>
              <div className={`font-mono text-lg font-semibold tabular-nums mt-0.5 ${active.netPnl >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>{formatSignedINR(active.netPnl, 0)}</div>
              <div className="text-[10px] text-[#6B7686] tabular-nums">Costs {formatINR(active.totalCosts, 0)}</div>
            </div>
            <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-3.5">
              <div className="text-[11px] text-[#5B6675]">Profit Factor</div>
              <div className="font-mono text-lg font-semibold tabular-nums text-[#1B2430] mt-0.5">{active.profitFactor}</div>
            </div>
            <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-3.5">
              <div className="text-[11px] text-[#5B6675]">Expectancy / Trade</div>
              <div className="font-mono text-lg font-semibold tabular-nums text-[#1B2430] mt-0.5">{formatSignedINR(active.expectancy, 0)}</div>
            </div>
            <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-3.5">
              <div className="text-[11px] text-[#5B6675]">Max Drawdown</div>
              <div className="font-mono text-lg font-semibold tabular-nums text-[#DC2626] mt-0.5">{formatINR(active.maxDrawdown, 0)}</div>
            </div>
            <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-3.5">
              <div className="text-[11px] text-[#5B6675]">Sharpe / Win Rate</div>
              <div className="font-mono text-lg font-semibold tabular-nums text-[#1B2430] mt-0.5">{active.sharpeRatio} · {active.winRatePct}%</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4">
              <h3 className="text-xs font-semibold text-[#1B2430] mb-3">Replay Equity Curve</h3>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={active.equityCurve}>
                    <XAxis dataKey="step" stroke="#94A3B8" fontSize={10} />
                    <YAxis domain={['auto', 'auto']} stroke="#94A3B8" fontSize={10} />
                    <Tooltip contentStyle={{backgroundColor: '#FFFFFF', borderColor: '#E5E7EB', color: '#1B2430', fontSize: '11px'}} />
                    <Area type="monotone" dataKey="equity" stroke="#16A34A" fill="#16A34A" fillOpacity={0.08} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4">
              <h3 className="text-xs font-semibold text-[#1B2430] mb-3">Regime Net P&amp;L Breakdown</h3>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={active.regimeBreakdown}>
                    <XAxis dataKey="regime" stroke="#94A3B8" fontSize={10} />
                    <YAxis stroke="#94A3B8" fontSize={10} />
                    <Tooltip contentStyle={{backgroundColor: '#FFFFFF', borderColor: '#E5E7EB', color: '#1B2430', fontSize: '11px'}} />
                    <Bar dataKey="netPnl" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-[11px] text-[#92400E] space-y-1">
            <div className="font-semibold">Mandatory Replay Disclosures</div>
            {active.disclosures.map((d, i) => <div key={i}>• {d}</div>)}
          </div>
        </div>
      )}
    </div>
  );
};

/* 12. AI LEARNING */
export const LearningView: React.FC<{
  models: ModelVersion[];
  onRefresh: () => Promise<void>;
}> = ({models, onRefresh}) => {
  const [msg, setMsg] = useState<string | null>(null);

  const handlePromote = async (id: string) => {
    const res = await apiRequest<{ok: boolean; reason: string}>('/api/learning/promote', {
      method: 'POST',
      body: JSON.stringify({modelId: id}),
    });
    setMsg(res.reason);
    await onRefresh();
  };

  const handleRollback = async (id: string) => {
    const res = await apiRequest<{ok: boolean; reason: string}>('/api/learning/rollback', {
      method: 'POST',
      body: JSON.stringify({modelId: id}),
    });
    setMsg(res.reason);
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-semibold text-[#1B2430]">AI Learning — Champion / Challenger / Shadow</h1>
        <p className="text-xs text-[#5B6675]">Promotions require statistical proof across Expectancy, Profit Factor, Drawdown &amp; Calibration (never win rate alone)</p>
      </div>
      {msg && <div className="rounded-lg border border-[#1F2937] bg-[#111827] px-3 py-2 text-xs text-[#16A34A]">{msg}</div>}

      <div className="rounded-xl border border-[#1F2937] bg-[#111827] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1F2937] text-[#5B6675]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Model</th>
                <th className="px-4 py-2.5 font-medium">Role</th>
                <th className="px-4 py-2.5 font-medium text-right">Samples</th>
                <th className="px-4 py-2.5 font-medium text-right">Expectancy</th>
                <th className="px-4 py-2.5 font-medium text-right">PF</th>
                <th className="px-4 py-2.5 font-medium text-right">Max DD</th>
                <th className="px-4 py-2.5 font-medium text-right">Brier</th>
                <th className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937] font-mono tabular-nums">
              {models.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 font-sans">
                    <div className="font-semibold text-[#1B2430]">{m.name}</div>
                    <div className="text-[11px] text-[#5B6675]">{m.statusNote}</div>
                    {m.driftAlert && <div className="text-[10px] text-[#DC2626] mt-0.5">Drift Alert Active</div>}
                  </td>
                  <td className={`px-4 py-3 font-semibold ${m.role === 'CHAMPION' ? 'text-[#16A34A]' : m.role === 'CHALLENGER' ? 'text-[#92400E]' : 'text-[#5B6675]'}`}>{m.role}</td>
                  <td className="px-4 py-3 text-right text-[#1B2430]">{m.sampleTrades}</td>
                  <td className="px-4 py-3 text-right text-[#1B2430]">{formatSignedINR(m.expectancy, 0)}</td>
                  <td className="px-4 py-3 text-right text-[#1B2430]">{m.profitFactor}</td>
                  <td className="px-4 py-3 text-right text-[#DC2626]">{formatINR(m.maxDrawdown, 0)}</td>
                  <td className="px-4 py-3 text-right text-[#1B2430]">{m.brierScore}</td>
                  <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                    {m.role !== 'CHAMPION' && (
                      <>
                        <button onClick={() => handlePromote(m.id)} className="rounded bg-emerald-600/20 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-sans text-[#16A34A] hover:bg-emerald-600/30">
                          Promote
                        </button>
                        <button onClick={() => handleRollback(m.id)} className="rounded bg-[#0B0F17] border border-[#1F2937] px-2.5 py-1 text-[11px] font-sans text-[#334155] hover:border-slate-500">
                          Rollback
                        </button>
                      </>
                    )}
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

/* 13. ANALYTICS */
interface PythonAnalyticsResponse {
  engine: string;
  closedTradesCount: number;
  ordersCount: number;
  winRatePct: number;
  profitFactor: number;
  expectancyInr: number;
  avgWinInr: number;
  avgLossInr: number;
  sharpeRatio: number;
  maxDrawdownInr: number;
  netRealizedPnlInr: number;
  totalCostsPaidInr: number;
  totalBrokerageInr: number;
  totalTaxesInr: number;
  swingSummary: {
    pending: number;
    approved: number;
    dismissed: number;
    activeCapitalInr: number;
    sectorExposure: {sector: string; capitalInr: number}[];
  };
  computedAt: string;
}

export const AnalyticsView: React.FC<{positions: Position[]; backtests: BacktestResult[]}> = ({positions, backtests}) => {
  const [pyStats, setPyStats] = useState<PythonAnalyticsResponse | null>(null);
  const [pyErr, setPyErr] = useState<string | null>(null);
  const [pyBusy, setPyBusy] = useState(false);

  const loadPythonAnalytics = async () => {
    setPyBusy(true);
    setPyErr(null);
    try {
      const res = await apiRequest<PythonAnalyticsResponse>('/api/python/analytics');
      setPyStats(res);
    } catch (err) {
      setPyErr(err instanceof Error ? err.message : 'Python backend unavailable.');
    } finally {
      setPyBusy(false);
    }
  };

  useEffect(() => {
    void loadPythonAnalytics();
  }, [positions.length]);

  const closed = useMemo(() => positions.filter((p) => p.status === 'CLOSED'), [positions]);
  const stats = useMemo(() => {
    if (closed.length === 0) return null;
    const wins = closed.filter((p) => p.realizedPnl >= 0);
    const losses = closed.filter((p) => p.realizedPnl < 0);
    const sumW = wins.reduce((s, p) => s + p.realizedPnl, 0);
    const sumL = Math.abs(losses.reduce((s, p) => s + p.realizedPnl, 0));
    const total = closed.reduce((s, p) => s + p.realizedPnl, 0);
    return {
      count: closed.length,
      winRate: Number(((wins.length / closed.length) * 100).toFixed(1)),
      expectancy: Number((total / closed.length).toFixed(0)),
      pf: sumL > 0 ? Number((sumW / sumL).toFixed(2)) : sumW > 0 ? 9.9 : 0,
      netPnl: Number(total.toFixed(2)),
    };
  }, [closed]);

  const refBt = backtests[0];
  const displayClosed = pyStats ? pyStats.closedTradesCount : stats?.count ?? 0;
  const displayWinRate = pyStats && pyStats.closedTradesCount > 0
    ? `${pyStats.winRatePct}%`
    : stats
      ? `${stats.winRate}%`
      : refBt
        ? `${refBt.winRatePct}% (BT)`
        : '—';
  const displayPf = pyStats && pyStats.closedTradesCount > 0
    ? pyStats.profitFactor
    : stats
      ? stats.pf
      : refBt
        ? `${refBt.profitFactor} (BT)`
        : '—';
  const displayExp = pyStats && pyStats.closedTradesCount > 0
    ? formatSignedINR(pyStats.expectancyInr, 0)
    : stats
      ? formatSignedINR(stats.expectancy, 0)
      : refBt
        ? `${formatSignedINR(refBt.expectancy, 0)} (BT)`
        : '—';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-[#1B2430]">Analytics</h1>
          <p className="text-xs text-[#5B6675]">Expectancy, profit factor, drawdown, Sharpe ratio &amp; transaction cost breakdown</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
            pyStats
              ? 'border-emerald-500/35 bg-emerald-500/10 text-[#16A34A]'
              : 'border-amber-500/35 bg-amber-500/10 text-[#92400E]'
          }`}>
            {pyStats ? `${pyStats.engine} ENGINE` : 'PYTHON CHECKING'}
          </span>
          <button
            onClick={loadPythonAnalytics}
            disabled={pyBusy}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11px] text-[#1B2430] hover:border-emerald-500/50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${pyBusy ? 'animate-spin' : ''}`} /> Recompute
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4">
          <div className="text-xs text-[#5B6675]">Closed Trades (F&amp;O + Swing)</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#1B2430]">{displayClosed}</div>
        </div>
        <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4">
          <div className="text-xs text-[#5B6675]">Paper Win Rate</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#1B2430]">{displayWinRate}</div>
        </div>
        <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4">
          <div className="text-xs text-[#5B6675]">Profit Factor</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#16A34A]">{displayPf}</div>
        </div>
        <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4">
          <div className="text-xs text-[#5B6675]">Expectancy</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#1B2430]">{displayExp}</div>
        </div>
      </div>

      {pyStats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F6F7F9] p-3.5">
            <div className="text-[11px] text-[#5B6675]">Sharpe Ratio (Python)</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#1B2430]">{pyStats.sharpeRatio}</div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F6F7F9] p-3.5">
            <div className="text-[11px] text-[#5B6675]">Max Drawdown</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#DC2626]">{formatINR(pyStats.maxDrawdownInr, 0)}</div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F6F7F9] p-3.5">
            <div className="text-[11px] text-[#5B6675]">Total Costs Paid</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#92400E]">{formatINR(pyStats.totalCostsPaidInr, 2)}</div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F6F7F9] p-3.5">
            <div className="text-[11px] text-[#5B6675]">Active Swing Capital</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#16A34A]">{formatINR(pyStats.swingSummary.activeCapitalInr, 0)}</div>
          </div>
        </div>
      )}

      {pyErr && (
        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-[#92400E]">
          {pyErr}
        </div>
      )}

      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4 text-xs text-[#5B6675]">
        {displayClosed === 0
          ? 'Execute and close paper trades (or run a Backtest replay) to populate live expectancy, Sharpe ratio, and sector exposure analytics computed by the Python backend.'
          : `Showing verified net outcomes after simulated brokerage, STT/CTT, exchange fees, stamp duty, SEBI fees, GST, and slippage across ${displayClosed} closed trades.`}
      </div>
    </div>
  );
};

/* 14. RISK CENTER */
export const RiskCenterView: React.FC<{
  account: AccountState;
  rules: RiskRulesConfig;
  onRefresh: () => Promise<void>;
  onKillSwitch: (active: boolean) => Promise<void>;
}> = ({account, rules, onRefresh, onKillSwitch}) => {
  const [jsonDraft, setJsonDraft] = useState(JSON.stringify({
    maxTradesPerDay: rules.maxTradesPerDay,
    maxRiskPerTrade: rules.maxRiskPerTrade,
    maxDailyLoss: rules.maxDailyLoss,
    maxCapitalPerTrade: rules.maxCapitalPerTrade,
    dailyProfitTarget: rules.dailyProfitTarget,
    minStrategyScore: rules.minStrategyScore,
    minAdx: rules.minAdx,
    maxSpreadPct: rules.maxSpreadPct,
    eiaBlackoutEnabled: rules.eiaBlackoutEnabled,
  }, null, 2));
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setJsonDraft(JSON.stringify({
      maxTradesPerDay: rules.maxTradesPerDay,
      maxRiskPerTrade: rules.maxRiskPerTrade,
      maxDailyLoss: rules.maxDailyLoss,
      maxCapitalPerTrade: rules.maxCapitalPerTrade,
      dailyProfitTarget: rules.dailyProfitTarget,
      minStrategyScore: rules.minStrategyScore,
      minAdx: rules.minAdx,
      maxSpreadPct: rules.maxSpreadPct,
      eiaBlackoutEnabled: rules.eiaBlackoutEnabled,
    }, null, 2));
  }, [rules]);

  const handleSaveJson = async () => {
    try {
      const parsed = JSON.parse(jsonDraft);
      await apiRequest('/api/risk/rules', {method: 'POST', body: JSON.stringify(parsed)});
      setMsg('Risk config saved and strictly clamped to immutable hard ceilings.');
      await onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Invalid JSON.');
    }
  };

  const handleResetSession = async () => {
    await apiRequest('/api/risk/reset-session', {method: 'POST'});
    setMsg('Daily paper counters and kill switch reset cleanly.');
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-[#1B2430]">Risk Center</h1>
          <p className="text-xs text-[#5B6675]">Live locks, immutable ceilings, JSON rule editor &amp; global Emergency Kill Switch</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleResetSession} className="rounded-lg border border-[#1F2937] bg-[#111827] px-3 py-2 text-xs text-[#334155] hover:border-slate-500">
            Reset Paper Session
          </button>
          <button
            onClick={() => onKillSwitch(!account.killSwitchActive)}
            className={` rounded-xl px-4 py-2 text-xs font-semibold flex items-center gap-1.5 ${
              account.killSwitchActive
                ? ' bg-[#00B889] text-[#1B2430] hover:bg-[#00CE9A]'
                : ' bg-[#DC2626] text-white hover:bg-[#F0484D]'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {account.killSwitchActive ? 'Disarm Kill Switch' : 'Engage Kill Switch'}
          </button>
        </div>
      </div>

      {/* Immutable Hard Risk Ceilings Monitor */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
        {[
          {label: 'Max Trades / Day', val: `${account.tradesToday} / ${rules.maxTradesPerDay}`},
          {label: 'Max Risk / Trade', val: formatINR(rules.maxRiskPerTrade, 0)},
          {label: 'Max Daily Loss', val: formatINR(rules.maxDailyLoss, 0)},
          {label: 'Max Open Positions', val: `${account.openPositionsCount} / ${rules.maxOpenPositions}`},
          {label: 'Max Capital / Trade', val: formatINR(rules.maxCapitalPerTrade, 0)},
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-[#E5E7EB] bg-white p-3.5">
            <div className="text-[11px] text-[#5B6675]">{item.label}</div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#1B2430]">{item.val}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs text-[#5B6675]">Daily Profit Lock (Realized)</div>
          <div className={`mt-1 font-mono text-sm font-semibold ${account.dailyProfitLockActive ? 'text-[#92400E]' : 'text-[#16A34A]'}`}>
            {account.dailyProfitLockActive ? 'LOCKED (Entries Blocked)' : 'OPEN'}
          </div>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs text-[#5B6675]">Daily Loss Lock</div>
          <div className={`mt-1 font-mono text-sm font-semibold ${account.dailyLossLockActive ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
            {account.dailyLossLockActive ? 'LOCKED' : 'OPEN'}
          </div>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs text-[#5B6675]">Consecutive Losses</div>
          <div className="mt-1 font-mono text-sm font-semibold text-[#1B2430] tabular-nums">
            {account.consecutiveLosses} / {rules.consecutiveLossCap}
          </div>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs text-[#5B6675]">Kill Switch</div>
          <div className={`mt-1 font-mono text-sm font-semibold ${account.killSwitchActive ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
            {account.killSwitchActive ? 'ACTIVE' : 'DISARMED'}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#1B2430]">Dash AI Validated JSON Risk Rules</h2>
          <button onClick={handleSaveJson} className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500">
            Save &amp; Enforce Ceilings
          </button>
        </div>
        <textarea
          rows={11}
          value={jsonDraft}
          onChange={(e) => setJsonDraft(e.target.value)}
          className="w-full rounded-lg border border-[#1F2937] bg-[#0B0F17] p-3 font-mono text-xs text-[#16A34A] focus:border-emerald-500 focus:outline-none"
        />
        {msg && <p className="text-xs text-[#16A34A]">{msg}</p>}
      </div>
    </div>
  );
};

/* 15. AUDIT LOGS */
export const AuditLogsView: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [category, setCategory] = useState('ALL');
  const [verifyRes, setVerifyRes] = useState<{valid: boolean; totalRows: number; brokenAtId: number | null; checkedAt: string} | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  const load = async (cat = category) => {
    const res = await apiRequest<{logs: AuditLogEntry[]}>(`/api/audit/logs?limit=200&category=${encodeURIComponent(cat)}`);
    setLogs(res.logs);
  };

  useEffect(() => {
    load(category);
  }, [category]);

  const handleVerify = async () => {
    const res = await apiRequest<typeof verifyRes>('/api/audit/verify');
    setVerifyRes(res);
  };

  const handleBackup = async () => {
    const res = await apiRequest<{backupFile: string; sizeBytes: number}>('/api/audit/backup', {method: 'POST'});
    setBackupMsg(`Snapshot saved: ${res.backupFile} (${Math.round(res.sizeBytes / 1024)} KB)`);
    load(category);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jarvis-audit-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    const headers = ['id', 'timestamp', 'category', 'severity', 'actor', 'action', 'details', 'prevHash', 'rowHash'];
    const lines = [headers.join(',')];
    for (const l of logs) {
      lines.push(headers.map((h) => `"${String((l as unknown as Record<string, unknown>)[h] ?? '').replace(/"/g, '""')}"`).join(','));
    }
    const blob = new Blob([lines.join('\n')], {type: 'text/csv'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jarvis-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-[#1B2430]">Audit Logs (SHA-256 Hash Chain)</h1>
          <p className="text-xs text-[#5B6675]">Tamper-evident immutable log covering startup, auth, feeds, proposals, fills, exits, locks &amp; models</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={handleVerify} className=" rounded-lg bg-[#00B889] px-3 py-1.5 text-xs font-semibold text-[#1B2430] hover:bg-[#00CE9A] flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" /> Verify Chain
          </button>
          <button onClick={handleBackup} className="rounded-lg border border-[#1F2937] bg-[#111827] px-3 py-1.5 text-xs text-[#1B2430] hover:border-slate-500">
            Backup DB
          </button>
          <button onClick={exportCsv} className="rounded-lg border border-[#1F2937] bg-[#111827] px-3 py-1.5 text-xs text-[#1B2430] flex items-center gap-1">
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button onClick={exportJson} className="rounded-lg border border-[#1F2937] bg-[#111827] px-3 py-1.5 text-xs text-[#1B2430] flex items-center gap-1">
            <Download className="h-3.5 w-3.5" /> JSON
          </button>
          <button onClick={() => load(category)} className="rounded-lg border border-[#1F2937] bg-[#111827] p-1.5 text-[#334155]" aria-label="Refresh logs">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {verifyRes && (
        <div className={`rounded-lg border px-3 py-2 text-xs ${verifyRes.valid ? 'border-emerald-500/30 bg-emerald-500/10 text-[#16A34A]' : 'border-rose-500/30 bg-rose-500/10 text-[#DC2626]'}`}>
          {verifyRes.valid
            ? `SHA-256 Hash Chain INTACT across all ${verifyRes.totalRows} rows (checked ${verifyRes.checkedAt.slice(11, 19)} UTC).`
            : `Hash chain mismatch detected at row #${verifyRes.brokenAtId}!`}
        </div>
      )}
      {backupMsg && <div className="text-xs text-[#16A34A]">{backupMsg}</div>}

      <div className="flex flex-wrap gap-1.5">
        {['ALL', 'STARTUP', 'AUTH', 'FEED', 'PROPOSAL', 'ORDER', 'POSITION', 'RISK', 'AI', 'MODEL', 'SYSTEM'].map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
              category === c ? 'bg-[#151D2E] text-[#16A34A] border border-emerald-500/40' : 'bg-[#111827] text-[#5B6675] border border-[#1F2937] hover:text-[#1B2430]'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-[#1F2937] bg-[#111827] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1F2937] text-[#5B6675]">
              <tr>
                <th className="px-3 py-2 font-medium">#</th>
                <th className="px-3 py-2 font-medium">Category</th>
                <th className="px-3 py-2 font-medium">Action</th>
                <th className="px-3 py-2 font-medium">Details</th>
                <th className="px-3 py-2 font-medium">Row Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937]">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-[#151D2E]/40">
                  <td className="px-3 py-2 font-mono text-[#6B7686]">{l.id}</td>
                  <td className="px-3 py-2 font-mono text-[10px] text-[#334155]">{l.category}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-[#1B2430] whitespace-nowrap">{l.action}</td>
                  <td className="px-3 py-2 text-[#334155]">{l.details}</td>
                  <td className="px-3 py-2 font-mono text-[10px] text-[#16A34A]/80 whitespace-nowrap">{l.rowHash.slice(0, 12)}…</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* 16. SETTINGS */
export const SettingsView: React.FC<{
  systemHealth: TerminalBootstrap['systemHealth'];
  eiaBlackouts: EiaBlackoutWindow[];
  onRefresh: () => Promise<void>;
}> = ({systemHealth, eiaBlackouts, onRefresh}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOS, setShowIOS] = useState(false);

  const toggleEia = async (id: string) => {
    await apiRequest('/api/settings/eia-toggle', {method: 'POST', body: JSON.stringify({id})});
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-semibold text-[#1B2430]">Settings &amp; System Health</h1>
        <p className="text-xs text-[#5B6675]">Broker adapter status, AI providers, MCX EIA blackout schedule &amp; mobile PWA install</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {[
          {label: 'Backend Gateway', val: systemHealth.backend, ok: true},
          {
            label: 'Python Quant Backend',
            val: systemHealth.pythonBackend === 'RUNNING'
              ? `RUNNING (${systemHealth.pythonVersion ?? '3.x'})`
              : 'UNAVAILABLE',
            ok: systemHealth.pythonBackend === 'RUNNING',
          },
          {label: 'Persistent Database', val: systemHealth.database, ok: true},
          {label: 'Upstox Live Feed', val: systemHealth.upstoxFeed, ok: systemHealth.upstoxFeed === 'CONNECTED'},
          {label: 'Gemini AI Router', val: systemHealth.geminiAi, ok: systemHealth.geminiAi === 'CONFIGURED'},
          {label: 'Telegram Quick Signals', val: systemHealth.telegramAlerts, ok: systemHealth.telegramAlerts === 'CONFIGURED'},
          {label: 'Local Ollama Host', val: systemHealth.ollamaLocal, ok: false},
          {label: 'Memory / Uptime', val: `${systemHealth.memoryMb} MB · ${systemHealth.uptimeSeconds}s`, ok: true},
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-[#1F2937] bg-[#111827] p-4">
            <div className="text-xs text-[#5B6675]">{item.label}</div>
            <div className={`mt-1 font-mono text-xs font-semibold ${item.ok ? 'text-[#16A34A]' : 'text-[#92400E]'}`}>
              {item.val}
            </div>
          </div>
        ))}
      </div>

      {/* EIA Schedule */}
      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4 space-y-3">
        <h2 className="text-sm font-semibold text-[#1B2430]">MCX Crude Oil EIA Blackout Schedule</h2>
        <div className="divide-y divide-[#1F2937]">
          {eiaBlackouts.map((w) => (
            <div key={w.id} className="flex items-center justify-between py-2.5 text-xs">
              <div>
                <div className="font-medium text-[#1B2430]">{w.title}</div>
                <div className="text-[11px] text-[#5B6675]">{w.dayLabel} · {w.startIst}–{w.endIst} IST</div>
              </div>
              <button
                onClick={() => toggleEia(w.id)}
                className={`rounded-md border px-3 py-1 font-mono text-[11px] font-semibold ${
                  w.enabled ? 'border-emerald-500/40 bg-emerald-500/10 text-[#16A34A]' : 'border-[#1F2937] bg-[#0B0F17] text-[#6B7686]'
                }`}
              >
                {w.enabled ? 'ENFORCED' : 'DISABLED'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* PWA Install Card */}
      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#1B2430]">Installable Mobile &amp; Desktop PWA</h2>
          <p className="text-xs text-[#5B6675] mt-0.5">
            Origin: <span className="font-mono text-[#1B2430]">{typeof window !== 'undefined' ? window.location.origin : ''}</span>
          </p>
        </div>
        {isInstalled ? (
          <span className="font-mono text-xs text-[#16A34A]">Running in standalone mode</span>
        ) : isInstallable ? (
          <button onClick={install} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500">
            Install JARVIS APEX App
          </button>
        ) : isIOS ? (
          <button onClick={() => setShowIOS(true)} className="rounded-lg border border-[#1F2937] bg-[#0B0F17] px-4 py-2 text-xs font-semibold text-[#1B2430]">
            Install on iOS Safari
          </button>
        ) : (
          <span className="text-xs text-[#6B7686]">Use browser menu → Install app / Add to Home Screen</span>
        )}
      </div>

      {showIOS && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B2430]/35 p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#1F2937] bg-[#111827] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#1B2430]">Install on iPhone / iPad</h3>
            <p className="text-xs text-[#334155] leading-relaxed">
              1. Tap the <strong>Share</strong> icon in Safari.<br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button onClick={() => setShowIOS(false)} className="w-full rounded-lg bg-[#151D2E] py-2 text-xs font-semibold text-[#1B2430]">
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
