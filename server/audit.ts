import crypto from 'crypto';
import type {AuditLogEntry} from '../src/types/terminal.js';
import {dbAll, dbGet, dbRun} from './db.js';

const GENESIS_HASH = '0'.repeat(64);

function computeRowHash(
  prevHash: string,
  timestamp: string,
  category: string,
  severity: string,
  actor: string,
  action: string,
  details: string,
): string {
  const payload = `${prevHash}|${timestamp}|${category}|${severity}|${actor}|${action}|${details}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function appendAuditLog(entry: {
  category: AuditLogEntry['category'];
  severity: AuditLogEntry['severity'];
  actor: string;
  action: string;
  details: string;
}): AuditLogEntry {
  const last = dbGet<{row_hash: string}>('SELECT row_hash FROM audit_logs ORDER BY id DESC LIMIT 1');
  const prevHash = last?.row_hash ?? GENESIS_HASH;
  const timestamp = new Date().toISOString();
  const safeDetails = entry.details.slice(0, 1200);
  const rowHash = computeRowHash(
    prevHash,
    timestamp,
    entry.category,
    entry.severity,
    entry.actor,
    entry.action,
    safeDetails,
  );

  dbRun(
    `INSERT INTO audit_logs (timestamp, category, severity, actor, action, details, prev_hash, row_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [timestamp, entry.category, entry.severity, entry.actor, entry.action, safeDetails, prevHash, rowHash],
  );

  const inserted = dbGet<{id: number}>('SELECT id FROM audit_logs ORDER BY id DESC LIMIT 1');
  return {
    id: inserted?.id ?? 0,
    timestamp,
    category: entry.category,
    severity: entry.severity,
    actor: entry.actor,
    action: entry.action,
    details: safeDetails,
    prevHash,
    rowHash,
  };
}

export function listAuditLogs(limit = 200, category?: string): AuditLogEntry[] {
  const safeLimit = Math.min(Math.max(Number(limit) || 200, 1), 1000);
  const rows = category && category !== 'ALL'
    ? dbAll<{
        id: number;
        timestamp: string;
        category: AuditLogEntry['category'];
        severity: AuditLogEntry['severity'];
        actor: string;
        action: string;
        details: string;
        prev_hash: string;
        row_hash: string;
      }>('SELECT * FROM audit_logs WHERE category = ? ORDER BY id DESC LIMIT ?', [category, safeLimit])
    : dbAll<{
        id: number;
        timestamp: string;
        category: AuditLogEntry['category'];
        severity: AuditLogEntry['severity'];
        actor: string;
        action: string;
        details: string;
        prev_hash: string;
        row_hash: string;
      }>('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?', [safeLimit]);

  return rows.map((r) => ({
    id: r.id,
    timestamp: r.timestamp,
    category: r.category,
    severity: r.severity,
    actor: r.actor,
    action: r.action,
    details: r.details,
    prevHash: r.prev_hash,
    rowHash: r.row_hash,
  }));
}

export function verifyAuditChain(): {
  valid: boolean;
  totalRows: number;
  brokenAtId: number | null;
  checkedAt: string;
} {
  const rows = dbAll<{
    id: number;
    timestamp: string;
    category: string;
    severity: string;
    actor: string;
    action: string;
    details: string;
    prev_hash: string;
    row_hash: string;
  }>('SELECT * FROM audit_logs ORDER BY id ASC');

  let expectedPrev = GENESIS_HASH;
  for (const row of rows) {
    if (row.prev_hash !== expectedPrev) {
      return {valid: false, totalRows: rows.length, brokenAtId: row.id, checkedAt: new Date().toISOString()};
    }
    const recomputed = computeRowHash(
      row.prev_hash,
      row.timestamp,
      row.category,
      row.severity,
      row.actor,
      row.action,
      row.details,
    );
    if (recomputed !== row.row_hash) {
      return {valid: false, totalRows: rows.length, brokenAtId: row.id, checkedAt: new Date().toISOString()};
    }
    expectedPrev = row.row_hash;
  }

  return {valid: true, totalRows: rows.length, brokenAtId: null, checkedAt: new Date().toISOString()};
}
