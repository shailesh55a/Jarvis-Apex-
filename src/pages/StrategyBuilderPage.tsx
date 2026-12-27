import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { calcStrategyMetrics, formatINR } from '../domain/calculations';
import { useApexStore } from '../store/useApexStore';
import type { StrategyCategory, StrategyLeg, StrategyTemplate } from '../types/trading';
import { Badge, EmptyState } from '../components/ui/Common';

const TEMPLATES: StrategyTemplate[] = [
  {
    id: 'bull-call',
    name: 'Bull Call Spread',
    category: 'BULLISH',
    description: 'Defined-risk bullish debit spread.',
    buildLegs: (atm, step, c) => [
      { side: 'BUY', type: 'CE', strike: atm, lots: 1, premium: c },
      { side: 'SELL', type: 'CE', strike: atm + step * 2, lots: 1, premium: Math.max(12, Math.round(c * 0.45)) },
    ],
  },
  {
    id: 'bull-put',
    name: 'Bull Put Spread',
    category: 'BULLISH',
    description: 'Credit spread profiting above short put.',
    buildLegs: (atm, step, _c, p) => [
      { side: 'SELL', type: 'PE', strike: atm - step, lots: 1, premium: Math.round(p * 0.72) },
      { side: 'BUY', type: 'PE', strike: atm - step * 3, lots: 1, premium: Math.max(8, Math.round(p * 0.28)) },
    ],
  },
  {
    id: 'bear-put',
    name: 'Bear Put Spread',
    category: 'BEARISH',
    description: 'Defined-risk bearish debit spread.',
    buildLegs: (atm, step, _c, p) => [
      { side: 'BUY', type: 'PE', strike: atm, lots: 1, premium: p },
      { side: 'SELL', type: 'PE', strike: atm - step * 2, lots: 1, premium: Math.max(12, Math.round(p * 0.44)) },
    ],
  },
  {
    id: 'bear-call',
    name: 'Bear Call Spread',
    category: 'BEARISH',
    description: 'Credit spread profiting below short call.',
    buildLegs: (atm, step, c) => [
      { side: 'SELL', type: 'CE', strike: atm + step, lots: 1, premium: Math.round(c * 0.7) },
      { side: 'BUY', type: 'CE', strike: atm + step * 3, lots: 1, premium: Math.max(8, Math.round(c * 0.25)) },
    ],
  },
  {
    id: 'long-straddle',
    name: 'Long Straddle',
    category: 'VOLATILE',
    description: 'Profits on sharp breakout in either direction.',
    buildLegs: (atm, _step, c, p) => [
      { side: 'BUY', type: 'CE', strike: atm, lots: 1, premium: c },
      { side: 'BUY', type: 'PE', strike: atm, lots: 1, premium: p },
    ],
  },
  {
    id: 'iron-condor',
    name: 'Iron Condor',
    category: 'NEUTRAL',
    description: 'Range-bound credit strategy with capped wings.',
    buildLegs: (atm, step, c, p) => [
      { side: 'SELL', type: 'CE', strike: atm + step * 2, lots: 1, premium: Math.round(c * 0.45) },
      { side: 'BUY', type: 'CE', strike: atm + step * 4, lots: 1, premium: Math.max(6, Math.round(c * 0.16)) },
      { side: 'SELL', type: 'PE', strike: atm - step * 2, lots: 1, premium: Math.round(p * 0.45) },
      { side: 'BUY', type: 'PE', strike: atm - step * 4, lots: 1, premium: Math.max(6, Math.round(p * 0.16)) },
    ],
  },
];

const CATEGORIES: StrategyCategory[] = ['BULLISH', 'BEARISH', 'VOLATILE', 'NEUTRAL'];

export const StrategyBuilderPage: React.FC<{ embeddedUnderlying?: string }> = ({ embeddedUnderlying }) => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { instruments, placeOrder, pushToast } = useApexStore();

  const initialSymbol = embeddedUnderlying ?? params.get('underlying') ?? 'NIFTY 50';
  const [underlying, setUnderlying] = useState(initialSymbol);
  const [category, setCategory] = useState<StrategyCategory>('BULLISH');

  const inst =
    instruments.find((i) => i.symbol === underlying) ??
    instruments.find((i) => i.symbol === 'NIFTY 50');

  const spot = inst?.ltp ?? 24380;
  const lotSize = inst?.lotSize ?? 75;
  const step = underlying === 'SENSEX' || underlying === 'BANKNIFTY' ? 100 : 50;
  const atmStrike = Math.round(spot / step) * step;
  const baseCall = Math.max(40, Math.round(step * 2.8));
  const basePut = Math.max(40, Math.round(step * 2.65));

  const [legs, setLegs] = useState<StrategyLeg[]>(() =>
    TEMPLATES[0]
      .buildLegs(atmStrike, step, baseCall, basePut)
      .map((l, idx) => ({ ...l, id: `leg-init-${idx}` })),
  );

  const metrics = useMemo(() => calcStrategyMetrics(legs, spot, lotSize), [legs, spot, lotSize]);

  const applyTemplate = (tpl: StrategyTemplate) => {
    setLegs(
      tpl
        .buildLegs(atmStrike, step, baseCall, basePut)
        .map((l, idx) => ({ ...l, id: `leg-${Date.now()}-${idx}` })),
    );
  };

  const addCustomLeg = () => {
    setLegs((prev) => [
      ...prev,
      {
        id: `leg-${Date.now()}`,
        side: 'BUY',
        type: 'CE',
        strike: atmStrike,
        lots: 1,
        premium: baseCall,
      },
    ]);
  };

  const updateLeg = (id: string, patch: Partial<StrategyLeg>) => {
    setLegs((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const removeLeg = (id: string) => {
    setLegs((prev) => prev.filter((l) => l.id !== id));
  };

  const saveAsBasket = () => {
    if (legs.length === 0) return;
    const basketName = `${underlying} Strategy`;
    legs.forEach((leg) => {
      placeOrder({
        symbol: `${underlying.replace(/\s+/g, '')} ${leg.strike} ${leg.type}`,
        name: `${underlying} ${leg.strike} ${leg.type}`,
        exchange: 'NFO',
        kind: 'OPTION',
        side: leg.side,
        product: 'INTRADAY',
        orderType: 'LIMIT',
        qty: leg.lots * lotSize,
        lotSize,
        price: leg.premium,
        isOption: true,
        basketName,
      });
    });
    pushToast(`Saved ${legs.length} legs to Orders → Basket`, 'gain');
    navigate('/orders?tab=BASKET');
  };

  const filteredTemplates = TEMPLATES.filter((t) => t.category === category);

  return (
    <div className="space-y-3.5">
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
              <h1 className="text-sm font-bold text-white">Strategy Builder</h1>
              <p className="text-[11px] text-[#94A3B8]">
                Spot {formatINR(spot, { decimals: 0 })} · Lot {lotSize}
              </p>
            </div>
          </div>

          <select
            value={underlying}
            onChange={(e) => setUnderlying(e.target.value)}
            aria-label="Strategy underlying"
            className="min-h-[40px] px-2.5 rounded-lg bg-[#1A1F27] border border-[#2A313C] text-xs font-semibold text-white"
          >
            {['NIFTY 50', 'SENSEX', 'BANKNIFTY'].map((sym) => (
              <option key={sym} value={sym}>
                {sym}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Category tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`min-h-[40px] rounded-lg text-[10px] font-bold uppercase cursor-pointer ${
              category === cat ? 'bg-[#14B8A6] text-[#0F1217]' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Templates */}
      <div className="grid grid-cols-2 gap-2">
        {filteredTemplates.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => applyTemplate(tpl)}
            className="p-2.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] hover:border-[#14B8A6] text-left transition-colors cursor-pointer"
          >
            <p className="text-xs font-bold text-white">{tpl.name}</p>
            <p className="text-[10px] text-[#94A3B8] mt-0.5 leading-snug">{tpl.description}</p>
          </button>
        ))}
      </div>

      {/* Metrics card */}
      <div className="grid grid-cols-2 gap-2">
        <div className="p-3 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
          <p className="text-[10px] uppercase text-[#64748B] font-semibold">Max Profit</p>
          <p className="text-sm font-bold tabular-nums text-[#22C55E] mt-0.5">
            {metrics.maxProfit === 'UNLIMITED'
              ? 'Unlimited'
              : formatINR(metrics.maxProfit, { decimals: 0 })}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
          <p className="text-[10px] uppercase text-[#64748B] font-semibold">Max Loss</p>
          <p className="text-sm font-bold tabular-nums text-[#EF4444] mt-0.5">
            {metrics.maxLoss === 'UNLIMITED'
              ? 'Unlimited'
              : formatINR(metrics.maxLoss, { decimals: 0 })}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
          <p className="text-[10px] uppercase text-[#64748B] font-semibold">Breakeven(s)</p>
          <p className="text-xs font-bold tabular-nums text-white mt-0.5">
            {metrics.breakevens.length > 0 ? metrics.breakevens.join(', ') : '—'}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
          <p className="text-[10px] uppercase text-[#64748B] font-semibold">Est. Margin</p>
          <p className="text-xs font-bold tabular-nums text-[#F59E0B] mt-0.5">
            {formatINR(metrics.marginEstimate, { decimals: 0 })} · R:R {metrics.riskReward}
          </p>
        </div>
      </div>

      {/* Payoff Graph */}
      <div className="p-3 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-white">Expiry Payoff Graph</span>
          <Badge tone={metrics.netCredit >= 0 ? 'gain' : 'neutral'}>
            {metrics.netCredit >= 0
              ? `Credit ${formatINR(metrics.netCredit, { decimals: 0 })}`
              : `Debit ${formatINR(Math.abs(metrics.netCredit), { decimals: 0 })}`}
          </Badge>
        </div>

        {metrics.points.length === 0 ? (
          <div className="h-[180px] flex items-center justify-center text-xs text-[#64748B]">
            Add a leg to plot payoff
          </div>
        ) : (
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={metrics.points} margin={{ top: 8, right: 6, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="payoffGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="price"
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  tickLine={false}
                  axisLine={{ stroke: '#2A313C' }}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="3 3" />
                <ReferenceLine x={Math.round(spot)} stroke="#F59E0B" strokeDasharray="2 2" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#12161D',
                    borderColor: '#2A313C',
                    borderRadius: 10,
                    fontSize: 11,
                  }}
                  formatter={(v) => [formatINR(Number(v ?? 0), { decimals: 0, showSign: true }), 'P&L']}
                  labelFormatter={(l) => `Expiry @ ${l}`}
                />
                <Area
                  type="monotone"
                  dataKey="pnl"
                  stroke="#14B8A6"
                  strokeWidth={2}
                  fill="url(#payoffGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Multi-leg editor */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#E2E8F0]">Strategy Legs ({legs.length})</h2>
          <button
            type="button"
            onClick={addCustomLeg}
            className="min-h-[38px] px-3 rounded-lg bg-[#1A1F27] border border-[#2A313C] text-xs font-semibold text-[#14B8A6] flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Leg
          </button>
        </div>

        {legs.length === 0 ? (
          <EmptyState
            title="No legs configured"
            description="Choose a template above or add a custom option leg."
            actionLabel="Add Leg"
            onAction={addCustomLeg}
          />
        ) : (
          <div className="space-y-2">
            {legs.map((leg) => (
              <div
                key={leg.id}
                className="p-2.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] grid grid-cols-12 gap-1.5 items-center"
              >
                <button
                  type="button"
                  onClick={() => updateLeg(leg.id, { side: leg.side === 'BUY' ? 'SELL' : 'BUY' })}
                  className={`col-span-2 min-h-[40px] rounded-lg text-[11px] font-bold cursor-pointer ${
                    leg.side === 'BUY'
                      ? 'bg-[#22C55E]/20 text-[#4ADE80] border border-[#22C55E]/40'
                      : 'bg-[#EF4444]/20 text-[#FCA5A5] border border-[#EF4444]/40'
                  }`}
                >
                  {leg.side}
                </button>
                <button
                  type="button"
                  onClick={() => updateLeg(leg.id, { type: leg.type === 'CE' ? 'PE' : 'CE' })}
                  className="col-span-2 min-h-[40px] rounded-lg bg-[#0F1217] border border-[#2A313C] text-[11px] font-bold text-white cursor-pointer"
                >
                  {leg.type}
                </button>
                <input
                  type="number"
                  value={leg.strike}
                  step={step}
                  aria-label="Strike price"
                  onChange={(e) => updateLeg(leg.id, { strike: Number(e.target.value) || atmStrike })}
                  className="col-span-3 min-h-[40px] px-1.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-[11px] font-semibold text-white tabular-nums text-right"
                />
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={leg.lots}
                  aria-label="Lots"
                  onChange={(e) => updateLeg(leg.id, { lots: Math.max(1, Number(e.target.value) || 1) })}
                  className="col-span-2 min-h-[40px] px-1.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-[11px] font-semibold text-white tabular-nums text-right"
                />
                <input
                  type="number"
                  min={1}
                  value={leg.premium}
                  aria-label="Premium"
                  onChange={(e) => updateLeg(leg.id, { premium: Math.max(0.5, Number(e.target.value) || 1) })}
                  className="col-span-2 min-h-[40px] px-1.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-[11px] font-semibold text-white tabular-nums text-right"
                />
                <button
                  type="button"
                  onClick={() => removeLeg(leg.id)}
                  aria-label="Remove leg"
                  className="col-span-1 min-h-[40px] flex items-center justify-center text-[#64748B] hover:text-[#EF4444] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <div className="flex justify-between text-[10px] text-[#64748B] px-1">
              <span>Side / Type</span>
              <span>Strike · Lots · Premium (₹)</span>
            </div>
          </div>
        )}
      </div>

      {legs.length > 0 && (
        <button
          type="button"
          onClick={saveAsBasket}
          className="w-full min-h-[48px] rounded-xl bg-[#14B8A6] text-[#0F1217] text-xs font-bold hover:bg-[#0D9488] cursor-pointer"
        >
          Send {legs.length}-Leg Strategy to Orders Basket
        </button>
      )}
    </div>
  );
};
