import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert, X } from 'lucide-react';
import {
  calcMarginRequired,
  calcOrderCharges,
  calcPositionPnl,
  evaluatePreTradeRisk,
  formatINR,
} from '../domain/calculations';
import { useApexStore } from '../store/useApexStore';
import type { OrderSide, OrderType, ProductType } from '../types/trading';
import { Badge } from './ui/Common';

export const OrderTicketSheet: React.FC = () => {
  const { orderTicket, closeOrderTicket, instruments, wallet, risk, positions, placeOrder } = useApexStore();

  const [side, setSide] = useState<OrderSide>('BUY');
  const [product, setProduct] = useState<ProductType>('INTRADAY');
  const [orderType, setOrderType] = useState<OrderType>('MARKET');
  const [lots, setLots] = useState(1);
  const [lotSize, setLotSize] = useState(1);
  const [limitPrice, setLimitPrice] = useState(0);
  const [triggerPrice, setTriggerPrice] = useState(0);
  const [stopLoss, setStopLoss] = useState<string>('');
  const [asSip, setAsSip] = useState(false);
  const [step, setStep] = useState<'EDIT' | 'CONFIRM'>('EDIT');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showCharges, setShowCharges] = useState(false);

  const liveInst = useMemo(
    () => (orderTicket ? instruments.find((i) => i.symbol === orderTicket.symbol) : undefined),
    [orderTicket, instruments],
  );

  useEffect(() => {
    if (!orderTicket) return;
    const baseLot = orderTicket.lotSize ?? 1;
    const initLots = orderTicket.qty ? Math.max(1, Math.round(orderTicket.qty / baseLot)) : 1;
    const basePrice = orderTicket.price ?? liveInst?.ltp ?? 100;
    setSide(orderTicket.side ?? 'BUY');
    setProduct(orderTicket.product ?? (orderTicket.kind === 'MUTUAL_FUND' ? 'DELIVERY' : 'INTRADAY'));
    setOrderType('MARKET');
    setLotSize(baseLot);
    setLots(initLots);
    setLimitPrice(Number(basePrice.toFixed(2)));
    setTriggerPrice(Number((basePrice * 0.995).toFixed(2)));
    setStopLoss('');
    setAsSip(orderTicket.kind === 'MUTUAL_FUND');
    setStep('EDIT');
    setSubmitError(null);
    setShowCharges(false);
  }, [orderTicket]);

  if (!orderTicket) return null;

  const isOption = Boolean(orderTicket.isOption || orderTicket.kind === 'OPTION');
  const qty = lots * lotSize;
  const effectivePrice = orderType === 'MARKET' ? (liveInst?.ltp ?? orderTicket.price ?? limitPrice) : limitPrice;
  const parsedSl = stopLoss.trim() ? Number(stopLoss) : undefined;

  const charges = calcOrderCharges({
    price: effectivePrice,
    qty,
    side,
    product,
    isOption,
  });

  const marginRequired = calcMarginRequired({
    price: effectivePrice,
    qty,
    side,
    product,
    isOption,
  });

  const unrealizedDailyPnl = positions.reduce((s, p) => s + calcPositionPnl(p).unrealizedPnl, 0);

  const riskCheck = evaluatePreTradeRisk({
    instrument: liveInst ?? {
      symbol: orderTicket.symbol,
      kind: orderTicket.kind ?? 'EQUITY',
      isExpiryToday: orderTicket.expiry?.includes('29 Jan') ?? false,
    },
    side,
    price: effectivePrice,
    qty,
    stopLoss: parsedSl,
    marginRequired,
    wallet,
    risk,
    unrealizedDailyPnl,
  });

  const handleConfirm = () => {
    setSubmitError(null);
    const res = placeOrder({
      symbol: orderTicket.symbol,
      name: orderTicket.name ?? liveInst?.name ?? orderTicket.symbol,
      exchange: orderTicket.exchange ?? liveInst?.exchange ?? 'NSE',
      kind: orderTicket.kind ?? liveInst?.kind ?? 'EQUITY',
      side,
      product,
      orderType,
      qty,
      lotSize,
      price: effectivePrice,
      triggerPrice: orderType === 'SL' ? triggerPrice : undefined,
      stopLoss: parsedSl,
      isOption,
      sipFrequency: asSip ? 'MONTHLY' : undefined,
    });
    if (!res.ok) {
      setSubmitError(res.error ?? 'Order rejected by risk controls.');
      return;
    }
    closeOrderTicket();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75">
      <div className="w-full max-w-[430px] max-h-[92vh] overflow-y-auto rounded-t-2xl bg-[#1A1F27] border-t border-x border-[#2A313C] animate-sheet-up pb-safe">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-[#1A1F27] px-4 py-3 border-b border-[#2A313C] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-bold text-white truncate">{orderTicket.symbol}</h2>
              <Badge tone="paper">PAPER</Badge>
            </div>
            <p className="text-[11px] text-[#94A3B8] tabular-nums">
              LTP {formatINR(effectivePrice)} · {orderTicket.exchange ?? 'NSE'}
            </p>
          </div>
          <button
            type="button"
            onClick={closeOrderTicket}
            aria-label="Close order ticket"
            className="w-11 h-11 rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          {step === 'EDIT' ? (
            <>
              {/* Buy / Sell toggle */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSide('BUY')}
                  className={`min-h-[44px] rounded-xl text-xs font-bold border cursor-pointer ${
                    side === 'BUY'
                      ? 'bg-[#22C55E] text-[#052E16] border-[#22C55E]'
                      : 'bg-[#0F1217] text-[#94A3B8] border-[#2A313C]'
                  }`}
                >
                  BUY
                </button>
                <button
                  type="button"
                  onClick={() => setSide('SELL')}
                  className={`min-h-[44px] rounded-xl text-xs font-bold border cursor-pointer ${
                    side === 'SELL'
                      ? 'bg-[#EF4444] text-white border-[#EF4444]'
                      : 'bg-[#0F1217] text-[#94A3B8] border-[#2A313C]'
                  }`}
                >
                  SELL
                </button>
              </div>

              {/* Product & Order Type */}
              <div className="grid grid-cols-2 gap-2">
                <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#0F1217] border border-[#2A313C]">
                  {(['INTRADAY', 'DELIVERY'] as ProductType[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setProduct(p)}
                      className={`min-h-[38px] rounded-md text-[10px] font-bold cursor-pointer ${
                        product === p ? 'bg-[#14B8A6] text-[#0F1217]' : 'text-[#94A3B8]'
                      }`}
                    >
                      {p === 'INTRADAY' ? 'Intraday' : 'Delivery'}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 p-0.5 rounded-lg bg-[#0F1217] border border-[#2A313C]">
                  {(['MARKET', 'LIMIT', 'SL'] as OrderType[]).map((ot) => (
                    <button
                      key={ot}
                      type="button"
                      onClick={() => setOrderType(ot)}
                      className={`min-h-[38px] rounded-md text-[10px] font-bold cursor-pointer ${
                        orderType === ot ? 'bg-[#252C38] text-white' : 'text-[#94A3B8]'
                      }`}
                    >
                      {ot}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quantity & Configurable Lot Size */}
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-[#94A3B8] font-medium">
                    {lotSize > 1 ? 'Lots' : 'Quantity'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={lots}
                    onChange={(e) => setLots(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1 w-full min-h-[44px] px-3 rounded-xl bg-[#0F1217] border border-[#2A313C] text-sm font-bold text-white tabular-nums focus:outline-none focus:border-[#14B8A6]"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-[#94A3B8] font-medium">
                    Lot Size (Total: {qty})
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={5500}
                    value={lotSize}
                    onChange={(e) => setLotSize(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1 w-full min-h-[44px] px-3 rounded-xl bg-[#0F1217] border border-[#2A313C] text-sm font-bold text-white tabular-nums focus:outline-none focus:border-[#14B8A6]"
                  />
                </label>
              </div>

              {/* Price / Trigger / Stop-Loss */}
              <div className="grid grid-cols-2 gap-2">
                {orderType !== 'MARKET' ? (
                  <label className="block">
                    <span className="text-[11px] text-[#94A3B8] font-medium">
                      {orderType === 'SL' ? 'Limit Price (₹)' : 'Price (₹)'}
                    </span>
                    <input
                      type="number"
                      step={0.05}
                      value={limitPrice}
                      onChange={(e) => setLimitPrice(Math.max(0.05, Number(e.target.value) || 0.05))}
                      className="mt-1 w-full min-h-[44px] px-3 rounded-xl bg-[#0F1217] border border-[#2A313C] text-sm font-bold text-white tabular-nums"
                    />
                  </label>
                ) : (
                  <div className="p-2.5 rounded-xl bg-[#0F1217] border border-[#2A313C]">
                    <span className="text-[10px] text-[#64748B] block">Market Price</span>
                    <span className="text-sm font-bold tabular-nums text-white">
                      {formatINR(effectivePrice)}
                    </span>
                  </div>
                )}

                <label className="block">
                  <span className="text-[11px] text-[#94A3B8] font-medium">
                    Stop-Loss (Recommended)
                  </span>
                  <input
                    type="number"
                    step={0.5}
                    placeholder="Optional ₹"
                    value={stopLoss}
                    onChange={(e) => setStopLoss(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3 rounded-xl bg-[#0F1217] border border-[#2A313C] text-sm font-bold text-white tabular-nums placeholder-[#64748B]"
                  />
                </label>
              </div>

              {orderType === 'SL' && (
                <label className="block">
                  <span className="text-[11px] text-[#94A3B8] font-medium">Trigger Price (₹)</span>
                  <input
                    type="number"
                    step={0.05}
                    value={triggerPrice}
                    onChange={(e) => setTriggerPrice(Number(e.target.value) || 0)}
                    className="mt-1 w-full min-h-[44px] px-3 rounded-xl bg-[#0F1217] border border-[#2A313C] text-sm font-bold text-white tabular-nums"
                  />
                </label>
              )}

              {/* Optional SIP toggle */}
              {product === 'DELIVERY' && side === 'BUY' && !isOption && (
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-[#0F1217] border border-[#2A313C] cursor-pointer">
                  <span className="text-xs text-[#CBD5E1] font-medium">
                    Create as monthly paper SIP
                  </span>
                  <input
                    type="checkbox"
                    checked={asSip}
                    onChange={(e) => setAsSip(e.target.checked)}
                    className="w-4 h-4 accent-[#14B8A6]"
                  />
                </label>
              )}

              {/* Margin & Charges Summary */}
              <div className="p-3 rounded-xl bg-[#0F1217] border border-[#2A313C] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#94A3B8]">Margin Required</span>
                  <span className="font-bold tabular-nums text-white">
                    {formatINR(marginRequired)} ({riskCheck.pctOfCapital}%)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#94A3B8]">Available Virtual Cash</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      marginRequired <= wallet.availableCash ? 'text-[#22C55E]' : 'text-[#EF4444]'
                    }`}
                  >
                    {formatINR(wallet.availableCash)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCharges((v) => !v)}
                  className="w-full flex items-center justify-between pt-1.5 border-t border-[#2A313C] text-[#CBD5E1] cursor-pointer"
                >
                  <span>Est. Charges (STT, GST, Brokerage)</span>
                  <span className="font-semibold tabular-nums text-[#14B8A6]">
                    {formatINR(charges.total)} {showCharges ? '▴' : '▾'}
                  </span>
                </button>
                {showCharges && (
                  <div className="grid grid-cols-2 gap-y-1 text-[11px] text-[#94A3B8] pt-1">
                    <span>Brokerage: {formatINR(charges.brokerage)}</span>
                    <span className="text-right">STT: {formatINR(charges.stt)}</span>
                    <span>Exchange: {formatINR(charges.exchangeTx)}</span>
                    <span className="text-right">GST: {formatINR(charges.gst)}</span>
                    <span>SEBI: {formatINR(charges.sebi)}</span>
                    <span className="text-right">Stamp: {formatINR(charges.stampDuty)}</span>
                  </div>
                )}
              </div>

              {/* Pre-trade Risk Check */}
              {(riskCheck.blockers.length > 0 || riskCheck.warnings.length > 0) && (
                <div className="space-y-1.5">
                  {riskCheck.blockers.map((b) => (
                    <div
                      key={b}
                      className="p-2.5 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/40 flex items-start gap-2 text-xs text-[#FCA5A5]"
                    >
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#EF4444]" />
                      <span>{b}</span>
                    </div>
                  ))}
                  {riskCheck.warnings.map((w) => (
                    <div
                      key={w}
                      className="p-2.5 rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/35 flex items-start gap-2 text-xs text-[#FDE68A]"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F59E0B]" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={!riskCheck.allowed}
                onClick={() => setStep('CONFIRM')}
                className={`w-full min-h-[48px] rounded-xl text-sm font-bold transition-opacity cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  side === 'BUY' ? 'bg-[#22C55E] text-[#052E16]' : 'bg-[#EF4444] text-white'
                }`}
              >
                Review Paper {side} Order
              </button>
            </>
          ) : (
            <div className="space-y-3.5">
              <div className="p-3.5 rounded-xl bg-[#0F1217] border border-[#2A313C] space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <CheckCircle2 className="w-4 h-4 text-[#14B8A6]" />
                  Confirm Simulated Paper Order
                </div>
                <div className="grid grid-cols-2 gap-y-1.5 text-xs pt-2 border-t border-[#2A313C]">
                  <span className="text-[#94A3B8]">Instrument</span>
                  <span className="text-right font-semibold text-white">{orderTicket.symbol}</span>
                  <span className="text-[#94A3B8]">Action</span>
                  <span
                    className={`text-right font-bold ${
                      side === 'BUY' ? 'text-[#22C55E]' : 'text-[#EF4444]'
                    }`}
                  >
                    {side} · {product}
                  </span>
                  <span className="text-[#94A3B8]">Order Type</span>
                  <span className="text-right font-semibold text-white">
                    {asSip ? 'MONTHLY SIP' : orderType}
                  </span>
                  <span className="text-[#94A3B8]">Qty</span>
                  <span className="text-right font-semibold text-white tabular-nums">
                    {qty} ({lots} × {lotSize})
                  </span>
                  <span className="text-[#94A3B8]">Price</span>
                  <span className="text-right font-semibold text-white tabular-nums">
                    {formatINR(effectivePrice)}
                  </span>
                  <span className="text-[#94A3B8]">Stop-Loss</span>
                  <span className="text-right font-semibold text-white tabular-nums">
                    {parsedSl ? formatINR(parsedSl) : 'Not set'}
                  </span>
                  <span className="text-[#94A3B8]">Est. Max Loss</span>
                  <span className="text-right font-semibold text-[#F59E0B] tabular-nums">
                    {riskCheck.estimatedMaxLoss !== null
                      ? formatINR(riskCheck.estimatedMaxLoss)
                      : 'Uncapped'}
                  </span>
                  <span className="text-[#94A3B8]">Est. Charges</span>
                  <span className="text-right font-semibold text-white tabular-nums">
                    {formatINR(charges.total)}
                  </span>
                </div>
              </div>

              {submitError && (
                <div className="p-2.5 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs text-[#FCA5A5]">
                  {submitError}
                </div>
              )}

              <p className="text-[10px] text-[#64748B] text-center">
                Paper execution only — no real money or broker order is placed. Not financial advice.
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStep('EDIT')}
                  className="min-h-[48px] rounded-xl bg-[#252C38] border border-[#2A313C] text-xs font-semibold text-white cursor-pointer"
                >
                  Back & Edit
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className={`min-h-[48px] rounded-xl text-xs font-bold cursor-pointer ${
                    side === 'BUY' ? 'bg-[#22C55E] text-[#052E16]' : 'bg-[#EF4444] text-white'
                  }`}
                >
                  Confirm {side}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
