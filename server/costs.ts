import type {CostBreakdown, InstrumentId} from '../src/types/terminal.js';

/**
 * Models realistic Indian F&O / MCX transaction costs + slippage.
 * - Brokerage: ₹20 flat per executed order leg
 * - STT (options buy/sell) / CTT (MCX futures sell)
 * - Exchange transaction charges
 * - SEBI turnover fee (₹10 per crore)
 * - Stamp duty (buy leg)
 * - GST (18% on brokerage + exchange + SEBI)
 */
export function calculateIndianCosts(
  instrumentId: InstrumentId,
  action: 'BUY' | 'SELL',
  price: number,
  qty: number,
  slippageBps = 6,
): {fillPrice: number; costs: CostBreakdown} {
  const slippageFactor = slippageBps / 10000;
  const fillPrice =
    action === 'BUY'
      ? Number((price * (1 + slippageFactor)).toFixed(2))
      : Number((price * (1 - slippageFactor)).toFixed(2));
  const slippage = Number((Math.abs(fillPrice - price) * qty).toFixed(2));
  const turnover = fillPrice * qty;

  const isMcx = instrumentId === 'CRUDEOIL';
  const brokerage = 20;
  const sttOrCtt = isMcx
    ? action === 'SELL' ? turnover * 0.0001 : 0 // 0.01% CTT on MCX futures sell
    : action === 'SELL' ? turnover * 0.000625 : 0; // 0.0625% STT on option sell premium
  const exchangeCharges = isMcx ? turnover * 0.000026 : turnover * 0.0005;
  const sebiFee = turnover * 0.000001;
  const stampDuty = action === 'BUY' ? turnover * (isMcx ? 0.00002 : 0.00003) : 0;
  const gst = (brokerage + exchangeCharges + sebiFee) * 0.18;

  const totalCosts = Number(
    (brokerage + sttOrCtt + exchangeCharges + sebiFee + stampDuty + gst + slippage).toFixed(2),
  );

  return {
    fillPrice,
    costs: {
      brokerage: Number(brokerage.toFixed(2)),
      sttOrCtt: Number(sttOrCtt.toFixed(2)),
      exchangeCharges: Number(exchangeCharges.toFixed(2)),
      sebiFee: Number(sebiFee.toFixed(2)),
      stampDuty: Number(stampDuty.toFixed(2)),
      gst: Number(gst.toFixed(2)),
      slippage,
      totalCosts,
    },
  };
}
