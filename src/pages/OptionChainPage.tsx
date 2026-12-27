import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { formatINR, formatOI } from '../domain/calculations';
import { marketDataService } from '../services/marketDataService';
import { useApexStore } from '../store/useApexStore';
import type { OptionChainSnapshot } from '../types/trading';
import { Badge, ErrorState, SkeletonList } from '../components/ui/Common';

export const OptionChainPage: React.FC<{ embeddedUnderlying?: string }> = ({ embeddedUnderlying }) => {
  const { symbol } = useParams<{ symbol?: string }>();
  const navigate = useNavigate();
  const { openOrderTicket, instruments } = useApexStore();

  const initialUnderlying = embeddedUnderlying ?? (symbol ? decodeURIComponent(symbol) : 'NIFTY 50');
  const [underlying, setUnderlying] = useState(initialUnderlying);
  const [expiry, setExpiry] = useState<string | undefined>(undefined);
  const [chain, setChain] = useState<OptionChainSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (embeddedUnderlying) setUnderlying(embeddedUnderlying);
  }, [embeddedUnderlying]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    marketDataService
      .getOptionChain(underlying, expiry)
      .then((snap) => {
        if (cancelled) return;
        setChain(snap);
        setExpiry(snap.expiry);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load option chain.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [underlying, expiry]);

  const maxOi = useMemo(() => {
    if (!chain) return 1;
    return Math.max(1, ...chain.rows.flatMap((r) => [r.callOi, r.putOi]));
  }, [chain]);

  const spotInsertIndex = useMemo(() => {
    if (!chain) return -1;
    return chain.rows.findIndex((r) => r.strike >= chain.spot);
  }, [chain]);

  const indexOptions = instruments.filter((i) => i.kind === 'INDEX').map((i) => i.symbol);
  const selectorItems = indexOptions.length > 0 ? indexOptions : ['NIFTY 50', 'SENSEX', 'BANKNIFTY'];

  return (
    <div className="space-y-3">
      {!embeddedUnderlying && (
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
              <h1 className="text-sm font-bold text-white">Option Chain</h1>
              <p className="text-[11px] text-[#94A3B8]">Simulated NSE/BSE OI & Greeks</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate(`/ask-apex?tab=chain&underlying=${encodeURIComponent(underlying)}`)}
            className="min-h-[40px] px-2.5 rounded-lg bg-[#14B8A6]/15 border border-[#14B8A6]/40 text-[#14B8A6] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Read OI
          </button>
        </div>
      )}

      {/* Selectors */}
      {!embeddedUnderlying && (
        <div className="flex items-center gap-2">
          <select
            value={underlying}
            onChange={(e) => {
              setUnderlying(e.target.value);
              setExpiry(undefined);
            }}
            aria-label="Select underlying"
            className="min-h-[44px] flex-1 px-2.5 rounded-lg bg-[#1A1F27] border border-[#2A313C] text-xs font-semibold text-white"
          >
            {selectorItems.map((sym) => (
              <option key={sym} value={sym}>
                {sym}
              </option>
            ))}
          </select>
          {chain && (
            <select
              value={expiry ?? chain.expiry}
              onChange={(e) => setExpiry(e.target.value)}
              aria-label="Select expiry"
              className="min-h-[44px] flex-1 px-2.5 rounded-lg bg-[#1A1F27] border border-[#2A313C] text-xs font-semibold text-white"
            >
              {chain.availableExpiries.map((exp) => (
                <option key={exp} value={exp}>
                  {exp}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {embeddedUnderlying && chain && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#94A3B8]">Expiry</span>
          <select
            value={expiry ?? chain.expiry}
            onChange={(e) => setExpiry(e.target.value)}
            aria-label="Select expiry"
            className="min-h-[40px] px-2.5 rounded-lg bg-[#1A1F27] border border-[#2A313C] text-xs font-semibold text-white"
          >
            {chain.availableExpiries.map((exp) => (
              <option key={exp} value={exp}>
                {exp}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Summary metrics: Spot, Max Pain, PCR, VIX */}
      {chain && (
        <div className="grid grid-cols-4 gap-1.5">
          <div className="p-2 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
            <p className="text-[9px] uppercase text-[#64748B] font-semibold">Spot</p>
            <p className="text-xs font-bold tabular-nums text-white mt-0.5">
              {chain.spot.toFixed(0)}
            </p>
          </div>
          <div className="p-2 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
            <p className="text-[9px] uppercase text-[#64748B] font-semibold">Max Pain</p>
            <p className="text-xs font-bold tabular-nums text-[#14B8A6] mt-0.5">
              {chain.maxPain}
            </p>
          </div>
          <div className="p-2 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
            <p className="text-[9px] uppercase text-[#64748B] font-semibold">PCR</p>
            <p
              className={`text-xs font-bold tabular-nums mt-0.5 ${
                chain.overallPcr >= 1 ? 'text-[#22C55E]' : 'text-[#EF4444]'
              }`}
            >
              {chain.overallPcr.toFixed(2)}
            </p>
          </div>
          <div className="p-2 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
            <p className="text-[9px] uppercase text-[#64748B] font-semibold">VIX</p>
            <p className="text-xs font-bold tabular-nums text-[#F59E0B] mt-0.5">
              {chain.vix.toFixed(2)}
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <SkeletonList rows={8} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => setExpiry(undefined)} />
      ) : chain ? (
        <div className="rounded-xl bg-[#1A1F27] border border-[#2A313C] overflow-hidden">
          {/* Header Row */}
          <div className="grid grid-cols-7 text-[9px] font-semibold uppercase tracking-wide text-[#94A3B8] bg-[#12161D] border-b border-[#2A313C] py-2 px-1 text-center">
            <span className="text-left pl-1">C OI</span>
            <span className="text-right">Chg</span>
            <span className="text-right pr-1">C LTP</span>
            <span className="text-white">Strike/PCR</span>
            <span className="text-right pr-1">P LTP</span>
            <span className="text-right">Chg</span>
            <span className="text-right pr-1">P OI</span>
          </div>

          <div className="divide-y divide-[#2A313C]/60">
            {chain.rows.map((row, idx) => {
              const callBarPct = Math.round((row.callOi / maxOi) * 100);
              const putBarPct = Math.round((row.putOi / maxOi) * 100);
              const isCallItm = row.callMoneyness === 'ITM';
              const isPutItm = row.putMoneyness === 'ITM';
              const isMaxPain = row.strike === chain.maxPain;

              return (
                <React.Fragment key={row.strike}>
                  {idx === spotInsertIndex && (
                    <div className="bg-[#14B8A6]/15 border-y border-[#14B8A6]/50 px-3 py-1 flex items-center justify-between text-[10px] font-bold text-[#2DD4BF]">
                      <span>SPOT MARKER</span>
                      <span className="tabular-nums">
                        {chain.underlying} · {formatINR(chain.spot)}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-7 items-center text-[10px] tabular-nums min-h-[46px]">
                    {/* Call OI with bar */}
                    <button
                      type="button"
                      onClick={() =>
                        openOrderTicket({
                          symbol: `${chain.underlying.replace(/\s+/g, '')} ${row.strike} CE`,
                          name: `${chain.underlying} ${row.expiry} ${row.strike} CE`,
                          exchange: 'NFO',
                          kind: 'OPTION',
                          side: 'BUY',
                          price: row.callLtp,
                          lotSize: chain.lotSize,
                          qty: chain.lotSize,
                          product: 'INTRADAY',
                          isOption: true,
                          expiry: row.expiry,
                        })
                      }
                      className={`relative h-full px-1 py-2 text-left flex flex-col justify-center cursor-pointer ${
                        isCallItm ? 'bg-[#22C55E]/6' : ''
                      }`}
                    >
                      <span
                        className="absolute inset-y-1 left-0 bg-[#EF4444]/20 rounded-r"
                        style={{ width: `${callBarPct}%` }}
                      />
                      <span className="relative text-[#E2E8F0] font-medium">
                        {formatOI(row.callOi)}
                      </span>
                    </button>

                    {/* Call OI Chg */}
                    <div
                      className={`h-full px-0.5 py-2 text-right flex items-center justify-end ${
                        isCallItm ? 'bg-[#22C55E]/6' : ''
                      } ${row.callOiChange >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}
                    >
                      {row.callOiChange >= 0 ? '+' : ''}
                      {formatOI(row.callOiChange)}
                    </div>

                    {/* Call LTP */}
                    <button
                      type="button"
                      onClick={() =>
                        openOrderTicket({
                          symbol: `${chain.underlying.replace(/\s+/g, '')} ${row.strike} CE`,
                          name: `${chain.underlying} ${row.expiry} ${row.strike} CE`,
                          exchange: 'NFO',
                          kind: 'OPTION',
                          side: 'BUY',
                          price: row.callLtp,
                          lotSize: chain.lotSize,
                          qty: chain.lotSize,
                          product: 'INTRADAY',
                          isOption: true,
                          expiry: row.expiry,
                        })
                      }
                      className={`h-full pr-1 py-2 text-right font-semibold text-white hover:text-[#14B8A6] flex items-center justify-end cursor-pointer ${
                        isCallItm ? 'bg-[#22C55E]/6' : ''
                      }`}
                    >
                      {row.callLtp.toFixed(1)}
                    </button>

                    {/* Strike / PCR */}
                    <div
                      className={`h-full py-1.5 flex flex-col items-center justify-center border-x border-[#2A313C] ${
                        isMaxPain ? 'bg-[#F59E0B]/15' : 'bg-[#12161D]'
                      }`}
                    >
                      <span className="font-bold text-white text-[10px] leading-tight">
                        {row.strike}
                      </span>
                      <span className="text-[9px] text-[#94A3B8] leading-tight">
                        {row.pcr.toFixed(2)}
                      </span>
                    </div>

                    {/* Put LTP */}
                    <button
                      type="button"
                      onClick={() =>
                        openOrderTicket({
                          symbol: `${chain.underlying.replace(/\s+/g, '')} ${row.strike} PE`,
                          name: `${chain.underlying} ${row.expiry} ${row.strike} PE`,
                          exchange: 'NFO',
                          kind: 'OPTION',
                          side: 'BUY',
                          price: row.putLtp,
                          lotSize: chain.lotSize,
                          qty: chain.lotSize,
                          product: 'INTRADAY',
                          isOption: true,
                          expiry: row.expiry,
                        })
                      }
                      className={`h-full pr-1 py-2 text-right font-semibold text-white hover:text-[#14B8A6] flex items-center justify-end cursor-pointer ${
                        isPutItm ? 'bg-[#22C55E]/6' : ''
                      }`}
                    >
                      {row.putLtp.toFixed(1)}
                    </button>

                    {/* Put OI Chg */}
                    <div
                      className={`h-full px-0.5 py-2 text-right flex items-center justify-end ${
                        isPutItm ? 'bg-[#22C55E]/6' : ''
                      } ${row.putOiChange >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}
                    >
                      {row.putOiChange >= 0 ? '+' : ''}
                      {formatOI(row.putOiChange)}
                    </div>

                    {/* Put OI with bar */}
                    <button
                      type="button"
                      onClick={() =>
                        openOrderTicket({
                          symbol: `${chain.underlying.replace(/\s+/g, '')} ${row.strike} PE`,
                          name: `${chain.underlying} ${row.expiry} ${row.strike} PE`,
                          exchange: 'NFO',
                          kind: 'OPTION',
                          side: 'BUY',
                          price: row.putLtp,
                          lotSize: chain.lotSize,
                          qty: chain.lotSize,
                          product: 'INTRADAY',
                          isOption: true,
                          expiry: row.expiry,
                        })
                      }
                      className={`relative h-full px-1 py-2 text-right flex flex-col justify-center cursor-pointer ${
                        isPutItm ? 'bg-[#22C55E]/6' : ''
                      }`}
                    >
                      <span
                        className="absolute inset-y-1 right-0 bg-[#22C55E]/20 rounded-l"
                        style={{ width: `${putBarPct}%` }}
                      />
                      <span className="relative text-[#E2E8F0] font-medium">
                        {formatOI(row.putOi)}
                      </span>
                    </button>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
          <div className="px-3 py-2 bg-[#12161D] border-t border-[#2A313C] flex items-center justify-between text-[10px] text-[#94A3B8]">
            <span className="flex items-center gap-1.5">
              <Badge tone="itm">ITM</Badge> shaded · <Badge tone="warning">MP</Badge> {chain.maxPain}
            </span>
            <span>Tap any LTP/OI to trade</span>
          </div>
        </div>
      ) : null}
    </div>
  );
};
