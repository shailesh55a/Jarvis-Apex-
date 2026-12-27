import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, LogOut } from 'lucide-react';
import { calcPositionPnl, formatINR } from '../domain/calculations';
import { useApexStore } from '../store/useApexStore';
import { Badge, EmptyState, FlashPrice } from '../components/ui/Common';

export const PositionsPage: React.FC = () => {
  const navigate = useNavigate();
  const { positions, flashMap, risk, exitPosition, exitAllPositions } = useApexStore();
  const [confirmExitAll, setConfirmExitAll] = useState(false);

  const summary = useMemo(() => {
    let totalUnrealized = 0;
    let totalDay = 0;
    for (const p of positions) {
      const m = calcPositionPnl(p);
      totalUnrealized += m.unrealizedPnl;
      totalDay += m.dayPnl;
    }
    return {
      totalUnrealized,
      totalDay,
      totalCombined: totalUnrealized + risk.dailyRealizedPnl,
    };
  }, [positions, risk.dailyRealizedPnl]);

  return (
    <div className="space-y-3.5">
      {/* Live P&L Summary Card */}
      <div className="p-4 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-3">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#94A3B8] font-semibold">
              Total Open P&L
            </p>
            <p
              className={`text-2xl font-bold tabular-nums mt-0.5 ${
                summary.totalUnrealized >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
              }`}
            >
              {formatINR(summary.totalUnrealized, { showSign: true })}
            </p>
          </div>
          <Badge tone="paper">PAPER</Badge>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-[#2A313C]">
          <div>
            <p className="text-[10px] text-[#64748B] uppercase font-semibold">Day&apos;s P&L (incl. booked)</p>
            <p
              className={`text-sm font-bold tabular-nums mt-0.5 ${
                summary.totalCombined >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
              }`}
            >
              {formatINR(summary.totalCombined, { showSign: true })}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-[#64748B] uppercase font-semibold">Realized Today</p>
            <p
              className={`text-sm font-bold tabular-nums mt-0.5 ${
                risk.dailyRealizedPnl >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
              }`}
            >
              {formatINR(risk.dailyRealizedPnl, { showSign: true })}
            </p>
          </div>
        </div>
      </div>

      {/* Exit All Bar */}
      {positions.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#CBD5E1]">
            Open Positions ({positions.length})
          </span>
          {!confirmExitAll ? (
            <button
              type="button"
              onClick={() => setConfirmExitAll(true)}
              className="min-h-[40px] px-3 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs font-bold text-[#FCA5A5] flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Exit All
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmExitAll(false)}
                className="min-h-[40px] px-2.5 rounded-lg bg-[#252C38] text-xs font-medium text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  exitAllPositions();
                  setConfirmExitAll(false);
                }}
                className="min-h-[40px] px-3 rounded-lg bg-[#EF4444] text-xs font-bold text-white cursor-pointer"
              >
                Confirm Exit All
              </button>
            </div>
          )}
        </div>
      )}

      {positions.length === 0 ? (
        <EmptyState
          title="No open positions"
          description="Your intraday and F&O paper positions will appear here with live P&L ticks."
          actionLabel="Explore Watchlist"
          onAction={() => navigate('/watchlist')}
        />
      ) : (
        <div className="space-y-2.5">
          {positions.map((pos) => {
            const m = calcPositionPnl(pos);
            const missingSl = !pos.stopLoss || pos.stopLoss <= 0;
            return (
              <div
                key={pos.id}
                className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/instrument/${encodeURIComponent(pos.symbol)}`)}
                    className="text-left min-w-0 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge tone={pos.side === 'BUY' ? 'gain' : 'loss'}>{pos.side}</Badge>
                      <span className="text-sm font-bold text-white">{pos.symbol}</span>
                      <Badge tone="neutral">{pos.product}</Badge>
                    </div>
                    <p className="text-[11px] text-[#94A3B8] mt-1 tabular-nums">
                      Qty {pos.qty} · Avg {formatINR(pos.avgPrice)}
                    </p>
                  </button>

                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        m.unrealizedPnl >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                      }`}
                    >
                      {formatINR(m.unrealizedPnl, { showSign: true })}
                    </p>
                    <p
                      className={`text-[11px] font-medium tabular-nums ${
                        m.pnlPct >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                      }`}
                    >
                      {m.pnlPct >= 0 ? '+' : ''}
                      {m.pnlPct.toFixed(2)}%
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#2A313C]/70 text-[11px]">
                  <div className="flex items-center gap-2 text-[#94A3B8]">
                    <span>
                      LTP:{' '}
                      <FlashPrice
                        value={pos.ltp}
                        flash={flashMap[pos.symbol]}
                        className="text-white font-semibold p-0"
                      />
                    </span>
                    <span className="tabular-nums">
                      Day:{' '}
                      <span className={m.dayPnl >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
                        {formatINR(m.dayPnl, { decimals: 0, showSign: true })}
                      </span>
                    </span>
                  </div>

                  {missingSl && (
                    <span className="flex items-center gap-1 text-[#F59E0B] font-semibold">
                      <AlertTriangle className="w-3 h-3" />
                      No SL
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => exitPosition(pos.id)}
                  className="w-full min-h-[44px] rounded-xl bg-[#252C38] hover:bg-[#EF4444]/20 border border-[#2A313C] hover:border-[#EF4444]/50 text-xs font-bold text-white transition-colors cursor-pointer"
                >
                  Exit Position @ {formatINR(pos.ltp)}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
