import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatOI } from '../domain/calculations';
import { marketDataService } from '../services/marketDataService';
import { useApexStore } from '../store/useApexStore';
import type { OptionChainSnapshot } from '../types/trading';
import {
  Badge,
  ChangeText,
  EmptyState,
  ErrorState,
  FlashPrice,
  SkeletonList,
} from '../components/ui/Common';

type ViewMode = 'STOCKS' | 'OPTIONS';
type SortMode = 'CUSTOM' | 'PCT_DESC' | 'PCT_ASC' | 'LTP_DESC' | 'ALPHA';

export const WatchlistPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    instruments,
    flashMap,
    watchlists,
    addWatchlist,
    removeWatchlist,
    addSymbolToWatchlist,
    removeSymbolFromWatchlist,
    reorderWatchlistSymbols,
    openOrderTicket,
  } = useApexStore();

  const [mode, setMode] = useState<ViewMode>('STOCKS');
  const [activeListId, setActiveListId] = useState<string>(watchlists[0]?.id ?? 'wl-core');
  const [newListName, setNewListName] = useState('');
  const [showNewList, setShowNewList] = useState(false);
  const [showAddSymbol, setShowAddSymbol] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('CUSTOM');

  // Options watchlist view state
  const [optionIndex, setOptionIndex] = useState('NIFTY 50');
  const [optionSide, setOptionSide] = useState<'CE' | 'PE'>('CE');
  const [optionExpiry, setOptionExpiry] = useState<string | undefined>(undefined);
  const [chain, setChain] = useState<OptionChainSnapshot | null>(null);
  const [chainLoading, setChainLoading] = useState(false);
  const [chainError, setChainError] = useState<string | null>(null);

  const activeWatchlist = watchlists.find((w) => w.id === activeListId) ?? watchlists[0];

  useEffect(() => {
    if (mode !== 'OPTIONS') return;
    let cancelled = false;
    setChainLoading(true);
    setChainError(null);
    marketDataService
      .getOptionChain(optionIndex, optionExpiry)
      .then((snap) => {
        if (cancelled) return;
        setChain(snap);
        setOptionExpiry(snap.expiry);
        setChainLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setChainError(err instanceof Error ? err.message : 'Unable to load option chain.');
        setChainLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, optionIndex, optionExpiry]);

  const listItems = useMemo(() => {
    if (!activeWatchlist) return [];
    const mapped = activeWatchlist.symbols
      .map((sym) => instruments.find((i) => i.symbol === sym))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (sortMode === 'PCT_DESC') return [...mapped].sort((a, b) => b.dayChangePct - a.dayChangePct);
    if (sortMode === 'PCT_ASC') return [...mapped].sort((a, b) => a.dayChangePct - b.dayChangePct);
    if (sortMode === 'LTP_DESC') return [...mapped].sort((a, b) => b.ltp - a.ltp);
    if (sortMode === 'ALPHA') return [...mapped].sort((a, b) => a.symbol.localeCompare(b.symbol));
    return mapped;
  }, [activeWatchlist, instruments, sortMode]);

  const availableToAdd = useMemo(() => {
    if (!activeWatchlist) return [];
    return instruments.filter((i) => !activeWatchlist.symbols.includes(i.symbol));
  }, [activeWatchlist, instruments]);

  const moveItem = (symbol: string, dir: -1 | 1) => {
    if (!activeWatchlist) return;
    const arr = [...activeWatchlist.symbols];
    const idx = arr.indexOf(symbol);
    const next = idx + dir;
    if (idx < 0 || next < 0 || next >= arr.length) return;
    [arr[idx], arr[next]] = [arr[next], arr[idx]];
    reorderWatchlistSymbols(activeWatchlist.id, arr);
    setSortMode('CUSTOM');
  };

  const handleCreateList = () => {
    if (!newListName.trim()) return;
    addWatchlist(newListName);
    setNewListName('');
    setShowNewList(false);
  };

  return (
    <div className="space-y-3.5">
      {/* Stocks / Options toggle */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
        <button
          type="button"
          onClick={() => setMode('STOCKS')}
          className={`min-h-[44px] rounded-lg text-xs font-semibold cursor-pointer ${
            mode === 'STOCKS' ? 'bg-[#14B8A6] text-[#0F1217]' : 'text-[#94A3B8] hover:text-white'
          }`}
        >
          Stocks Lists
        </button>
        <button
          type="button"
          onClick={() => setMode('OPTIONS')}
          className={`min-h-[44px] rounded-lg text-xs font-semibold cursor-pointer ${
            mode === 'OPTIONS' ? 'bg-[#14B8A6] text-[#0F1217]' : 'text-[#94A3B8] hover:text-white'
          }`}
        >
          Options View
        </button>
      </div>

      {mode === 'STOCKS' && activeWatchlist && (
        <div className="space-y-3">
          {/* Multiple Watchlist Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {watchlists.map((wl) => (
              <button
                key={wl.id}
                type="button"
                onClick={() => setActiveListId(wl.id)}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border shrink-0 transition-colors cursor-pointer ${
                  wl.id === activeWatchlist.id
                    ? 'bg-[#14B8A6]/15 text-[#14B8A6] border-[#14B8A6]/50'
                    : 'bg-[#1A1F27] text-[#94A3B8] border-[#2A313C] hover:text-white'
                }`}
              >
                {wl.name} ({wl.symbols.length})
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowNewList((v) => !v)}
              aria-label="Create watchlist"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-[#1A1F27] border border-dashed border-[#2A313C] text-[#14B8A6] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {showNewList && (
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
              <input
                type="text"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="New watchlist name..."
                className="flex-1 min-h-[44px] px-3 rounded-lg bg-[#0F1217] border border-[#2A313C] text-xs text-white focus:outline-none focus:border-[#14B8A6]"
              />
              <button
                type="button"
                onClick={handleCreateList}
                className="min-h-[44px] px-3 rounded-lg bg-[#14B8A6] text-[#0F1217] text-xs font-bold cursor-pointer"
              >
                Create
              </button>
            </div>
          )}

          {/* Toolbar: Sort, Add Symbol, Delete List */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const order: SortMode[] = ['CUSTOM', 'PCT_DESC', 'PCT_ASC', 'LTP_DESC', 'ALPHA'];
                  setSortMode(order[(order.indexOf(sortMode) + 1) % order.length]);
                }}
                className="min-h-[44px] px-3 rounded-lg bg-[#1A1F27] border border-[#2A313C] text-xs font-medium text-[#E2E8F0] flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-[#14B8A6]" />
                {sortMode === 'CUSTOM'
                  ? 'Custom'
                  : sortMode === 'PCT_DESC'
                    ? '% High'
                    : sortMode === 'PCT_ASC'
                      ? '% Low'
                      : sortMode === 'LTP_DESC'
                        ? 'Price'
                        : 'A–Z'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddSymbol((v) => !v)}
                className="min-h-[44px] px-3 rounded-lg bg-[#14B8A6]/15 border border-[#14B8A6]/40 text-xs font-semibold text-[#14B8A6] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>

            {watchlists.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const fallback = watchlists.find((w) => w.id !== activeWatchlist.id);
                  removeWatchlist(activeWatchlist.id);
                  if (fallback) setActiveListId(fallback.id);
                }}
                aria-label="Delete current watchlist"
                className="min-h-[44px] min-w-[44px] rounded-lg bg-[#1A1F27] border border-[#2A313C] text-[#EF4444] flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {showAddSymbol && (
            <div className="p-2.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2">
              <p className="text-[11px] font-semibold text-[#94A3B8]">
                Tap to add to {activeWatchlist.name}
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {availableToAdd.length === 0 ? (
                  <p className="text-xs text-[#64748B]">All instruments are already in this list.</p>
                ) : (
                  availableToAdd.map((inst) => (
                    <button
                      key={inst.symbol}
                      type="button"
                      onClick={() => addSymbolToWatchlist(activeWatchlist.id, inst.symbol)}
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C] hover:border-[#14B8A6] text-xs font-medium text-white flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-[#14B8A6]" />
                      {inst.symbol}
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Watchlist rows */}
          {listItems.length === 0 ? (
            <EmptyState
              title="Watchlist is empty"
              description="Tap Add to track NSE equities, indices, and ETFs with live 1-second price ticks."
              actionLabel="Add Symbols"
              onAction={() => setShowAddSymbol(true)}
            />
          ) : (
            <div className="rounded-xl bg-[#1A1F27] border border-[#2A313C] divide-y divide-[#2A313C]/70 overflow-hidden">
              {listItems.map((inst, idx) => (
                <div
                  key={inst.symbol}
                  className="flex items-center justify-between px-3 py-2.5 gap-2"
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/instrument/${encodeURIComponent(inst.symbol)}`)}
                    className="flex-1 min-w-0 flex items-center justify-between text-left cursor-pointer"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-white">{inst.symbol}</span>
                        <span className="text-[10px] text-[#64748B]">{inst.exchange}</span>
                      </div>
                      <p className="text-[11px] text-[#94A3B8] truncate">{inst.name}</p>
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
                        compact
                        className="text-[11px] font-medium"
                      />
                    </div>
                  </button>

                  <div className="flex items-center shrink-0">
                    {sortMode === 'CUSTOM' && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveItem(inst.symbol, -1)}
                          aria-label={`Move ${inst.symbol} up`}
                          className="w-8 h-11 flex items-center justify-center text-[#64748B] hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === listItems.length - 1}
                          onClick={() => moveItem(inst.symbol, 1)}
                          aria-label={`Move ${inst.symbol} down`}
                          className="w-8 h-11 flex items-center justify-center text-[#64748B] hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => removeSymbolFromWatchlist(activeWatchlist.id, inst.symbol)}
                      aria-label={`Remove ${inst.symbol}`}
                      className="w-9 h-11 flex items-center justify-center text-[#64748B] hover:text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* OPTIONS WATCHLIST VIEW */}
      {mode === 'OPTIONS' && (
        <div className="space-y-3">
          {/* Index Selector */}
          <div className="grid grid-cols-3 gap-1.5">
            {['NIFTY 50', 'SENSEX', 'BANKNIFTY'].map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => {
                  setOptionIndex(sym);
                  setOptionExpiry(undefined);
                }}
                className={`min-h-[44px] rounded-xl text-xs font-semibold border cursor-pointer ${
                  optionIndex === sym
                    ? 'bg-[#14B8A6]/15 text-[#14B8A6] border-[#14B8A6]/50'
                    : 'bg-[#1A1F27] text-[#94A3B8] border-[#2A313C]'
                }`}
              >
                {sym}
              </button>
            ))}
          </div>

          {/* Call / Put Toggle & Expiry Selector */}
          <div className="flex items-center justify-between gap-2">
            <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#1A1F27] border border-[#2A313C] w-36">
              <button
                type="button"
                onClick={() => setOptionSide('CE')}
                className={`min-h-[40px] rounded-md text-xs font-bold cursor-pointer ${
                  optionSide === 'CE' ? 'bg-[#22C55E] text-[#052E16]' : 'text-[#94A3B8]'
                }`}
              >
                Call (CE)
              </button>
              <button
                type="button"
                onClick={() => setOptionSide('PE')}
                className={`min-h-[40px] rounded-md text-xs font-bold cursor-pointer ${
                  optionSide === 'PE' ? 'bg-[#EF4444] text-white' : 'text-[#94A3B8]'
                }`}
              >
                Put (PE)
              </button>
            </div>

            {chain && (
              <select
                value={optionExpiry ?? chain.expiry}
                onChange={(e) => setOptionExpiry(e.target.value)}
                aria-label="Select expiry date"
                className="min-h-[44px] flex-1 px-2.5 rounded-lg bg-[#1A1F27] border border-[#2A313C] text-xs font-medium text-white focus:outline-none focus:border-[#14B8A6]"
              >
                {chain.availableExpiries.map((exp) => (
                  <option key={exp} value={exp}>
                    {exp}
                  </option>
                ))}
              </select>
            )}
          </div>

          {chainLoading ? (
            <SkeletonList rows={6} />
          ) : chainError ? (
            <ErrorState message={chainError} />
          ) : chain ? (
            <div className="rounded-xl bg-[#1A1F27] border border-[#2A313C] divide-y divide-[#2A313C]/70 overflow-hidden">
              {chain.rows.map((row) => {
                const isCall = optionSide === 'CE';
                const moneyness = isCall ? row.callMoneyness : row.putMoneyness;
                const ltp = isCall ? row.callLtp : row.putLtp;
                const oi = isCall ? row.callOi : row.putOi;
                const oiChg = isCall ? row.callOiChange : row.putOiChange;
                const iv = isCall ? row.callIv : row.putIv;
                const contractSymbol = `${chain.underlying.replace(/\s+/g, '')} ${row.strike} ${optionSide}`;
                return (
                  <button
                    key={`${row.strike}-${optionSide}`}
                    type="button"
                    onClick={() =>
                      openOrderTicket({
                        symbol: contractSymbol,
                        name: `${chain.underlying} ${row.expiry} ${row.strike} ${optionSide}`,
                        exchange: 'NFO',
                        kind: 'OPTION',
                        side: 'BUY',
                        price: ltp,
                        lotSize: chain.lotSize,
                        qty: chain.lotSize,
                        product: 'INTRADAY',
                        isOption: true,
                        expiry: row.expiry,
                      })
                    }
                    className={`w-full min-h-[58px] px-3 py-2 flex items-center justify-between hover:bg-[#212732] cursor-pointer text-left ${
                      moneyness === 'ATM' ? 'bg-[#14B8A6]/8' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold tabular-nums text-white">
                          {row.strike} {optionSide}
                        </span>
                        <Badge tone={moneyness === 'ITM' ? 'itm' : moneyness === 'ATM' ? 'atm' : 'otm'}>
                          {moneyness}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-[#94A3B8] mt-0.5 tabular-nums">
                        OI {formatOI(oi)} ·{' '}
                        <span className={oiChg >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
                          {oiChg >= 0 ? '+' : ''}
                          {formatOI(oiChg)}
                        </span>{' '}
                        · IV {iv}%
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-bold tabular-nums text-white">
                        ₹{ltp.toFixed(2)}
                      </span>
                      <span className="block text-[10px] text-[#14B8A6] font-medium">
                        Trade · Lot {chain.lotSize}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
