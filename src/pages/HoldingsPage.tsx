import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { calcHoldingsMetrics, formatINR } from '../domain/calculations';
import { useApexStore } from '../store/useApexStore';
import { Badge, EmptyState, FlashPrice, SectionHeader } from '../components/ui/Common';

const PIE_COLORS = ['#14B8A6', '#22C55E', '#F59E0B', '#38BDF8', '#A855F7', '#EF4444'];

export const HoldingsPage: React.FC = () => {
  const navigate = useNavigate();
  const { holdings, flashMap } = useApexStore();

  const metrics = useMemo(() => calcHoldingsMetrics(holdings), [holdings]);

  if (holdings.length === 0) {
    return (
      <EmptyState
        title="No delivery holdings yet"
        description="Buy equities with Delivery product type to build your paper portfolio."
        actionLabel="Browse Stocks"
        onAction={() => navigate('/')}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Portfolio Summary */}
      <div className="p-4 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-3">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#94A3B8] font-semibold">
              Current Value
            </p>
            <p className="text-2xl font-bold tabular-nums text-white mt-0.5">
              {formatINR(metrics.currentValue)}
            </p>
          </div>
          <Badge tone="paper">PAPER</Badge>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#2A313C]">
          <div>
            <p className="text-[10px] text-[#64748B] font-semibold">Invested</p>
            <p className="text-xs font-bold tabular-nums text-[#E2E8F0] mt-0.5">
              {formatINR(metrics.invested, { decimals: 0 })}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-[#64748B] font-semibold">Total Return</p>
            <p
              className={`text-xs font-bold tabular-nums mt-0.5 ${
                metrics.totalReturns >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
              }`}
            >
              {formatINR(metrics.totalReturns, { decimals: 0, showSign: true })} (
              {metrics.totalReturnsPct >= 0 ? '+' : ''}
              {metrics.totalReturnsPct.toFixed(1)}%)
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-[#64748B] font-semibold">1D Return</p>
            <p
              className={`text-xs font-bold tabular-nums mt-0.5 ${
                metrics.dayReturns >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
              }`}
            >
              {formatINR(metrics.dayReturns, { decimals: 0, showSign: true })}
            </p>
          </div>
        </div>
      </div>

      {/* Allocation Chart */}
      <section className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
        <SectionHeader title="Sector Allocation" />
        <div className="flex items-center gap-3">
          <div className="w-[140px] h-[140px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={metrics.sectorAllocation}
                  dataKey="value"
                  nameKey="sector"
                  innerRadius={42}
                  outerRadius={64}
                  paddingAngle={2}
                >
                  {metrics.sectorAllocation.map((entry, idx) => (
                    <Cell key={entry.sector} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#12161D',
                    borderColor: '#2A313C',
                    borderRadius: 10,
                    fontSize: 11,
                  }}
                  formatter={(v) => formatINR(Number(v ?? 0), { decimals: 0 })}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex-1 space-y-1.5 min-w-0">
            {metrics.sectorAllocation.map((entry, idx) => (
              <div key={entry.sector} className="flex items-center justify-between text-xs gap-2">
                <span className="flex items-center gap-1.5 truncate text-[#CBD5E1]">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  {entry.sector}
                </span>
                <span className="font-semibold tabular-nums text-white shrink-0">
                  {entry.pct}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Holdings List */}
      <section>
        <SectionHeader title={`Holdings (${holdings.length})`} />
        <div className="rounded-xl bg-[#1A1F27] border border-[#2A313C] divide-y divide-[#2A313C]/70 overflow-hidden">
          {holdings.map((h) => {
            const curVal = h.ltp * h.qty;
            const ret = (h.ltp - h.avgPrice) * h.qty;
            const retPct = h.avgPrice > 0 ? ((h.ltp - h.avgPrice) / h.avgPrice) * 100 : 0;
            return (
              <button
                key={h.symbol}
                type="button"
                onClick={() => navigate(`/instrument/${encodeURIComponent(h.symbol)}`)}
                className="w-full px-3.5 py-3 flex items-center justify-between hover:bg-[#212732] cursor-pointer text-left gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-white">{h.symbol}</span>
                    <span className="text-[10px] text-[#64748B]">{h.sector}</span>
                  </div>
                  <p className="text-[11px] text-[#94A3B8] tabular-nums mt-0.5">
                    {h.qty} qty · Avg {formatINR(h.avgPrice, { decimals: 0 })}
                  </p>
                  <p className="text-[10px] text-[#64748B] tabular-nums mt-0.5">
                    LTP{' '}
                    <FlashPrice
                      value={h.ltp}
                      flash={flashMap[h.symbol]}
                      className="text-[#CBD5E1] font-medium p-0"
                    />
                  </p>
                </div>

                <div className="text-right shrink-0 tabular-nums">
                  <p className="text-sm font-bold text-white">{formatINR(curVal, { decimals: 0 })}</p>
                  <p
                    className={`text-[11px] font-semibold mt-0.5 ${
                      ret >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                    }`}
                  >
                    {formatINR(ret, { decimals: 0, showSign: true })} ({retPct >= 0 ? '+' : ''}
                    {retPct.toFixed(1)}%)
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
