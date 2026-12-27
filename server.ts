import 'dotenv/config';
import {GoogleGenAI} from '@google/genai';
import crypto from 'crypto';
import express, {type NextFunction, type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {z} from 'zod';
import {generateOvernightIntelligence, parseDashNaturalLanguageRule} from './server/aiRouter.js';
import {appendAuditLog, listAuditLogs, verifyAuditChain} from './server/audit.js';
import {
  type AuthedRequest,
  checkAuthRateLimit,
  claimFirstAdmin,
  getAuthStatus,
  loginUser,
  requireAuth,
  revokeSession,
} from './server/auth.js';
import {runBacktest} from './server/backtester.js';
import {createDatabaseBackup, dbGet, dbRun, initDatabase} from './server/db.js';
import {TerminalEngine} from './server/engine.js';
import {promoteChallengerModel, rollbackToModel} from './server/learning.js';
import {getRiskRules, resetDailySessionForTest, saveRiskRules, setKillSwitch} from './server/riskSupervisor.js';
import {
  clearSignalMessages,
  countUnreadSignals,
  deleteCustomIndicator,
  dispatchQuickSignal,
  isTelegramConfigured,
  listCustomIndicators,
  listSignalMessages,
  markAllSignalsRead,
  saveCustomIndicator,
  sendTelegramMessage,
} from './server/signals.js';
import {
  approveSwingSignal,
  buildDeterministicMonthlyPrediction,
  closeSwingSignal,
  countPendingSwingSignals,
  dismissSwingSignal,
  generateMonthlyProfitPrediction,
  generateSwingSignal,
  getLatestMonthlyPrediction,
  listSwingSignals,
} from './server/swing.js';
import {
  fetchPythonJson,
  getPythonStatus,
  probePythonHealth,
  startPythonBackend,
} from './server/pythonBridge.js';
import {listBacktests} from './server/backtester.js';
import type {EiaBlackoutWindow, InstrumentId, MarketRegime, MorningConfirmationRecord, OptionSide} from './src/types/terminal.js';

const PORT = 3000;
const app = express();
const engine = new TerminalEngine();

app.set('trust proxy', 1);
app.use(express.json({limit: '512kb'}));

// Basic security headers (compatible with iframe preview)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// ---- Zod schemas ----
const authCredsSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(4).max(128),
});

const feedModeSchema = z.object({
  mode: z.enum(['UNAVAILABLE', 'REPLAY_SIMULATOR']),
});

const feedRegimeSchema = z.object({
  regime: z.enum(['TRENDING_BULL', 'TRENDING_BEAR', 'CHOPPY_RANGE', 'HIGH_VIX_SPIKE', 'EIA_BLACKOUT', 'UNAVAILABLE']),
});

const instrumentBodySchema = z.object({
  instrumentId: z.enum(['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL']),
});

const scalpOrderSchema = z.object({
  instrumentId: z.enum(['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL']),
  symbol: z.string().min(2).max(60),
  side: z.enum(['CE', 'PE', 'LONG', 'SHORT']),
  lots: z.number().int().min(1).max(10),
  entryPrice: z.number().positive(),
  stopLoss: z.number().positive(),
  target: z.number().positive(),
  trailingEnabled: z.boolean().default(true),
  idempotencyKey: z.string().min(4).max(80).optional(),
});

const dashRuleTextSchema = z.object({
  text: z.string().min(3).max(400),
});

const backtestSchema = z.object({
  instrumentId: z.enum(['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL']),
  regimeFilter: z.enum(['ALL', 'TRENDING_BULL', 'TRENDING_BEAR', 'CHOPPY_RANGE', 'HIGH_VIX_SPIKE']).default('ALL'),
  tradesSample: z.number().int().min(30).max(240).default(120),
  minScoreThreshold: z.number().int().min(70).max(96).default(88),
  slippageBps: z.number().min(0).max(30).default(6),
});

const morningLogSchema = z.object({
  predictedScenario: z.string().min(3).max(240),
  actualOpening: z.string().min(3).max(240),
  orbConfirmed: z.boolean(),
  vwapAligned: z.boolean(),
  emaAligned: z.boolean(),
  vixOk: z.boolean(),
  optionLiquidityOk: z.boolean(),
  outcomeMatch: z.enum(['MATCH', 'PARTIAL', 'MISMATCH', 'PENDING']),
  notes: z.string().max(400).default(''),
});

// ---- Health ----
app.get('/api/health', (_req, res) => {
  res.json({status: 'ok', app: 'JARVIS APEX QUANT TERMINAL'});
});

// ---- Auth endpoints ----
app.get('/api/auth/status', (_req, res) => {
  res.json(getAuthStatus());
});

app.post('/api/auth/setup', (req, res) => {
  if (!checkAuthRateLimit(req.ip || 'local')) {
    res.status(429).json({error: 'Too many requests. Please wait a minute.'});
    return;
  }
  const parsed = authCredsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Enter a valid email and password (minimum 8 characters).'});
    return;
  }
  try {
    const session = claimFirstAdmin(parsed.data.email, parsed.data.password);
    res.json(session);
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Setup failed.'});
  }
});

app.post('/api/auth/login', (req, res) => {
  if (!checkAuthRateLimit(req.ip || 'local')) {
    res.status(429).json({error: 'Too many login attempts. Please wait a minute.'});
    return;
  }
  const parsed = authCredsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid email or password format.'});
    return;
  }
  try {
    const session = loginUser(parsed.data.email, parsed.data.password);
    res.json(session);
  } catch (err) {
    res.status(401).json({error: err instanceof Error ? err.message : 'Invalid credentials.'});
  }
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.tokenHash && req.user) {
    revokeSession(req.tokenHash, req.user.email);
  }
  res.json({ok: true});
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({user: req.user});
});

// ---- Bootstrap & Live SSE ----
app.get('/api/bootstrap', requireAuth, (req: AuthedRequest, res) => {
  res.json(engine.getBootstrap(req.user!));
});

app.get('/api/stream', requireAuth, (req: AuthedRequest, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const initialMarket = engine.getMarket();
  const initialBoot = engine.getBootstrap(req.user!);
  const initialPayload = {
    type: 'tick',
    market: initialMarket,
    account: initialBoot.account,
    rules: getRiskRules(),
    evaluations: engine.getEvaluations(initialMarket),
    proposals: engine.listProposals(),
    positions: initialBoot.positions,
    orders: engine.listOrders(),
    signals: listSignalMessages(60),
    unreadSignals: countUnreadSignals(),
    telegramConfigured: isTelegramConfigured(),
    customIndicators: listCustomIndicators(),
    swingSignals: initialBoot.swingSignals,
    pendingSwingCount: initialBoot.pendingSwingCount,
    monthlyPrediction: initialBoot.monthlyPrediction,
  };
  res.write(`data: ${JSON.stringify(initialPayload)}\n\n`);

  const unsub = engine.subscribe((chunk) => {
    res.write(chunk);
  });

  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 15000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unsub();
  });
});

// ---- Feed Controls ----
app.post('/api/feed/mode', requireAuth, (req: AuthedRequest, res) => {
  const parsed = feedModeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid feed mode.'});
    return;
  }
  engine.feed.setMode(parsed.data.mode);
  appendAuditLog({
    category: 'FEED',
    severity: 'INFO',
    actor: req.user!.email,
    action: 'FEED_MODE_CHANGED',
    details: `Feed switched to ${parsed.data.mode}.`,
  });
  res.json(engine.getBootstrap(req.user!));
});

app.post('/api/feed/regime', requireAuth, (req: AuthedRequest, res) => {
  const parsed = feedRegimeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid regime.'});
    return;
  }
  engine.feed.setRegime(parsed.data.regime as MarketRegime);
  appendAuditLog({
    category: 'FEED',
    severity: 'INFO',
    actor: req.user!.email,
    action: 'REGIME_CHANGED',
    details: `Replay regime set to ${parsed.data.regime}.`,
  });
  res.json(engine.getBootstrap(req.user!));
});

// ---- Proposals (60s TTL + 20s Fib window) ----
app.post('/api/proposals', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = instrumentBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid instrument.'});
    return;
  }
  try {
    const proposal = await engine.createProposalFromEvaluation(parsed.data.instrumentId as InstrumentId, req.user!.email);
    res.json({proposal, proposals: engine.listProposals()});
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Proposal blocked.'});
  }
});

app.post('/api/proposals/:id/approve', requireAuth, (req: AuthedRequest, res) => {
  try {
    const out = engine.approveProposal(String(req.params.id), req.user!.email);
    res.json({...out, bootstrap: engine.getBootstrap(req.user!)});
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Approval rejected.'});
  }
});

app.post('/api/proposals/:id/reject', requireAuth, (req: AuthedRequest, res) => {
  try {
    const proposal = engine.rejectProposal(String(req.params.id), req.user!.email);
    res.json({proposal, bootstrap: engine.getBootstrap(req.user!)});
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Reject failed.'});
  }
});

// ---- ScalpPro 1-Tap Paper Orders & Positions ----
app.post('/api/orders/scalp', requireAuth, (req: AuthedRequest, res) => {
  const parsed = scalpOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid ScalpPro order parameters.'});
    return;
  }
  try {
    const d = parsed.data;
    const out = engine.executePaperEntry({
      instrumentId: d.instrumentId as InstrumentId,
      symbol: d.symbol,
      side: d.side as OptionSide,
      lots: d.lots,
      entryPrice: d.entryPrice,
      stopLoss: d.stopLoss,
      target: d.target,
      trailingEnabled: d.trailingEnabled,
      proposalId: null,
      idempotencyKey: d.idempotencyKey ?? `scalp-${crypto.randomBytes(6).toString('hex')}`,
      actor: req.user!.email,
    });
    res.json({...out, bootstrap: engine.getBootstrap(req.user!)});
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Order blocked by Risk Supervisor.'});
  }
});

app.post('/api/positions/:id/close', requireAuth, (req: AuthedRequest, res) => {
  const fraction = Number(req.body?.fraction) === 0.5 ? 0.5 : 1;
  try {
    const position = engine.closePosition(String(req.params.id), fraction, req.user!.email, fraction === 0.5 ? 'PARTIAL_EXIT' : 'MANUAL_EXIT');
    res.json({position, bootstrap: engine.getBootstrap(req.user!)});
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Failed to close position.'});
  }
});

// ---- Risk Center & Dash AI Rules ----
app.post('/api/risk/rules', requireAuth, (req: AuthedRequest, res) => {
  try {
    const updated = saveRiskRules(req.body || {}, req.user!.email);
    res.json({rules: updated, bootstrap: engine.getBootstrap(req.user!)});
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Rule update rejected.'});
  }
});

app.post('/api/risk/dash-parse', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = dashRuleTextSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Enter a natural-language trading rule (3–400 chars).'});
    return;
  }
  const result = await parseDashNaturalLanguageRule(parsed.data.text);
  res.json(result);
});

app.post('/api/risk/dash-apply', requireAuth, (req: AuthedRequest, res) => {
  const {naturalText, patch, constraintJson} = req.body || {};
  if (typeof naturalText !== 'string' || !naturalText.trim()) {
    res.status(400).json({error: 'Missing natural-language rule text.'});
    return;
  }
  const current = getRiskRules();
  const newCustom = {
    id: `rule-${crypto.randomBytes(3).toString('hex')}`,
    naturalText: naturalText.trim().slice(0, 300),
    jsonConstraint: typeof constraintJson === 'object' && constraintJson !== null ? constraintJson : {},
    active: true,
    createdAt: Date.now(),
  };
  const updated = saveRiskRules(
    {
      ...(typeof patch === 'object' && patch !== null ? patch : {}),
      customRules: [newCustom, ...current.customRules].slice(0, 20),
    },
    req.user!.email,
  );
  res.json({rules: updated, bootstrap: engine.getBootstrap(req.user!)});
});

app.post('/api/risk/kill-switch', requireAuth, (req: AuthedRequest, res) => {
  const active = Boolean(req.body?.active);
  if (active) {
    const out = engine.triggerEmergencyKillSwitch(req.user!.email);
    res.json({active: true, closedCount: out.closedCount, bootstrap: engine.getBootstrap(req.user!)});
  } else {
    setKillSwitch(false, req.user!.email);
    res.json({active: false, closedCount: 0, bootstrap: engine.getBootstrap(req.user!)});
  }
});

app.post('/api/risk/reset-session', requireAuth, (req: AuthedRequest, res) => {
  resetDailySessionForTest(req.user!.email);
  res.json(engine.getBootstrap(req.user!));
});

// ---- Intelligence (Overnight & Morning Confirmation) ----
app.post('/api/intelligence/overnight', requireAuth, async (req: AuthedRequest, res) => {
  const report = await generateOvernightIntelligence(engine.getMarket(), req.user!.email);
  res.json({report, bootstrap: engine.getBootstrap(req.user!)});
});

app.post('/api/intelligence/morning-log', requireAuth, (req: AuthedRequest, res) => {
  const parsed = morningLogSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid morning confirmation log entry.'});
    return;
  }
  const rec: MorningConfirmationRecord = {
    id: `morn-${crypto.randomBytes(4).toString('hex')}`,
    date: new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10),
    ...parsed.data,
    createdAt: Date.now(),
  };
  dbRun('INSERT INTO morning_accuracy_log (id, payload_json, created_at) VALUES (?, ?, ?)', [
    rec.id,
    JSON.stringify(rec),
    rec.createdAt,
  ]);
  appendAuditLog({
    category: 'GATE',
    severity: 'INFO',
    actor: req.user!.email,
    action: 'MORNING_CONFIRMATION_LOGGED',
    details: `${rec.date}: ${rec.outcomeMatch} (${rec.predictedScenario}).`,
  });
  res.json({record: rec, morningLogs: engine.listMorningLogs()});
});

// ---- Backtesting & Learning ----
app.post('/api/backtests/run', requireAuth, (req: AuthedRequest, res) => {
  const parsed = backtestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid backtest parameters.'});
    return;
  }
  const result = runBacktest({
    instrumentId: parsed.data.instrumentId as InstrumentId,
    regimeFilter: parsed.data.regimeFilter,
    tradesSample: parsed.data.tradesSample,
    minScoreThreshold: parsed.data.minScoreThreshold,
    slippageBps: parsed.data.slippageBps,
    actor: req.user!.email,
  });
  res.json({result, bootstrap: engine.getBootstrap(req.user!)});
});

app.post('/api/learning/promote', requireAuth, (req: AuthedRequest, res) => {
  const modelId = String(req.body?.modelId || '');
  const out = promoteChallengerModel(modelId, req.user!.email);
  res.json(out);
});

app.post('/api/learning/rollback', requireAuth, (req: AuthedRequest, res) => {
  const modelId = String(req.body?.modelId || '');
  const out = rollbackToModel(modelId, req.user!.email);
  res.json(out);
});

// ---- Settings: EIA Blackout Schedule ----
app.post('/api/settings/eia-toggle', requireAuth, (req: AuthedRequest, res) => {
  const id = String(req.body?.id || '');
  const row = dbGet<{payload_json: string}>('SELECT payload_json FROM eia_blackouts WHERE id = ?', [id]);
  if (!row) {
    res.status(404).json({error: 'EIA schedule item not found.'});
    return;
  }
  const item = JSON.parse(row.payload_json) as EiaBlackoutWindow;
  item.enabled = !item.enabled;
  dbRun('UPDATE eia_blackouts SET payload_json = ? WHERE id = ?', [JSON.stringify(item), id]);
  appendAuditLog({
    category: 'SYSTEM',
    severity: 'INFO',
    actor: req.user!.email,
    action: 'EIA_WINDOW_TOGGLED',
    details: `${item.title} -> ${item.enabled ? 'ENABLED' : 'DISABLED'}.`,
  });
  res.json({eiaBlackouts: engine.listEiaBlackouts()});
});

// ---- Audit Logs & Verification ----
app.get('/api/audit/logs', requireAuth, (req, res) => {
  const limit = Number(req.query.limit || 200);
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  res.json({logs: listAuditLogs(limit, category)});
});

app.get('/api/audit/verify', requireAuth, (_req, res) => {
  res.json(verifyAuditChain());
});

app.post('/api/audit/backup', requireAuth, (req: AuthedRequest, res) => {
  const backup = createDatabaseBackup();
  appendAuditLog({
    category: 'SYSTEM',
    severity: 'INFO',
    actor: req.user!.email,
    action: 'DATABASE_BACKUP_CREATED',
    details: `Saved SQLite snapshot ${backup.backupFile} (${backup.sizeBytes} bytes).`,
  });
  res.json(backup);
});

// ---- Quick Buy Signals (In-App Message Box + Server-Side Telegram Bot Proxy) ----
const dispatchSignalSchema = z.object({
  instrumentId: z.enum(['NIFTY', 'BANKNIFTY', 'SENSEX', 'CRUDEOIL']),
  symbol: z.string().min(2).max(60),
  side: z.enum(['BUY CE', 'BUY PE', 'LONG', 'SHORT', 'EXIT', 'ALERT']),
  entryPrice: z.number().positive().nullable().optional(),
  stopLoss: z.number().positive().nullable().optional(),
  target: z.number().positive().nullable().optional(),
  score: z.number().min(0).max(100).nullable().optional(),
  probability: z.number().min(0).max(100).nullable().optional(),
  source: z.enum(['APEX_ENGINE', 'CUSTOM_INDICATOR', 'MANUAL']).default('MANUAL'),
  reason: z.string().min(2).max(320),
  sendTelegram: z.boolean().default(true),
});

app.get('/api/signals', requireAuth, (_req, res) => {
  res.json({
    signals: listSignalMessages(60),
    unreadSignals: countUnreadSignals(),
    telegramConfigured: isTelegramConfigured(),
  });
});

app.post('/api/signals/dispatch', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = dispatchSignalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid signal payload.'});
    return;
  }
  const d = parsed.data;
  const market = engine.getMarket();
  const msg = await dispatchQuickSignal({
    instrumentId: d.instrumentId as InstrumentId,
    symbol: d.symbol,
    side: d.side,
    entryPrice: d.entryPrice ?? null,
    stopLoss: d.stopLoss ?? null,
    target: d.target ?? null,
    score: d.score ?? null,
    probability: d.probability ?? null,
    source: d.source,
    reason: d.reason,
    badge: market.badge,
    sendTelegram: d.sendTelegram,
    actor: req.user!.email,
  });
  res.json({
    signal: msg,
    signals: listSignalMessages(60),
    unreadSignals: countUnreadSignals(),
    telegramConfigured: isTelegramConfigured(),
  });
});

app.post('/api/signals/mark-read', requireAuth, (_req, res) => {
  markAllSignalsRead();
  res.json({
    signals: listSignalMessages(60),
    unreadSignals: 0,
    telegramConfigured: isTelegramConfigured(),
  });
});

app.post('/api/signals/clear', requireAuth, (_req, res) => {
  clearSignalMessages();
  res.json({
    signals: [],
    unreadSignals: 0,
    telegramConfigured: isTelegramConfigured(),
  });
});

// ---- Custom Chart Indicators (Saved Persistently in SQLite) ----
const customIndicatorSchema = z.object({
  id: z.string().max(40).optional(),
  name: z.string().min(2).max(48),
  formula: z.enum(['EMA', 'SMA', 'BOLLINGER_MID', 'DONCHIAN_MID', 'SUPERTREND', 'VWAP_OFFSET']),
  period: z.number().int().min(2).max(200),
  multiplier: z.number().min(0.1).max(10).default(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#E879F9'),
  lineStyle: z.enum(['solid', 'dashed', 'dotted']).default('solid'),
  enabled: z.boolean().default(true),
  signalRule: z.enum(['NONE', 'CROSS_ABOVE_PRICE', 'CROSS_BELOW_PRICE']).default('NONE'),
});

app.get('/api/indicators', requireAuth, (_req, res) => {
  res.json({customIndicators: listCustomIndicators()});
});

app.post('/api/indicators', requireAuth, (req: AuthedRequest, res) => {
  const parsed = customIndicatorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid custom indicator settings.'});
    return;
  }
  const saved = saveCustomIndicator(parsed.data, req.user!.email);
  res.json({indicator: saved, customIndicators: listCustomIndicators()});
});

app.delete('/api/indicators/:id', requireAuth, (req: AuthedRequest, res) => {
  deleteCustomIndicator(String(req.params.id), req.user!.email);
  res.json({customIndicators: listCustomIndicators()});
});

// ---- Automated Swing Stock Alerts & AI Monthly Profit Prediction ----
app.get('/api/swing', requireAuth, (req: AuthedRequest, res) => {
  const boot = engine.getBootstrap(req.user!);
  const swingSignals = listSwingSignals();
  const monthlyPrediction =
    getLatestMonthlyPrediction() ??
    buildDeterministicMonthlyPrediction(boot.account, swingSignals, listBacktests(), boot.market.badge);
  res.json({
    swingSignals,
    pendingSwingCount: countPendingSwingSignals(),
    monthlyPrediction,
  });
});

app.post('/api/swing/generate', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const market = engine.getMarket();
    const symbol = typeof req.body?.symbol === 'string' ? req.body.symbol.toUpperCase() : undefined;
    const sendTelegram = req.body?.sendTelegram !== false;
    const signal = await generateSwingSignal(req.user!.email, market.badge, {symbol, sendTelegram});
    const boot = engine.getBootstrap(req.user!);
    res.json({
      signal,
      swingSignals: boot.swingSignals,
      pendingSwingCount: boot.pendingSwingCount,
      signals: boot.signals,
      unreadSignals: boot.unreadSignals,
      monthlyPrediction: boot.monthlyPrediction,
    });
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Failed to generate swing alert.'});
  }
});

app.post('/api/swing/:id/approve', requireAuth, (req: AuthedRequest, res) => {
  try {
    const bootBefore = engine.getBootstrap(req.user!);
    const qty = typeof req.body?.qty === 'number' && req.body.qty >= 1 ? Math.round(req.body.qty) : undefined;
    const out = approveSwingSignal(String(req.params.id), req.user!.email, {
      qty,
      killSwitchActive: bootBefore.account.killSwitchActive,
    });
    const bootstrap = engine.getBootstrap(req.user!);
    res.json({...out, bootstrap});
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Swing order approval blocked.'});
  }
});

app.post('/api/swing/:id/dismiss', requireAuth, (req: AuthedRequest, res) => {
  try {
    const signal = dismissSwingSignal(String(req.params.id), req.user!.email);
    res.json({signal, bootstrap: engine.getBootstrap(req.user!)});
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Could not dismiss swing alert.'});
  }
});

app.post('/api/swing/:id/close', requireAuth, (req: AuthedRequest, res) => {
  try {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 60) : 'MANUAL_SWING_EXIT';
    const out = closeSwingSignal(String(req.params.id), req.user!.email, reason);
    res.json({...out, bootstrap: engine.getBootstrap(req.user!)});
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Failed to close swing holding.'});
  }
});

app.post('/api/swing/prediction', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const boot = engine.getBootstrap(req.user!);
    const monthlyPrediction = await generateMonthlyProfitPrediction(
      boot.account,
      boot.swingSignals,
      listBacktests(),
      boot.market.badge,
      req.user!.email,
    );
    res.json({monthlyPrediction});
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Failed to refresh monthly profit prediction.'});
  }
});

// ---- Python 3.11 Quant Backend Proxy Routes (localhost-only child process) ----
app.get('/api/python/health', requireAuth, async (_req, res) => {
  const health = await probePythonHealth();
  if (!health) {
    res.status(503).json({...getPythonStatus(), status: 'unavailable'});
    return;
  }
  res.json(health);
});

app.get('/api/python/analytics', requireAuth, async (_req, res) => {
  try {
    const data = await fetchPythonJson('/py/analytics');
    res.json(data);
  } catch (err) {
    res.status(503).json({error: err instanceof Error ? err.message : 'Python backend unavailable.'});
  }
});

app.post('/api/python/swing/predict', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const boot = engine.getBootstrap(req.user!);
    const data = await fetchPythonJson('/py/swing/predict', {
      method: 'POST',
      body: {badge: boot.market.badge},
    });
    res.json(data);
  } catch (err) {
    res.status(503).json({error: err instanceof Error ? err.message : 'Python backend unavailable.'});
  }
});

app.post('/api/python/indicators/compute', requireAuth, async (req, res) => {
  try {
    const data = await fetchPythonJson('/py/indicators/compute', {
      method: 'POST',
      body: req.body || {},
    });
    res.json(data);
  } catch (err) {
    res.status(503).json({error: err instanceof Error ? err.message : 'Python backend unavailable.'});
  }
});

app.get('/api/python/audit/verify', requireAuth, async (_req, res) => {
  try {
    const data = await fetchPythonJson('/py/audit/verify');
    res.json(data);
  } catch (err) {
    res.status(503).json({error: err instanceof Error ? err.message : 'Python backend unavailable.'});
  }
});

// ---- Ask Apex AI Assistant (Server-side Gemini Interactions API; zero keys in frontend) ----
const askApexSchema = z.object({
  prompt: z.string().min(2).max(1200),
  mode: z.string().max(40).optional(),
  snapshot: z.record(z.string(), z.unknown()),
});

app.post('/api/ask-apex', async (req: Request, res: Response) => {
  const parsed = askApexSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Please enter a valid question (2–1200 characters).'});
    return;
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error:
        'Ask Apex live AI chat is unavailable because GEMINI_API_KEY is not configured on the server. All structured tabs (Market Summary, Stock Analysis, Chain Reading, Risk Check, Trade Journal, Screener) work offline with pure calculations.',
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    });

    const systemInstruction = [
      'You are Ask Apex, a concise paper-trading assistant for Indian equity and index markets inside JARVIS APEX.',
      'Rules:',
      '1. Ground every single number, price, level, P&L, position, and statistic strictly in the provided JSON snapshot.',
      '2. Never invent live prices, FII/DII flows, news, or missing indicators. If requested data is not in the snapshot, explicitly state what is missing.',
      '3. Never promise returns, never give guaranteed predictions, and never claim you placed or can place orders automatically.',
      '4. Highlight risk management clearly (position size, missing stop-loss, expiry-day risk, daily loss limit, consecutive loss streaks).',
      '5. Keep answers short, structured, and easy to scan on a mobile screen.',
      '6. End every response with: "Not financial advice."',
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: systemInstruction,
      input: `Mode: ${parsed.data.mode ?? 'CHAT'}\nUser question: ${parsed.data.prompt}\n\nCurrent simulated app snapshot:\n${JSON.stringify(parsed.data.snapshot)}`,
      generation_config: {thinking_level: 'low'},
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({error: 'Ask Apex received an empty response from the model. Please retry.'});
      return;
    }

    const missingData = Array.isArray(parsed.data.snapshot.missingDataNotes)
      ? parsed.data.snapshot.missingDataNotes.map(String)
      : [];

    res.json({
      answer,
      dataUsed: ['Simulated market snapshot', 'Open positions', 'Risk limits', 'Trade journal stats'],
      missingData,
    });
  } catch (err) {
    console.error('Ask Apex Gemini error:', err);
    res.status(502).json({
      error: `Ask Apex AI request failed: ${err instanceof Error ? err.message : 'upstream error'}. Try again or use the structured analysis tabs.`,
    });
  }
});

// ---- Integration Status (Read-only booleans; ZERO secrets ever sent to frontend) ----
app.get('/api/integrations/status', (_req: Request, res: Response) => {
  const upstoxToken = (process.env.UPSTOX_ACCESS_TOKEN || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  res.json({
    upstoxConfigured: upstoxToken.length > 10,
    telegramConfigured: isTelegramConfigured(),
    geminiConfigured: geminiKey.length > 10 && geminiKey !== 'MY_GEMINI_API_KEY',
  });
});

// ---- Relay Paper Option Signal to Telegram (Server-side Bot API proxy) ----
const relaySignalSchema = z.object({
  optionSymbol: z.string().min(2).max(80),
  underlying: z.string().min(2).max(40),
  side: z.enum(['BUY', 'SELL']),
  lots: z.number().int().min(1).max(20),
  lotSize: z.number().int().min(1).max(5500),
  entryPrice: z.number().positive(),
  stopLoss: z.number().positive(),
  target: z.number().positive(),
  confidence: z.number().min(0).max(100),
  reason: z.string().min(2).max(400),
});

app.post('/api/signals/relay-telegram', async (req: Request, res: Response) => {
  const parsed = relaySignalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({status: 'FAILED', detail: 'Invalid signal payload.'});
    return;
  }
  const s = parsed.data;
  const text = [
    `[JARVIS APEX — PAPER SIGNAL]`,
    `${s.side} NOW: ${s.optionSymbol}`,
    `Underlying: ${s.underlying} | Lots: ${s.lots} (${s.lots * s.lotSize} qty)`,
    `Limit Entry: ₹${s.entryPrice.toFixed(2)}`,
    `Stop Loss: ₹${s.stopLoss.toFixed(2)}`,
    `Target (+${Math.round(s.target - s.entryPrice)} pts): ₹${s.target.toFixed(2)}`,
    `Confidence: ${s.confidence}%`,
    `Note: ${s.reason}`,
    `Not financial advice. Approve inside JARVIS APEX to place paper order.`,
  ].join('\n');

  const out = await sendTelegramMessage(text);
  res.json(out);
});

// ---- Boot Server + Vite Middleware ----
async function start(): Promise<void> {
  await initDatabase();
  appendAuditLog({
    category: 'STARTUP',
    severity: 'INFO',
    actor: 'SYSTEM',
    action: 'TERMINAL_BOOTED',
    details: 'JARVIS APEX server initialized (fail-closed UNAVAILABLE default, SQLite ledger ready, launching Python 3.11 quant backend).',
  });
  startPythonBackend();
  engine.start();

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false, ws: false, watch: null},
      appType: 'spa',
    });
    // Vite 8 still emits wsTransport.connect() inside /@vite/client when HMR is disabled in middlewareMode.
    // Skip the unused WebSocket handshake so the browser never logs "WebSocket closed without opened."
    app.use((req, res, next) => {
      if (req.url && req.url.split('?')[0] === '/@vite/client') {
        const origEnd = res.end.bind(res);
        res.end = function (chunk?: unknown, encoding?: unknown, cb?: unknown) {
          if (typeof chunk === 'string' || Buffer.isBuffer(chunk)) {
            const raw = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk;
            const patched = raw
              .replaceAll('await wsTransport.connect(handlers);', 'return;')
              .replaceAll('await wsTransport.disconnect();', 'return;')
              .replaceAll('wsTransport.send(data);', 'void data;');
            res.removeHeader('Content-Length');
            res.setHeader('Content-Length', Buffer.byteLength(patched, 'utf8'));
            const callback = typeof encoding === 'function' ? encoding : cb;
            return origEnd(patched, 'utf8', callback as (() => void) | undefined);
          }
          return origEnd(chunk as string, encoding as BufferEncoding, cb as (() => void) | undefined);
        } as typeof res.end;
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((req, res, next) => {
        if (req.path.startsWith('/api/')) return next();
        res.sendFile(path.resolve(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JARVIS APEX QUANT TERMINAL running on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
