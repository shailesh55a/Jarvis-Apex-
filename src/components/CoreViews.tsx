import {
  ArrowRight,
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
import {HonestyBadge, formatINR, formatISTTime, formatNum, formatSignedINR} from './ui/Badges';

/* 1. HOME — Simple, spacious light overview (NIFTY, BANKNIFTY, Today's P&L, Open Positions) */
export const HomeView: React.FC<{
  account: AccountState;
  rules: RiskRulesConfig;
  market: MarketOverview;
  evaluations: Record<InstrumentId, ApexEvaluation>;
  positions: Position[];
  onNavigate: (view: ViewId) => void;
  onEnableReplay: () => void;
  onLoadTicket: (sel: ScalpTicketSelection) => void;
  onSelectInstrument: (id: InstrumentId) => void;
  onClosePosition?: (id: string, fraction: number) => Promise<void>;
}> = ({
  account,
  rules,
  market,
  evaluations,
  positions,
  onNavigate,
  onEnableReplay,
  onLoadTicket,
  onSelectInstrument,
  onClosePosition,
}) => {
  const [closingId, setClosingId] = useState<string | null>(null);
  const openPos = positions.filter((p) => p.status === 'OPEN');
  const totalEquity = account.startingCapital + account.cumulativePnl + account.unrealizedPnl;
  const dailyNet = account.realizedDailyPnl + account.unrealizedPnl;
  const profitProgress = Math.min(100, Math.max(0, (account.realizedDailyPnl / Math.max(1, rules.dailyProfitTarget)) * 100));
  const lossProgress =
    account.realizedDailyPnl < 0
      ? Math.min(100, (Math.abs(account.realizedDailyPnl) / Math.max(1, rules.maxDailyLoss)) * 100)
      : 0;

  const handleQuickExit = async (id: string) => {
    if (!onClosePosition) return;
    setClosingId(id);
    try {
      await onClosePosition(id, 1);
    } finally {
      setClosingId(null);
    }
  };

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Primary Capital & Today's P&L Card */}
      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5 sm:p-7">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B6675]">
              <span>Today&apos;s P&amp;L</span>
              <span aria-hidden="true">·</span>
              <HonestyBadge badge={market.badge} />
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-3">
              <span
                className={`text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums ${
                  dailyNet > 0 ? 'text-[#16A34A]' : dailyNet < 0 ? 'text-[#DC2626]' : 'text-[#1B2430]'
                }`}
              >
                {formatSignedINR(dailyNet)}
              </span>
              <span className="text-sm text-[#5B6675] tabular-nums">
                Portfolio {formatINR(totalEquity, 0)}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 sm:flex sm:flex-wrap gap-x-8 gap-y-3 text-sm tabular-nums">
              <div>
                <div className="text-xs text-[#5B6675]">Available balance</div>
                <div className="mt-0.5 font-semibold text-[#1B2430]">{formatINR(account.availableBalance, 0)}</div>
              </div>
              <div>
                <div className="text-xs text-[#5B6675]">Capital invested</div>
                <div className="mt-0.5 font-semibold text-[#1B2430]">{formatINR(account.investedAmount, 0)}</div>
              </div>
              <div>
                <div className="text-xs text-[#5B6675]">Realized today</div>
                <div
                  className={`mt-0.5 font-semibold ${
                    account.realizedDailyPnl > 0
                      ? 'text-[#16A34A]'
                      : account.realizedDailyPnl < 0
                        ? 'text-[#DC2626]'
                        : 'text-[#1B2430]'
                  }`}
                >
                  {formatSignedINR(account.realizedDailyPnl)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#5B6675]">Trades used</div>
                <div className="mt-0.5 font-semibold text-[#1B2430]">
                  {account.tradesToday} / {rules.maxTradesPerDay}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {market.feedMode === 'UNAVAILABLE' ? (
              <button
                onClick={onEnableReplay}
                className="rounded-lg bg-[#4F46E5] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#4338CA] transition-colors whitespace-nowrap"
              >
                Start Simulator
              </button>
            ) : (
              <button
                onClick={() => onNavigate('workspace')}
                className="rounded-lg bg-[#4F46E5] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#4338CA] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                Open Trade Desk <ArrowRight className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={() => onNavigate('risk-center')}
              className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-medium text-[#1B2430] hover:bg-[#F6F7F9] transition-colors whitespace-nowrap"
            >
              Risk Limits
            </button>
          </div>
        </div>

        {/* Simple inline daily limit progress */}
        <div className="mt-6 pt-5 border-t border-[#E5E7EB] grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#1B2430]">Daily profit target</span>
              <span className="text-[#5B6675] tabular-nums">
                {formatINR(rules.dailyProfitTarget, 0)} lock
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#F1F3F6] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#16A34A] transition-all duration-300"
                style={{width: `${profitProgress}%`}}
              />
            </div>
            <div className="text-xs text-[#5B6675] tabular-nums">
              {account.dailyProfitLockActive
                ? 'Profit lock is active for today'
                : `${Math.round(profitProgress)}% reached · Stretch ${formatINR(rules.dailyStretchTarget, 0)}`}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#1B2430]">Daily loss limit</span>
              <span className="text-[#5B6675] tabular-nums">
                −{formatINR(rules.maxDailyLoss, 0)} max
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#F1F3F6] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#DC2626] transition-all duration-300"
                style={{width: `${lossProgress}%`}}
              />
            </div>
            <div className="text-xs text-[#5B6675] tabular-nums">
              {account.dailyLossLockActive
                ? 'Daily loss limit reached — new entries paused'
                : `${Math.round(lossProgress)}% used · Max risk ${formatINR(rules.maxRiskPerTrade, 0)} per trade`}
            </div>
          </div>
        </div>
      </section>

      {/* Primary Benchmarks: NIFTY 50 & BANK NIFTY */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#1B2430]">Key indices</h2>
          <button
            onClick={() => onNavigate('markets')}
            className="text-xs font-medium text-[#4F46E5] hover:text-[#4338CA] whitespace-nowrap"
          >
            All markets
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(['NIFTY', 'BANKNIFTY'] as InstrumentId[]).map((id) => {
            const snap = market.instruments[id];
            const ev = evaluations[id];
            const isUp = (snap.changePct ?? 0) >= 0;
            return (
              <div
                key={id}
                className="rounded-xl border border-[#E5E7EB] bg-white p-5 sm:p-6 flex flex-col justify-between gap-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#1B2430]">{snap.spec.name}</div>
                    <div className="mt-0.5 text-xs text-[#5B6675]">
                      {snap.spec.exchange} · Lot size {snap.spec.lotSize}
                      {snap.lastUpdated ? ` · ${formatISTTime(snap.lastUpdated)}` : ''}
                    </div>
                  </div>
                  {snap.changePct !== null &&
                    (isUp ? (
                      <TrendingUp className="h-5 w-5 text-[#16A34A] shrink-0" />
                    ) : (
                      <TrendingDown className="h-5 w-5 text-[#DC2626] shrink-0" />
                    ))}
                </div>

                <div>
                  <div className="text-3xl font-semibold tracking-tight tabular-nums text-[#1B2430]">
                    {snap.spot !== null ? formatNum(snap.spot) : '—'}
                  </div>
                  <div
                    className={`mt-1 text-sm font-medium tabular-nums ${
                      snap.changePct === null
                        ? 'text-[#5B6675]'
                        : isUp
                          ? 'text-[#16A34A]'
                          : 'text-[#DC2626]'
                    }`}
                  >
                    {snap.changePct !== null
                      ? `${isUp ? '+' : ''}${formatNum(snap.change)} (${isUp ? '+' : ''}${snap.changePct}%)`
                      : 'Simulator paused — tap Start Simulator'}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E5E7EB] flex items-center justify-between gap-3">
                  <div className="text-xs text-[#5B6675] tabular-nums">
                    {ev.hasDataUnavailable
                      ? 'Waiting for live ticks'
                      : `Setup score ${ev.strategyScore}/100 · PCR ${snap.pcr ?? '—'}`}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        onSelectInstrument(id);
                        onNavigate('charts');
                      }}
                      className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#1B2430] hover:bg-[#F6F7F9] transition-colors"
                    >
                      Chart
                    </button>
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
                      className="rounded-lg bg-[#4F46E5] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#4338CA] disabled:opacity-40 transition-colors"
                    >
                      Trade
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Open Positions */}
      <section className="rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-[#1B2430]">Open positions</h2>
            <span className="text-xs text-[#5B6675] tabular-nums">
              {openPos.length} / {rules.maxOpenPositions}
            </span>
          </div>
          <button
            onClick={() => onNavigate('positions')}
            className="text-xs font-medium text-[#4F46E5] hover:text-[#4338CA]"
          >
            Manage all
          </button>
        </div>

        {openPos.length === 0 ? (
          <div className="px-5 py-12 text-center space-y-3">
            <div className="text-sm font-medium text-[#1B2430]">No open positions</div>
            <p className="text-xs text-[#5B6675] max-w-sm mx-auto">
              Use the Trade desk to place a paper order or review setups in Research.
            </p>
            <button
              onClick={() => onNavigate('workspace')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-medium text-[#1B2430] hover:bg-[#F6F7F9]"
            >
              Go to Trade <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F6F7F9] border-b border-[#E5E7EB] text-xs text-[#5B6675]">
                <tr>
                  <th className="px-5 py-3 text-left font-medium">Contract</th>
                  <th className="px-4 py-3 text-right font-medium">Qty</th>
                  <th className="px-4 py-3 text-right font-medium">Entry</th>
                  <th className="px-4 py-3 text-right font-medium">LTP</th>
                  <th className="px-4 py-3 text-right font-medium">SL / Target</th>
                  <th className="px-4 py-3 text-right font-medium">P&amp;L</th>
                  {onClosePosition && <th className="px-5 py-3 text-right font-medium">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                {openPos.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F6F7F9]/60 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-[#1B2430]">{p.symbol}</div>
                      <div className="text-xs text-[#5B6675]">
                        {p.side} · {formatISTTime(p.openedAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right text-[#1B2430]">{p.qty}</td>
                    <td className="px-4 py-3.5 text-right text-[#1B2430]">{formatINR(p.entryPrice)}</td>
                    <td className="px-4 py-3.5 text-right text-[#1B2430]">{formatINR(p.currentPrice)}</td>
                    <td className="px-4 py-3.5 text-right text-xs text-[#5B6675]">
                      {formatINR(p.stopLoss)} / {formatINR(p.target)}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-semibold ${
                        p.unrealizedPnl > 0
                          ? 'text-[#16A34A]'
                          : p.unrealizedPnl < 0
                            ? 'text-[#DC2626]'
                            : 'text-[#1B2430]'
                      }`}
                    >
                      {formatSignedINR(p.unrealizedPnl)}
                    </td>
                    {onClosePosition && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          disabled={closingId === p.id}
                          onClick={() => handleQuickExit(p.id)}
                          className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#1B2430] hover:bg-[#F6F7F9] disabled:opacity-40"
                        >
                          {closingId === p.id ? 'Closing...' : 'Exit'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

/* 2. MARKETS — Secondary benchmarks, India VIX, breadth & global cues */
export const MarketsView: React.FC<{
  market: MarketOverview;
  onSelectInstrument: (id: InstrumentId) => void;
  onNavigate: (v: ViewId) => void;
}> = ({market, onSelectInstrument, onNavigate}) => (
  <div className="space-y-6 w-full min-w-0">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-lg font-semibold text-[#1B2430]">Markets</h2>
        <p className="text-sm text-[#5B6675]">
          Indices, MCX Crude Oil, India VIX, breadth, and global cues
        </p>
      </div>
      <HonestyBadge badge={market.badge} />
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
            className="text-left rounded-xl border border-[#E5E7EB] bg-white p-5 hover:border-[#4F46E5] transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#1B2430]">{snap.spec.name}</span>
              <span className="text-xs text-[#5B6675]">{snap.spec.exchange}</span>
            </div>
            <div className="mt-3 text-2xl font-semibold tabular-nums text-[#1B2430]">
              {snap.spot !== null ? formatNum(snap.spot) : '—'}
            </div>
            <div
              className={`mt-1 text-xs font-medium tabular-nums ${
                snap.changePct === null ? 'text-[#5B6675]' : pos ? 'text-[#16A34A]' : 'text-[#DC2626]'
              }`}
            >
              {snap.changePct !== null
                ? `${pos ? '+' : ''}${snap.changePct}% (${pos ? '+' : ''}${formatNum(snap.change)})`
                : 'Unavailable'}
            </div>
          </button>
        );
      })}
    </div>

    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <div className="text-xs text-[#5B6675]">India VIX</div>
        <div className="mt-1.5 text-2xl font-semibold tabular-nums text-[#1B2430]">
          {market.indiaVix !== null ? formatNum(market.indiaVix) : '—'}
        </div>
        <div className="mt-1 text-xs text-[#5B6675]">
          {market.indiaVix === null
            ? 'Feed paused'
            : market.indiaVix > 21
              ? 'Elevated volatility — trade smaller size'
              : 'Normal intraday volatility'}
        </div>
      </div>
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <div className="text-xs text-[#5B6675]">NSE Advance / Decline</div>
        <div className="mt-1.5 text-2xl font-semibold tabular-nums text-[#1B2430]">
          {market.advances !== null ? `${market.advances} / ${market.declines}` : '—'}
        </div>
        <div className="mt-1 text-xs text-[#5B6675] tabular-nums">
          A/D Ratio: {market.adRatio !== null ? market.adRatio : '—'}
        </div>
      </div>
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <div className="text-xs text-[#5B6675]">MCX EIA Schedule</div>
        <div className="mt-1.5 text-lg font-semibold text-[#1B2430]">
          {market.eiaBlackoutActive ? 'Blackout Active' : 'Clear'}
        </div>
        <div className="mt-1 text-xs text-[#5B6675]">{market.eiaNextEvent}</div>
      </div>
    </div>

    <div className="rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
      <div className="border-b border-[#E5E7EB] px-5 py-3.5 text-sm font-semibold text-[#1B2430]">
        Global cues &amp; benchmarks
      </div>
      <div className="divide-y divide-[#E5E7EB]">
        {market.globalCues.map((cue) => (
          <div key={cue.label} className="flex items-center justify-between px-5 py-3.5 text-sm hover:bg-[#F6F7F9]/60">
            <span className="font-medium text-[#1B2430]">{cue.label}</span>
            <div className="flex items-center gap-6 tabular-nums">
              <span className="text-[#1B2430]">{cue.value}</span>
              <span
                className={`w-16 text-right font-medium ${
                  cue.changePct === null
                    ? 'text-[#5B6675]'
                    : cue.changePct >= 0
                      ? 'text-[#16A34A]'
                      : 'text-[#DC2626]'
                }`}
              >
                {cue.changePct !== null ? `${cue.changePct >= 0 ? '+' : ''}${cue.changePct}%` : '—'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

/* 3. WATCHLIST */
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
  <div className="space-y-4 w-full min-w-0">
    <div>
      <h2 className="text-lg font-semibold text-[#1B2430]">Watchlist</h2>
      <p className="text-sm text-[#5B6675]">
        Select any instrument to open its chart, option chain, or buy/sell ticket.
      </p>
    </div>
    <WatchlistPanel {...props} />
  </div>
);

/* 4. OPTION CHAIN — Clean light theme with mobile fit & Level-2 depth */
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

    const peakOi = all.reduce((m, r) => Math.max(m, r.ce?.oi ?? 0, r.pe?.oi ?? 0), 1);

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

  const renderDepthPanel = (q: OptionQuote | undefined, label: string) => {
    if (!q) return null;
    const bids = q.depthTop5Bids ?? [];
    const asks = q.depthTop5Asks ?? [];
    const totalBid = bids.reduce((s, b) => s + b.qty, 0);
    const totalAsk = asks.reduce((s, a) => s + a.qty, 0);
    const ratio = totalAsk > 0 ? totalBid / totalAsk : 0;

    return (
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-3 space-y-2 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#1B2430]">
            {label}: {q.symbol}
          </span>
          <span className="text-[#5B6675] tabular-nums">
            Bid/Ask ratio: {totalAsk > 0 ? `${ratio.toFixed(2)}x` : '—'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-4 text-xs tabular-nums">
          <div>
            <div className="text-[#16A34A] font-medium mb-1">Top 5 Bids ({totalBid})</div>
            {bids.length === 0 ? (
              <div className="text-[#5B6675]">Unavailable</div>
            ) : (
              bids.map((lv, i) => (
                <div key={i} className="flex justify-between py-1 border-b border-[#E5E7EB]/70">
                  <span className="text-[#16A34A]">{formatNum(lv.price)}</span>
                  <span className="text-[#1B2430]">{lv.qty}</span>
                </div>
              ))
            )}
          </div>
          <div>
            <div className="text-[#DC2626] font-medium mb-1">Top 5 Asks ({totalAsk})</div>
            {asks.length === 0 ? (
              <div className="text-[#5B6675]">Unavailable</div>
            ) : (
              asks.map((lv, i) => (
                <div key={i} className="flex justify-between py-1 border-b border-[#E5E7EB]/70">
                  <span className="text-[#DC2626]">{formatNum(lv.price)}</span>
                  <span className="text-[#1B2430]">{lv.qty}</span>
                </div>
              ))
            )}
          </div>
        </div>
        <div className="text-[11px] text-[#5B6675]">
          Spread {q.spreadPct !== null ? `${q.spreadPct}%` : '—'} · {q.buildupTag}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 w-full min-w-0 max-w-full overflow-x-hidden">
      <div className="flex flex-wrap items-start sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-[#1B2430]">Option Chain</h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5B6675] tabular-nums">
            <span>PCR <strong className="text-[#1B2430]">{snap.pcr ?? '—'}</strong></span>
            <span>Max Pain <strong className="text-[#1B2430]">{maxPain ?? '—'}</strong></span>
            <span>Support <strong className="text-[#1B2430]">{snap.oiSupportStrike ?? '—'}</strong></span>
            <span>Resistance <strong className="text-[#1B2430]">{snap.oiResistanceStrike ?? '—'}</strong></span>
            <span aria-hidden="true">·</span>
            <HonestyBadge badge={snap.badge} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="flex items-center rounded-lg border border-[#E5E7EB] bg-white p-0.5">
            {(['NIFTY', 'BANKNIFTY', 'SENSEX'] as InstrumentId[]).map((id) => (
              <button
                key={id}
                onClick={() => {
                  onSelectInstrument(id);
                  setDepthStrike(null);
                }}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  instId === id ? 'bg-[#4F46E5] text-white' : 'text-[#5B6675] hover:text-[#1B2430]'
                }`}
              >
                {id === 'BANKNIFTY' ? 'BANKN' : id}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-[#1B2430]">
            <Calendar className="h-3.5 w-3.5 text-[#5B6675]" />
            <select
              value={expiryChoice}
              onChange={(e) => setExpiryChoice(e.target.value as 'CURRENT' | 'NEXT' | 'MONTHLY')}
              className="bg-transparent text-xs text-[#1B2430] focus:outline-none"
              aria-label="Option expiry"
            >
              <option value="CURRENT">{snap.spec.expiryLabel}</option>
              <option value="NEXT">Next Weekly</option>
              <option value="MONTHLY">Monthly</option>
            </select>
          </label>

          <div className="inline-flex items-center rounded-lg border border-[#E5E7EB] bg-white p-0.5">
            {(['5', '10', 'ALL'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`rounded-md px-2 py-1 text-xs font-medium ${
                  range === r ? 'bg-[#4F46E5] text-white' : 'text-[#5B6675] hover:text-[#1B2430]'
                }`}
              >
                {r === 'ALL' ? 'All' : `±${r}`}
              </button>
            ))}
          </div>

          <div className="inline-flex md:hidden items-center rounded-lg border border-[#E5E7EB] bg-white p-0.5">
            {(['BOTH', 'CE', 'PE'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMobileSide(m)}
                className={`rounded-md px-2 py-1 text-xs font-medium ${
                  mobileSide === m ? 'bg-[#4F46E5] text-white' : 'text-[#5B6675]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="relative hidden md:block">
            <button
              onClick={() => setColsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#1B2430] hover:bg-[#F6F7F9]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#5B6675]" /> Greeks
            </button>
            {colsOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setColsOpen(false)} />
                <div className="absolute right-0 mt-1.5 z-40 w-44 rounded-lg border border-[#E5E7EB] bg-white p-2 shadow-lg space-y-1 text-xs">
                  {(['iv', 'delta', 'theta', 'gamma', 'vega', 'spread'] as const).map((k) => (
                    <label
                      key={k}
                      className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-[#F6F7F9] cursor-pointer uppercase text-[#1B2430]"
                    >
                      <input
                        type="checkbox"
                        checked={cols[k]}
                        onChange={() => setCols((prev) => ({...prev, [k]: !prev[k]}))}
                        className="accent-[#4F46E5]"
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

      <div className="rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
        {rows.length === 0 ? (
          <div className="px-5 py-12 text-center text-sm text-[#5B6675]">
            Option chain is unavailable while the simulator is paused. Tap <strong className="text-[#1B2430]">Play</strong> in the top bar to view live strikes and depth.
          </div>
        ) : (
          <>
            {/* Mobile compact table */}
            <div className="md:hidden w-full">
              <table className="w-full table-fixed border-collapse text-[11px]">
                <thead className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-[#5B6675]">
                  {mobileSide === 'BOTH' ? (
                    <tr>
                      <th className="w-[19%] px-1 py-2 text-right font-medium">CE OI</th>
                      <th className="w-[22%] px-1 py-2 text-right font-medium">CE LTP</th>
                      <th className="w-[18%] px-1 py-2 text-center font-semibold text-[#1B2430]">Strike</th>
                      <th className="w-[22%] px-1 py-2 text-left font-medium">PE LTP</th>
                      <th className="w-[19%] px-1 py-2 text-left font-medium">PE OI</th>
                    </tr>
                  ) : (
                    <tr>
                      <th className="w-[24%] px-2 py-2 text-left font-semibold text-[#1B2430]">Strike</th>
                      <th className="w-[22%] px-1 py-2 text-right font-medium">OI</th>
                      <th className="w-[20%] px-1 py-2 text-right font-medium">IV / Δ</th>
                      <th className="w-[24%] px-1 py-2 text-right font-medium">{mobileSide} LTP</th>
                      <th className="w-[10%] px-1 py-2 text-center font-medium">Pin</th>
                    </tr>
                  )}
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                  {rows.map(({strike, ce, pe}) => {
                    const isAtm = ce?.moneyness === 'ATM' || pe?.moneyness === 'ATM';
                    const isSup = snap.oiSupportStrike === strike;
                    const isRes = snap.oiResistanceStrike === strike;
                    const ceBar = Math.min(100, ((ce?.oi ?? 0) / maxOi) * 100);
                    const peBar = Math.min(100, ((pe?.oi ?? 0) / maxOi) * 100);
                    const expanded = depthStrike === strike;

                    if (mobileSide !== 'BOTH') {
                      const q = mobileSide === 'CE' ? ce : pe;
                      const bar = mobileSide === 'CE' ? ceBar : peBar;
                      return (
                        <React.Fragment key={strike}>
                          <tr className={isAtm ? 'bg-[#EEF2FF]' : ''}>
                            <td className="px-2 py-2">
                              <button
                                onClick={() => setDepthStrike(expanded ? null : strike)}
                                className="flex flex-col items-start text-left"
                              >
                                <span className="font-semibold text-[#1B2430]">{strike}</span>
                                <span className="text-[10px] text-[#5B6675]">
                                  {isAtm ? 'ATM' : isRes ? 'RES' : isSup ? 'SUP' : 'Depth'}
                                </span>
                              </button>
                            </td>
                            <td className="px-1 py-2 text-right relative">
                              <div className="absolute right-0 top-1 bottom-1 bg-[#E5E7EB]/60 pointer-events-none" style={{width: `${bar}%`}} />
                              <span className="relative text-[#1B2430]">{formatOiShort(q?.oi)}</span>
                            </td>
                            <td className="px-1 py-2 text-right text-[#5B6675]">
                              <div>{q ? `${q.iv}%` : '—'}</div>
                              <div className="text-[10px]">{q ? `Δ${q.delta}` : ''}</div>
                            </td>
                            <td className="px-1 py-2 text-right">
                              {q ? (
                                <button
                                  onClick={() =>
                                    onLoadTicket({instrumentId: instId, symbol: q.symbol, side: mobileSide, price: q.ltp})
                                  }
                                  className="rounded-md border border-[#E5E7EB] bg-white px-2 py-1 font-semibold text-[#1B2430] hover:border-[#4F46E5]"
                                >
                                  {formatNum(q.ltp)}
                                </button>
                              ) : '—'}
                            </td>
                            <td className="px-1 py-2 text-center">
                              {q && (
                                <button
                                  onClick={() => onPinItem({symbol: q.symbol, instrumentId: instId, side: mobileSide, kind: 'OPTIONS'})}
                                  className="p-1 text-[#5B6675] hover:text-[#4F46E5]"
                                  aria-label={`Pin ${q.symbol}`}
                                >
                                  <Pin className="h-3.5 w-3.5 mx-auto" />
                                </button>
                              )}
                            </td>
                          </tr>
                          {expanded && (
                            <tr>
                              <td colSpan={5} className="bg-[#F6F7F9] p-2">
                                {renderDepthPanel(q, `${mobileSide} Depth`)}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    }

                    return (
                      <React.Fragment key={strike}>
                        <tr className={isAtm ? 'bg-[#EEF2FF]' : ''}>
                          <td className="px-1 py-2 text-right relative overflow-hidden">
                            <div className="absolute right-0 top-1 bottom-1 bg-[#E5E7EB]/60 pointer-events-none" style={{width: `${ceBar}%`}} />
                            <div className="relative text-[#1B2430]">{formatOiShort(ce?.oi)}</div>
                            <div className="relative text-[10px] text-[#5B6675]">{ce ? `Δ${ce.delta}` : ''}</div>
                          </td>
                          <td className="px-1 py-2 text-right">
                            {ce ? (
                              <button
                                onClick={() => onLoadTicket({instrumentId: instId, symbol: ce.symbol, side: 'CE', price: ce.ltp})}
                                className="w-full rounded border border-[#E5E7EB] bg-white px-1 py-1 font-semibold text-[#1B2430] hover:border-[#4F46E5]"
                              >
                                {formatNum(ce.ltp)}
                              </button>
                            ) : '—'}
                          </td>
                          <td className="px-0.5 py-2 text-center bg-[#F6F7F9]">
                            <button
                              onClick={() => setDepthStrike(expanded ? null : strike)}
                              className="w-full flex flex-col items-center"
                            >
                              <span className="font-semibold text-[#1B2430]">{strike}</span>
                              {(isAtm || isRes || isSup) && (
                                <span className="text-[10px] text-[#4F46E5]">
                                  {isAtm ? 'ATM' : isRes ? 'RES' : 'SUP'}
                                </span>
                              )}
                            </button>
                          </td>
                          <td className="px-1 py-2 text-left">
                            {pe ? (
                              <button
                                onClick={() => onLoadTicket({instrumentId: instId, symbol: pe.symbol, side: 'PE', price: pe.ltp})}
                                className="w-full rounded border border-[#E5E7EB] bg-white px-1 py-1 font-semibold text-[#1B2430] hover:border-[#4F46E5]"
                              >
                                {formatNum(pe.ltp)}
                              </button>
                            ) : '—'}
                          </td>
                          <td className="px-1 py-2 text-left relative overflow-hidden">
                            <div className="absolute left-0 top-1 bottom-1 bg-[#E5E7EB]/60 pointer-events-none" style={{width: `${peBar}%`}} />
                            <div className="relative text-[#1B2430]">{formatOiShort(pe?.oi)}</div>
                            <div className="relative text-[10px] text-[#5B6675]">{pe ? `Δ${pe.delta}` : ''}</div>
                          </td>
                        </tr>
                        {expanded && (
                          <tr>
                            <td colSpan={5} className="bg-[#F6F7F9] p-2 space-y-2">
                              {renderDepthPanel(ce, 'CE Depth')}
                              {renderDepthPanel(pe, 'PE Depth')}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
              <div className="border-t border-[#E5E7EB] bg-[#F6F7F9] px-3 py-2 text-[11px] text-[#5B6675] text-center">
                Tap price to trade · Tap strike for Top-5 depth
              </div>
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-[#5B6675]">
                  <tr>
                    <th className="px-3 py-3 text-right font-medium">CE OI / Chg</th>
                    {(cols.iv || cols.delta || cols.theta || cols.gamma || cols.vega) && (
                      <th className="px-3 py-3 text-right font-medium">CE Greeks</th>
                    )}
                    {cols.spread && <th className="px-3 py-3 text-right font-medium">Spread</th>}
                    <th className="px-3 py-3 text-right font-medium">CE LTP</th>
                    <th className="px-3 py-3 text-center font-semibold text-[#1B2430]">Strike / Depth</th>
                    <th className="px-3 py-3 text-left font-medium">PE LTP</th>
                    {cols.spread && <th className="px-3 py-3 text-left font-medium">Spread</th>}
                    {(cols.iv || cols.delta || cols.theta || cols.gamma || cols.vega) && (
                      <th className="px-3 py-3 text-left font-medium">PE Greeks</th>
                    )}
                    <th className="px-3 py-3 text-left font-medium">PE OI / Chg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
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
                        <tr className={isAtm ? 'bg-[#EEF2FF]/70' : 'hover:bg-[#F6F7F9]/60'}>
                          <td className="px-3 py-2.5 text-right relative min-w-[110px]">
                            <div className="absolute right-0 top-1.5 bottom-1.5 bg-[#E5E7EB]/60 pointer-events-none" style={{width: `${ceBar}%`}} />
                            <div className="relative text-[#1B2430]">{ce ? `${(ce.oi / 1000).toFixed(0)}k` : '—'}</div>
                            <div className="relative text-[11px] text-[#5B6675]">
                              {ce ? `${ce.oiChange >= 0 ? '+' : ''}${(ce.oiChange / 1000).toFixed(1)}k` : ''}
                            </div>
                          </td>
                          {showGreeks && (
                            <td className="px-3 py-2.5 text-right text-[11px] text-[#5B6675] whitespace-nowrap">
                              {greekStr(ce)}
                            </td>
                          )}
                          {cols.spread && (
                            <td className="px-3 py-2.5 text-right text-[#5B6675]">
                              {ce?.spreadPct !== null && ce?.spreadPct !== undefined ? `${ce.spreadPct}%` : '—'}
                            </td>
                          )}
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            {ce ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={() => onPinItem({symbol: ce.symbol, instrumentId: instId, side: 'CE', kind: 'OPTIONS'})}
                                  title={`Pin ${ce.symbol} to Watchlist #${activeWatchlistTab}`}
                                  className="rounded p-1 text-[#5B6675] hover:text-[#4F46E5]"
                                >
                                  <Pin className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => onLoadTicket({instrumentId: instId, symbol: ce.symbol, side: 'CE', price: ce.ltp})}
                                  className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1 font-semibold text-[#1B2430] hover:border-[#4F46E5] hover:text-[#4F46E5]"
                                >
                                  {formatNum(ce.ltp)}
                                </button>
                              </div>
                            ) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-center bg-[#F6F7F9]/70 whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              <span className="font-semibold text-[#1B2430]">{strike}</span>
                              <button
                                onClick={() => setDepthStrike(expanded ? null : strike)}
                                title="View Top-5 Bid/Ask depth"
                                className={`rounded p-1 border transition-colors ${
                                  expanded
                                    ? 'border-[#4F46E5] bg-[#4F46E5] text-white'
                                    : 'border-[#E5E7EB] bg-white text-[#5B6675] hover:text-[#1B2430]'
                                }`}
                              >
                                <BookOpen className="h-3 w-3" />
                              </button>
                            </div>
                            {(isAtm || isRes || isSup) && (
                              <div className="mt-0.5 text-[10px] font-medium text-[#4F46E5]">
                                {isAtm ? 'ATM' : isRes ? 'Resistance' : 'Support'}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-left whitespace-nowrap">
                            {pe ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={() => onLoadTicket({instrumentId: instId, symbol: pe.symbol, side: 'PE', price: pe.ltp})}
                                  className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1 font-semibold text-[#1B2430] hover:border-[#4F46E5] hover:text-[#4F46E5]"
                                >
                                  {formatNum(pe.ltp)}
                                </button>
                                <button
                                  onClick={() => onPinItem({symbol: pe.symbol, instrumentId: instId, side: 'PE', kind: 'OPTIONS'})}
                                  title={`Pin ${pe.symbol} to Watchlist #${activeWatchlistTab}`}
                                  className="rounded p-1 text-[#5B6675] hover:text-[#4F46E5]"
                                >
                                  <Pin className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : '—'}
                          </td>
                          {cols.spread && (
                            <td className="px-3 py-2.5 text-left text-[#5B6675]">
                              {pe?.spreadPct !== null && pe?.spreadPct !== undefined ? `${pe.spreadPct}%` : '—'}
                            </td>
                          )}
                          {showGreeks && (
                            <td className="px-3 py-2.5 text-left text-[11px] text-[#5B6675] whitespace-nowrap">
                              {greekStr(pe)}
                            </td>
                          )}
                          <td className="px-3 py-2.5 text-left relative min-w-[110px]">
                            <div className="absolute left-0 top-1.5 bottom-1.5 bg-[#E5E7EB]/60 pointer-events-none" style={{width: `${peBar}%`}} />
                            <div className="relative text-[#1B2430]">{pe ? `${(pe.oi / 1000).toFixed(0)}k` : '—'}</div>
                            <div className="relative text-[11px] text-[#5B6675]">
                              {pe ? `${pe.oiChange >= 0 ? '+' : ''}${(pe.oiChange / 1000).toFixed(1)}k` : ''}
                            </div>
                          </td>
                        </tr>
                        {expanded && (
                          <tr>
                            <td colSpan={9} className="bg-[#F6F7F9] p-3">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {renderDepthPanel(ce, 'CE Depth')}
                                {renderDepthPanel(pe, 'PE Depth')}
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
