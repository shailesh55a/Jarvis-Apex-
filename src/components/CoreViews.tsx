import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Pin,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import type {
  AccountState,
  ApexEvaluation,
  InstrumentId,
  MarketOverview,
  OptionQuote,
  Position,
  RiskRulesConfig,
  ViewId,
} from '../types/terminal';
import type {ScalpTicketSelection} from './ScalpProTicket';
import {type PinnedWatchItem, type WatchlistGroups, WatchlistPanel} from './WatchlistPanel';
import {HonestyBadge, formatINR, formatNum, formatSignedINR} from './ui/Badges';

/* 1. HOME — Upstox-inspired clean dashboard */
export const HomeView: React.FC<{
  account: AccountState;
  rules: RiskRulesConfig;
  market: MarketOverview;
  evaluations: Record<InstrumentId, ApexEvaluation>;
  positions: Position[];
  onNavigate: (view: ViewId) => void;
  onEnableReplay: () => void;
  onLoadTicket: (sel: ScalpTicketSelection) => void;
}> = ({account, rules, market, evaluations, positions, onNavigate, onEnableReplay, onLoadTicket}) => {
  const openPos = positions.filter((p) => p.status === 'OPEN');
  const totalEquity = account.startingCapital + account.cumulativePnl + account.unrealizedPnl;
  const dailyNet = account.realizedDailyPnl + account.unrealizedPnl;
  const profitProgress = Math.min(100, Math.max(0, (account.realizedDailyPnl / rules.dailyProfitTarget) * 100));
  const stretchProgress = Math.min(100, Math.max(0, (account.realizedDailyPnl / rules.dailyStretchTarget) * 100));
  const lossProgress = account.realizedDailyPnl < 0
    ? Math.min(100, (Math.abs(account.realizedDailyPnl) / rules.maxDailyLoss) * 100)
    : 0;

  return (
    <div className="space-y-4 sm:space-y-6 w-full min-w-0">
      {/* Upstox Hero Capital Card */}
      <section className="hero-ambient rounded-2xl border border-[#232A3B] p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>Paper Portfolio Value</span>
              <span aria-hidden="true">·</span>
              <HonestyBadge badge={market.badge} compact />
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-2.5 sm:gap-3">
              <span className="font-display text-2xl sm:text-4xl font-bold tracking-tight tabular-nums text-white">
                {formatINR(totalEquity, 0)}
              </span>
              <span className={`font-mono text-xs sm:text-sm font-semibold tabular-nums ${
                dailyNet > 0 ? 'text-[#00C896]' : dailyNet < 0 ? 'text-[#FF5A5F]' : 'text-slate-400'
              }`}>
                {formatSignedINR(dailyNet)} today
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] sm:text-xs text-slate-400 tabular-nums">
              <span>Available <strong className="text-slate-100 font-mono">{formatINR(account.availableBalance, 0)}</strong></span>
              <span>Invested <strong className="text-slate-100 font-mono">{formatINR(account.investedAmount, 0)}</strong></span>
              <span>Realized <strong className={`font-mono ${account.realizedDailyPnl >= 0 ? 'text-[#00C896]' : 'text-[#FF5A5F]'}`}>{formatSignedINR(account.realizedDailyPnl)}</strong></span>
              <span>Trades <strong className="text-slate-100 font-mono">{account.tradesToday}/{rules.maxTradesPerDay}</strong></span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
            {market.feedMode === 'UNAVAILABLE' ? (
              <button
                onClick={onEnableReplay}
                className="btn-glow-violet btn-sheen flex-1 sm:flex-none rounded-xl bg-[#6C3DF4] px-3.5 sm:px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#5B2EE5] whitespace-nowrap"
              >
                Start Replay Simulator
              </button>
            ) : (
              <button
                onClick={() => onNavigate('apex-ultra')}
                className="btn-glow-violet btn-sheen flex-1 sm:flex-none justify-center rounded-xl bg-[#6C3DF4] px-3.5 sm:px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#5B2EE5] flex items-center gap-1.5 whitespace-nowrap"
              >
                15-Gate Matrix <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              onClick={() => onNavigate('option-chain')}
              className="btn-tactile flex-1 sm:flex-none rounded-xl border border-[#232A3B] bg-[#0A0B0F]/80 px-3.5 sm:px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-[#6C3DF4]/60 hover:text-white whitespace-nowrap"
            >
              Option Chain
            </button>
          </div>
        </div>

        {/* Clean inline meters inside hero */}
        <div className="mt-5 sm:mt-6 pt-4 sm:pt-5 border-t border-[#232A3B] grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          <div className="space-y-1.5 sm:space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] sm:text-xs">
              <span className="text-slate-300 font-medium">Daily Profit Target (Realized Lock)</span>
              <span className="font-mono tabular-nums text-[#00C896]">
                {formatINR(rules.dailyProfitTarget, 0)} · {formatINR(rules.dailyStretchTarget, 0)}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0A0B0F]">
              <div className="h-full rounded-full bg-[#00C896] bar-glow-green transition-all duration-300" style={{width: `${profitProgress}%`}} />
            </div>
            <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
              <span>{account.dailyProfitLockActive ? 'Profit lock active — open winners keep trailing' : `${Math.round(profitProgress)}% to daily lock`}</span>
              <span>{Math.round(stretchProgress)}% stretch</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium">Daily Loss Guardrail</span>
              <span className="font-mono tabular-nums text-[#FF5A5F]">Limit −{formatINR(rules.maxDailyLoss, 0)}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0A0B0F]">
              <div className="h-full rounded-full bg-[#FF5A5F] bar-glow-red transition-all duration-300" style={{width: `${lossProgress}%`}} />
            </div>
            <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
              <span>{account.dailyLossLockActive ? 'Daily loss lock triggered' : `${Math.round(lossProgress)}% used`}</span>
              <span>Max risk {formatINR(rules.maxRiskPerTrade, 0)}/trade</span>
            </div>
          </div>
        </div>
      </section>

      {/* Upstox Market Cards Row */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-white">Indices &amp; Commodities</h2>
          <button onClick={() => onNavigate('markets')} className="text-xs font-medium text-[#8B6BFF] hover:text-[#A48BFF] flex items-center gap-1">
            View Markets <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          {(['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL'] as InstrumentId[]).map((id) => {
            const snap = market.instruments[id];
            const ev = evaluations[id];
            const isUp = (snap.changePct ?? 0) >= 0;
            return (
              <div
                key={id}
                className="card-glow min-w-0 rounded-2xl border border-[#232A3B] bg-[#131722] p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3"
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-white truncate">{snap.spec.name}</div>
                    <div className="text-[10px] sm:text-[11px] text-slate-500 truncate">{snap.spec.exchange} · Lot {snap.spec.lotSize}</div>
                  </div>
                  {snap.changePct !== null && (
                    isUp
                      ? <TrendingUp className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#00C896] shrink-0" />
                      : <TrendingDown className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#FF5A5F] shrink-0" />
                  )}
                </div>

                <div>
                  <div className="font-mono text-base sm:text-xl font-semibold tabular-nums text-white truncate">
                    {snap.spot !== null ? formatNum(snap.spot) : '—'}
                  </div>
                  <div className={`mt-0.5 font-mono text-[11px] sm:text-xs tabular-nums ${
                    snap.changePct === null ? 'text-slate-500' : isUp ? 'text-[#00C896]' : 'text-[#FF5A5F]'
                  }`}>
                    {snap.changePct !== null ? `${isUp ? '+' : ''}${snap.changePct}%` : 'UNAVAILABLE'}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2.5 sm:pt-3 border-t border-[#232A3B] gap-1.5">
                  <span className={`font-mono text-[10px] sm:text-[11px] font-semibold truncate ${
                    ev.hasDataUnavailable ? 'text-slate-500' : ev.eligibleForProposal ? 'text-[#00C896]' : 'text-amber-300'
                  }`}>
                    {ev.hasDataUnavailable ? 'Offline' : `Score ${ev.strategyScore}`}
                  </span>
                  <button
                    disabled={!ev.suggestedSymbol || !ev.suggestedEntry}
                    onClick={() => {
                      if (ev.suggestedSymbol && ev.suggestedEntry && ev.recommendedSide) {
                        onLoadTicket({
                          instrumentId: id,
                          symbol: ev.suggestedSymbol,
                          side: ev.recommendedSide,
                          price: ev.suggestedEntry,
                        });
                      }
                    }}
                    className="btn-tactile rounded-lg bg-[#0A0B0F] border border-[#232A3B] px-3 py-1 text-[11px] font-semibold text-slate-200 hover:border-[#6C3DF4] hover:bg-[#6C3DF4]/15 hover:text-white hover:shadow-[0_0_16px_-4px_rgba(108,61,244,0.6)] disabled:opacity-35"
                  >
                    Trade
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Split Lower Row: Active Positions + Quick Launch Tools */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl border border-[#232A3B] bg-[#131722] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#232A3B] px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-white">Open Positions ({openPos.length}/{rules.maxOpenPositions})</h2>
            <button onClick={() => onNavigate('positions')} className="text-xs font-medium text-[#8B6BFF] hover:text-[#A48BFF]">
              Manage
            </button>
          </div>
          {openPos.length === 0 ? (
            <div className="px-5 py-12 text-center space-y-2">
              <div className="text-sm font-medium text-slate-300">No active positions</div>
              <p className="text-xs text-slate-500">
                Use the 15-Gate Matrix or Option Chain to evaluate high-probability paper entries.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#232A3B]">
              {openPos.map((p) => (
                <div key={p.id} className="flex items-center justify-between px-5 py-3.5 text-xs">
                  <div>
                    <div className="font-mono font-semibold text-white">{p.symbol}</div>
                    <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      Qty {p.qty} · Entry {formatINR(p.entryPrice)} · SL {formatINR(p.stopLoss)} · TGT {formatINR(p.target)}
                    </div>
                  </div>
                  <div className={`font-mono text-sm font-semibold tabular-nums ${p.unrealizedPnl >= 0 ? 'text-[#00C896]' : 'text-[#FF5A5F]'}`}>
                    {formatSignedINR(p.unrealizedPnl)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#232A3B] bg-[#131722] p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-white">Quick Terminal Tools</h2>
          <div className="space-y-2">
            {[
              {label: 'Dash AI Rule Guardrails', sub: 'Plain-English to validated JSON', view: 'intelligence' as ViewId},
              {label: 'Live 15-Gate Matrix', sub: 'APEX ULTRA scoring & timers', view: 'apex-ultra' as ViewId},
              {label: 'Backtesting Replay', sub: 'Walk-forward after Indian charges', view: 'backtesting' as ViewId},
              {label: 'SHA-256 Audit Chain', sub: 'Verify tamper-evident logs', view: 'audit-logs' as ViewId},
            ].map((item) => (
              <button
                key={item.label}
                onClick={() => onNavigate(item.view)}
                className="btn-tactile w-full flex items-center justify-between rounded-xl border border-[#232A3B] bg-[#0A0B0F] px-3.5 py-2.5 text-left hover:border-[#6C3DF4]/60 hover:bg-[#161B2A] hover:shadow-[0_0_18px_-8px_rgba(108,61,244,0.5)]"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-100">{item.label}</div>
                  <div className="text-[11px] text-slate-500">{item.sub}</div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* 2. MARKETS */
export const MarketsView: React.FC<{
  market: MarketOverview;
  onSelectInstrument: (id: InstrumentId) => void;
  onNavigate: (v: ViewId) => void;
}> = ({market, onSelectInstrument, onNavigate}) => (
  <div className="space-y-4 sm:space-y-5 w-full min-w-0">
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <div className="min-w-0">
        <h1 className="font-display text-lg sm:text-xl font-semibold text-white">Markets</h1>
        <p className="text-[11px] sm:text-xs text-slate-400">Live index benchmarks, MCX Crude Oil, India VIX, NSE breadth &amp; global cues</p>
      </div>
      <HonestyBadge badge={market.badge} />
    </div>

    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
      {(['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL'] as InstrumentId[]).map((id) => {
        const snap = market.instruments[id];
        const pos = (snap.changePct ?? 0) >= 0;
        return (
          <button
            key={id}
            onClick={() => {
              onSelectInstrument(id);
              onNavigate('charts');
            }}
            className="text-left min-w-0 rounded-2xl border border-[#232A3B] bg-[#131722] p-3 sm:p-4 hover:border-[#6C3DF4]/60 transition"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] sm:text-xs font-semibold text-slate-200 truncate">{snap.spec.name}</span>
              <span className="text-[10px] text-slate-500 shrink-0">{snap.spec.exchange}</span>
            </div>
            <div className="mt-2 font-mono text-base sm:text-xl font-semibold tabular-nums text-white truncate">
              {snap.spot !== null ? formatNum(snap.spot) : '—'}
            </div>
            <div className={`mt-1 font-mono text-[11px] sm:text-xs tabular-nums truncate ${
              snap.changePct === null ? 'text-slate-500' : pos ? 'text-[#00C896]' : 'text-[#FF5A5F]'
            }`}>
              {snap.changePct !== null ? `${pos ? '+' : ''}${snap.changePct}% (${pos ? '+' : ''}${formatNum(snap.change)})` : 'UNAVAILABLE'}
            </div>
          </button>
        );
      })}
    </div>

    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
      <div className="rounded-2xl border border-[#232A3B] bg-[#131722] p-4">
        <div className="text-xs text-slate-400">India VIX</div>
        <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
          {market.indiaVix !== null ? formatNum(market.indiaVix) : '—'}
        </div>
        <div className="mt-1 text-[11px] text-slate-500">
          {market.indiaVix === null ? 'Feed disconnected' : market.indiaVix > 21 ? 'Spike regime — option buying cautioned' : 'Normal intraday volatility'}
        </div>
      </div>
      <div className="rounded-2xl border border-[#232A3B] bg-[#131722] p-4">
        <div className="text-xs text-slate-400">NSE Advance / Decline</div>
        <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
          {market.advances !== null ? `${market.advances} / ${market.declines}` : '—'}
        </div>
        <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
          A/D Ratio: {market.adRatio !== null ? market.adRatio : '—'} (&gt;1.2 Bull · &lt;0.8 Bear)
        </div>
      </div>
      <div className="rounded-2xl border border-[#232A3B] bg-[#131722] p-4">
        <div className="text-xs text-slate-400">MCX EIA Schedule</div>
        <div className={`mt-1 text-base font-semibold ${market.eiaBlackoutActive ? 'text-[#FF5A5F]' : 'text-white'}`}>
          {market.eiaBlackoutActive ? 'BLACKOUT ACTIVE' : 'Clear'}
        </div>
        <div className="mt-1 text-[11px] text-slate-500">{market.eiaNextEvent}</div>
      </div>
    </div>

    <div className="rounded-2xl border border-[#232A3B] bg-[#131722] overflow-hidden">
      <div className="border-b border-[#232A3B] px-5 py-3.5 font-display text-sm font-semibold text-white">
        Global Cues &amp; Benchmarks
      </div>
      <div className="divide-y divide-[#232A3B]">
        {market.globalCues.map((cue) => (
          <div key={cue.label} className="flex items-center justify-between px-5 py-3.5 text-xs hover:bg-[#1A1F2E]/50 transition">
            <span className="font-medium text-slate-200">{cue.label}</span>
            <div className="flex items-center gap-5">
              <span className="font-mono tabular-nums text-white">{cue.value}</span>
              <span className={`w-16 text-right font-mono tabular-nums ${
                cue.changePct === null ? 'text-slate-500' : cue.changePct >= 0 ? 'text-[#00C896]' : 'text-[#FF5A5F]'
              }`}>
                {cue.changePct !== null ? `${cue.changePct >= 0 ? '+' : ''}${cue.changePct}%` : '—'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

/* 3. WATCHLIST (Upstox Pro Web numbered 1–5 tabs + hover quick actions) */
export const WatchlistView: React.FC<{
  market: MarketOverview;
  activeTab: 1 | 2 | 3 | 4 | 5;
  onChangeTab: (tab: 1 | 2 | 3 | 4 | 5) => void;
  watchlists: WatchlistGroups;
  onPinItem: (item: PinnedWatchItem) => void;
  onUnpinItem: (symbol: string) => void;
  onSelectInstrument: (id: InstrumentId) => void;
  onNavigate: (view: ViewId) => void;
  onLoadTicket: (sel: ScalpTicketSelection) => void;
}> = (props) => (
  <div className="space-y-3.5 sm:space-y-4 w-full min-w-0">
    <div>
      <h1 className="font-display text-lg sm:text-xl font-semibold text-white">Watchlist</h1>
      <p className="text-[11px] sm:text-xs text-slate-400">
        Hover any row for instant [B] Buy CE, [S] Buy PE, Pro Chart, Option Chain &amp; Pin controls
      </p>
    </div>
    <WatchlistPanel {...props} />
  </div>
);

/* 5. OPTION CHAIN (Upstox Pro Web Power Tools + Top-5 Level-2 Depth Drawer) */
export const OptionChainView: React.FC<{
  market: MarketOverview;
  activeInstrument: InstrumentId;
  onSelectInstrument: (id: InstrumentId) => void;
  onLoadTicket: (sel: ScalpTicketSelection) => void;
  onPinItem: (item: PinnedWatchItem) => void;
  activeWatchlistTab: 1 | 2 | 3 | 4 | 5;
}> = ({market, activeInstrument, onSelectInstrument, onLoadTicket, onPinItem, activeWatchlistTab}) => {
  const [range, setRange] = useState<'5' | '10' | 'ALL'>('5');
  const [expiryChoice, setExpiryChoice] = useState<'CURRENT' | 'NEXT' | 'MONTHLY'>('CURRENT');
  const [mobileSide, setMobileSide] = useState<'BOTH' | 'CE' | 'PE'>('BOTH');
  const [colsOpen, setColsOpen] = useState(false);
  const [depthStrike, setDepthStrike] = useState<number | null>(null);
  const [cols, setCols] = useState({
    iv: true,
    delta: true,
    theta: false,
    gamma: false,
    vega: false,
    spread: true,
  });

  const instId: InstrumentId = activeInstrument === 'CRUDEOIL' ? 'NIFTY' : activeInstrument;
  const snap = market.instruments[instId];

  const {rows, maxOi, maxPain} = useMemo(() => {
    const strikes = Array.from(new Set(snap.optionChain.map((o) => o.strike))).sort((a, b) => a - b);
    const all = strikes.map((strike) => ({
      strike,
      ce: snap.optionChain.find((o) => o.strike === strike && o.side === 'CE'),
      pe: snap.optionChain.find((o) => o.strike === strike && o.side === 'PE'),
    }));

    const peakOi = all.reduce(
      (m, r) => Math.max(m, r.ce?.oi ?? 0, r.pe?.oi ?? 0),
      1,
    );

    // Compute approximate Max Pain strike
    let bestPainStrike: number | null = null;
    let lowestPain = Infinity;
    for (const cand of strikes) {
      let pain = 0;
      for (const r of all) {
        if (r.ce && cand > r.strike) pain += (cand - r.strike) * r.ce.oi;
        if (r.pe && cand < r.strike) pain += (r.strike - cand) * r.pe.oi;
      }
      if (pain < lowestPain) {
        lowestPain = pain;
        bestPainStrike = cand;
      }
    }

    const atmIdx = all.findIndex((r) => r.ce?.moneyness === 'ATM' || r.pe?.moneyness === 'ATM');
    let filtered = all;
    if (range !== 'ALL' && atmIdx >= 0) {
      const span = Number(range);
      filtered = all.slice(Math.max(0, atmIdx - span), atmIdx + span + 1);
    }

    return {rows: filtered, maxOi: peakOi, maxPain: bestPainStrike};
  }, [snap.optionChain, range]);

  const formatOiShort = (oi?: number) => {
    if (oi === undefined || oi === null) return '—';
    if (oi >= 100000) return `${(oi / 100000).toFixed(1)}L`;
    return `${(oi / 1000).toFixed(0)}k`;
  };

  const renderDepthPanel = (q: OptionQuote | undefined, label: string, bullSide: boolean) => {
    if (!q) return null;
    const bids = q.depthTop5Bids ?? [];
    const asks = q.depthTop5Asks ?? [];
    const totalBid = bids.reduce((s, b) => s + b.qty, 0);
    const totalAsk = asks.reduce((s, a) => s + a.qty, 0);
    const ratio = totalAsk > 0 ? totalBid / totalAsk : 0;
    const imbalanceOk = ratio >= 1.3;

    return (
      <div className="rounded-xl border border-[#1E222D] bg-[#0B0E14] p-2.5 sm:p-3 space-y-2 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] sm:text-[11px]">
          <span className={`font-mono font-bold truncate ${bullSide ? 'text-[#00B386]' : 'text-[#EB5B3C]'}`}>
            {label}: {q.symbol}
          </span>
          <span className={`font-mono text-[9px] sm:text-[10px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap ${
            imbalanceOk
              ? 'border-[#00B386]/40 bg-[#00B386]/15 text-[#00B386]'
              : 'border-[#1E222D] bg-[#131722] text-slate-400'
          }`}>
            Bid/Ask: {totalAsk > 0 ? `${ratio.toFixed(2)}x` : '—'} {imbalanceOk ? '(PASS)' : ''}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 font-mono text-[10px] tabular-nums">
          <div>
            <div className="text-[#00B386] font-semibold mb-1">TOP 5 BIDS ({totalBid})</div>
            {bids.length === 0 ? (
              <div className="text-slate-500">Depth unavailable</div>
            ) : (
              bids.map((lv, i) => (
                <div key={i} className="flex justify-between py-0.5 border-b border-[#1E222D]/60">
                  <span className="text-emerald-300">{formatNum(lv.price)}</span>
                  <span className="text-slate-300">{lv.qty}</span>
                </div>
              ))
            )}
          </div>
          <div>
            <div className="text-[#EB5B3C] font-semibold mb-1">TOP 5 ASKS ({totalAsk})</div>
            {asks.length === 0 ? (
              <div className="text-slate-500">Depth unavailable</div>
            ) : (
              asks.map((lv, i) => (
                <div key={i} className="flex justify-between py-0.5 border-b border-[#1E222D]/60">
                  <span className="text-rose-300">{formatNum(lv.price)}</span>
                  <span className="text-slate-300">{lv.qty}</span>
                </div>
              ))
            )}
          </div>
        </div>
        <div className="text-[10px] text-slate-500 font-mono">
          Spread: {q.spreadPct !== null ? `${q.spreadPct}%` : '—'} · Buildup: {q.buildupTag}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-2.5 sm:space-y-4 w-full min-w-0 max-w-full overflow-x-hidden">
      <div className="flex flex-wrap items-start sm:items-center justify-between gap-2 sm:gap-3 min-w-0">
        <div className="min-w-0 w-full sm:w-auto">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-display text-base sm:text-xl font-semibold text-white">Option Chain</h1>
            <div className="sm:hidden">
              <HonestyBadge badge={snap.badge} compact />
            </div>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] sm:text-xs text-slate-400">
            <span className="inline-flex items-center gap-1 rounded-md border border-[#1E222D] bg-[#131722] px-1.5 sm:px-2 py-0.5 text-slate-200">
              PCR <strong className="text-white font-mono ml-0.5">{snap.pcr ?? '—'}</strong>
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-[#5D20D3]/40 bg-[#5D20D3]/15 px-1.5 sm:px-2 py-0.5 text-purple-200">
              MP <strong className="font-mono ml-0.5">{maxPain ?? '—'}</strong>
            </span>
            <span>S <strong className="text-[#00B386] font-mono">{snap.oiSupportStrike ?? '—'}</strong></span>
            <span>R <strong className="text-[#EB5B3C] font-mono">{snap.oiResistanceStrike ?? '—'}</strong></span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto min-w-0">
          <div className="hidden sm:block">
            <HonestyBadge badge={snap.badge} compact />
          </div>

          {/* Index Switcher */}
          <div className="flex items-center gap-0.5 rounded-lg sm:rounded-xl border border-[#1E222D] bg-[#131722] p-0.5 sm:p-1 flex-1 sm:flex-none justify-between">
            {(['NIFTY', 'BANKNIFTY', 'SENSEX'] as InstrumentId[]).map((id) => (
              <button
                key={id}
                onClick={() => {
                  onSelectInstrument(id);
                  setDepthStrike(null);
                }}
                className={`flex-1 sm:flex-none rounded-md sm:rounded-lg px-2 sm:px-2.5 py-1 text-[10px] sm:text-[11px] font-medium transition whitespace-nowrap ${
                  instId === id ? 'bg-[#5D20D3] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {id === 'BANKNIFTY' ? 'BANKN' : id}
              </button>
            ))}
          </div>

          {/* Expiry Selector */}
          <label className="inline-flex items-center gap-1 rounded-lg border border-[#1E222D] bg-[#131722] px-2 py-1 text-[10px] sm:text-[11px] text-slate-200 shrink-0">
            <Calendar className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#A855F7]" />
            <select
              value={expiryChoice}
              onChange={(e) => setExpiryChoice(e.target.value as 'CURRENT' | 'NEXT' | 'MONTHLY')}
              className="bg-transparent text-[10px] sm:text-xs text-white focus:outline-none max-w-[92px] sm:max-w-none"
              aria-label="Option expiry"
            >
              <option value="CURRENT" className="bg-[#131722]">{snap.spec.expiryLabel}</option>
              <option value="NEXT" className="bg-[#131722]">Next Weekly</option>
              <option value="MONTHLY" className="bg-[#131722]">Monthly</option>
            </select>
          </label>

          {/* Strike Range Filter */}
          <div className="inline-flex items-center rounded-lg border border-[#1E222D] bg-[#131722] p-0.5 shrink-0">
            {(['5', '10', 'ALL'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`rounded px-1.5 sm:px-2 py-1 text-[10px] font-semibold ${
                  range === r ? 'bg-[#5D20D3] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {r === 'ALL' ? 'ALL' : `±${r}`}
              </button>
            ))}
          </div>

          {/* Mobile Side Mode Toggle (fits 100% on phone width) */}
          <div className="inline-flex md:hidden items-center rounded-lg border border-[#1E222D] bg-[#131722] p-0.5 shrink-0 ml-auto">
            {(['BOTH', 'CE', 'PE'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMobileSide(m)}
                className={`rounded px-2 py-1 text-[10px] font-semibold ${
                  mobileSide === m
                    ? m === 'CE'
                      ? 'bg-[#00B386]/25 text-[#00B386]'
                      : m === 'PE'
                        ? 'bg-[#EB5B3C]/25 text-[#EB5B3C]'
                        : 'bg-[#5D20D3] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {/* Greeks & Columns Toggle (Desktop table) */}
          <div className="relative hidden md:block">
            <button
              onClick={() => setColsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E222D] bg-[#131722] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-[#5D20D3]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> Greeks
            </button>
            {colsOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setColsOpen(false)} />
                <div className="absolute right-0 mt-1.5 z-40 w-44 rounded-xl border border-[#1E222D] bg-[#131722] p-2 shadow-2xl space-y-1 text-xs">
                  {(['iv', 'delta', 'theta', 'gamma', 'vega', 'spread'] as const).map((k) => (
                    <label key={k} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-[#1A1F2E] cursor-pointer uppercase text-[11px] text-slate-200">
                      <input
                        type="checkbox"
                        checked={cols[k]}
                        onChange={() => setCols((prev) => ({...prev, [k]: !prev[k]}))}
                        className="accent-[#5D20D3]"
                      />
                      {k}
                    </label>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl sm:rounded-2xl border border-[#1E222D] bg-[#131722] overflow-hidden w-full min-w-0">
        {rows.length === 0 ? (
          <div className="px-4 py-12 text-center text-xs text-slate-400">
            Option chain &amp; Level-2 depth are <strong className="text-[#EB5B3C]">UNAVAILABLE</strong> while broker feed is disconnected. Click <strong>Play</strong> in the top header to inspect live Greeks, OI walls, and Top-5 depth.
          </div>
        ) : (
          <>
            {/* MOBILE COMPACT TABLE: Zero horizontal scrolling on phone screens */}
            <div className="md:hidden w-full">
              <table className="w-full table-fixed border-collapse text-[10px]">
                <thead className="border-b border-[#1E222D] bg-[#0B0E14]/60 text-[9px] text-slate-400 uppercase">
                  {mobileSide === 'BOTH' ? (
                    <tr>
                      <th className="w-[19%] px-1 py-2 text-right font-medium">CE OI</th>
                      <th className="w-[22%] px-1 py-2 text-right font-medium text-[#00B386]">CE LTP</th>
                      <th className="w-[18%] px-0.5 py-2 text-center font-semibold text-white bg-[#0B0E14]">Strike</th>
                      <th className="w-[22%] px-1 py-2 text-left font-medium text-[#EB5B3C]">PE LTP</th>
                      <th className="w-[19%] px-1 py-2 text-left font-medium">PE OI</th>
                    </tr>
                  ) : (
                    <tr>
                      <th className="w-[24%] px-1.5 py-2 text-left font-semibold text-white bg-[#0B0E14]">Strike</th>
                      <th className="w-[22%] px-1 py-2 text-right font-medium">OI / Chg</th>
                      <th className="w-[21%] px-1 py-2 text-right font-medium">IV / Δ</th>
                      <th className={`w-[23%] px-1 py-2 text-right font-medium ${mobileSide === 'CE' ? 'text-[#00B386]' : 'text-[#EB5B3C]'}`}>
                        {mobileSide} LTP
                      </th>
                      <th className="w-[10%] px-1 py-2 text-center font-medium">Pin</th>
                    </tr>
                  )}
                </thead>
                <tbody className="divide-y divide-[#1E222D] font-mono tabular-nums">
                  {rows.map(({strike, ce, pe}) => {
                    const isAtm = ce?.moneyness === 'ATM' || pe?.moneyness === 'ATM';
                    const isSup = snap.oiSupportStrike === strike;
                    const isRes = snap.oiResistanceStrike === strike;
                    const ceBar = Math.min(100, ((ce?.oi ?? 0) / maxOi) * 100);
                    const peBar = Math.min(100, ((pe?.oi ?? 0) / maxOi) * 100);
                    const expanded = depthStrike === strike;

                    if (mobileSide !== 'BOTH') {
                      const q = mobileSide === 'CE' ? ce : pe;
                      const isCe = mobileSide === 'CE';
                      const bar = isCe ? ceBar : peBar;
                      return (
                        <React.Fragment key={strike}>
                          <tr className={`${isAtm ? 'bg-[#5D20D3]/15' : ''}`}>
                            <td className="px-1.5 py-1.5 bg-[#0B0E14]">
                              <button
                                onClick={() => setDepthStrike(expanded ? null : strike)}
                                className="flex flex-col items-start w-full text-left"
                              >
                                <span className="font-semibold text-white text-[11px] leading-tight">{strike}</span>
                                <span className="text-[8px] font-sans font-semibold leading-tight flex gap-1">
                                  {isAtm && <span className="text-[#A855F7]">ATM</span>}
                                  {isRes && <span className="text-[#EB5B3C]">RES</span>}
                                  {isSup && <span className="text-[#00B386]">SUP</span>}
                                  {!isAtm && !isRes && !isSup && <span className="text-slate-500">Depth</span>}
                                </span>
                              </button>
                            </td>
                            <td className="px-1 py-1.5 text-right relative overflow-hidden">
                              <div
                                className={`absolute right-0 top-0.5 bottom-0.5 pointer-events-none ${isCe ? 'bg-[#EB5B3C]/15' : 'bg-[#00B386]/15'}`}
                                style={{width: `${bar}%`}}
                              />
                              <div className="relative text-slate-200 leading-tight">{formatOiShort(q?.oi)}</div>
                              <div className={`relative text-[8.5px] leading-tight ${(q?.oiChange ?? 0) >= 0 ? (isCe ? 'text-[#EB5B3C]' : 'text-[#00B386]') : 'text-slate-400'}`}>
                                {q ? `${q.oiChange >= 0 ? '+' : ''}${formatOiShort(q.oiChange)}` : '—'}
                              </div>
                            </td>
                            <td className="px-1 py-1.5 text-right text-[9px] text-slate-400 leading-tight">
                              <div>{q ? `${q.iv}%` : '—'}</div>
                              <div className="text-slate-500">{q ? `Δ${q.delta}` : ''}</div>
                            </td>
                            <td className="px-1 py-1.5 text-right">
                              {q ? (
                                <button
                                  onClick={() =>
                                    onLoadTicket({instrumentId: instId, symbol: q.symbol, side: mobileSide, price: q.ltp})
                                  }
                                  className={`w-full rounded-md border px-1 py-1 text-[10px] font-semibold truncate ${
                                    isCe
                                      ? 'border-[#00B386]/45 bg-[#00B386]/15 text-[#00B386]'
                                      : 'border-[#EB5B3C]/45 bg-[#EB5B3C]/15 text-[#EB5B3C]'
                                  }`}
                                >
                                  {formatNum(q.ltp)}
                                </button>
                              ) : '—'}
                            </td>
                            <td className="px-0.5 py-1.5 text-center">
                              {q && (
                                <button
                                  onClick={() =>
                                    onPinItem({symbol: q.symbol, instrumentId: instId, side: mobileSide, kind: 'OPTIONS'})
                                  }
                                  className="rounded p-1 text-slate-400 hover:text-[#A855F7]"
                                  aria-label={`Pin ${q.symbol}`}
                                >
                                  <Pin className="h-3 w-3 mx-auto" />
                                </button>
                              )}
                            </td>
                          </tr>
                          {expanded && (
                            <tr>
                              <td colSpan={5} className="bg-[#0D1017] p-2 border-b border-[#1E222D]">
                                {renderDepthPanel(q, `${mobileSide} DEPTH`, isCe)}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    }

                    return (
                      <React.Fragment key={strike}>
                        <tr className={`${isAtm ? 'bg-[#5D20D3]/15' : ''}`}>
                          {/* CE OI */}
                          <td className="px-1 py-1.5 text-right relative overflow-hidden">
                            <div className="absolute right-0 top-0.5 bottom-0.5 bg-[#EB5B3C]/15 pointer-events-none" style={{width: `${ceBar}%`}} />
                            <div className="relative text-slate-200 leading-tight">{formatOiShort(ce?.oi)}</div>
                            <div className="relative text-[8px] text-slate-400 leading-tight truncate">
                              {ce ? `Δ${ce.delta}` : ''}
                            </div>
                          </td>
                          {/* CE LTP */}
                          <td className="px-1 py-1.5 text-right">
                            {ce ? (
                              <button
                                onClick={() =>
                                  onLoadTicket({instrumentId: instId, symbol: ce.symbol, side: 'CE', price: ce.ltp})
                                }
                                className="w-full rounded border border-[#00B386]/45 bg-[#00B386]/15 px-1 py-1 font-semibold text-[#00B386] text-[10px] leading-tight truncate"
                              >
                                {formatNum(ce.ltp)}
                              </button>
                            ) : '—'}
                          </td>
                          {/* Strike */}
                          <td className="px-0.5 py-1.5 text-center bg-[#0B0E14]">
                            <button
                              onClick={() => setDepthStrike(expanded ? null : strike)}
                              className="w-full flex flex-col items-center justify-center"
                              title="Tap for Top-5 Depth"
                            >
                              <span className="font-semibold text-white text-[10.5px] leading-tight">{strike}</span>
                              <span className="text-[7.5px] font-sans font-semibold leading-tight flex items-center gap-0.5">
                                {isAtm && <span className="text-[#A855F7]">ATM</span>}
                                {isRes && <span className="text-[#EB5B3C]">RES</span>}
                                {isSup && <span className="text-[#00B386]">SUP</span>}
                              </span>
                            </button>
                          </td>
                          {/* PE LTP */}
                          <td className="px-1 py-1.5 text-left">
                            {pe ? (
                              <button
                                onClick={() =>
                                  onLoadTicket({instrumentId: instId, symbol: pe.symbol, side: 'PE', price: pe.ltp})
                                }
                                className="w-full rounded border border-[#EB5B3C]/45 bg-[#EB5B3C]/15 px-1 py-1 font-semibold text-[#EB5B3C] text-[10px] leading-tight truncate"
                              >
                                {formatNum(pe.ltp)}
                              </button>
                            ) : '—'}
                          </td>
                          {/* PE OI */}
                          <td className="px-1 py-1.5 text-left relative overflow-hidden">
                            <div className="absolute left-0 top-0.5 bottom-0.5 bg-[#00B386]/15 pointer-events-none" style={{width: `${peBar}%`}} />
                            <div className="relative text-slate-200 leading-tight">{formatOiShort(pe?.oi)}</div>
                            <div className="relative text-[8px] text-slate-400 leading-tight truncate">
                              {pe ? `Δ${pe.delta}` : ''}
                            </div>
                          </td>
                        </tr>
                        {expanded && (
                          <tr>
                            <td colSpan={5} className="bg-[#0D1017] p-2 border-b border-[#1E222D]">
                              <div className="space-y-2">
                                {renderDepthPanel(ce, 'CE DEPTH', true)}
                                {renderDepthPanel(pe, 'PE DEPTH', false)}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
              <div className="border-t border-[#1E222D] bg-[#0B0E14]/50 px-2.5 py-1.5 text-[9.5px] text-slate-500 text-center">
                Tap any LTP to trade · Tap Strike for Top-5 Depth · Use CE/PE toggle for IV &amp; Pin
              </div>
            </div>

            {/* DESKTOP FULL OPTION CHAIN TABLE */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-[#1E222D] text-[10px] text-slate-400">
                  <tr>
                    <th className="px-2.5 py-2.5 text-right font-medium">CE OI / Chg</th>
                    {(cols.iv || cols.delta || cols.theta || cols.gamma || cols.vega) && (
                      <th className="px-2.5 py-2.5 text-right font-medium">CE Greeks</th>
                    )}
                    {cols.spread && <th className="px-2.5 py-2.5 text-right font-medium">Spr%</th>}
                    <th className="px-2.5 py-2.5 text-right font-medium text-[#00B386]">CE LTP</th>
                    <th className="px-3 py-2.5 text-center font-semibold text-white bg-[#0B0E14]">Strike / Depth</th>
                    <th className="px-2.5 py-2.5 text-left font-medium text-[#EB5B3C]">PE LTP</th>
                    {cols.spread && <th className="px-2.5 py-2.5 text-left font-medium">Spr%</th>}
                    {(cols.iv || cols.delta || cols.theta || cols.gamma || cols.vega) && (
                      <th className="px-2.5 py-2.5 text-left font-medium">PE Greeks</th>
                    )}
                    <th className="px-2.5 py-2.5 text-left font-medium">PE OI / Chg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E222D] font-mono tabular-nums">
                  {rows.map(({strike, ce, pe}) => {
                    const isAtm = ce?.moneyness === 'ATM' || pe?.moneyness === 'ATM';
                    const isSup = snap.oiSupportStrike === strike;
                    const isRes = snap.oiResistanceStrike === strike;
                    const ceBar = Math.min(100, ((ce?.oi ?? 0) / maxOi) * 100);
                    const peBar = Math.min(100, ((pe?.oi ?? 0) / maxOi) * 100);
                    const showGreeks = cols.iv || cols.delta || cols.theta || cols.gamma || cols.vega;
                    const greekStr = (q?: OptionQuote) => {
                      if (!q) return '—';
                      const parts: string[] = [];
                      if (cols.iv) parts.push(`IV ${q.iv}%`);
                      if (cols.delta) parts.push(`Δ${q.delta}`);
                      if (cols.theta) parts.push(`Θ${q.theta}`);
                      if (cols.gamma) parts.push(`Γ${q.gamma}`);
                      if (cols.vega) parts.push(`V${q.vega}`);
                      return parts.join(' · ');
                    };
                    const expanded = depthStrike === strike;

                    return (
                      <React.Fragment key={strike}>
                        <tr className={`transition ${isAtm ? 'bg-[#5D20D3]/12' : 'hover:bg-[#1A1F2E]/50'}`}>
                          {/* CE OI + Horizontal Progress Bar */}
                          <td className="px-2.5 py-2 text-right relative min-w-[110px]">
                            <div className="absolute right-0 top-1 bottom-1 bg-[#EB5B3C]/12 pointer-events-none" style={{width: `${ceBar}%`}} />
                            <div className="relative text-slate-200">{ce ? `${(ce.oi / 1000).toFixed(0)}k` : '—'}</div>
                            <div className={`relative text-[10px] ${(ce?.oiChange ?? 0) >= 0 ? 'text-[#EB5B3C]' : 'text-[#00B386]'}`}>
                              {ce ? `${ce.oiChange >= 0 ? '+' : ''}${(ce.oiChange / 1000).toFixed(1)}k` : ''}
                            </div>
                          </td>
                          {showGreeks && (
                            <td className="px-2.5 py-2 text-right text-[10px] text-slate-400 whitespace-nowrap">
                              {greekStr(ce)}
                            </td>
                          )}
                          {cols.spread && (
                            <td className="px-2.5 py-2 text-right text-slate-400">
                              {ce?.spreadPct !== null && ce?.spreadPct !== undefined ? `${ce.spreadPct}%` : '—'}
                            </td>
                          )}
                          <td className="px-2.5 py-2 text-right whitespace-nowrap">
                            {ce ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  onClick={() =>
                                    onPinItem({
                                      symbol: ce.symbol,
                                      instrumentId: instId,
                                      side: 'CE',
                                      kind: 'OPTIONS',
                                    })
                                  }
                                  title={`Pin ${ce.symbol} to Watchlist #${activeWatchlistTab}`}
                                  className="rounded p-1 text-slate-500 hover:text-[#A855F7] hover:bg-[#5D20D3]/15"
                                >
                                  <Pin className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() =>
                                    onLoadTicket({instrumentId: instId, symbol: ce.symbol, side: 'CE', price: ce.ltp})
                                  }
                                  className="rounded-lg border border-[#00B386]/45 bg-[#00B386]/15 px-2.5 py-1 font-semibold text-[#00B386] hover:bg-[#00B386]/25"
                                >
                                  {formatNum(ce.ltp)}
                                </button>
                              </div>
                            ) : '—'}
                          </td>
                          {/* Strike + Depth Drawer Toggle + OI Wall Tags */}
                          <td className="px-3 py-2 text-center bg-[#0B0E14] whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              <span className="font-semibold text-white">{strike}</span>
                              <button
                                onClick={() => setDepthStrike(expanded ? null : strike)}
                                title="Toggle Top-5 Bid/Ask Level-2 Depth"
                                className={`rounded p-1 border transition ${
                                  expanded
                                    ? 'border-[#5D20D3] bg-[#5D20D3]/25 text-white'
                                    : 'border-[#1E222D] text-slate-400 hover:text-white'
                                }`}
                              >
                                <BookOpen className="h-3 w-3" />
                              </button>
                            </div>
                            <div className="flex items-center justify-center gap-1 mt-0.5 text-[9px] font-sans font-semibold">
                              {isAtm && <span className="text-[#A855F7]">ATM</span>}
                              {isRes && <span className="text-[#EB5B3C]">RES WALL</span>}
                              {isSup && <span className="text-[#00B386]">SUP WALL</span>}
                            </div>
                          </td>
                          <td className="px-2.5 py-2 text-left whitespace-nowrap">
                            {pe ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  onClick={() =>
                                    onLoadTicket({instrumentId: instId, symbol: pe.symbol, side: 'PE', price: pe.ltp})
                                  }
                                  className="rounded-lg border border-[#EB5B3C]/45 bg-[#EB5B3C]/15 px-2.5 py-1 font-semibold text-[#EB5B3C] hover:bg-[#EB5B3C]/25"
                                >
                                  {formatNum(pe.ltp)}
                                </button>
                                <button
                                  onClick={() =>
                                    onPinItem({
                                      symbol: pe.symbol,
                                      instrumentId: instId,
                                      side: 'PE',
                                      kind: 'OPTIONS',
                                    })
                                  }
                                  title={`Pin ${pe.symbol} to Watchlist #${activeWatchlistTab}`}
                                  className="rounded p-1 text-slate-500 hover:text-[#A855F7] hover:bg-[#5D20D3]/15"
                                >
                                  <Pin className="h-3 w-3" />
                                </button>
                              </div>
                            ) : '—'}
                          </td>
                          {cols.spread && (
                            <td className="px-2.5 py-2 text-left text-slate-400">
                              {pe?.spreadPct !== null && pe?.spreadPct !== undefined ? `${pe.spreadPct}%` : '—'}
                            </td>
                          )}
                          {showGreeks && (
                            <td className="px-2.5 py-2 text-left text-[10px] text-slate-400 whitespace-nowrap">
                              {greekStr(pe)}
                            </td>
                          )}
                          {/* PE OI + Horizontal Progress Bar */}
                          <td className="px-2.5 py-2 text-left relative min-w-[110px]">
                            <div className="absolute left-0 top-1 bottom-1 bg-[#00B386]/12 pointer-events-none" style={{width: `${peBar}%`}} />
                            <div className="relative text-slate-200">{pe ? `${(pe.oi / 1000).toFixed(0)}k` : '—'}</div>
                            <div className={`relative text-[10px] ${(pe?.oiChange ?? 0) >= 0 ? 'text-[#00B386]' : 'text-[#EB5B3C]'}`}>
                              {pe ? `${pe.oiChange >= 0 ? '+' : ''}${(pe.oiChange / 1000).toFixed(1)}k` : ''}
                            </div>
                          </td>
                        </tr>
                        {expanded && (
                          <tr>
                            <td colSpan={9} className="bg-[#0D1017] p-3 border-b border-[#1E222D]">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {renderDepthPanel(ce, 'CE DEPTH', true)}
                                {renderDepthPanel(pe, 'PE DEPTH', false)}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
