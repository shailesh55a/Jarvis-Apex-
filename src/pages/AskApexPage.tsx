import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BellPlus,
  BookOpen,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  buildIndicatorSnapshot,
  calcJournalStats,
  calcPositionPnl,
  evaluatePreTradeRisk,
  formatINR,
  formatOI,
  runNlScreener,
} from '../domain/calculations';
import { marketDataService } from '../services/marketDataService';
import { useApexStore } from '../store/useApexStore';
import type { IndicatorSnapshot, OptionChainSnapshot } from '../types/trading';
import { Badge, ChangeText, FlashPrice, Skeleton } from '../components/ui/Common';

type AskTab = 'CHAT' | 'SUMMARY' | 'STOCK' | 'CHAIN' | 'RISK' | 'JOURNAL' | 'SCREENER';

export const AskApexPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTab = ((searchParams.get('tab') ?? 'CHAT').toUpperCase() as AskTab) || 'CHAT';
  const initialSymbol = searchParams.get('symbol') ?? 'RELIANCE';
  const initialUnderlying = searchParams.get('underlying') ?? 'NIFTY 50';
  const initialQuery = searchParams.get('q') ?? '';

  const {
    instruments,
    flashMap,
    positions,
    holdings,
    wallet,
    risk,
    journal,
    vix,
    chatMessages,
    addChatMessage,
    clearChat,
    addPriceAlert,
  } = useApexStore();

  const [tab, setTab] = useState<AskTab>(initialTab);
  const [input, setInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // Stock analysis state
  const [selectedSymbol, setSelectedSymbol] = useState(initialSymbol);
  const [stockIndicators, setStockIndicators] = useState<IndicatorSnapshot | null>(null);
  const [stockLoading, setStockLoading] = useState(false);

  // Option chain reading state
  const [selectedUnderlying, setSelectedUnderlying] = useState(initialUnderlying);
  const [chain, setChain] = useState<OptionChainSnapshot | null>(null);
  const [chainLoading, setChainLoading] = useState(false);

  // Screener state
  const [screenerQuery, setScreenerQuery] = useState(initialQuery || 'top gainer near 52w high');

  // Pre-trade risk checker inputs
  const [riskSym, setRiskSym] = useState('BANKNIFTY');
  const [riskSide, setRiskSide] = useState<'BUY' | 'SELL'>('BUY');
  const [riskQty, setRiskQty] = useState('30');
  const [riskSl, setRiskSl] = useState('');

  useEffect(() => {
    if (tab !== 'STOCK') return;
    let cancelled = false;
    setStockLoading(true);
    marketDataService
      .getCandles(selectedSymbol, '15m')
      .then((c) => {
        if (cancelled) return;
        setStockIndicators(buildIndicatorSnapshot(c));
        setStockLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setStockIndicators(null);
          setStockLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [tab, selectedSymbol]);

  useEffect(() => {
    if (tab !== 'CHAIN') return;
    let cancelled = false;
    setChainLoading(true);
    marketDataService
      .getOptionChain(selectedUnderlying)
      .then((snap) => {
        if (cancelled) return;
        setChain(snap);
        setChainLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setChain(null);
          setChainLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [tab, selectedUnderlying]);

  // Derived pure stats
  const journalStats = useMemo(() => calcJournalStats(journal), [journal]);
  const screenerResult = useMemo(
    () => runNlScreener(screenerQuery, instruments),
    [screenerQuery, instruments],
  );

  const equities = instruments.filter((i) => i.kind === 'EQUITY');
  const advances = equities.filter((i) => i.dayChangePct >= 0).length;
  const declines = equities.filter((i) => i.dayChangePct < 0).length;
  const nifty = instruments.find((i) => i.symbol === 'NIFTY 50');
  const sensex = instruments.find((i) => i.symbol === 'SENSEX');

  const sendChat = async (promptText?: string) => {
    const q = (promptText ?? input).trim();
    if (!q || chatLoading) return;
    setInput('');
    setTab('CHAT');

    addChatMessage({
      id: `u-${Date.now()}`,
      role: 'user',
      content: q,
      createdAt: Date.now(),
    });
    setChatLoading(true);

    const snapshot = {
      timestamp: new Date().toISOString(),
      disclaimer: 'All prices and metrics are simulated paper-trading data.',
      vix,
      breadth: { advances, declines, totalEquities: equities.length },
      indices: instruments
        .filter((i) => i.kind === 'INDEX')
        .map((i) => ({
          symbol: i.symbol,
          ltp: i.ltp,
          dayChangePct: i.dayChangePct,
          high: i.high,
          low: i.low,
          vwap: i.vwap,
          expiry: i.expiry,
          isExpiryToday: i.isExpiryToday,
        })),
      topEquities: equities.slice(0, 12).map((i) => ({
        symbol: i.symbol,
        sector: i.sector,
        ltp: i.ltp,
        dayChangePct: i.dayChangePct,
        high52W: i.high52W,
        peRatio: i.peRatio,
      })),
      positions: positions.map((p) => ({
        symbol: p.symbol,
        side: p.side,
        qty: p.qty,
        avgPrice: p.avgPrice,
        ltp: p.ltp,
        stopLoss: p.stopLoss ?? null,
        unrealizedPnl: calcPositionPnl(p).unrealizedPnl,
      })),
      holdingsCount: holdings.length,
      wallet: {
        availableCash: wallet.availableCash,
        usedMargin: wallet.usedMargin,
      },
      riskLimits: {
        dailyLossLimit: risk.dailyLossLimit,
        maxTradesPerDay: risk.maxTradesPerDay,
        tradesToday: risk.tradesToday,
        dailyRealizedPnl: risk.dailyRealizedPnl,
        killSwitchActive: risk.killSwitchActive,
      },
      journalSummary: journalStats,
      missingDataNotes: [
        'No live exchange order-book depth (Level 2)',
        'No real FII/DII provisional cash flows attached',
        'No fundamental quarterly earnings transcript feed',
      ],
    };

    try {
      const resp = await fetch('/api/ask-apex', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: q,
          mode: tab,
          snapshot,
        }),
      });
      const data = (await resp.json()) as {
        answer?: string;
        dataUsed?: string[];
        missingData?: string[];
        error?: string;
      };

      if (!resp.ok || !data.answer) {
        addChatMessage({
          id: `e-${Date.now()}`,
          role: 'assistant',
          content: data.error ?? 'Ask Apex server returned an error. Please try again.',
          isError: true,
          createdAt: Date.now(),
        });
      } else {
        addChatMessage({
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          dataUsed: data.dataUsed ?? ['Live app snapshot'],
          missingData: data.missingData,
          createdAt: Date.now(),
        });
      }
    } catch (err) {
      addChatMessage({
        id: `e-${Date.now()}`,
        role: 'assistant',
        content: `Unable to reach Ask Apex server route: ${err instanceof Error ? err.message : 'network error'}. Use the structured tabs (Summary, Stock, Chain, Risk, Journal, Screener) for instant pure-function analysis.`,
        isError: true,
        createdAt: Date.now(),
      });
    } finally {
      setChatLoading(false);
    }
  };

  // Stock analysis derived text
  const stockInst = instruments.find((i) => i.symbol === selectedSymbol) ?? equities[0];
  const bullishPoints: string[] = [];
  const bearishPoints: string[] = [];
  if (stockInst && stockIndicators) {
    if (stockIndicators.vwap && stockInst.ltp > stockIndicators.vwap) {
      bullishPoints.push(`Trading above VWAP (${stockIndicators.vwap.toFixed(1)})`);
    } else if (stockIndicators.vwap) {
      bearishPoints.push(`Trading below VWAP (${stockIndicators.vwap.toFixed(1)})`);
    }
    if (stockIndicators.ema9 && stockIndicators.ema21) {
      if (stockIndicators.ema9 > stockIndicators.ema21) {
        bullishPoints.push(`EMA 9 (${stockIndicators.ema9.toFixed(1)}) > EMA 21 (${stockIndicators.ema21.toFixed(1)})`);
      } else {
        bearishPoints.push(`EMA 9 (${stockIndicators.ema9.toFixed(1)}) < EMA 21 (${stockIndicators.ema21.toFixed(1)})`);
      }
    }
    if (stockIndicators.rsi14 !== null) {
      if (stockIndicators.rsi14 >= 55 && stockIndicators.rsi14 < 70) {
        bullishPoints.push(`RSI ${stockIndicators.rsi14.toFixed(1)} shows healthy upside momentum`);
      } else if (stockIndicators.rsi14 >= 70) {
        bearishPoints.push(`RSI ${stockIndicators.rsi14.toFixed(1)} is overbought (>70)`);
      } else if (stockIndicators.rsi14 <= 30) {
        bullishPoints.push(`RSI ${stockIndicators.rsi14.toFixed(1)} is oversold (<30)`);
      } else {
        bearishPoints.push(`RSI ${stockIndicators.rsi14.toFixed(1)} indicates weak momentum`);
      }
    }
    if (stockIndicators.macd) {
      if (stockIndicators.macd.histogram >= 0) {
        bullishPoints.push(`MACD histogram positive (+${stockIndicators.macd.histogram.toFixed(2)})`);
      } else {
        bearishPoints.push(`MACD histogram negative (${stockIndicators.macd.histogram.toFixed(2)})`);
      }
    }
  }
  const confidence = Math.min(82, Math.max(35, 50 + Math.abs(bullishPoints.length - bearishPoints.length) * 10));

  // Pre-trade risk checker evaluation
  const riskInst = instruments.find((i) => i.symbol === riskSym);
  const riskPrice = riskInst?.ltp ?? 1000;
  const riskEval = evaluatePreTradeRisk({
    instrument: riskInst,
    side: riskSide,
    price: riskPrice,
    qty: Math.max(1, Number(riskQty) || 1),
    stopLoss: riskSl.trim() ? Number(riskSl) : undefined,
    marginRequired: riskPrice * Math.max(1, Number(riskQty) || 1) * (riskInst?.kind === 'INDEX' ? 0.12 : 0.2),
    wallet,
    risk,
    unrealizedDailyPnl: positions.reduce((s, p) => s + calcPositionPnl(p).unrealizedPnl, 0),
  });

  // Option chain plain-language reading
  const maxCallRow = chain ? [...chain.rows].sort((a, b) => b.callOi - a.callOi)[0] : null;
  const maxPutRow = chain ? [...chain.rows].sort((a, b) => b.putOi - a.putOi)[0] : null;

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="w-11 h-11 rounded-xl bg-[#1A1F27] border border-[#2A313C] flex items-center justify-center text-[#CBD5E1] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#14B8A6]" />
              <h1 className="text-sm font-bold text-white">Ask Apex</h1>
              <Badge tone="paper">PAPER</Badge>
            </div>
            <p className="text-[10px] text-[#94A3B8]">
              Not financial advice · Never auto-places orders
            </p>
          </div>
        </div>

        {tab === 'CHAT' && (
          <button
            type="button"
            onClick={clearChat}
            aria-label="Clear chat"
            className="w-10 h-10 rounded-lg bg-[#1A1F27] border border-[#2A313C] flex items-center justify-center text-[#94A3B8] hover:text-white cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Mode Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {([
          { id: 'CHAT', label: 'Chat' },
          { id: 'SUMMARY', label: 'Market Summary' },
          { id: 'STOCK', label: 'Stock Analysis' },
          { id: 'CHAIN', label: 'Chain Reading' },
          { id: 'RISK', label: 'Risk Check' },
          { id: 'JOURNAL', label: 'Trade Journal' },
          { id: 'SCREENER', label: 'Screener' },
        ] as { id: AskTab; label: string }[]).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setTab(m.id)}
            className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border shrink-0 cursor-pointer ${
              tab === m.id
                ? 'bg-[#14B8A6] text-[#0F1217] border-[#14B8A6]'
                : 'bg-[#1A1F27] text-[#94A3B8] border-[#2A313C] hover:text-white'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* CHAT TAB */}
      {tab === 'CHAT' && (
        <div className="space-y-3">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {[
              'Summarize today’s simulated market & breadth',
              'Review my open positions for missing stop-loss',
              'Analyze my trade journal mistakes',
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendChat(q)}
                className="min-h-[36px] px-2.5 rounded-lg bg-[#1A1F27] border border-[#2A313C] text-[11px] text-[#CBD5E1] shrink-0 hover:border-[#14B8A6] cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 max-h-[52vh] overflow-y-auto pr-0.5">
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`p-3 rounded-xl text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#14B8A6]/15 border border-[#14B8A6]/40 text-white ml-6'
                    : msg.isError
                      ? 'bg-[#EF4444]/12 border border-[#EF4444]/40 text-[#FCA5A5] mr-2'
                      : 'bg-[#1A1F27] border border-[#2A313C] text-[#E2E8F0] mr-2'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.content}</p>
                {msg.dataUsed && msg.dataUsed.length > 0 && (
                  <p className="text-[10px] text-[#64748B] mt-2 pt-1.5 border-t border-[#2A313C]">
                    Data used: {msg.dataUsed.join(' · ')}
                  </p>
                )}
                {msg.missingData && msg.missingData.length > 0 && (
                  <p className="text-[10px] text-[#F59E0B] mt-1">
                    Missing data: {msg.missingData.join(' · ')}
                  </p>
                )}
              </div>
            ))}
            {chatLoading && <Skeleton className="h-16 w-4/5 rounded-xl" />}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendChat()}
              placeholder="Ask about NIFTY, positions, risk, journal..."
              className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#1A1F27] border border-[#2A313C] text-xs text-white placeholder-[#64748B] focus:outline-none focus:border-[#14B8A6]"
            />
            <button
              type="button"
              disabled={chatLoading || !input.trim()}
              onClick={() => sendChat()}
              aria-label="Send message to Ask Apex"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-[#14B8A6] text-[#0F1217] flex items-center justify-center disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[10px] text-[#64748B] text-center">
            Powered by server-side Gemini route · Never places orders automatically · Not financial advice
          </p>
        </div>
      )}

      {/* MARKET SUMMARY TAB */}
      {tab === 'SUMMARY' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-white uppercase tracking-wider">Market Snapshot</h2>
              <Badge tone="neutral">Simulated</Badge>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C]">
                <p className="text-[10px] text-[#64748B]">NIFTY 50 Trend</p>
                <p className={`font-bold mt-0.5 ${(nifty?.dayChangePct ?? 0) >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                  {(nifty?.dayChangePct ?? 0) > 0.2 ? 'Bullish' : (nifty?.dayChangePct ?? 0) < -0.2 ? 'Bearish' : 'Sideways'}
                </p>
                <p className="text-[10px] text-[#94A3B8] tabular-nums">
                  S: {nifty?.low.toFixed(0)} · R: {nifty?.high.toFixed(0)}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C]">
                <p className="text-[10px] text-[#64748B]">SENSEX Trend</p>
                <p className={`font-bold mt-0.5 ${(sensex?.dayChangePct ?? 0) >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                  {(sensex?.dayChangePct ?? 0) > 0.2 ? 'Bullish' : (sensex?.dayChangePct ?? 0) < -0.2 ? 'Bearish' : 'Sideways'}
                </p>
                <p className="text-[10px] text-[#94A3B8] tabular-nums">
                  S: {sensex?.low.toFixed(0)} · R: {sensex?.high.toFixed(0)}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C]">
                <p className="text-[10px] text-[#64748B]">Breadth (A / D)</p>
                <p className="font-bold text-white tabular-nums mt-0.5">
                  <span className="text-[#22C55E]">{advances}</span> /{' '}
                  <span className="text-[#EF4444]">{declines}</span>
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C]">
                <p className="text-[10px] text-[#64748B]">India VIX</p>
                <p className="font-bold text-[#F59E0B] tabular-nums mt-0.5">{vix.toFixed(2)}</p>
              </div>
            </div>
            <p className="text-[10px] text-[#F59E0B]">
              Missing data: Live FII/DII flows and global bond yields are not connected in paper mode. Not financial advice.
            </p>
          </div>
        </div>
      )}

      {/* STOCK ANALYSIS TAB */}
      {tab === 'STOCK' && (
        <div className="space-y-3">
          <select
            value={selectedSymbol}
            onChange={(e) => setSelectedSymbol(e.target.value)}
            aria-label="Select stock for analysis"
            className="w-full min-h-[44px] px-3 rounded-xl bg-[#1A1F27] border border-[#2A313C] text-xs font-semibold text-white"
          >
            {instruments.map((i) => (
              <option key={i.symbol} value={i.symbol}>
                {i.symbol} — {i.name}
              </option>
            ))}
          </select>

          {stockLoading || !stockInst ? (
            <Skeleton className="h-44 w-full rounded-xl" />
          ) : (
            <div className="space-y-2.5">
              <div className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-white">{stockInst.symbol}</p>
                    <p className="text-[11px] text-[#94A3B8] tabular-nums">
                      LTP {formatINR(stockInst.ltp)} ({stockInst.dayChangePct >= 0 ? '+' : ''}
                      {stockInst.dayChangePct}%)
                    </p>
                  </div>
                  <Badge tone="accent">Confidence {confidence}%</Badge>
                </div>

                {stockIndicators && (
                  <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-[#2A313C] text-[10px] tabular-nums">
                    <span>EMA9: {stockIndicators.ema9?.toFixed(1) ?? '—'}</span>
                    <span>VWAP: {stockIndicators.vwap?.toFixed(1) ?? '—'}</span>
                    <span>RSI: {stockIndicators.rsi14?.toFixed(1) ?? '—'}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2">
                <div className="p-3 rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/30 space-y-1">
                  <p className="text-xs font-bold text-[#4ADE80]">Bullish Case</p>
                  {bullishPoints.length === 0 ? (
                    <p className="text-[11px] text-[#CBD5E1]">No strong bullish indicator alignment right now.</p>
                  ) : (
                    bullishPoints.map((pt) => (
                      <p key={pt} className="text-[11px] text-[#CBD5E1]">• {pt}</p>
                    ))
                  )}
                </div>

                <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 space-y-1">
                  <p className="text-xs font-bold text-[#FCA5A5]">Bearish Case</p>
                  {bearishPoints.length === 0 ? (
                    <p className="text-[11px] text-[#CBD5E1]">No major bearish indicator warning right now.</p>
                  ) : (
                    bearishPoints.map((pt) => (
                      <p key={pt} className="text-[11px] text-[#CBD5E1]">• {pt}</p>
                    ))
                  )}
                </div>
              </div>

              <p className="text-[10px] text-[#64748B]">
                Data used: 15m simulated candles (EMA9, EMA21, VWAP, RSI14, MACD, S/R). Missing: earnings/institutional flow. Not financial advice.
              </p>
            </div>
          )}
        </div>
      )}

      {/* OPTION CHAIN READING TAB */}
      {tab === 'CHAIN' && (
        <div className="space-y-3">
          <select
            value={selectedUnderlying}
            onChange={(e) => setSelectedUnderlying(e.target.value)}
            aria-label="Select underlying for chain reading"
            className="w-full min-h-[44px] px-3 rounded-xl bg-[#1A1F27] border border-[#2A313C] text-xs font-semibold text-white"
          >
            {['NIFTY 50', 'SENSEX', 'BANKNIFTY'].map((sym) => (
              <option key={sym} value={sym}>
                {sym}
              </option>
            ))}
          </select>

          {chainLoading || !chain ? (
            <Skeleton className="h-40 w-full rounded-xl" />
          ) : (
            <div className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2.5 text-xs text-[#CBD5E1] leading-relaxed">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">{chain.underlying} · {chain.expiry}</span>
                <Badge tone={chain.overallPcr >= 1 ? 'gain' : 'loss'}>PCR {chain.overallPcr.toFixed(2)}</Badge>
              </div>
              <p>
                • <strong>OI Buildup:</strong> Highest Call OI sits at{' '}
                <strong className="text-[#FCA5A5]">{maxCallRow?.strike}</strong> ({formatOI(maxCallRow?.callOi ?? 0)}) acting as near-term resistance. Highest Put OI sits at{' '}
                <strong className="text-[#4ADE80]">{maxPutRow?.strike}</strong> ({formatOI(maxPutRow?.putOi ?? 0)}) acting as near-term support.
              </p>
              <p>
                • <strong>PCR Reading:</strong> Overall PCR of <strong>{chain.overallPcr.toFixed(2)}</strong> suggests{' '}
                {chain.overallPcr >= 1.15
                  ? 'stronger put writing (bullish tilt).'
                  : chain.overallPcr <= 0.85
                    ? 'heavier call writing (bearish tilt).'
                    : 'balanced positioning (range-bound tilt).'}
              </p>
              <p>
                • <strong>Max Pain:</strong> Calculated at <strong className="text-[#14B8A6]">{chain.maxPain}</strong> vs spot {chain.spot.toFixed(0)}. India VIX is {chain.vix.toFixed(2)}.
              </p>
              <p className="text-[10px] text-[#64748B]">
                Computed by pure functions on simulated chain data. Not financial advice.
              </p>
            </div>
          )}
        </div>
      )}

      {/* PRE-TRADE RISK CHECK TAB */}
      {tab === 'RISK' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <ShieldCheck className="w-4 h-4 text-[#14B8A6]" />
              Pre-Trade Risk Check
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={riskSym}
                onChange={(e) => setRiskSym(e.target.value)}
                className="min-h-[44px] px-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-xs font-semibold text-white"
              >
                {instruments.map((i) => (
                  <option key={i.symbol} value={i.symbol}>
                    {i.symbol}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#0F1217] border border-[#2A313C]">
                {(['BUY', 'SELL'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setRiskSide(s)}
                    className={`rounded-md text-xs font-bold cursor-pointer ${
                      riskSide === s
                        ? s === 'BUY'
                          ? 'bg-[#22C55E] text-[#052E16]'
                          : 'bg-[#EF4444] text-white'
                        : 'text-[#94A3B8]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <input
                type="number"
                value={riskQty}
                onChange={(e) => setRiskQty(e.target.value)}
                placeholder="Quantity"
                className="min-h-[44px] px-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-xs font-bold text-white tabular-nums"
              />
              <input
                type="number"
                value={riskSl}
                onChange={(e) => setRiskSl(e.target.value)}
                placeholder="Stop-loss ₹"
                className="min-h-[44px] px-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-xs font-bold text-white tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#2A313C] text-xs tabular-nums">
              <span>Position: <strong className="text-white">{formatINR(riskEval.positionValue, { decimals: 0 })}</strong></span>
              <span className="text-right">% Capital: <strong className="text-white">{riskEval.pctOfCapital}%</strong></span>
              <span>Max Loss: <strong className="text-[#F59E0B]">{riskEval.estimatedMaxLoss !== null ? formatINR(riskEval.estimatedMaxLoss, { decimals: 0 }) : 'Uncapped'}</strong></span>
              <span className="text-right">Status: <Badge tone={riskEval.allowed ? 'gain' : 'loss'}>{riskEval.allowed ? 'PASS' : 'BLOCKED'}</Badge></span>
            </div>

            {riskEval.blockers.map((b) => (
              <p key={b} className="text-xs text-[#FCA5A5] bg-[#EF4444]/12 border border-[#EF4444]/35 p-2 rounded-lg">{b}</p>
            ))}
            {riskEval.warnings.map((w) => (
              <p key={w} className="text-xs text-[#FDE68A] bg-[#F59E0B]/12 border border-[#F59E0B]/35 p-2 rounded-lg flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#F59E0B]" />
                {w}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* TRADE JOURNAL TAB */}
      {tab === 'JOURNAL' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <BookOpen className="w-4 h-4 text-[#14B8A6]" />
              Trade Journal Analytics ({journalStats.totalTrades} trades)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C]">
                <p className="text-[10px] text-[#64748B]">Win Rate</p>
                <p className="text-base font-bold tabular-nums text-[#14B8A6]">{journalStats.winRatePct}%</p>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C]">
                <p className="text-[10px] text-[#64748B]">Profit Factor</p>
                <p className="text-base font-bold tabular-nums text-white">{journalStats.profitFactor ?? '—'}</p>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C]">
                <p className="text-[10px] text-[#64748B]">Avg Win</p>
                <p className="text-xs font-bold tabular-nums text-[#22C55E]">{formatINR(journalStats.avgWin, { decimals: 0 })}</p>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C]">
                <p className="text-[10px] text-[#64748B]">Avg Loss</p>
                <p className="text-xs font-bold tabular-nums text-[#EF4444]">-{formatINR(journalStats.avgLoss, { decimals: 0 })}</p>
              </div>
            </div>

            {journalStats.recurringMistakes.length > 0 && (
              <div className="pt-2 border-t border-[#2A313C] space-y-1">
                <p className="text-[11px] font-bold text-[#F59E0B]">Recurring Mistakes</p>
                {journalStats.recurringMistakes.map((m) => (
                  <p key={m.tag} className="text-xs text-[#CBD5E1] flex justify-between">
                    <span>{m.label}</span>
                    <span className="font-bold text-white tabular-nums">{m.count}×</span>
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* NATURAL LANGUAGE SCREENER TAB */}
      {tab === 'SCREENER' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#14B8A6] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={screenerQuery}
                onChange={(e) => setScreenerQuery(e.target.value)}
                placeholder='e.g. "bank gainers under 2000"'
                className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#1A1F27] border border-[#2A313C] text-xs text-white focus:outline-none focus:border-[#14B8A6]"
              />
            </div>
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {['top gainer near 52w high', 'banking', 'loser', 'under 1000', 'pe under 25'].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setScreenerQuery(chip)}
                className="min-h-[34px] px-2.5 rounded-lg bg-[#1A1F27] border border-[#2A313C] text-[11px] text-[#CBD5E1] shrink-0 cursor-pointer"
              >
                {chip}
              </button>
            ))}
          </div>

          <p className="text-[11px] text-[#94A3B8]">{screenerResult.explanation}</p>

          <div className="rounded-xl bg-[#1A1F27] border border-[#2A313C] divide-y divide-[#2A313C]/70 overflow-hidden">
            {screenerResult.matches.map((inst) => (
              <div
                key={inst.symbol}
                className="px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => navigate(`/instrument/${encodeURIComponent(inst.symbol)}`)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <p className="text-sm font-bold text-white">{inst.symbol}</p>
                  <p className="text-[10px] text-[#94A3B8]">
                    {inst.sector} · P/E {inst.peRatio ?? '—'}
                  </p>
                </button>
                <div className="text-right tabular-nums mr-1">
                  <FlashPrice value={inst.ltp} flash={flashMap[inst.symbol]} className="text-xs font-bold text-white p-0" />
                  <ChangeText change={inst.dayChange} pct={inst.dayChangePct} compact className="block text-[10px]" />
                </div>
                <button
                  type="button"
                  onClick={() => addPriceAlert(inst.symbol, 'ABOVE', Number((inst.ltp * 1.015).toFixed(2)), `Screener alert: ${screenerQuery}`)}
                  aria-label={`Set alert for ${inst.symbol}`}
                  className="w-10 h-10 rounded-lg bg-[#252C38] flex items-center justify-center text-[#F59E0B] cursor-pointer"
                >
                  <BellPlus className="w-4 h-4" />
                </button>
              </div>
            ))}
            {screenerResult.matches.length === 0 && (
              <p className="p-6 text-center text-xs text-[#94A3B8]">
                No matches for this query. Try &ldquo;gainer&rdquo; or &ldquo;banking&rdquo;.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
