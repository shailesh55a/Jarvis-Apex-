import crypto from 'crypto';
import type {
  ApexEvaluation,
  EiaBlackoutWindow,
  InstrumentId,
  MarketOverview,
  MorningConfirmationRecord,
  OptionSide,
  OvernightReport,
  PaperOrder,
  Position,
  TerminalBootstrap,
  TradeProposal,
} from '../src/types/terminal.js';
import {generateSetupExplanation, isGeminiConfigured} from './aiRouter.js';
import {evaluateApex15Gates} from './apexEngine.js';
import {appendAuditLog} from './audit.js';
import {listBacktests} from './backtester.js';
import {calculateIndianCosts} from './costs.js';
import {dbAll, dbGet, dbRun} from './db.js';
import {listModels} from './learning.js';
import {INSTRUMENT_SPECS, MarketFeedService} from './marketFeed.js';
import {
  getAccountState,
  getAllPositions,
  getOpenPositions,
  getRiskRules,
  setKillSwitch,
  validateNewTradeRisk,
} from './riskSupervisor.js';
import {
  countUnreadSignals,
  dispatchQuickSignal,
  isTelegramConfigured,
  listCustomIndicators,
  listSignalMessages,
} from './signals.js';
import {getPythonStatus} from './pythonBridge.js';
import {
  advanceSwingTicks,
  buildDeterministicMonthlyPrediction,
  countPendingSwingSignals,
  ensureInitialSwingSignals,
  getLatestMonthlyPrediction,
  listSwingSignals,
} from './swing.js';

export class TerminalEngine {
  public readonly feed = new MarketFeedService();
  private readonly startTime = Date.now();
  private listeners = new Set<(payload: string) => void>();
  private tickTimer: NodeJS.Timeout | null = null;

  public start(): void {
    if (this.tickTimer) return;
    this.tickTimer = setInterval(() => {
      try {
        this.onTick();
      } catch (err) {
        console.error('Tick loop error:', err);
      }
    }, 1500);
  }

  public stop(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  public subscribe(send: (payload: string) => void): () => void {
    this.listeners.add(send);
    return () => {
      this.listeners.delete(send);
    };
  }

  private broadcast(data: unknown): void {
    const encoded = `data: ${JSON.stringify(data)}\n\n`;
    for (const listener of this.listeners) {
      try {
        listener(encoded);
      } catch {
        this.listeners.delete(listener);
      }
    }
  }

  public getMarket(): MarketOverview {
    const rules = getRiskRules();
    return this.feed.getOverview(rules.eiaBlackoutEnabled);
  }

  public getEvaluations(market?: MarketOverview): Record<InstrumentId, ApexEvaluation> {
    const m = market ?? this.getMarket();
    const rules = getRiskRules();
    const account = getAccountState(m.badge);
    return {
      NIFTY: evaluateApex15Gates('NIFTY', m, account, rules),
      BANKNIFTY: evaluateApex15Gates('BANKNIFTY', m, account, rules),
      SENSEX: evaluateApex15Gates('SENSEX', m, account, rules),
      CRUDEOIL: evaluateApex15Gates('CRUDEOIL', m, account, rules),
    };
  }

  public listProposals(): TradeProposal[] {
    const rows = dbAll<{payload_json: string}>('SELECT payload_json FROM proposals ORDER BY created_at DESC LIMIT 40');
    return rows.map((r) => JSON.parse(r.payload_json) as TradeProposal);
  }

  public listOrders(): PaperOrder[] {
    const rows = dbAll<{payload_json: string}>('SELECT payload_json FROM orders ORDER BY created_at DESC LIMIT 80');
    return rows.map((r) => JSON.parse(r.payload_json) as PaperOrder);
  }

  public getLatestOvernightReport(): OvernightReport | null {
    const row = dbGet<{payload_json: string}>('SELECT payload_json FROM overnight_reports ORDER BY created_at DESC LIMIT 1');
    return row ? (JSON.parse(row.payload_json) as OvernightReport) : null;
  }

  public listMorningLogs(): MorningConfirmationRecord[] {
    const rows = dbAll<{payload_json: string}>('SELECT payload_json FROM morning_accuracy_log ORDER BY created_at DESC LIMIT 30');
    return rows.map((r) => JSON.parse(r.payload_json) as MorningConfirmationRecord);
  }

  public listEiaBlackouts(): EiaBlackoutWindow[] {
    const rows = dbAll<{payload_json: string}>('SELECT payload_json FROM eia_blackouts');
    return rows.map((r) => JSON.parse(r.payload_json) as EiaBlackoutWindow);
  }

  public getBootstrap(user: {id: number; email: string; role: string}): TerminalBootstrap {
    const market = this.getMarket();
    const rules = getRiskRules();
    const account = getAccountState(market.badge);
    const evaluations = this.getEvaluations(market);
    const upstox = this.feed.getUpstoxAdapterStatus();

    ensureInitialSwingSignals(market.badge);
    const swingSignals = listSwingSignals();
    const backtests = listBacktests();
    const monthlyPrediction =
      getLatestMonthlyPrediction() ??
      buildDeterministicMonthlyPrediction(account, swingSignals, backtests, market.badge);

    return {
      user,
      account,
      rules,
      market,
      evaluations,
      proposals: this.listProposals(),
      orders: this.listOrders(),
      positions: getAllPositions(),
      overnightReport: this.getLatestOvernightReport(),
      morningLogs: this.listMorningLogs(),
      models: listModels(),
      backtests,
      eiaBlackouts: this.listEiaBlackouts(),
      signals: listSignalMessages(60),
      unreadSignals: countUnreadSignals(),
      telegramConfigured: isTelegramConfigured(),
      customIndicators: listCustomIndicators(),
      swingSignals,
      pendingSwingCount: countPendingSwingSignals(),
      monthlyPrediction,
      systemHealth: {
        backend: 'HEALTHY',
        database: 'SQLITE_WAL_READY',
        pythonBackend: getPythonStatus().status,
        pythonVersion: getPythonStatus().version,
        upstoxFeed: upstox.status,
        geminiAi: isGeminiConfigured() ? 'CONFIGURED' : 'FALLBACK_ONLY',
        telegramAlerts: isTelegramConfigured() ? 'CONFIGURED' : 'ENV_NOT_SET',
        ollamaLocal: 'NOT_DETECTED_CLOUD_HOST',
        groqCloud: 'NOT_CONFIGURED',
        uptimeSeconds: Math.floor((Date.now() - this.startTime) / 1000),
        memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      },
    };
  }

  private onTick(): void {
    const replayActive = this.feed.getMode() === 'REPLAY_SIMULATOR';
    if (replayActive) {
      this.feed.advanceTick();
    }
    const market = this.getMarket();
    ensureInitialSwingSignals(market.badge);
    advanceSwingTicks(replayActive);
    this.expireStaleProposals();
    this.updateOpenPositions(market);

    if (this.listeners.size > 0) {
      const rules = getRiskRules();
      const account = getAccountState(market.badge);
      const evaluations = this.getEvaluations(market);
      const swingSignals = listSwingSignals();
      const monthlyPrediction =
        getLatestMonthlyPrediction() ??
        buildDeterministicMonthlyPrediction(account, swingSignals, listBacktests(), market.badge);
      this.broadcast({
        type: 'tick',
        market,
        account,
        rules,
        evaluations,
        proposals: this.listProposals(),
        positions: getAllPositions(),
        orders: this.listOrders(),
        signals: listSignalMessages(60),
        unreadSignals: countUnreadSignals(),
        telegramConfigured: isTelegramConfigured(),
        customIndicators: listCustomIndicators(),
        swingSignals,
        pendingSwingCount: countPendingSwingSignals(),
        monthlyPrediction,
      });
    }
  }

  private expireStaleProposals(): void {
    const now = Date.now();
    const proposals = this.listProposals();
    for (const p of proposals) {
      if (p.status !== 'PENDING') continue;
      if (now >= p.expiresAt) {
        p.status = 'EXPIRED';
        p.reason = '60s proposal approval window expired (BOTH_APPROVAL TTL).';
        dbRun('UPDATE proposals SET payload_json = ?, status = ? WHERE id = ?', [JSON.stringify(p), p.status, p.id]);
        appendAuditLog({
          category: 'PROPOSAL',
          severity: 'INFO',
          actor: 'SYSTEM',
          action: 'PROPOSAL_EXPIRED',
          details: `${p.symbol} proposal exceeded 60s approval TTL.`,
        });
      }
    }
  }

  private getLiveOptionOrSpotPrice(pos: Position, market: MarketOverview): number | null {
    const snap = market.instruments[pos.instrumentId];
    if (snap.badge === 'UNAVAILABLE' || snap.spot === null) return null;
    if (pos.instrumentId === 'CRUDEOIL') return snap.spot;
    const match = snap.optionChain.find((o) => o.symbol === pos.symbol);
    if (match) return match.ltp;
    // Fallback proportional drift if strike shifted out of chain window
    return pos.currentPrice;
  }

  private updateOpenPositions(market: MarketOverview): void {
    const open = getOpenPositions();
    if (open.length === 0 || market.feedMode === 'UNAVAILABLE') return;

    for (const pos of open) {
      const ltp = this.getLiveOptionOrSpotPrice(pos, market);
      if (ltp === null) continue;
      pos.currentPrice = ltp;

      const isShort = pos.side === 'SHORT';
      const rawPnl = isShort ? (pos.entryPrice - ltp) * pos.qty : (ltp - pos.entryPrice) * pos.qty;
      pos.unrealizedPnl = Number((rawPnl - pos.costsPaid).toFixed(2));

      // Trailing stop-loss progression (lets open winners run past ₹1,500 / ₹3,000!)
      if (pos.trailingEnabled) {
        if (!isShort && ltp - pos.stopLoss > pos.trailingStep * 1.4) {
          pos.stopLoss = Number((ltp - pos.trailingStep).toFixed(2));
        } else if (isShort && pos.stopLoss - ltp > pos.trailingStep * 1.4) {
          pos.stopLoss = Number((ltp + pos.trailingStep).toFixed(2));
        }
      }

      // Check SL / Target hit
      const slHit = isShort ? ltp >= pos.stopLoss : ltp <= pos.stopLoss;
      const targetHit = isShort ? ltp <= pos.target : ltp >= pos.target;
      if (slHit) {
        this.closePosition(pos.id, 1, 'SYSTEM', pos.stopLoss > pos.initialStopLoss ? 'TRAILING_SL_HIT' : 'HARD_SL_HIT');
      } else if (targetHit) {
        this.closePosition(pos.id, 1, 'SYSTEM', 'TARGET_HIT');
      } else {
        dbRun('UPDATE positions SET payload_json = ? WHERE id = ?', [JSON.stringify(pos), pos.id]);
      }
    }
  }

  public async createProposalFromEvaluation(instrumentId: InstrumentId, actor: string): Promise<TradeProposal> {
    const market = this.getMarket();
    const rules = getRiskRules();
    const account = getAccountState(market.badge);
    const evaluation = evaluateApex15Gates(instrumentId, market, account, rules);

    if (!evaluation.eligibleForProposal || !evaluation.recommendedSide || !evaluation.suggestedSymbol || !evaluation.suggestedEntry || !evaluation.suggestedSl || !evaluation.suggestedTarget) {
      throw new Error(evaluation.blockReasons[0] ?? 'Evaluation is not eligible for proposal.');
    }

    const riskCheck = validateNewTradeRisk({
      instrumentId,
      capitalRequired: evaluation.estimatedCapital,
      riskAmount: evaluation.estimatedRisk,
      market,
    });
    if (!riskCheck.allowed) {
      throw new Error(riskCheck.reasons.join(' '));
    }

    const explanation = await generateSetupExplanation(evaluation, market);
    const spec = INSTRUMENT_SPECS[instrumentId];
    const now = Date.now();
    const id = `prop-${crypto.randomBytes(4).toString('hex')}`;
    const proposal: TradeProposal = {
      id,
      idempotencyKey: `idem-${instrumentId}-${Math.floor(now / 5000)}`,
      instrumentId,
      symbol: evaluation.suggestedSymbol,
      side: evaluation.recommendedSide,
      strike: evaluation.suggestedStrike,
      lots: evaluation.suggestedLots,
      lotSize: spec.lotSize,
      qty: evaluation.suggestedLots * spec.lotSize,
      entryPrice: evaluation.suggestedEntry,
      fibLimitPrice: evaluation.fibEntryPrice,
      stopLoss: evaluation.suggestedSl,
      target: evaluation.suggestedTarget,
      riskAmount: evaluation.estimatedRisk,
      capitalRequired: evaluation.estimatedCapital,
      strategyScore: evaluation.strategyScore,
      calibratedProbability: evaluation.calibratedProbability,
      riskReward: evaluation.riskReward,
      status: 'PENDING',
      reason: 'Awaiting BOTH_APPROVAL confirmation inside 60s TTL (20s Gate 15 Fib window).',
      badge: market.badge,
      createdAt: now,
      expiresAt: now + rules.proposalTtlSeconds * 1000,
      fibExpiresAt: now + rules.fibWindowSeconds * 1000,
      aiExplanation: explanation,
      gateSnapshot: evaluation.gates,
    };

    const existingIdem = dbGet('SELECT id FROM proposals WHERE idempotency_key = ?', [proposal.idempotencyKey]);
    if (existingIdem) {
      proposal.idempotencyKey = `idem-${id}`;
    }

    dbRun(
      'INSERT INTO proposals (id, idempotency_key, payload_json, status, created_at) VALUES (?, ?, ?, ?, ?)',
      [proposal.id, proposal.idempotencyKey, JSON.stringify(proposal), proposal.status, proposal.createdAt],
    );

    appendAuditLog({
      category: 'PROPOSAL',
      severity: 'INFO',
      actor,
      action: 'PROPOSAL_CREATED',
      details: `${proposal.symbol} ${proposal.qty} qty @ ${proposal.entryPrice} (SL ${proposal.stopLoss}, TGT ${proposal.target}, Score ${proposal.strategyScore}/100, AI ${explanation.provider}).`,
    });

    await dispatchQuickSignal({
      instrumentId,
      symbol: proposal.symbol,
      side: proposal.side === 'CE' ? 'BUY CE' : proposal.side === 'PE' ? 'BUY PE' : proposal.side,
      entryPrice: proposal.entryPrice,
      stopLoss: proposal.stopLoss,
      target: proposal.target,
      score: proposal.strategyScore,
      probability: proposal.calibratedProbability,
      source: 'APEX_ENGINE',
      reason: `15-Gate proposal ready (${explanation.provider}). Confirm inside 60s TTL.`,
      badge: market.badge,
      sendTelegram: true,
      actor,
    });

    return proposal;
  }

  public approveProposal(proposalId: string, actor: string): {proposal: TradeProposal; order: PaperOrder; position: Position} {
    const row = dbGet<{payload_json: string}>('SELECT payload_json FROM proposals WHERE id = ?', [proposalId]);
    if (!row) throw new Error('Proposal not found.');
    const proposal = JSON.parse(row.payload_json) as TradeProposal;
    const now = Date.now();

    if (proposal.status !== 'PENDING') throw new Error(`Proposal already ${proposal.status}.`);
    if (now > proposal.expiresAt) {
      proposal.status = 'EXPIRED';
      proposal.reason = 'Expired after 60s TTL.';
      dbRun('UPDATE proposals SET payload_json = ?, status = ? WHERE id = ?', [JSON.stringify(proposal), proposal.status, proposal.id]);
      throw new Error('Proposal 60s approval window expired.');
    }
    if (now > proposal.fibExpiresAt) {
      proposal.status = 'FIB_EXPIRED';
      proposal.reason = 'Gate 15 20s Fibonacci limit-entry window elapsed — blocked to prevent stale chase fill.';
      dbRun('UPDATE proposals SET payload_json = ?, status = ? WHERE id = ?', [JSON.stringify(proposal), proposal.status, proposal.id]);
      appendAuditLog({
        category: 'PROPOSAL',
        severity: 'WARN',
        actor,
        action: 'FIB_WINDOW_EXPIRED',
        details: `${proposal.symbol} cancelled automatically after 20s Fib window.`,
      });
      throw new Error('Gate 15 20s Fibonacci limit window elapsed. Generate a fresh setup.');
    }

    // Full pre-fill revalidation
    const market = this.getMarket();
    const check = validateNewTradeRisk({
      instrumentId: proposal.instrumentId,
      capitalRequired: proposal.capitalRequired,
      riskAmount: proposal.riskAmount,
      market,
    });
    if (!check.allowed) {
      throw new Error(`Pre-fill revalidation failed: ${check.reasons.join(' ')}`);
    }

    const {order, position} = this.executePaperEntry({
      instrumentId: proposal.instrumentId,
      symbol: proposal.symbol,
      side: proposal.side,
      lots: proposal.lots,
      entryPrice: proposal.entryPrice,
      stopLoss: proposal.stopLoss,
      target: proposal.target,
      trailingEnabled: true,
      proposalId: proposal.id,
      idempotencyKey: `ord-${proposal.id}`,
      actor,
    });

    proposal.status = 'FILLED';
    proposal.reason = `Approved & filled @ ₹${order.fillPrice} after pre-fill quote/risk check.`;
    dbRun('UPDATE proposals SET payload_json = ?, status = ? WHERE id = ?', [JSON.stringify(proposal), proposal.status, proposal.id]);

    return {proposal, order, position};
  }

  public rejectProposal(proposalId: string, actor: string, reason = 'Rejected by operator.'): TradeProposal {
    const row = dbGet<{payload_json: string}>('SELECT payload_json FROM proposals WHERE id = ?', [proposalId]);
    if (!row) throw new Error('Proposal not found.');
    const proposal = JSON.parse(row.payload_json) as TradeProposal;
    proposal.status = 'REJECTED';
    proposal.reason = reason;
    dbRun('UPDATE proposals SET payload_json = ?, status = ? WHERE id = ?', [JSON.stringify(proposal), proposal.status, proposal.id]);
    appendAuditLog({
      category: 'PROPOSAL',
      severity: 'INFO',
      actor,
      action: 'PROPOSAL_REJECTED',
      details: `${proposal.symbol}: ${reason}`,
    });
    return proposal;
  }

  public executePaperEntry(params: {
    instrumentId: InstrumentId;
    symbol: string;
    side: OptionSide;
    lots: number;
    entryPrice: number;
    stopLoss: number;
    target: number;
    trailingEnabled: boolean;
    proposalId: string | null;
    idempotencyKey: string;
    actor: string;
  }): {order: PaperOrder; position: Position} {
    const market = this.getMarket();
    const rules = getRiskRules();
    const spec = INSTRUMENT_SPECS[params.instrumentId];

    // Enforce hard exclusions
    if (!spec.allowedSides.includes(params.side)) {
      throw new Error(`Side ${params.side} is prohibited on ${params.instrumentId}.`);
    }

    // Duplicate order idempotency check
    const existingOrder = dbGet('SELECT id FROM orders WHERE idempotency_key = ?', [params.idempotencyKey]);
    if (existingOrder) {
      throw new Error('Duplicate order idempotency key blocked.');
    }

    const lots = Math.max(1, Math.round(params.lots));
    const qty = lots * spec.lotSize;
    const capitalRequired = params.instrumentId === 'CRUDEOIL'
      ? Math.min(rules.maxCapitalPerTrade, 24000 * lots)
      : params.entryPrice * qty;
    const riskAmount = Math.abs(params.entryPrice - params.stopLoss) * qty;

    const check = validateNewTradeRisk({
      instrumentId: params.instrumentId,
      capitalRequired,
      riskAmount,
      market,
    });
    if (!check.allowed) {
      throw new Error(check.reasons.join(' '));
    }

    const action: 'BUY' | 'SELL' = params.side === 'SHORT' ? 'SELL' : 'BUY';
    const {fillPrice, costs} = calculateIndianCosts(params.instrumentId, action, params.entryPrice, qty, rules.slippageBps);

    const now = Date.now();
    const orderId = `ord-${crypto.randomBytes(4).toString('hex')}`;
    const order: PaperOrder = {
      id: orderId,
      idempotencyKey: params.idempotencyKey,
      proposalId: params.proposalId,
      instrumentId: params.instrumentId,
      symbol: params.symbol,
      side: params.side,
      action,
      lots,
      qty,
      orderPrice: params.entryPrice,
      fillPrice,
      status: 'FILLED',
      reason: params.proposalId ? 'BOTH_APPROVAL proposal fill' : 'ScalpPro 1-tap paper order',
      costs,
      badge: market.badge,
      createdAt: now,
    };

    const posId = `pos-${crypto.randomBytes(4).toString('hex')}`;
    const position: Position = {
      id: posId,
      orderId,
      instrumentId: params.instrumentId,
      symbol: params.symbol,
      side: params.side,
      lots,
      qty,
      entryPrice: fillPrice,
      currentPrice: fillPrice,
      stopLoss: params.stopLoss,
      initialStopLoss: params.stopLoss,
      target: params.target,
      trailingEnabled: params.trailingEnabled,
      trailingStep: Number(Math.max(1, Math.abs(fillPrice - params.stopLoss)).toFixed(2)),
      realizedPnl: 0,
      unrealizedPnl: Number((-costs.totalCosts).toFixed(2)),
      costsPaid: costs.totalCosts,
      status: 'OPEN',
      exitReason: null,
      badge: market.badge,
      openedAt: now,
      closedAt: null,
    };

    dbRun(
      'INSERT INTO orders (id, idempotency_key, payload_json, status, created_at) VALUES (?, ?, ?, ?, ?)',
      [order.id, order.idempotencyKey, JSON.stringify(order), order.status, order.createdAt],
    );
    dbRun(
      'INSERT INTO positions (id, payload_json, status, opened_at) VALUES (?, ?, ?, ?)',
      [position.id, JSON.stringify(position), position.status, position.openedAt],
    );

    const acc = getAccountState(market.badge);
    const nextBalance = Math.max(0, Number((acc.availableBalance - capitalRequired - costs.totalCosts).toFixed(2)));
    dbRun('UPDATE account_state SET available_balance = ?, trades_today = trades_today + 1 WHERE id = 1', [nextBalance]);

    appendAuditLog({
      category: 'ORDER',
      severity: 'INFO',
      actor: params.actor,
      action: 'PAPER_ORDER_FILLED',
      details: `${order.action} ${order.symbol} ${qty} qty @ ₹${fillPrice} (Costs ₹${costs.totalCosts}, SL ₹${params.stopLoss}, TGT ₹${params.target}).`,
    });

    return {order, position};
  }

  public closePosition(positionId: string, fraction: number, actor: string, reason = 'MANUAL_EXIT'): Position {
    const row = dbGet<{payload_json: string}>('SELECT payload_json FROM positions WHERE id = ?', [positionId]);
    if (!row) throw new Error('Position not found.');
    const pos = JSON.parse(row.payload_json) as Position;
    if (pos.status !== 'OPEN') return pos;

    const rules = getRiskRules();
    const market = this.getMarket();
    const safeFraction = fraction >= 0.99 ? 1 : 0.5;
    const closeQty = safeFraction === 1 ? pos.qty : Math.max(1, Math.floor(pos.qty / 2));
    const exitAction: 'BUY' | 'SELL' = pos.side === 'SHORT' ? 'BUY' : 'SELL';
    const ltp = this.getLiveOptionOrSpotPrice(pos, market) ?? pos.currentPrice;
    const {fillPrice, costs} = calculateIndianCosts(pos.instrumentId, exitAction, ltp, closeQty, rules.slippageBps);

    const grossPnl = pos.side === 'SHORT'
      ? (pos.entryPrice - fillPrice) * closeQty
      : (fillPrice - pos.entryPrice) * closeQty;
    const netLegPnl = Number((grossPnl - costs.totalCosts).toFixed(2));
    const returnedCapital = pos.instrumentId === 'CRUDEOIL'
      ? Math.round((24000 * closeQty) / INSTRUMENT_SPECS.CRUDEOIL.lotSize)
      : pos.entryPrice * closeQty;

    const order: PaperOrder = {
      id: `ord-${crypto.randomBytes(4).toString('hex')}`,
      idempotencyKey: `exit-${pos.id}-${Date.now()}`,
      proposalId: null,
      instrumentId: pos.instrumentId,
      symbol: pos.symbol,
      side: pos.side,
      action: exitAction,
      lots: Math.max(1, Math.round(pos.lots * safeFraction)),
      qty: closeQty,
      orderPrice: ltp,
      fillPrice,
      status: 'FILLED',
      reason: `Exit (${reason})`,
      costs,
      badge: market.badge,
      createdAt: Date.now(),
    };
    dbRun('INSERT INTO orders (id, idempotency_key, payload_json, status, created_at) VALUES (?, ?, ?, ?, ?)', [
      order.id,
      order.idempotencyKey,
      JSON.stringify(order),
      order.status,
      order.createdAt,
    ]);

    if (safeFraction === 1 || closeQty >= pos.qty) {
      pos.realizedPnl = Number((pos.realizedPnl + netLegPnl - pos.costsPaid).toFixed(2));
      pos.unrealizedPnl = 0;
      pos.costsPaid = Number((pos.costsPaid + costs.totalCosts).toFixed(2));
      pos.currentPrice = fillPrice;
      pos.status = 'CLOSED';
      pos.exitReason = reason;
      pos.closedAt = Date.now();
    } else {
      pos.qty -= closeQty;
      pos.lots = Math.max(1, Math.round(pos.qty / INSTRUMENT_SPECS[pos.instrumentId].lotSize));
      pos.realizedPnl = Number((pos.realizedPnl + netLegPnl).toFixed(2));
      pos.costsPaid = Number((pos.costsPaid + costs.totalCosts).toFixed(2));
      pos.currentPrice = fillPrice;
    }

    dbRun('UPDATE positions SET payload_json = ?, status = ? WHERE id = ?', [JSON.stringify(pos), pos.status, pos.id]);

    // Update account state & evaluate REALIZED-only locks
    const accRow = dbGet<{
      available_balance: number;
      realized_daily_pnl: number;
      cumulative_pnl: number;
      consecutive_losses: number;
      crude_winning_trades_today: number;
      equity_curve_json: string;
    }>('SELECT available_balance, realized_daily_pnl, cumulative_pnl, consecutive_losses, crude_winning_trades_today, equity_curve_json FROM account_state WHERE id = 1');

    if (accRow) {
      const nextBalance = Number((accRow.available_balance + returnedCapital + netLegPnl).toFixed(2));
      const nextDaily = Number((accRow.realized_daily_pnl + netLegPnl).toFixed(2));
      const nextCum = Number((accRow.cumulative_pnl + netLegPnl).toFixed(2));
      const nextConsec = netLegPnl < 0 ? accRow.consecutive_losses + 1 : 0;
      const profitLock = nextDaily >= rules.dailyProfitTarget ? 1 : 0;
      const lossLock = nextDaily <= -rules.maxDailyLoss ? 1 : 0;
      const crudeWins = pos.instrumentId === 'CRUDEOIL' && netLegPnl > 0 && pos.status === 'CLOSED'
        ? accRow.crude_winning_trades_today + 1
        : accRow.crude_winning_trades_today;

      const curve = JSON.parse(accRow.equity_curve_json) as {time: string; equity: number; pnl: number}[];
      const istTime = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(11, 16);
      curve.push({time: istTime, equity: Number((100000 + nextCum).toFixed(2)), pnl: nextDaily});
      if (curve.length > 60) curve.shift();

      dbRun(
        `UPDATE account_state
         SET available_balance = ?, realized_daily_pnl = ?, cumulative_pnl = ?,
             consecutive_losses = ?, daily_profit_lock = ?, daily_loss_lock = ?,
             crude_winning_trades_today = ?, equity_curve_json = ?
         WHERE id = 1`,
        [nextBalance, nextDaily, nextCum, nextConsec, profitLock, lossLock, crudeWins, JSON.stringify(curve)],
      );

      if (profitLock === 1) {
        appendAuditLog({
          category: 'RISK',
          severity: 'WARN',
          actor: 'RISK_SUPERVISOR',
          action: 'DAILY_PROFIT_LOCK_TRIGGERED',
          details: `Realized Daily P&L ₹${nextDaily} ≥ ₹${rules.dailyProfitTarget}. New entries blocked; open winners continue trailing.`,
        });
      }
      if (lossLock === 1) {
        appendAuditLog({
          category: 'RISK',
          severity: 'CRITICAL',
          actor: 'RISK_SUPERVISOR',
          action: 'DAILY_LOSS_LOCK_TRIGGERED',
          details: `Realized Daily P&L ₹${nextDaily} hit -₹${rules.maxDailyLoss} limit. Entries locked.`,
        });
      }
    }

    appendAuditLog({
      category: 'POSITION',
      severity: 'INFO',
      actor,
      action: safeFraction === 1 ? 'POSITION_CLOSED' : 'POSITION_PARTIAL_EXIT',
      details: `${pos.symbol} (${closeQty} qty @ ₹${fillPrice}, Net ₹${netLegPnl}, Reason: ${reason}).`,
    });

    return pos;
  }

  public triggerEmergencyKillSwitch(actor: string): {closedCount: number} {
    setKillSwitch(true, actor);
    const open = getOpenPositions();
    for (const pos of open) {
      this.closePosition(pos.id, 1, actor, 'EMERGENCY_KILL_SWITCH');
    }
    const proposals = this.listProposals();
    for (const p of proposals) {
      if (p.status === 'PENDING') {
        this.rejectProposal(p.id, actor, 'Cancelled by Emergency Kill Switch');
      }
    }
    return {closedCount: open.length};
  }
}
