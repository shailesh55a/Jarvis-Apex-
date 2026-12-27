import {
  Bookmark,
  CandlestickChart,
  Filter,
  Layers,
  Pin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import type {InstrumentId, MarketOverview, OptionSide, ViewId} from '../types/terminal';
import type {ScalpTicketSelection} from './ScalpProTicket';
import {formatNum} from './ui/Badges';

export interface PinnedWatchItem {
  symbol: string;
  instrumentId: InstrumentId;
  side: OptionSide;
  kind: 'INDEX' | 'OPTIONS' | 'MCX';
}

export type WatchlistGroups = Record<1 | 2 | 3 | 4 | 5, PinnedWatchItem[]>;

export const DEFAULT_WATCHLISTS: WatchlistGroups = {
  1: [],
  2: [],
  3: [],
  4: [],
  5: [],
};

export function loadWatchlists(): WatchlistGroups {
  try {
    const raw = localStorage.getItem('jarvis_watchlists_v1');
    if (!raw) return DEFAULT_WATCHLISTS;
    const parsed = JSON.parse(raw) as Partial<WatchlistGroups>;
    return {
      1: Array.isArray(parsed[1]) ? parsed[1] : [],
      2: Array.isArray(parsed[2]) ? parsed[2] : [],
      3: Array.isArray(parsed[3]) ? parsed[3] : [],
      4: Array.isArray(parsed[4]) ? parsed[4] : [],
      5: Array.isArray(parsed[5]) ? parsed[5] : [],
    };
  } catch {
    return DEFAULT_WATCHLISTS;
  }
}

export function saveWatchlists(groups: WatchlistGroups): void {
  try {
    localStorage.setItem('jarvis_watchlists_v1', JSON.stringify(groups));
  } catch {
    // ignore storage quota
  }
}

interface WatchlistRow {
  id: InstrumentId;
  symbol: string;
  exchange: string;
  kind: 'INDEX' | 'OPTIONS' | 'MCX';
  ltp: number | null;
  chg: number | null;
  note: string;
  side: OptionSide;
  pinned: boolean;
}

interface WatchlistPanelProps {
  market: MarketOverview;
  activeTab: 1 | 2 | 3 | 4 | 5;
  onChangeTab: (tab: 1 | 2 | 3 | 4 | 5) => void;
  watchlists: WatchlistGroups;
  onPinItem: (item: PinnedWatchItem) => void;
  onUnpinItem: (symbol: string) => void;
  onSelectInstrument: (id: InstrumentId) => void;
  onNavigate: (view: ViewId) => void;
  onLoadTicket: (sel: ScalpTicketSelection) => void;
  compact?: boolean;
}

export const WatchlistPanel: React.FC<WatchlistPanelProps> = ({
  market,
  activeTab,
  onChangeTab,
  watchlists,
  onPinItem,
  onUnpinItem,
  onSelectInstrument,
  onNavigate,
  onLoadTicket,
  compact = false,
}) => {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<'ALL' | 'INDEX' | 'OPTIONS' | 'MCX'>('ALL');
  const [pinInputOpen, setPinInputOpen] = useState(false);

  const pinnedList = watchlists[activeTab] ?? [];
  const pinnedSymbols = useMemo(() => new Set(pinnedList.map((p) => p.symbol)), [pinnedList]);

  const rows = useMemo<WatchlistRow[]>(() => {
    const out: WatchlistRow[] = [];
    const lookupQuote = (item: PinnedWatchItem): WatchlistRow => {
      const s = market.instruments[item.instrumentId];
      if (item.kind === 'OPTIONS') {
        const q = s.optionChain.find((o) => o.symbol === item.symbol);
        return {
          id: item.instrumentId,
          symbol: item.symbol,
          exchange: s.spec.exchange,
          kind: 'OPTIONS',
          ltp: q?.ltp ?? null,
          chg: q?.changePct ?? null,
          note: q ? `${q.moneyness} ${q.side} · Spr ${q.spreadPct ?? '—'}%` : 'Pinned Option',
          side: item.side,
          pinned: true,
        };
      }
      return {
        id: item.instrumentId,
        symbol: item.symbol,
        exchange: s.spec.exchange,
        kind: item.kind,
        ltp: s.spot,
        chg: s.changePct,
        note: s.spec.sessionWindow,
        side: item.side,
        pinned: true,
      };
    };

    // Pinned items for active tab first
    for (const p of pinnedList) {
      out.push(lookupQuote(p));
    }

    // Add live universe items (not already pinned in this tab)
    for (const id of ['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL'] as InstrumentId[]) {
      const s = market.instruments[id];
      const spotSymbol = id === 'CRUDEOIL' ? 'CRUDEOILM-FUT' : `${id} SPOT`;
      if (!pinnedSymbols.has(spotSymbol)) {
        out.push({
          id,
          symbol: spotSymbol,
          exchange: s.spec.exchange,
          kind: id === 'CRUDEOIL' ? 'MCX' : 'INDEX',
          ltp: s.spot,
          chg: s.changePct,
          note: s.spec.sessionWindow,
          side: id === 'CRUDEOIL' ? 'LONG' : 'CE',
          pinned: false,
        });
      }
      if (id !== 'CRUDEOIL' && s.spot !== null) {
        const atm = Math.round(s.spot / s.spec.strikeStep) * s.spec.strikeStep;
        const ce = s.optionChain.find((o) => o.strike === atm && o.side === 'CE');
        const pe = s.optionChain.find((o) => o.strike === atm && o.side === 'PE');
        if (ce && !pinnedSymbols.has(ce.symbol)) {
          out.push({
            id,
            symbol: ce.symbol,
            exchange: s.spec.exchange,
            kind: 'OPTIONS',
            ltp: ce.ltp,
            chg: ce.changePct,
            note: `ATM CE · Spr ${ce.spreadPct ?? '—'}%`,
            side: 'CE',
            pinned: false,
          });
        }
        if (pe && !pinnedSymbols.has(pe.symbol)) {
          out.push({
            id,
            symbol: pe.symbol,
            exchange: s.spec.exchange,
            kind: 'OPTIONS',
            ltp: pe.ltp,
            chg: pe.changePct,
            note: `ATM PE · Spr ${pe.spreadPct ?? '—'}%`,
            side: 'PE',
            pinned: false,
          });
        }
      }
    }

    return out.filter((r) => {
      if (tag !== 'ALL' && r.kind !== tag) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return r.symbol.toLowerCase().includes(q) || r.exchange.toLowerCase().includes(q);
      }
      return true;
    });
  }, [market, pinnedList, pinnedSymbols, query, tag]);

  const resolveOrderSide = (row: WatchlistRow, dir: 'BUY' | 'SELL'): ScalpTicketSelection | null => {
    const s = market.instruments[row.id];
    if (row.id === 'CRUDEOIL') {
      const price = s.spot ?? 0;
      if (price <= 0) return null;
      return {
        instrumentId: 'CRUDEOIL',
        symbol: 'CRUDEOILM-FUT',
        side: dir === 'BUY' ? 'LONG' : 'SHORT',
        price,
      };
    }
    if (row.kind === 'OPTIONS' && row.ltp !== null) {
      return {
        instrumentId: row.id,
        symbol: row.symbol,
        side: dir === 'BUY' ? 'CE' : 'PE',
        price: row.ltp,
      };
    }
    if (s.spot === null) return null;
    const atm = Math.round(s.spot / s.spec.strikeStep) * s.spec.strikeStep;
    const optSide = dir === 'BUY' ? 'CE' : 'PE';
    const opt = s.optionChain.find((o) => o.strike === atm && o.side === optSide);
    if (!opt) return null;
    return {instrumentId: row.id, symbol: opt.symbol, side: optSide, price: opt.ltp};
  };

  return (
    <div className={`rounded-xl border border-[#1E222D] bg-[#131722] flex flex-col overflow-hidden ${compact ? 'h-full' : ''}`}>
      {/* Header + Search */}
      <div className="p-2.5 border-b border-[#1E222D] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <Bookmark className="h-3.5 w-3.5 text-[#5D20D3]" />
            <span>Watchlist #{activeTab}</span>
            <span className="font-mono text-[10px] text-slate-500">({pinnedList.length} pinned)</span>
          </div>
          <button
            onClick={() => setPinInputOpen((v) => !v)}
            title="Pin contract from Option Chain"
            className="inline-flex items-center gap-1 rounded-md border border-[#1E222D] bg-[#0B0E14] px-1.5 py-1 text-[10px] font-medium text-slate-300 hover:border-[#5D20D3] hover:text-white transition"
          >
            <Plus className="h-3 w-3" /> Pin
          </button>
        </div>

        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search symbol..."
            className="w-full rounded-lg border border-[#1E222D] bg-[#0B0E14] pl-8 pr-2.5 py-1.5 text-[11px] text-white placeholder:text-slate-500 focus:border-[#5D20D3] focus:outline-none"
          />
        </div>

        {/* Filter Tag Pills */}
        <div className="flex items-center gap-1">
          <Filter className="h-3 w-3 text-slate-500 shrink-0 mr-0.5" />
          {(['ALL', 'INDEX', 'OPTIONS', 'MCX'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTag(t)}
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                tag === t ? 'bg-[#5D20D3] text-white' : 'bg-[#0B0E14] text-slate-400 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {pinInputOpen && (
          <div className="rounded-lg border border-[#5D20D3]/40 bg-[#5D20D3]/10 p-2 text-[10px] text-slate-300 flex items-center justify-between gap-2">
            <span>Open Option Chain to pin any CE/PE strike directly into Watchlist #{activeTab}.</span>
            <button
              onClick={() => {
                setPinInputOpen(false);
                onNavigate('option-chain');
              }}
              className="shrink-0 rounded bg-[#5D20D3] px-2 py-1 font-semibold text-white"
            >
              Chain
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Rows with Hover Quick-Action Pill Bar */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#1E222D]">
        {rows.length === 0 ? (
          <div className="p-6 text-center text-[11px] text-slate-500">No contracts match your filter.</div>
        ) : (
          rows.map((r) => {
            const up = (r.chg ?? 0) >= 0;
            return (
              <div
                key={r.symbol}
                className="group relative px-3 py-2.5 hover:bg-[#1A1F2E]/80 transition text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {r.pinned && <Pin className="h-2.5 w-2.5 text-[#A855F7] shrink-0" />}
                      <span className="font-mono font-semibold text-slate-100 truncate text-[11px]">
                        {r.symbol}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {r.exchange} · {r.note}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0 group-hover:opacity-0 transition-opacity">
                    <div className="text-[11px] font-semibold text-white">
                      {r.ltp !== null ? formatNum(r.ltp) : '—'}
                    </div>
                    <div className={`text-[10px] ${r.chg === null ? 'text-slate-500' : up ? 'text-[#00B386]' : 'text-[#EB5B3C]'}`}>
                      {r.chg !== null ? `${up ? '+' : ''}${r.chg}%` : '—'}
                    </div>
                  </div>
                </div>

                {/* Hover Quick-Action Pill Bar */}
                <div className="pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 transition-opacity absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 rounded-lg border border-[#2B3347] bg-[#0B0E14]/95 px-1.5 py-1 shadow-xl">
                  <button
                    onClick={() => {
                      const sel = resolveOrderSide(r, 'BUY');
                      if (sel) onLoadTicket(sel);
                    }}
                    title={r.id === 'CRUDEOIL' ? 'Long Futures' : 'Buy CE'}
                    className="h-6 px-1.5 rounded bg-[#00B386] text-[10px] font-bold text-[#051410] hover:bg-[#00C896]"
                  >
                    B
                  </button>
                  <button
                    onClick={() => {
                      const sel = resolveOrderSide(r, 'SELL');
                      if (sel) onLoadTicket(sel);
                    }}
                    title={r.id === 'CRUDEOIL' ? 'Short Futures' : 'Buy PE'}
                    className="h-6 px-1.5 rounded bg-[#EB5B3C] text-[10px] font-bold text-white hover:bg-[#F16B4E]"
                  >
                    S
                  </button>
                  <button
                    onClick={() => {
                      onSelectInstrument(r.id);
                      onNavigate('charts');
                    }}
                    title="Open Pro Chart"
                    className="h-6 w-6 rounded bg-[#131722] border border-[#1E222D] text-slate-300 hover:text-white flex items-center justify-center"
                  >
                    <CandlestickChart className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      onSelectInstrument(r.id);
                      onNavigate('option-chain');
                    }}
                    title="Open Option Chain"
                    className="h-6 w-6 rounded bg-[#131722] border border-[#1E222D] text-slate-300 hover:text-white flex items-center justify-center"
                  >
                    <Layers className="h-3.5 w-3.5" />
                  </button>
                  {r.pinned ? (
                    <button
                      onClick={() => onUnpinItem(r.symbol)}
                      title="Unpin from watchlist"
                      className="h-6 w-6 rounded bg-[#131722] border border-[#1E222D] text-rose-400 hover:bg-rose-500/20 flex items-center justify-center"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  ) : (
                    <button
                      onClick={() =>
                        onPinItem({
                          symbol: r.symbol,
                          instrumentId: r.id,
                          side: r.side,
                          kind: r.kind,
                        })
                      }
                      title={`Pin to Watchlist #${activeTab}`}
                      className="h-6 w-6 rounded bg-[#131722] border border-[#1E222D] text-[#A855F7] hover:bg-[#5D20D3]/20 flex items-center justify-center"
                    >
                      <Pin className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Numbered Watchlist Tabs (1–5) */}
      <div className="border-t border-[#1E222D] bg-[#0D1017] px-2 py-1.5 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          {([1, 2, 3, 4, 5] as const).map((num) => (
            <button
              key={num}
              onClick={() => onChangeTab(num)}
              className={`h-6 w-6 rounded font-mono text-[11px] font-bold transition ${
                activeTab === num
                  ? 'bg-[#5D20D3] text-white'
                  : 'bg-[#131722] text-slate-400 hover:text-white'
              }`}
              title={`Watchlist ${num} (${watchlists[num].length} pinned)`}
            >
              {num}
            </button>
          ))}
        </div>
        <span className="text-[10px] font-mono text-slate-500">5 Lists</span>
      </div>
    </div>
  );
};
