import {GoogleGenAI} from '@google/genai';
import crypto from 'crypto';
import type {AIExplanation, ApexEvaluation, MarketOverview, OvernightReport, RiskRulesConfig} from '../src/types/terminal.js';
import {appendAuditLog} from './audit.js';
import {dbRun} from './db.js';
import {HARD_RISK_CEILINGS} from './riskSupervisor.js';

const PROMPT_VERSION = 'jarvis-apex-v2.1';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });
}

export function isGeminiConfigured(): boolean {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  return apiKey.length > 10 && apiKey !== 'MY_GEMINI_API_KEY';
}

function logAiCall(provider: string, task: string, latencyMs: number, validated: boolean): void {
  dbRun(
    'INSERT INTO ai_call_logs (created_at, provider, prompt_version, task, latency_ms, validated) VALUES (?, ?, ?, ?, ?, ?)',
    [Date.now(), provider, PROMPT_VERSION, task, latencyMs, validated ? 1 : 0],
  );
}

function buildDeterministicExplanation(evaluation: ApexEvaluation, market: MarketOverview): AIExplanation {
  const passed = evaluation.gates.filter((g) => g.status === 'PASS').map((g) => `G${g.gateNumber} ${g.name}`);
  const failed = evaluation.gates.filter((g) => g.status === 'FAIL').map((g) => `G${g.gateNumber} ${g.name}`);
  const missing = evaluation.gates.filter((g) => g.status === 'DATA_UNAVAILABLE').map((g) => `G${g.gateNumber} ${g.name}`);
  const snap = market.instruments[evaluation.instrumentId];

  return {
    provider: 'deterministic-fallback',
    detected: `${evaluation.instrumentId} · ${market.regime} · ${evaluation.direction} bias (Score ${evaluation.strategyScore}/100, Prob ${evaluation.calibratedProbability}%)`,
    directionalRationale:
      evaluation.eligibleForProposal
        ? `All mandatory gates aligned for ${evaluation.recommendedSide} setup with Fib 38.2% limit trigger at ${evaluation.fibEntryPrice} and R:R ${evaluation.riskReward}:1.`
        : `Fail-closed hold: ${evaluation.blockReasons[0] ?? 'Conditions below threshold.'}`,
    supportingIndicators: passed.slice(0, 6),
    disagreeingIndicators: failed.slice(0, 5),
    invalidationTriggers: [
      snap.vwap !== null ? `Spot reclaiming ${evaluation.direction === 'BULLISH' ? 'below' : 'above'} VWAP (${snap.vwap})` : 'Feed disconnect or >8s stale tick',
      'Spread widening above 0.15% or Level-2 bid/ask imbalance collapsing below 1.3x',
      'Realized daily loss hitting -₹2,200 or Kill Switch activation',
    ],
    missingData: missing,
    recommendation: evaluation.eligibleForProposal ? 'TRADE' : 'NO TRADE',
    latencyMs: 2,
    promptVersion: PROMPT_VERSION,
    validated: true,
    createdAt: Date.now(),
  };
}

export async function generateSetupExplanation(
  evaluation: ApexEvaluation,
  market: MarketOverview,
): Promise<AIExplanation> {
  const client = getGeminiClient();
  const started = Date.now();

  if (!client) {
    const fallback = buildDeterministicExplanation(evaluation, market);
    logAiCall(fallback.provider, 'setup_explanation', fallback.latencyMs, true);
    return fallback;
  }

  try {
    const payload = {
      instrument: evaluation.instrumentId,
      regime: market.regime,
      badge: market.badge,
      direction: evaluation.direction,
      score: evaluation.strategyScore,
      probability: evaluation.calibratedProbability,
      eligible: evaluation.eligibleForProposal,
      blockReasons: evaluation.blockReasons,
      gates: evaluation.gates.map((g) => ({
        n: g.gateNumber,
        name: g.name,
        status: g.status,
        observed: g.observedValue,
      })),
    };

    const interaction = await client.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'You are the JARVIS APEX deterministic-quant explainer. Never invent prices, indicators, or override gate failures. Return concise, factual trading rationale strictly grounded in the JSON input.',
      input: JSON.stringify(payload),
      generation_config: {thinking_level: 'low'},
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            detected: {type: 'string'},
            directionalRationale: {type: 'string'},
            supportingIndicators: {type: 'array', items: {type: 'string'}},
            disagreeingIndicators: {type: 'array', items: {type: 'string'}},
            invalidationTriggers: {type: 'array', items: {type: 'string'}},
            missingData: {type: 'array', items: {type: 'string'}},
            recommendation: {type: 'string', enum: ['TRADE', 'NO TRADE']},
          },
          required: [
            'detected',
            'directionalRationale',
            'supportingIndicators',
            'disagreeingIndicators',
            'invalidationTriggers',
            'missingData',
            'recommendation',
          ],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(raw) as Partial<AIExplanation>;
    const latencyMs = Date.now() - started;

    // Enforce strict separation: LLM cannot turn a blocked evaluation into TRADE
    const safeRec: 'TRADE' | 'NO TRADE' = evaluation.eligibleForProposal && parsed.recommendation === 'TRADE'
      ? 'TRADE'
      : 'NO TRADE';

    const result: AIExplanation = {
      provider: 'gemini-helium',
      detected: parsed.detected || `${evaluation.instrumentId} ${evaluation.direction}`,
      directionalRationale: parsed.directionalRationale || 'No rationale returned.',
      supportingIndicators: Array.isArray(parsed.supportingIndicators) ? parsed.supportingIndicators.slice(0, 6) : [],
      disagreeingIndicators: Array.isArray(parsed.disagreeingIndicators) ? parsed.disagreeingIndicators.slice(0, 6) : [],
      invalidationTriggers: Array.isArray(parsed.invalidationTriggers) ? parsed.invalidationTriggers.slice(0, 5) : [],
      missingData: Array.isArray(parsed.missingData) ? parsed.missingData.slice(0, 5) : [],
      recommendation: safeRec,
      latencyMs,
      promptVersion: PROMPT_VERSION,
      validated: true,
      createdAt: Date.now(),
    };
    logAiCall(result.provider, 'setup_explanation', latencyMs, true);
    return result;
  } catch (err) {
    console.warn('Gemini explanation error, using deterministic fallback:', err);
    const fallback = buildDeterministicExplanation(evaluation, market);
    fallback.latencyMs = Date.now() - started;
    logAiCall(fallback.provider, 'setup_explanation_fallback', fallback.latencyMs, true);
    return fallback;
  }
}

export interface DashRuleParseResult {
  provider: 'gemini-helium' | 'deterministic-fallback';
  summary: string;
  patch: Partial<RiskRulesConfig>;
  rejectedAttempts: string[];
  constraintJson: Record<string, unknown>;
}

function deterministicParseDashRule(text: string): DashRuleParseResult {
  const lower = text.toLowerCase();
  const patch: Partial<RiskRulesConfig> = {};
  const rejectedAttempts: string[] = [];
  const constraintJson: Record<string, unknown> = {sourceText: text};

  // Max trades
  const tradesMatch = lower.match(/(?:max|limit|only|stop after)\s*(\d+)\s*trades?/);
  if (tradesMatch) {
    const val = Number(tradesMatch[1]);
    if (val > HARD_RISK_CEILINGS.MAX_TRADES_PER_DAY) {
      rejectedAttempts.push(`Requested ${val} trades/day exceeds hard ceiling of ${HARD_RISK_CEILINGS.MAX_TRADES_PER_DAY}. Clamped to ${HARD_RISK_CEILINGS.MAX_TRADES_PER_DAY}.`);
      patch.maxTradesPerDay = HARD_RISK_CEILINGS.MAX_TRADES_PER_DAY;
    } else if (val >= 1) {
      patch.maxTradesPerDay = val;
    }
    constraintJson.maxTradesPerDay = patch.maxTradesPerDay;
  }

  // Max risk per trade
  const riskMatch = lower.match(/risk\s*(?:per trade)?\s*(?:at|to|below|under|max|<=)?\s*(?:₹|rs\.?|inr)?\s*(\d{2,5})/);
  if (riskMatch) {
    const val = Number(riskMatch[1]);
    if (val > HARD_RISK_CEILINGS.MAX_RISK_PER_TRADE) {
      rejectedAttempts.push(`Requested ₹${val} risk/trade exceeds hard ceiling ₹${HARD_RISK_CEILINGS.MAX_RISK_PER_TRADE}. Clamped to ₹${HARD_RISK_CEILINGS.MAX_RISK_PER_TRADE}.`);
      patch.maxRiskPerTrade = HARD_RISK_CEILINGS.MAX_RISK_PER_TRADE;
    } else if (val >= 100) {
      patch.maxRiskPerTrade = val;
    }
    constraintJson.maxRiskPerTrade = patch.maxRiskPerTrade;
  }

  // Daily loss
  const lossMatch = lower.match(/(?:daily loss|max loss|loss limit)\s*(?:at|to|below|under|max|<=)?\s*(?:₹|rs\.?|inr)?\s*(\d{3,5})/);
  if (lossMatch) {
    const val = Number(lossMatch[1]);
    if (val > HARD_RISK_CEILINGS.MAX_DAILY_LOSS) {
      rejectedAttempts.push(`Requested ₹${val} daily loss exceeds hard ceiling ₹${HARD_RISK_CEILINGS.MAX_DAILY_LOSS}. Clamped to ₹${HARD_RISK_CEILINGS.MAX_DAILY_LOSS}.`);
      patch.maxDailyLoss = HARD_RISK_CEILINGS.MAX_DAILY_LOSS;
    } else if (val >= 500) {
      patch.maxDailyLoss = val;
    }
    constraintJson.maxDailyLoss = patch.maxDailyLoss;
  }

  // Daily profit target
  const profitMatch = lower.match(/(?:profit target|profit lock|lock profit|stop after profit)\s*(?:at|of)?\s*(?:₹|rs\.?|inr)?\s*(\d{3,5})/);
  if (profitMatch) {
    patch.dailyProfitTarget = Math.max(500, Number(profitMatch[1]));
    constraintJson.dailyProfitTarget = patch.dailyProfitTarget;
  }

  // ADX threshold
  const adxMatch = lower.match(/adx\s*(?:above|>=|>|min|minimum)?\s*(\d{2})/);
  if (adxMatch) {
    patch.minAdx = Math.min(50, Math.max(10, Number(adxMatch[1])));
    constraintJson.minAdx = patch.minAdx;
  }

  // Strategy score
  const scoreMatch = lower.match(/score\s*(?:above|>=|>|min|minimum)?\s*(\d{2})/);
  if (scoreMatch) {
    patch.minStrategyScore = Math.min(99, Math.max(60, Number(scoreMatch[1])));
    constraintJson.minStrategyScore = patch.minStrategyScore;
  }

  // Spread
  const spreadMatch = lower.match(/spread\s*(?:below|<=|<|max|under)?\s*(0?\.\d+)/);
  if (spreadMatch) {
    patch.maxSpreadPct = Math.min(1, Math.max(0.05, Number(spreadMatch[1])));
    constraintJson.maxSpreadPct = patch.maxSpreadPct;
  }

  // EIA blackout toggle
  if (lower.includes('eia') && (lower.includes('block') || lower.includes('enable') || lower.includes('enforce'))) {
    patch.eiaBlackoutEnabled = true;
    constraintJson.eiaBlackoutEnabled = true;
  }

  // Capital cap
  const capMatch = lower.match(/(?:capital|allocation|margin)\s*(?:per trade)?\s*(?:at|to|below|under|max|<=)?\s*(?:₹|rs\.?|inr)?\s*(\d{4,6})/);
  if (capMatch) {
    const val = Number(capMatch[1]);
    if (val > HARD_RISK_CEILINGS.MAX_CAPITAL_PER_TRADE) {
      rejectedAttempts.push(`Requested ₹${val} capital/trade exceeds hard ceiling ₹${HARD_RISK_CEILINGS.MAX_CAPITAL_PER_TRADE}. Clamped.`);
      patch.maxCapitalPerTrade = HARD_RISK_CEILINGS.MAX_CAPITAL_PER_TRADE;
    } else if (val >= 5000) {
      patch.maxCapitalPerTrade = val;
    }
    constraintJson.maxCapitalPerTrade = patch.maxCapitalPerTrade;
  }

  if (lower.includes('stop') && lower.includes('loss') && lower.includes('1 loss')) {
    patch.consecutiveLossCap = 1;
    constraintJson.consecutiveLossCap = 1;
  }

  const keys = Object.keys(patch);
  return {
    provider: 'deterministic-fallback',
    summary: keys.length > 0
      ? `Validated ${keys.length} deterministic constraint(s): ${keys.join(', ')}.`
      : 'No numeric limit changed; stored as a natural-language advisory rule.',
    patch,
    rejectedAttempts,
    constraintJson,
  };
}

export async function parseDashNaturalLanguageRule(text: string): Promise<DashRuleParseResult> {
  const cleanText = text.trim().slice(0, 400);
  const client = getGeminiClient();
  const started = Date.now();

  if (!client) {
    const res = deterministicParseDashRule(cleanText);
    logAiCall(res.provider, 'dash_rule_parse', Date.now() - started, true);
    return res;
  }

  try {
    const interaction = await client.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'Convert the user\'s trading guardrail sentence into validated JSON risk constraints. Hard ceilings: maxTradesPerDay <= 3, maxRiskPerTrade <= 500, maxDailyLoss <= 2200, maxOpenPositions <= 2, maxCapitalPerTrade <= 25000. If user asks to exceed a ceiling, clamp it and list the warning in rejectedAttempts.',
      input: cleanText,
      generation_config: {thinking_level: 'low'},
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: {type: 'string'},
            maxTradesPerDay: {type: 'integer'},
            maxRiskPerTrade: {type: 'number'},
            maxDailyLoss: {type: 'number'},
            maxCapitalPerTrade: {type: 'number'},
            dailyProfitTarget: {type: 'number'},
            consecutiveLossCap: {type: 'integer'},
            minAdx: {type: 'number'},
            minStrategyScore: {type: 'number'},
            maxSpreadPct: {type: 'number'},
            eiaBlackoutEnabled: {type: 'boolean'},
            rejectedAttempts: {type: 'array', items: {type: 'string'}},
          },
          required: ['summary', 'rejectedAttempts'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Record<string, unknown>;
    const patch: Partial<RiskRulesConfig> = {};
    const rejected: string[] = Array.isArray(parsed.rejectedAttempts) ? parsed.rejectedAttempts.map(String) : [];

    if (typeof parsed.maxTradesPerDay === 'number') {
      if (parsed.maxTradesPerDay > HARD_RISK_CEILINGS.MAX_TRADES_PER_DAY) {
        rejected.push(`Hard ceiling enforced: maxTradesPerDay clamped to ${HARD_RISK_CEILINGS.MAX_TRADES_PER_DAY}.`);
      }
      patch.maxTradesPerDay = Math.min(HARD_RISK_CEILINGS.MAX_TRADES_PER_DAY, Math.max(1, Math.round(parsed.maxTradesPerDay)));
    }
    if (typeof parsed.maxRiskPerTrade === 'number') {
      if (parsed.maxRiskPerTrade > HARD_RISK_CEILINGS.MAX_RISK_PER_TRADE) {
        rejected.push(`Hard ceiling enforced: maxRiskPerTrade clamped to ₹${HARD_RISK_CEILINGS.MAX_RISK_PER_TRADE}.`);
      }
      patch.maxRiskPerTrade = Math.min(HARD_RISK_CEILINGS.MAX_RISK_PER_TRADE, Math.max(100, Math.round(parsed.maxRiskPerTrade)));
    }
    if (typeof parsed.maxDailyLoss === 'number') {
      if (parsed.maxDailyLoss > HARD_RISK_CEILINGS.MAX_DAILY_LOSS) {
        rejected.push(`Hard ceiling enforced: maxDailyLoss clamped to ₹${HARD_RISK_CEILINGS.MAX_DAILY_LOSS}.`);
      }
      patch.maxDailyLoss = Math.min(HARD_RISK_CEILINGS.MAX_DAILY_LOSS, Math.max(500, Math.round(parsed.maxDailyLoss)));
    }
    if (typeof parsed.maxCapitalPerTrade === 'number') {
      if (parsed.maxCapitalPerTrade > HARD_RISK_CEILINGS.MAX_CAPITAL_PER_TRADE) {
        rejected.push(`Hard ceiling enforced: maxCapitalPerTrade clamped to ₹${HARD_RISK_CEILINGS.MAX_CAPITAL_PER_TRADE}.`);
      }
      patch.maxCapitalPerTrade = Math.min(HARD_RISK_CEILINGS.MAX_CAPITAL_PER_TRADE, Math.max(5000, Math.round(parsed.maxCapitalPerTrade)));
    }
    if (typeof parsed.dailyProfitTarget === 'number') patch.dailyProfitTarget = Math.max(500, Math.round(parsed.dailyProfitTarget));
    if (typeof parsed.consecutiveLossCap === 'number') patch.consecutiveLossCap = Math.min(3, Math.max(1, Math.round(parsed.consecutiveLossCap)));
    if (typeof parsed.minAdx === 'number') patch.minAdx = Math.min(50, Math.max(10, Math.round(parsed.minAdx)));
    if (typeof parsed.minStrategyScore === 'number') patch.minStrategyScore = Math.min(99, Math.max(60, Math.round(parsed.minStrategyScore)));
    if (typeof parsed.maxSpreadPct === 'number') patch.maxSpreadPct = Math.min(1, Math.max(0.05, Number(parsed.maxSpreadPct.toFixed(2))));
    if (typeof parsed.eiaBlackoutEnabled === 'boolean') patch.eiaBlackoutEnabled = parsed.eiaBlackoutEnabled;

    logAiCall('gemini-helium', 'dash_rule_parse', Date.now() - started, true);
    return {
      provider: 'gemini-helium',
      summary: String(parsed.summary || 'Parsed natural-language rule safely.'),
      patch,
      rejectedAttempts: rejected,
      constraintJson: {...patch, sourceText: cleanText},
    };
  } catch (err) {
    console.warn('Gemini Dash AI rule parse error, falling back:', err);
    const res = deterministicParseDashRule(cleanText);
    logAiCall(res.provider, 'dash_rule_parse_fallback', Date.now() - started, true);
    return res;
  }
}

export async function generateOvernightIntelligence(market: MarketOverview, actor: string): Promise<OvernightReport> {
  const started = Date.now();
  const isUnavail = market.feedMode === 'UNAVAILABLE';
  const nifty = market.instruments.NIFTY;
  const spot = nifty.spot ?? 0;

  const baseReport: OvernightReport = {
    id: `ov-${crypto.randomBytes(4).toString('hex')}`,
    sessionDate: new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10),
    gapScenario: isUnavail
      ? 'UNVERIFIED'
      : market.regime === 'TRENDING_BULL'
        ? 'GAP_UP'
        : market.regime === 'TRENDING_BEAR'
          ? 'GAP_DOWN'
          : 'FLAT',
    bias: isUnavail
      ? 'NEUTRAL'
      : market.regime === 'TRENDING_BULL'
        ? 'BULLISH'
        : market.regime === 'TRENDING_BEAR'
          ? 'BEARISH'
          : 'NEUTRAL',
    confidenceScore: isUnavail ? 0 : market.regime === 'CHOPPY_RANGE' ? 42 : 76,
    keySupports: spot ? [Math.round(spot - 120), Math.round(spot - 240)] : [],
    keyResistances: spot ? [Math.round(spot + 120), Math.round(spot + 230)] : [],
    ceTrigger: spot
      ? `Only if 15m ORB High breaks above ${Math.round(spot + 35)}, VWAP holds, and ≥3/4 heavyweights align above 5m VWAP.`
      : 'Disabled while broker feed is UNAVAILABLE.',
    peTrigger: spot
      ? `Only if 15m ORB Low breaks below ${Math.round(spot - 35)} with India VIX calm and Put unwinding confirmed.`
      : 'Disabled while broker feed is UNAVAILABLE.',
    noTradeConditions: [
      'Never auto-enter solely on overnight bias; wait for 09:30–11:00 IST confirmation.',
      'No trade if Level-2 Top-5 option depth is missing or spread > 0.15%.',
      'Skip MCX Crude entries during Wednesday EIA Inventory blackout window.',
    ],
    eventRisks: [
      'US EIA Weekly Crude Inventory Report (Wed 19:45–20:30 IST)',
      'Intraday FII/DII provisional cash flow divergence',
    ],
    missingDataFlags: isUnavail
      ? ['GIFT NIFTY', 'S&P 500 / NASDAQ', 'India VIX', 'FII/DII Flows', 'NSE Live Option Chain']
      : ['FII/DII live provisional flow (external feed not attached)'],
    conflictingDataFlags: market.regime === 'HIGH_VIX_SPIKE'
      ? ['High India VIX vs trend breakout signal — elevated IV crush risk']
      : [],
    summary: isUnavail
      ? 'Overnight intelligence is fail-closed because live market cues and Upstox broker feed are UNAVAILABLE. Switch to Replay Simulator to evaluate a simulated session blueprint.'
      : `Calibrated ${market.regime.replace('_', ' ')} outlook based on simulated global cues (${market.globalCues.map((c) => `${c.label}: ${c.value}`).slice(0, 3).join(', ')}). Await fresh Morning Confirmation at open before running all 15 APEX ULTRA gates.`,
    provider: 'deterministic-fallback',
    badge: market.badge,
    createdAt: Date.now(),
  };

  const client = getGeminiClient();
  if (client && !isUnavail) {
    try {
      const interaction = await client.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'Generate a concise, honest overnight Indian market research summary for NIFTY/BANKNIFTY/SENSEX/MCX Crude strictly from the supplied JSON snapshot. Never claim guaranteed profits or invent missing data.',
        input: JSON.stringify({
          regime: market.regime,
          badge: market.badge,
          vix: market.indiaVix,
          adRatio: market.adRatio,
          globalCues: market.globalCues,
          niftySpot: spot,
        }),
        generation_config: {thinking_level: 'low'},
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: {type: 'string'},
              ceTrigger: {type: 'string'},
              peTrigger: {type: 'string'},
            },
            required: ['summary', 'ceTrigger', 'peTrigger'],
          },
        },
      });
      const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {summary?: string; ceTrigger?: string; peTrigger?: string};
      if (parsed.summary) baseReport.summary = parsed.summary;
      if (parsed.ceTrigger) baseReport.ceTrigger = parsed.ceTrigger;
      if (parsed.peTrigger) baseReport.peTrigger = parsed.peTrigger;
      baseReport.provider = 'gemini-helium';
      logAiCall('gemini-helium', 'overnight_report', Date.now() - started, true);
    } catch {
      logAiCall('deterministic-fallback', 'overnight_report_fallback', Date.now() - started, true);
    }
  } else {
    logAiCall('deterministic-fallback', 'overnight_report', Date.now() - started, true);
  }

  dbRun('INSERT INTO overnight_reports (id, payload_json, created_at) VALUES (?, ?, ?)', [
    baseReport.id,
    JSON.stringify(baseReport),
    baseReport.createdAt,
  ]);

  appendAuditLog({
    category: 'AI',
    severity: 'INFO',
    actor,
    action: 'OVERNIGHT_REPORT_GENERATED',
    details: `Generated ${baseReport.gapScenario} report via ${baseReport.provider} (${baseReport.badge}).`,
  });

  return baseReport;
}
