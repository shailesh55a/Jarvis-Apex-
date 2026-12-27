import type {ModelVersion} from '../src/types/terminal.js';
import {appendAuditLog} from './audit.js';
import {dbAll, dbRun} from './db.js';

export function listModels(): ModelVersion[] {
  const rows = dbAll<{payload_json: string}>('SELECT payload_json FROM model_registry ORDER BY updated_at DESC');
  return rows.map((r) => JSON.parse(r.payload_json) as ModelVersion);
}

export function promoteChallengerModel(modelId: string, actor: string): {ok: boolean; reason: string; models: ModelVersion[]} {
  const models = listModels();
  const target = models.find((m) => m.id === modelId);
  const champion = models.find((m) => m.role === 'CHAMPION');

  if (!target) return {ok: false, reason: 'Model not found.', models};
  if (target.role === 'CHAMPION') return {ok: false, reason: 'Model is already Champion.', models};

  // Multi-metric statistical promotion guard (never win rate alone!)
  const reasons: string[] = [];
  if (target.driftAlert) reasons.push('Active drift alert blocks promotion.');
  if (target.sampleTrades < 50) reasons.push(`Insufficient sample size (${target.sampleTrades} < 50).`);
  if (champion && target.expectancy < champion.expectancy) reasons.push(`Expectancy ₹${target.expectancy} trails Champion ₹${champion.expectancy}.`);
  if (champion && target.profitFactor < champion.profitFactor) reasons.push(`Profit Factor ${target.profitFactor} trails Champion ${champion.profitFactor}.`);
  if (champion && target.maxDrawdown > champion.maxDrawdown * 1.05) reasons.push(`Max drawdown ₹${target.maxDrawdown} exceeds Champion budget.`);
  if (champion && target.brierScore > champion.brierScore) reasons.push(`Calibration Brier ${target.brierScore} worse than Champion ${champion.brierScore}.`);

  if (reasons.length > 0) {
    appendAuditLog({
      category: 'MODEL',
      severity: 'WARN',
      actor,
      action: 'MODEL_PROMOTION_BLOCKED',
      details: `${target.name}: ${reasons.join(' ')}`,
    });
    return {ok: false, reason: reasons.join(' '), models};
  }

  const now = Date.now();
  for (const m of models) {
    if (m.id === target.id) {
      const promoted: ModelVersion = {
        ...m,
        role: 'CHAMPION',
        statusNote: `Promoted over ${champion?.name ?? 'prior baseline'} on Expectancy, PF, Drawdown & Calibration.`,
        updatedAt: now,
      };
      dbRun('UPDATE model_registry SET payload_json = ?, role = ?, updated_at = ? WHERE id = ?', [
        JSON.stringify(promoted),
        promoted.role,
        now,
        promoted.id,
      ]);
    } else if (m.role === 'CHAMPION') {
      const demoted: ModelVersion = {
        ...m,
        role: 'CHALLENGER',
        statusNote: 'Previous Champion kept ready for 1-click rollback.',
        updatedAt: now,
      };
      dbRun('UPDATE model_registry SET payload_json = ?, role = ?, updated_at = ? WHERE id = ?', [
        JSON.stringify(demoted),
        demoted.role,
        now,
        demoted.id,
      ]);
    }
  }

  appendAuditLog({
    category: 'MODEL',
    severity: 'INFO',
    actor,
    action: 'MODEL_PROMOTED',
    details: `${target.name} promoted to CHAMPION (Expectancy ₹${target.expectancy}, PF ${target.profitFactor}, Brier ${target.brierScore}).`,
  });

  return {ok: true, reason: `${target.name} promoted to CHAMPION.`, models: listModels()};
}

export function rollbackToModel(modelId: string, actor: string): {ok: boolean; reason: string; models: ModelVersion[]} {
  const models = listModels();
  const target = models.find((m) => m.id === modelId);
  if (!target) return {ok: false, reason: 'Model not found.', models};
  const now = Date.now();

  for (const m of models) {
    if (m.id === target.id) {
      const restored: ModelVersion = {
        ...m,
        role: 'CHAMPION',
        driftAlert: false,
        statusNote: 'Restored via 1-click operator rollback.',
        updatedAt: now,
      };
      dbRun('UPDATE model_registry SET payload_json = ?, role = ?, updated_at = ? WHERE id = ?', [
        JSON.stringify(restored),
        restored.role,
        now,
        restored.id,
      ]);
    } else if (m.role === 'CHAMPION') {
      const parked: ModelVersion = {
        ...m,
        role: 'SHADOW',
        statusNote: 'Parked in Shadow mode following rollback.',
        updatedAt: now,
      };
      dbRun('UPDATE model_registry SET payload_json = ?, role = ?, updated_at = ? WHERE id = ?', [
        JSON.stringify(parked),
        parked.role,
        now,
        parked.id,
      ]);
    }
  }

  appendAuditLog({
    category: 'MODEL',
    severity: 'WARN',
    actor,
    action: 'MODEL_ROLLBACK',
    details: `Rolled back active CHAMPION to ${target.name}.`,
  });

  return {ok: true, reason: `Rolled back to ${target.name}.`, models: listModels()};
}
