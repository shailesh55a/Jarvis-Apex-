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
    <div className={`rounded-xl border border-[#E5E7EB] bg-white flex flex-col overflow-hidden ${compact ? 'h-full' : ''}`}>
      {/* Header + Search */}
      <div className="p-2.5 border-b border-[#E5E7EB] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1B2430]">
            <Bookmark className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>Watchlist #{activeTab}</span>
            <span className="font-mono text-[10px] text-[#6B7686]">({pinnedList.length} pinned)</span>
          </div>
          <button
            onClick={() => setPinInputOpen((v) => !v)}
            title="Pin contract from Option Chain"
            className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#F6F7F9] px-1.5 py-1 text-[10px] font-medium text-[#334155] hover:border-[#4F46E5] hover:text-[#1B2430] transition"
          >
            <Plus className="h-3 w-3" /> Pin
          </button>
        </div>

        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6B7686]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search symbol..."
            className="w-full rounded-lg border border-[#E5E7EB] bg-[#F6F7F9] pl-8 pr-2.5 py-1.5 text-[11px] text-[#1B2430] placeholder:text-[#9CA3AF] focus:border-[#4F46E5] focus:outline-none"
          />
        </div>

        {/* Filter Tag Pills */}
        <div className="flex items-center gap-1">
          <Filter className="h-3 w-3 text-[#6B7686] shrink-0 mr-0.5" />
          {(['ALL', 'INDEX', 'OPTIONS', 'MCX'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTag(t)}
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                tag === t ? 'bg-[#4F46E5] text-white' : 'bg-[#F6F7F9] text-[#5B6675] hover:text-[#1B2430]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {pinInputOpen && (
          <div className="rounded-lg border border-[#4F46E5]/40 bg-[#4F46E5]/10 p-2 text-[10px] text-[#334155] flex items-center justify-between gap-2">
            <span>Open Option Chain to pin any CE/PE strike directly into Watchlist #{activeTab}.</span>
            <button
              onClick={() => {
                setPinInputOpen(false);
                onNavigate('option-chain');
              }}
              className="shrink-0 rounded bg-[#4F46E5] px-2 py-1 font-semibold text-white"
            >
              Chain
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Rows with Hover Quick-Action Pill Bar */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#E5E7EB]">
        {rows.length === 0 ? (
          <div className="p-6 text-center text-[11px] text-[#6B7686]">No contracts match your filter.</div>
        ) : (
          rows.map((r) => {
            const up = (r.chg ?? 0) >= 0;
            return (
              <div
                key={r.symbol}
                className="group relative px-3 py-2.5 hover:bg-[#F1F3F6]/80 transition text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {r.pinned && <Pin className="h-2.5 w-2.5 text-[#A855F7] shrink-0" />}
                      <span className="font-mono font-semibold text-[#1B2430] truncate text-[11px]">
                        {r.symbol}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#6B7686] truncate">
                      {r.exchange} · {r.note}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0 group-hover:opacity-0 transition-opacity">
                    <div className="text-[11px] font-semibold text-[#1B2430]">
                      {r.ltp !== null ? formatNum(r.ltp) : '—'}
                    </div>
                    <div className={`text-[10px] ${r.chg === null ? 'text-[#6B7686]' : up ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {r.chg !== null ? `${up ? '+' : ''}${r.chg}%` : '—'}
                    </div>
                  </div>
                </div>

                {/* Hover Quick-Action Pill Bar */}
                <div className="pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 transition-opacity absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 rounded-lg border border-[#D1D5DB] bg-white/95 px-1.5 py-1 shadow-md">
                  <button
                    onClick={() => {
                      const sel = resolveOrderSide(r, 'BUY');
                      if (sel) onLoadTicket(sel);
                    }}
                    title={r.id === 'CRUDEOIL' ? 'Long Futures' : 'Buy CE'}
                    className="h-6 px-1.5 rounded bg-[#16A34A] text-[10px] font-bold text-[#1B2430] hover:bg-[#16A34A]"
                  >
                    B
                  </button>
                  <button
                    onClick={() => {
                      const sel = resolveOrderSide(r, 'SELL');
                      if (sel) onLoadTicket(sel);
                    }}
                    title={r.id === 'CRUDEOIL' ? 'Short Futures' : 'Buy PE'}
                    className="h-6 px-1.5 rounded bg-[#DC2626] text-[10px] font-bold text-white hover:bg-[#B91C1C]"
                  >
                    S
                  </button>
                  <button
                    onClick={() => {
                      onSelectInstrument(r.id);
                      onNavigate('charts');
                    }}
                    title="Open Pro Chart"
                    className="h-6 w-6 rounded bg-white border border-[#E5E7EB] text-[#334155] hover:text-[#1B2430] flex items-center justify-center"
                  >
                    <CandlestickChart className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      onSelectInstrument(r.id);
                      onNavigate('option-chain');
                    }}
                    title="Open Option Chain"
                    className="h-6 w-6 rounded bg-white border border-[#E5E7EB] text-[#334155] hover:text-[#1B2430] flex items-center justify-center"
                  >
                    <Layers className="h-3.5 w-3.5" />
                  </button>
                  {r.pinned ? (
                    <button
                      onClick={() => onUnpinItem(r.symbol)}
                      title="Unpin from watchlist"
                      className="h-6 w-6 rounded bg-white border border-[#E5E7EB] text-[#DC2626] hover:bg-rose-500/20 flex items-center justify-center"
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
                      className="h-6 w-6 rounded bg-white border border-[#E5E7EB] text-[#A855F7] hover:bg-[#EEF2FF] flex items-center justify-center"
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
      <div className="border-t border-[#E5E7EB] bg-[#F6F7F9] px-2 py-1.5 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          {([1, 2, 3, 4, 5] as const).map((num) => (
            <button
              key={num}
              onClick={() => onChangeTab(num)}
              className={`h-6 w-6 rounded font-mono text-[11px] font-bold transition ${
                activeTab === num
                  ? 'bg-[#4F46E5] text-white'
                  : 'bg-white text-[#5B6675] hover:text-[#1B2430]'
              }`}
              title={`Watchlist ${num} (${watchlists[num].length} pinned)`}
            >
              {num}
            </button>
          ))}
        </div>
        <span className="text-[10px] font-mono text-[#6B7686]">5 Lists</span>
      </div>
    </div>
  );
};
