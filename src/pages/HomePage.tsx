import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  Brain,
  ChevronRight,
  Flame,
  Layers,
  MessageSquare,
  Newspaper,
  ShieldCheck,
  Sparkles,
  Sunrise,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { formatINR } from '../domain/calculations';
import { buildNextDayPrediction, computeAdaptiveLearning } from '../domain/signalEngine';
import { useApexStore } from '../store/useApexStore';
import {
  Badge,
  ChangeText,
  EmptyState,
  ErrorState,
  FlashPrice,
  SectionHeader,
  SkeletonList,
} from '../components/ui/Common';

type HomeTab = 'STOCKS' | 'OPTIONS' | 'MF';
type MoverFilter = 'GAINERS' | 'LOSERS' | '52WH';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    instruments,
    flashMap,
    mutualFunds,
    sectors,
    news,
    vix,
    isLoading,
    error,
    retryLoad,
    openOrderTicket,
    journal,
    setSignalInboxOpen,
    generateLiveSignal,
  } = useApexStore();

  const [tab, setTab] = useState<HomeTab>('STOCKS');
  const [moverFilter, setMoverFilter] = useState<MoverFilter>('GAINERS');
  const [expandedNewsId, setExpandedNewsId] = useState<string | null>(null);

  const equities = useMemo(() => instruments.filter((i) => i.kind === 'EQUITY'), [instruments]);

  const moversList = useMemo(() => {
    if (moverFilter === 'GAINERS') {
      return [...equities].sort((a, b) => b.dayChangePct - a.dayChangePct).slice(0, 5);
    }
    if (moverFilter === 'LOSERS') {
      return [...equities].sort((a, b) => a.dayChangePct - b.dayChangePct).slice(0, 5);
    }
    return [...equities]
      .sort((a, b) => b.ltp / b.high52W - a.ltp / a.high52W)
      .slice(0, 5);
  }, [equities, moverFilter]);

  const learning = useMemo(() => computeAdaptiveLearning(journal), [journal]);
  const prediction = useMemo(
    () => (instruments.length > 0 ? buildNextDayPrediction({ instruments, vix, learning }) : null),
    [instruments, vix, learning],
  );
  const indexItems = useMemo(() => instruments.filter((i) => i.kind === 'INDEX'), [instruments]);

  if (error) {
    return <ErrorState message={error} onRetry={retryLoad} />;
  }

  return (
    <div className="space-y-4">
      {/* Top Product Tabs: Stocks / Options / Mutual Funds */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
        {([
          { id: 'STOCKS', label: 'Stocks' },
          { id: 'OPTIONS', label: 'Options' },
          { id: 'MF', label: 'Mutual Funds' },
        ] as { id: HomeTab; label: string }[]).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-[#14B8A6] text-[#0F1217]'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Shortcut Chips (Large Clear Icons) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {[
          { label: 'Live Signals', icon: MessageSquare, action: () => setSignalInboxOpen(true) },
          { label: 'Crude & Gas', icon: Flame, action: () => navigate('/instrument/CRUDEOIL') },
          { label: 'Option Chain', icon: Layers, action: () => navigate('/option-chain/NIFTY%2050') },
          { label: 'Strategies', icon: Activity, action: () => navigate('/strategies') },
          { label: 'Ask Apex', icon: Sparkles, action: () => navigate('/ask-apex') },
          { label: 'Risk (3/day)', icon: ShieldCheck, action: () => navigate('/account/settings') },
        ].map(({ label, icon: Icon, action }) => (
          <button
            key={label}
            type="button"
            onClick={action}
            className="min-h-[44px] px-3 rounded-xl bg-[#1A1F27] border border-[#2A313C] hover:border-[#14B8A6]/60 text-xs font-semibold text-[#E2E8F0] flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
          >
            <Icon className="w-4 h-4 text-[#14B8A6]" />
            {label}
          </button>
        ))}
      </div>

      {/* Live Indices & MCX Charts Strip */}
      {indexItems.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {indexItems.map((idx) => (
            <button
              key={idx.symbol}
              type="button"
              onClick={() => navigate(`/instrument/${encodeURIComponent(idx.symbol)}`)}
              className="min-w-[116px] p-2.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] hover:border-[#14B8A6]/60 text-left shrink-0 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-white truncate">{idx.symbol}</span>
                <span className="text-[9px] text-[#64748B]">{idx.exchange}</span>
              </div>
              <FlashPrice
                value={idx.ltp}
                flash={flashMap[idx.symbol]}
                showSymbol={false}
                className="text-xs font-bold text-white p-0 mt-0.5 block text-left"
              />
              <ChangeText
                change={idx.dayChange}
                pct={idx.dayChangePct}
                compact
                className="text-[10px] font-semibold block text-left"
              />
            </button>
          ))}
        </div>
      )}

      {/* Next-Day Opening Prediction & Morning First-Trade Card */}
      {prediction && (
        <section className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#14B8A6]/35 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <Sunrise className="w-4 h-4 text-[#F59E0B]" />
                <h2 className="text-xs font-bold text-white">Next-Day Opening Prediction</h2>
              </div>
              <p className="text-[10px] text-[#94A3B8] mt-0.5">{prediction.dateLabel}</p>
            </div>
            <Badge
              tone={
                prediction.bias === 'GAP_UP'
                  ? 'gain'
                  : prediction.bias === 'GAP_DOWN'
                    ? 'loss'
                    : 'warning'
              }
            >
              {prediction.bias.replace('_', ' ')} ({prediction.expectedGapPct >= 0 ? '+' : ''}
              {prediction.expectedGapPct}%)
            </Badge>
          </div>

          <p className="text-[11px] text-[#CBD5E1] leading-snug">{prediction.rationale}</p>

          <div className="grid grid-cols-3 gap-1.5 text-[10px] bg-[#0F1217] p-2 rounded-lg border border-[#2A313C] tabular-nums">
            <div>
              <span className="text-[#64748B] block">Morning Pick</span>
              <strong className="text-white">{prediction.recommendedOptionSymbol}</strong>
            </div>
            <div className="text-center">
              <span className="text-[#FCA5A5] block">Auto SL</span>
              <strong className="text-[#FCA5A5]">₹{prediction.stopLoss}</strong>
            </div>
            <div className="text-right">
              <span className="text-[#4ADE80] block">Target (+15p)</span>
              <strong className="text-[#4ADE80]">₹{prediction.target}</strong>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              setSignalInboxOpen(true);
              await generateLiveSignal(prediction.recommendedUnderlying, 15);
            }}
            className="w-full min-h-[42px] rounded-xl bg-[#14B8A6] text-[#0F1217] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Send Morning Signal (2 Lots) to Approve
          </button>
          <p className="text-[9px] text-[#64748B]">{prediction.missingDataNote} Not financial advice.</p>
        </section>
      )}

      {/* Self-Learning Day-by-Day Improvement Card */}
      <section className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Brain className="w-4 h-4 text-[#14B8A6]" />
            <h2 className="text-xs font-bold text-white">Adaptive Self-Learning</h2>
          </div>
          <Badge tone="accent">Day {learning.dayStreak} · Score {learning.learnedBiasScore}/100</Badge>
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-[10px] tabular-nums">
          <div className="p-2 rounded-lg bg-[#0F1217] border border-[#2A313C]">
            <span className="text-[#64748B] block">Win Rate</span>
            <strong className="text-[#22C55E] text-xs">{learning.winRatePct}%</strong>
          </div>
          <div className="p-2 rounded-lg bg-[#0F1217] border border-[#2A313C]">
            <span className="text-[#64748B] block">SL Discipline</span>
            <strong className="text-white text-xs">{learning.slDisciplinePct}%</strong>
          </div>
          <div className="p-2 rounded-lg bg-[#0F1217] border border-[#2A313C]">
            <span className="text-[#64748B] block">Best Setup</span>
            <strong className="text-[#14B8A6] text-[11px]">{learning.bestInstrument}</strong>
          </div>
        </div>

        <ul className="space-y-1 text-[11px] text-[#CBD5E1]">
          {learning.rulesLearned.slice(0, 2).map((r) => (
            <li key={r} className="leading-snug">• {r}</li>
          ))}
        </ul>
        <p className="text-[9px] text-[#64748B]">{learning.honestNote}</p>
      </section>

      {/* TAB: STOCKS */}
      {tab === 'STOCKS' && (
        <div className="space-y-5">
          {/* Movers Section */}
          <section>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-[13px] font-semibold text-[#E2E8F0]">Market Movers</h2>
              <div className="flex items-center gap-1">
                {([
                  { id: 'GAINERS', label: 'Gainers' },
                  { id: 'LOSERS', label: 'Losers' },
                  { id: '52WH', label: '52W High' },
                ] as { id: MoverFilter; label: string }[]).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMoverFilter(m.id)}
                    className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      moverFilter === m.id
                        ? 'bg-[#14B8A6]/15 text-[#14B8A6] border-[#14B8A6]/45'
                        : 'bg-transparent text-[#94A3B8] border-[#2A313C] hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {isLoading ? (
              <SkeletonList rows={5} />
            ) : moversList.length === 0 ? (
              <EmptyState title="No movers yet" description="Market feed is waiting for quotes." />
            ) : (
              <div className="rounded-xl bg-[#1A1F27] border border-[#2A313C] divide-y divide-[#2A313C]/70 overflow-hidden">
                {moversList.map((inst) => {
                  const pctFromHigh = ((inst.ltp / inst.high52W) * 100).toFixed(1);
                  return (
                    <button
                      key={inst.symbol}
                      type="button"
                      onClick={() => navigate(`/instrument/${encodeURIComponent(inst.symbol)}`)}
                      className="w-full min-h-[58px] px-3 py-2.5 flex items-center justify-between hover:bg-[#212732] transition-colors cursor-pointer text-left"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-white">{inst.symbol}</span>
                          <span className="text-[10px] text-[#64748B]">{inst.sector}</span>
                        </div>
                        <p className="text-[11px] text-[#94A3B8] truncate">
                          {moverFilter === '52WH'
                            ? `52W H: ${formatINR(inst.high52W, { decimals: 0 })} (${pctFromHigh}%)`
                            : inst.name}
                        </p>
                      </div>
                      <div className="flex flex-col items-end shrink-0">
                        <FlashPrice
                          value={inst.ltp}
                          flash={flashMap[inst.symbol]}
                          className="text-sm font-semibold text-white p-0"
                        />
                        <ChangeText
                          change={inst.dayChange}
                          pct={inst.dayChangePct}
                          className="text-[11px] font-medium"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Sector Heatmap */}
          <section>
            <SectionHeader title="Sector Heatmap" actionLabel="Screen" onAction={() => navigate('/ask-apex?tab=screener')} />
            {isLoading ? (
              <div className="grid grid-cols-2 gap-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-[68px] rounded-xl skeleton-shimmer" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {sectors.slice(0, 8).map((sec) => {
                  const pos = sec.changePct >= 0;
                  const strength = Math.min(1, Math.abs(sec.changePct) / 3);
                  const bg = pos
                    ? `rgba(34, 197, 94, ${0.1 + strength * 0.2})`
                    : `rgba(239, 68, 68, ${0.1 + strength * 0.2})`;
                  const border = pos ? 'rgba(34, 197, 94, 0.35)' : 'rgba(239, 68, 68, 0.35)';
                  return (
                    <button
                      key={sec.sector}
                      type="button"
                      onClick={() => navigate(`/ask-apex?tab=screener&q=${encodeURIComponent(sec.sector)}`)}
                      style={{ backgroundColor: bg, borderColor: border }}
                      className="min-h-[68px] p-2.5 rounded-xl border text-left transition-transform active:scale-[0.98] cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-white truncate">{sec.sector}</span>
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            pos ? 'text-[#4ADE80]' : 'text-[#FCA5A5]'
                          }`}
                        >
                          {pos ? '+' : ''}
                          {sec.changePct.toFixed(2)}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-2 text-[10px] text-[#CBD5E1]">
                        <span>Leader: {sec.leader}</span>
                        <span>
                          {sec.advances}A / {sec.declines}D
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Market News Cards */}
          <section>
            <SectionHeader title="Market News" />
            <div className="space-y-2">
              {news.map((item) => {
                const expanded = expandedNewsId === item.id;
                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-[#1A1F27] border border-[#2A313C]"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedNewsId(expanded ? null : item.id)}
                      className="w-full text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <Newspaper className="w-3.5 h-3.5 text-[#14B8A6]" />
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                            {item.tag}
                          </span>
                        </div>
                        <Badge
                          tone={
                            item.sentiment === 'POSITIVE'
                              ? 'gain'
                              : item.sentiment === 'NEGATIVE'
                                ? 'loss'
                                : 'neutral'
                          }
                        >
                          {item.sentiment}
                        </Badge>
                      </div>
                      <p className="text-xs font-semibold text-white leading-snug">
                        {item.headline}
                      </p>
                      <div className="flex items-center justify-between mt-2 text-[10px] text-[#64748B]">
                        <span>
                          {item.source} · {item.timeAgo}
                        </span>
                        <span className="text-[#14B8A6] font-medium">
                          {expanded ? 'Hide' : 'Summary'}
                        </span>
                      </div>
                    </button>
                    {expanded && (
                      <div className="mt-2 pt-2 border-t border-[#2A313C] space-y-2">
                        <p className="text-xs text-[#CBD5E1] leading-relaxed">{item.summary}</p>
                        {item.relatedSymbol && (
                          <button
                            type="button"
                            onClick={() => navigate(`/instrument/${encodeURIComponent(item.relatedSymbol!)}`)}
                            className="min-h-[36px] px-3 rounded-lg bg-[#252C38] text-xs font-semibold text-[#14B8A6] flex items-center gap-1 cursor-pointer"
                          >
                            View {item.relatedSymbol}
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB: OPTIONS */}
      {tab === 'OPTIONS' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#94A3B8] font-semibold">
                India VIX (Simulated)
              </p>
              <p className="text-xl font-bold tabular-nums text-white mt-0.5">{vix.toFixed(2)}</p>
            </div>
            <Badge tone={vix > 18 ? 'loss' : vix > 14 ? 'warning' : 'gain'}>
              {vix > 18 ? 'High Vol' : vix > 14 ? 'Elevated' : 'Calm'}
            </Badge>
          </div>

          <SectionHeader title="Index Option Chains" />
          <div className="space-y-2">
            {instruments
              .filter((i) => i.kind === 'INDEX')
              .map((idx) => (
                <div
                  key={idx.symbol}
                  className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2.5"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-white">{idx.symbol}</span>
                        {idx.isExpiryToday && <Badge tone="warning">Expiry Today</Badge>}
                      </div>
                      <p className="text-[11px] text-[#94A3B8] mt-0.5">
                        Lot {idx.lotSize} · Expiry {idx.expiry}
                      </p>
                    </div>
                    <div className="text-right">
                      <FlashPrice
                        value={idx.ltp}
                        flash={flashMap[idx.symbol]}
                        className="text-sm font-bold text-white p-0"
                      />
                      <ChangeText
                        change={idx.dayChange}
                        pct={idx.dayChangePct}
                        compact
                        className="block text-[11px] font-medium"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/option-chain/${encodeURIComponent(idx.symbol)}`)}
                      className="min-h-[44px] rounded-lg bg-[#14B8A6] text-[#0F1217] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      Option Chain
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/strategies?underlying=${encodeURIComponent(idx.symbol)}`)}
                      className="min-h-[44px] rounded-lg bg-[#252C38] border border-[#2A313C] text-white text-xs font-semibold flex items-center justify-center cursor-pointer"
                    >
                      Build Strategy
                    </button>
                  </div>
                </div>
              ))}
          </div>

          <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-start gap-2.5 text-xs text-[#FDE68A]">
            <TrendingDown className="w-4 h-4 shrink-0 mt-0.5 text-[#F59E0B]" />
            <p>
              Options carry theta decay and leverage risk. Use the Strategy Builder and Pre-trade Risk Check before placing paper trades. Not financial advice.
            </p>
          </div>
        </div>
      )}

      {/* TAB: MUTUAL FUNDS */}
      {tab === 'MF' && (
        <div className="space-y-3">
          <SectionHeader title="Direct Mutual Funds (Paper SIP)" />
          {mutualFunds.map((mf) => {
            const chg = ((mf.nav - mf.prevNav) / mf.prevNav) * 100;
            return (
              <div
                key={mf.id}
                className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white leading-snug">{mf.name}</p>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5">
                      {mf.category} · {mf.amc} · Exp {mf.expenseRatio}%
                    </p>
                  </div>
                  <Badge tone="accent">{mf.rating}★</Badge>
                </div>

                <div className="grid grid-cols-3 gap-2 py-2 border-y border-[#2A313C]/70">
                  <div>
                    <p className="text-[10px] text-[#64748B]">NAV</p>
                    <p className="text-xs font-semibold tabular-nums text-white">
                      {formatINR(mf.nav)}
                    </p>
                    <p className={`text-[10px] tabular-nums ${chg >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                      {chg >= 0 ? '+' : ''}
                      {chg.toFixed(2)}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#64748B]">1Y Return</p>
                    <p className="text-xs font-bold tabular-nums text-[#22C55E]">
                      +{mf.return1Y.toFixed(1)}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#64748B]">3Y Return</p>
                    <p className="text-xs font-bold tabular-nums text-[#22C55E]">
                      +{mf.return3Y.toFixed(1)}%
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#94A3B8]">
                    Min SIP: {formatINR(mf.minSip, { decimals: 0 })} · {mf.risk}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      openOrderTicket({
                        symbol: 'NIFTY 50',
                        name: mf.name,
                        exchange: 'MF',
                        kind: 'MUTUAL_FUND',
                        side: 'BUY',
                        price: mf.nav,
                        lotSize: 1,
                        qty: Math.max(1, Math.round(mf.minSip / mf.nav)),
                        product: 'DELIVERY',
                      })
                    }
                    className="min-h-[44px] px-3.5 rounded-lg bg-[#14B8A6] text-[#0F1217] text-xs font-bold cursor-pointer"
                  >
                    Start Paper SIP
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
