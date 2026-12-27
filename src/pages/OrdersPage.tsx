import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Edit3, Pause, Play, Trash2, Zap } from 'lucide-react';
import { formatINR, formatIST } from '../domain/calculations';
import { useApexStore } from '../store/useApexStore';
import type { OrderRecord, OrderTab } from '../types/trading';
import { Badge, EmptyState } from '../components/ui/Common';

export const OrdersPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as OrderTab | null) ?? 'OPEN';
  const [tab, setTab] = useState<OrderTab>(initialTab);
  const [sideFilter, setSideFilter] = useState<'ALL' | 'BUY' | 'SELL'>('ALL');
  const [editing, setEditing] = useState<OrderRecord | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editSl, setEditSl] = useState('');

  const { orders, cancelOrder, modifyOrder, toggleSipStatus, executeBasket } = useApexStore();

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (o.tab !== tab) return false;
      if (sideFilter !== 'ALL' && o.side !== sideFilter) return false;
      return true;
    });
  }, [orders, tab, sideFilter]);

  const basketGroups = useMemo(() => {
    const map = new Map<string, OrderRecord[]>();
    filtered.forEach((o) => {
      const name = o.basketName ?? 'Default Basket';
      const arr = map.get(name) ?? [];
      arr.push(o);
      map.set(name, arr);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const startModify = (o: OrderRecord) => {
    setEditing(o);
    setEditPrice(String(o.price));
    setEditQty(String(o.qty));
    setEditSl(o.stopLoss ? String(o.stopLoss) : '');
  };

  const saveModify = () => {
    if (!editing) return;
    modifyOrder(editing.id, {
      price: Number(editPrice) > 0 ? Number(editPrice) : editing.price,
      qty: Number(editQty) >= 1 ? Math.round(Number(editQty)) : editing.qty,
      stopLoss: editSl.trim() ? Number(editSl) : undefined,
    });
    setEditing(null);
  };

  const counts = {
    OPEN: orders.filter((o) => o.tab === 'OPEN').length,
    CLOSED: orders.filter((o) => o.tab === 'CLOSED').length,
    SIP: orders.filter((o) => o.tab === 'SIP').length,
    BASKET: orders.filter((o) => o.tab === 'BASKET').length,
  };

  return (
    <div className="space-y-3.5">
      {/* Tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
        {(['OPEN', 'CLOSED', 'SIP', 'BASKET'] as OrderTab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`min-h-[44px] rounded-lg text-[11px] font-semibold cursor-pointer ${
              tab === t ? 'bg-[#14B8A6] text-[#0F1217]' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {t === 'OPEN' ? 'Open' : t === 'CLOSED' ? 'Closed' : t === 'SIP' ? 'SIP' : 'Basket'} ({counts[t]})
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-1.5">
        {(['ALL', 'BUY', 'SELL'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setSideFilter(f)}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
              sideFilter === f
                ? 'bg-[#14B8A6]/15 text-[#14B8A6] border-[#14B8A6]/45'
                : 'bg-[#1A1F27] text-[#94A3B8] border-[#2A313C]'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Basket view */}
      {tab === 'BASKET' ? (
        basketGroups.length === 0 ? (
          <EmptyState
            title="No baskets saved"
            description="Send a multi-leg strategy from the Strategy Builder to review and execute as a basket."
          />
        ) : (
          <div className="space-y-3">
            {basketGroups.map(([name, items]) => (
              <div
                key={name}
                className="rounded-xl bg-[#1A1F27] border border-[#2A313C] overflow-hidden"
              >
                <div className="px-3 py-2.5 bg-[#12161D] border-b border-[#2A313C] flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-white">{name}</p>
                    <p className="text-[10px] text-[#94A3B8]">{items.length} orders queued</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => executeBasket(name)}
                    className="min-h-[40px] px-3 rounded-lg bg-[#14B8A6] text-[#0F1217] text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Execute All
                  </button>
                </div>
                <div className="divide-y divide-[#2A313C]/70">
                  {items.map((o) => (
                    <div key={o.id} className="px-3 py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Badge tone={o.side === 'BUY' ? 'gain' : 'loss'}>{o.side}</Badge>
                          <span className="text-xs font-semibold text-white">{o.symbol}</span>
                        </div>
                        <p className="text-[11px] text-[#94A3B8] tabular-nums mt-0.5">
                          Qty {o.qty} @ {formatINR(o.price)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => cancelOrder(o.id)}
                        aria-label={`Remove ${o.symbol} from basket`}
                        className="w-10 h-10 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      ) : filtered.length === 0 ? (
        <EmptyState
          title={`No ${tab.toLowerCase()} orders`}
          description="Tap any stock or option to open the paper order ticket."
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((o) => (
            <div
              key={o.id}
              className="p-3 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge tone={o.side === 'BUY' ? 'gain' : 'loss'}>{o.side}</Badge>
                    <span className="text-sm font-bold text-white">{o.symbol}</span>
                    <Badge tone="neutral">{o.product}</Badge>
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">
                    {o.sipFrequency
                      ? `${o.sipFrequency} SIP · ${o.sipDate}`
                      : `${o.orderType} · ${formatIST(o.updatedAt)}`}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <Badge
                    tone={
                      o.status === 'EXECUTED' || o.status === 'ACTIVE_SIP'
                        ? 'gain'
                        : o.status === 'OPEN'
                          ? 'accent'
                          : o.status === 'PAUSED_SIP'
                            ? 'warning'
                            : 'loss'
                    }
                  >
                    {o.status.replace('_', ' ')}
                  </Badge>
                  <p className="text-xs font-bold tabular-nums text-white mt-1">
                    {formatINR(o.price)}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-[#94A3B8] pt-2 border-t border-[#2A313C]/70 tabular-nums">
                <span>Qty: {o.qty}</span>
                <span>SL: {o.stopLoss ? formatINR(o.stopLoss, { decimals: 0 }) : '—'}</span>
                <span>Charges: {formatINR(o.charges)}</span>
              </div>

              {o.note && <p className="text-[11px] text-[#CBD5E1]">{o.note}</p>}

              {tab === 'OPEN' && o.status === 'OPEN' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => startModify(o)}
                    className="min-h-[42px] rounded-lg bg-[#252C38] border border-[#2A313C] text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#14B8A6]" />
                    Modify
                  </button>
                  <button
                    type="button"
                    onClick={() => cancelOrder(o.id)}
                    className="min-h-[42px] rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/35 text-xs font-semibold text-[#FCA5A5] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {tab === 'SIP' && (
                <button
                  type="button"
                  onClick={() => toggleSipStatus(o.id)}
                  className="w-full min-h-[42px] rounded-lg bg-[#252C38] border border-[#2A313C] text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {o.status === 'ACTIVE_SIP' ? (
                    <>
                      <Pause className="w-3.5 h-3.5 text-[#F59E0B]" />
                      Pause SIP
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 text-[#22C55E]" />
                      Resume SIP
                    </>
                  )}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modify Order Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-[380px] rounded-2xl bg-[#1A1F27] border border-[#2A313C] p-4 space-y-3">
            <h3 className="text-sm font-bold text-white">Modify Order · {editing.symbol}</h3>
            <label className="block">
              <span className="text-[11px] text-[#94A3B8]">Limit Price (₹)</span>
              <input
                type="number"
                step={0.05}
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 rounded-lg bg-[#0F1217] border border-[#2A313C] text-sm text-white tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-[#94A3B8]">Quantity</span>
              <input
                type="number"
                min={1}
                value={editQty}
                onChange={(e) => setEditQty(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 rounded-lg bg-[#0F1217] border border-[#2A313C] text-sm text-white tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-[#94A3B8]">Stop-Loss (₹)</span>
              <input
                type="number"
                step={0.5}
                value={editSl}
                onChange={(e) => setEditSl(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 rounded-lg bg-[#0F1217] border border-[#2A313C] text-sm text-white tabular-nums"
              />
            </label>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="min-h-[44px] rounded-xl bg-[#252C38] text-xs font-semibold text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveModify}
                className="min-h-[44px] rounded-xl bg-[#14B8A6] text-xs font-bold text-[#0F1217] cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
