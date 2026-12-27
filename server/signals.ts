import crypto from 'crypto';
import type {
  CustomIndicatorConfig,
  CustomIndicatorFormula,
  DataBadge,
  InstrumentId,
  SignalMessage,
} from '../src/types/terminal.js';
import {appendAuditLog} from './audit.js';
import {dbAll, dbGet, dbRun} from './db.js';

export function isTelegramConfigured(): boolean {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
  return Boolean(token && chatId);
}

export function listSignalMessages(limit = 60): SignalMessage[] {
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const rows = dbAll<{payload_json: string; is_read: number}>(
    'SELECT payload_json, is_read FROM signal_messages ORDER BY created_at DESC LIMIT ?',
    [safeLimit],
  );
  return rows.map((r) => {
    const parsed = JSON.parse(r.payload_json) as SignalMessage;
    return {...parsed, isRead: Boolean(r.is_read)};
  });
}

export function countUnreadSignals(): number {
  const row = dbGet<{cnt: number}>('SELECT COUNT(*) as cnt FROM signal_messages WHERE is_read = 0');
  return Number(row?.cnt ?? 0);
}

export function markAllSignalsRead(): void {
  dbRun('UPDATE signal_messages SET is_read = 1 WHERE is_read = 0');
}

export function clearSignalMessages(): void {
  dbRun('DELETE FROM signal_messages');
}

export async function sendTelegramMessage(text: string): Promise<{
  status: 'SENT' | 'NOT_CONFIGURED' | 'FAILED';
  detail: string;
}> {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) {
    return {
      status: 'NOT_CONFIGURED',
      detail: 'Set TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID in server secrets to mirror alerts to Telegram.',
    };
  }
  try {
    const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return {status: 'FAILED', detail: `Telegram API returned HTTP ${res.status}.`};
    }
    return {status: 'SENT', detail: 'Delivered to configured Telegram chat.'};
  } catch (err) {
    return {
      status: 'FAILED',
      detail: err instanceof Error ? err.message : 'Telegram request timed out.',
    };
  }
}

export interface DispatchSignalInput {
  instrumentId: InstrumentId;
  symbol: string;
  side: SignalMessage['side'];
  entryPrice: number | null;
  stopLoss: number | null;
  target: number | null;
  score: number | null;
  probability: number | null;
  source: SignalMessage['source'];
  reason: string;
  badge: DataBadge;
  sendTelegram?: boolean;
  actor: string;
}

export async function dispatchQuickSignal(input: DispatchSignalInput): Promise<SignalMessage> {
  const createdAt = Date.now();
  const id = `sig-${crypto.randomBytes(5).toString('hex')}`;

  const lines = [
    `[JARVIS APEX] ${input.side} — ${input.symbol}`,
    `Source: ${input.source} | Feed: ${input.badge}`,
    input.entryPrice !== null ? `Entry: ₹${input.entryPrice.toFixed(2)}` : null,
    input.stopLoss !== null ? `SL: ₹${input.stopLoss.toFixed(2)}` : null,
    input.target !== null ? `Target: ₹${input.target.toFixed(2)}` : null,
    input.score !== null ? `Score: ${input.score}/100${input.probability !== null ? ` (${input.probability}%)` : ''}` : null,
    `Note: ${input.reason}`,
  ].filter(Boolean);

  let telegramStatus: SignalMessage['telegramStatus'] = 'SKIPPED';
  let telegramDetail = 'In-app message box only.';

  if (input.sendTelegram !== false) {
    const tg = await sendTelegramMessage(lines.join('\n'));
    telegramStatus = tg.status;
    telegramDetail = tg.detail;
  }

  const msg: SignalMessage = {
    id,
    instrumentId: input.instrumentId,
    symbol: input.symbol,
    side: input.side,
    entryPrice: input.entryPrice,
    stopLoss: input.stopLoss,
    target: input.target,
    score: input.score,
    probability: input.probability,
    source: input.source,
    reason: input.reason,
    badge: input.badge,
    telegramStatus,
    telegramDetail,
    isRead: false,
    createdAt,
  };

  dbRun(
    'INSERT INTO signal_messages (id, payload_json, is_read, created_at) VALUES (?, ?, 0, ?)',
    [msg.id, JSON.stringify(msg), createdAt],
  );

  // Trim old signals beyond 150 rows
  dbRun(
    'DELETE FROM signal_messages WHERE id NOT IN (SELECT id FROM signal_messages ORDER BY created_at DESC LIMIT 150)',
  );

  appendAuditLog({
    category: 'AI',
    severity: 'INFO',
    actor: input.actor,
    action: 'QUICK_SIGNAL_DISPATCHED',
    details: `${input.side} ${input.symbol} [${input.source}] -> Telegram: ${telegramStatus}.`,
  });

  return msg;
}

export function listCustomIndicators(): CustomIndicatorConfig[] {
  const rows = dbAll<{payload_json: string}>(
    'SELECT payload_json FROM custom_indicators ORDER BY created_at ASC',
  );
  return rows.map((r) => JSON.parse(r.payload_json) as CustomIndicatorConfig);
}

export interface SaveIndicatorInput {
  id?: string;
  name: string;
  formula: CustomIndicatorFormula;
  period: number;
  multiplier: number;
  color: string;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  enabled: boolean;
  signalRule: 'NONE' | 'CROSS_ABOVE_PRICE' | 'CROSS_BELOW_PRICE';
}

export function saveCustomIndicator(input: SaveIndicatorInput, actor: string): CustomIndicatorConfig {
  const id = input.id && /^ind-[a-z0-9-]+$/i.test(input.id)
    ? input.id
    : `ind-${crypto.randomBytes(4).toString('hex')}`;
  const cleanPeriod = Math.max(2, Math.min(200, Math.round(input.period)));
  const cleanMult = Math.max(0.1, Math.min(10, Number(input.multiplier) || 1));
  const cleanColor = /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color : '#E879F9';

  const existing = dbGet<{created_at: number}>('SELECT created_at FROM custom_indicators WHERE id = ?', [id]);
  const record: CustomIndicatorConfig = {
    id,
    name: input.name.trim().slice(0, 48),
    formula: input.formula,
    period: cleanPeriod,
    multiplier: cleanMult,
    color: cleanColor,
    lineStyle: input.lineStyle,
    enabled: input.enabled,
    signalRule: input.signalRule,
    createdAt: existing?.created_at ?? Date.now(),
  };

  if (existing) {
    dbRun('UPDATE custom_indicators SET payload_json = ? WHERE id = ?', [JSON.stringify(record), id]);
  } else {
    dbRun('INSERT INTO custom_indicators (id, payload_json, created_at) VALUES (?, ?, ?)', [
      record.id,
      JSON.stringify(record),
      record.createdAt,
    ]);
  }

  appendAuditLog({
    category: 'SYSTEM',
    severity: 'INFO',
    actor,
    action: existing ? 'CUSTOM_INDICATOR_UPDATED' : 'CUSTOM_INDICATOR_CREATED',
    details: `${record.name} (${record.formula} ${record.period}x${record.multiplier}, enabled=${record.enabled}).`,
  });

  return record;
}

export function deleteCustomIndicator(id: string, actor: string): void {
  dbRun('DELETE FROM custom_indicators WHERE id = ?', [id]);
  appendAuditLog({
    category: 'SYSTEM',
    severity: 'INFO',
    actor,
    action: 'CUSTOM_INDICATOR_DELETED',
    details: `Removed custom indicator ${id}.`,
  });
}
