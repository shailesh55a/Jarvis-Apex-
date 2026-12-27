import type {AccountState, InstrumentId, MarketOverview, Position, RiskRulesConfig} from '../src/types/terminal.js';
import {appendAuditLog} from './audit.js';
import {dbAll, dbGet, dbRun, getIstDateString} from './db.js';

// Absolute immutable hard ceilings (Dash AI & UI can never loosen these!)
export const HARD_RISK_CEILINGS = {
  MAX_TRADES_PER_DAY: 3,
  MAX_RISK_PER_TRADE: 500,
  MAX_DAILY_LOSS: 2200,
  MAX_OPEN_POSITIONS: 2,
  MAX_CAPITAL_PER_TRADE: 25000,
} as const;

export function getRiskRules(): RiskRulesConfig {
  const row = dbGet<{config_json: string}>('SELECT config_json FROM risk_rules WHERE id = 1');
  if (!row) throw new Error('Risk rules missing');
  return JSON.parse(row.config_json) as RiskRulesConfig;
}

export function saveRiskRules(next: Partial<RiskRulesConfig>, actor: string): RiskRulesConfig {
  const current = getRiskRules();
  const merged: RiskRulesConfig = {
    ...current,
    ...next,
    // Strictly clamp to hard safety ceilings so nothing can ever bypass deterministic caps
    maxTradesPerDay: Math.min(HARD_RISK_CEILINGS.MAX_TRADES_PER_DAY, Math.max(1, Math.round(next.maxTradesPerDay ?? current.maxTradesPerDay))),
    maxRiskPerTrade: Math.min(HARD_RISK_CEILINGS.MAX_RISK_PER_TRADE, Math.max(100, Math.round(next.maxRiskPerTrade ?? current.maxRiskPerTrade))),
    maxDailyLoss: Math.min(HARD_RISK_CEILINGS.MAX_DAILY_LOSS, Math.max(500, Math.round(next.maxDailyLoss ?? current.maxDailyLoss))),
    maxOpenPositions: Math.min(HARD_RISK_CEILINGS.MAX_OPEN_POSITIONS, Math.max(1, Math.round(next.maxOpenPositions ?? current.maxOpenPositions))),
    maxCapitalPerTrade: Math.min(HARD_RISK_CEILINGS.MAX_CAPITAL_PER_TRADE, Math.max(5000, Math.round(next.maxCapitalPerTrade ?? current.maxCapitalPerTrade))),
    dailyProfitTarget: Math.max(500, Math.round(next.dailyProfitTarget ?? current.dailyProfitTarget)),
    dailyStretchTarget: Math.max(1500, Math.round(next.dailyStretchTarget ?? current.dailyStretchTarget)),
    minStrategyScore: Math.min(99, Math.max(60, Math.round(next.minStrategyScore ?? current.minStrategyScore))),
    minProbability: Math.min(95, Math.max(50, Math.round(next.minProbability ?? current.minProbability))),
    minAdx: Math.min(50, Math.max(10, Math.round(next.minAdx ?? current.minAdx))),
    maxSpreadPct: Math.min(1.0, Math.max(0.05, Number((next.maxSpreadPct ?? current.maxSpreadPct).toFixed(2)))),
    depthImbalanceRatio: Math.min(5.0, Math.max(1.0, Number((next.depthImbalanceRatio ?? current.depthImbalanceRatio).toFixed(2)))),
    proposalTtlSeconds: Math.min(120, Math.max(20, Math.round(next.proposalTtlSeconds ?? current.proposalTtlSeconds))),
    fibWindowSeconds: Math.min(60, Math.max(5, Math.round(next.fibWindowSeconds ?? current.fibWindowSeconds))),
    crudeMaxWinningTradesPerSession: Math.min(3, Math.max(1, Math.round(next.crudeMaxWinningTradesPerSession ?? current.crudeMaxWinningTradesPerSession))),
  };

  dbRun('UPDATE risk_rules SET config_json = ?, updated_at = ? WHERE id = 1', [JSON.stringify(merged), Date.now()]);
  appendAuditLog({
    category: 'RISK',
    severity: 'INFO',
    actor,
    action: 'RISK_RULES_UPDATED',
    details: `Updated risk config (clamped to hard ceilings: maxTrades=${merged.maxTradesPerDay}, maxRisk=₹${merged.maxRiskPerTrade}, maxLoss=₹${merged.maxDailyLoss}).`,
  });
  return merged;
}

export function getOpenPositions(): Position[] {
  const rows = dbAll<{payload_json: string}>("SELECT payload_json FROM positions WHERE status = 'OPEN' ORDER BY opened_at DESC");
  return rows.map((r) => JSON.parse(r.payload_json) as Position);
}

export function getAllPositions(): Position[] {
  const rows = dbAll<{payload_json: string}>('SELECT payload_json FROM positions ORDER BY opened_at DESC LIMIT 200');
  return rows.map((r) => JSON.parse(r.payload_json) as Position);
}

export function getAccountState(badge: AccountState['badge']): AccountState {
  const today = getIstDateString();
  const row = dbGet<{
    starting_capital: number;
    available_balance: number;
    realized_daily_pnl: number;
    cumulative_pnl: number;
    trades_today: number;
    consecutive_losses: number;
    daily_profit_lock: number;
    daily_loss_lock: number;
    kill_switch: number;
    crude_winning_trades_today: number;
    trading_date_ist: string;
    equity_curve_json: string;
  }>('SELECT * FROM account_state WHERE id = 1');

  if (!row) throw new Error('Account state missing');

  // Restart-safe date rollover
  if (row.trading_date_ist !== today) {
    dbRun(
      `UPDATE account_state
       SET realized_daily_pnl = 0, trades_today = 0, consecutive_losses = 0,
           daily_profit_lock = 0, daily_loss_lock = 0, crude_winning_trades_today = 0,
           trading_date_ist = ?
       WHERE id = 1`,
      [today],
    );
    row.realized_daily_pnl = 0;
    row.trades_today = 0;
    row.consecutive_losses = 0;
    row.daily_profit_lock = 0;
    row.daily_loss_lock = 0;
    row.crude_winning_trades_today = 0;
    row.trading_date_ist = today;
  }

  const rules = getRiskRules();
  const openPositions = getOpenPositions();
  const investedAmount = Number(
    openPositions.reduce((sum, p) => sum + p.entryPrice * p.qty, 0).toFixed(2),
  );
  const unrealizedPnl = Number(
    openPositions.reduce((sum, p) => sum + p.unrealizedPnl, 0).toFixed(2),
  );

  // IMPORTANT: Profit lock evaluates strictly on REALIZED daily P&L (never forces open winners closed!)
  const dailyProfitLockActive = row.daily_profit_lock === 1 || row.realized_daily_pnl >= rules.dailyProfitTarget;
  const dailyLossLockActive = row.daily_loss_lock === 1 || row.realized_daily_pnl <= -rules.maxDailyLoss;

  return {
    startingCapital: row.starting_capital,
    availableBalance: Number(row.available_balance.toFixed(2)),
    investedAmount,
    realizedDailyPnl: Number(row.realized_daily_pnl.toFixed(2)),
    unrealizedPnl,
    cumulativePnl: Number(row.cumulative_pnl.toFixed(2)),
    tradesToday: row.trades_today,
    tradesRemaining: Math.max(0, rules.maxTradesPerDay - row.trades_today),
    openPositionsCount: openPositions.length,
    consecutiveLosses: row.consecutive_losses,
    dailyProfitLockActive,
    dailyLossLockActive,
    killSwitchActive: row.kill_switch === 1,
    crudeWinningTradesToday: row.crude_winning_trades_today,
    tradingDateIst: row.trading_date_ist,
    equityCurve: JSON.parse(row.equity_curve_json) as AccountState['equityCurve'],
    badge,
  };
}

export function validateNewTradeRisk(params: {
  instrumentId: InstrumentId;
  capitalRequired: number;
  riskAmount: number;
  market: MarketOverview;
}): {allowed: boolean; reasons: string[]} {
  const rules = getRiskRules();
  const account = getAccountState(params.market.badge);
  const reasons: string[] = [];

  if (params.market.feedMode === 'UNAVAILABLE' || params.market.badge === 'UNAVAILABLE') {
    reasons.push('Market feed is UNAVAILABLE (fail-closed guard).');
  }
  if (params.market.staleFeed) {
    reasons.push('Market feed is stale (>8s lag). Execution blocked.');
  }
  if (account.killSwitchActive) {
    reasons.push('Emergency Kill Switch is ACTIVE.');
  }
  if (account.dailyProfitLockActive) {
    reasons.push(`Realized Daily Profit Lock active (≥ ₹${rules.dailyProfitTarget}). Open winners continue trailing.`);
  }
  if (account.dailyLossLockActive) {
    reasons.push(`Daily Loss Lock active (limit -₹${rules.maxDailyLoss}).`);
  }
  if (account.tradesToday >= rules.maxTradesPerDay) {
    reasons.push(`Daily trade limit reached (${account.tradesToday}/${rules.maxTradesPerDay}).`);
  }
  if (account.openPositionsCount >= rules.maxOpenPositions) {
    reasons.push(`Max open positions reached (${account.openPositionsCount}/${rules.maxOpenPositions}).`);
  }
  if (account.consecutiveLosses >= rules.consecutiveLossCap) {
    reasons.push(`Consecutive loss cap reached (${account.consecutiveLosses}/${rules.consecutiveLossCap}).`);
  }
  if (params.capitalRequired > rules.maxCapitalPerTrade) {
    reasons.push(`Capital ₹${Math.round(params.capitalRequired)} exceeds ₹${rules.maxCapitalPerTrade} cap.`);
  }
  if (params.capitalRequired > account.availableBalance) {
    reasons.push(`Insufficient available balance (₹${Math.round(account.availableBalance)}).`);
  }
  if (params.riskAmount > rules.maxRiskPerTrade) {
    reasons.push(`Risk ₹${Math.round(params.riskAmount)} exceeds ₹${rules.maxRiskPerTrade} max risk per trade.`);
  }
  if (params.instrumentId === 'CRUDEOIL') {
    if (params.market.eiaBlackoutActive) {
      reasons.push('MCX Crude EIA Inventory Blackout Window is ACTIVE.');
    }
    if (account.crudeWinningTradesToday >= rules.crudeMaxWinningTradesPerSession) {
      reasons.push(`Crude winning-trade limit reached (${account.crudeWinningTradesToday}/${rules.crudeMaxWinningTradesPerSession} per session).`);
    }
  }

  return {allowed: reasons.length === 0, reasons};
}

export function setKillSwitch(active: boolean, actor: string): void {
  dbRun('UPDATE account_state SET kill_switch = ? WHERE id = 1', [active ? 1 : 0]);
  appendAuditLog({
    category: 'RISK',
    severity: active ? 'CRITICAL' : 'INFO',
    actor,
    action: active ? 'KILL_SWITCH_ENGAGED' : 'KILL_SWITCH_RESET',
    details: active ? 'All new entries halted; emergency close triggered.' : 'Kill switch disarmed by operator.',
  });
}

export function resetDailySessionForTest(actor: string): void {
  const today = getIstDateString();
  dbRun(
    `UPDATE account_state
     SET realized_daily_pnl = 0, trades_today = 0, consecutive_losses = 0,
         daily_profit_lock = 0, daily_loss_lock = 0, kill_switch = 0,
         crude_winning_trades_today = 0, trading_date_ist = ?
     WHERE id = 1`,
    [today],
  );
  appendAuditLog({
    category: 'RISK',
    severity: 'WARN',
    actor,
    action: 'PAPER_SESSION_RESET',
    details: 'Daily paper risk counters reset cleanly for replay verification.',
  });
}
