import fs from 'fs';
import path from 'path';
import initSqlJs, {type Database, type SqlValue} from 'sql.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'jarvis_apex.sqlite');

let dbInstance: Database | null = null;
let persistTimer: NodeJS.Timeout | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
}

export function getIstDateString(): string {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

export function persistDbNow(): void {
  if (!dbInstance) return;
  ensureDataDir();
  const bytes = dbInstance.export();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, Buffer.from(bytes));
  fs.renameSync(tmpPath, DB_PATH);
}

export function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      persistDbNow();
    } catch (err) {
      console.error('Failed to persist SQLite database:', err);
    }
  }, 120);
}

export function dbRun(sql: string, params: SqlValue[] = []): void {
  if (!dbInstance) throw new Error('Database not initialized');
  dbInstance.run(sql, params);
  schedulePersist();
}

export function dbAll<T = Record<string, SqlValue>>(sql: string, params: SqlValue[] = []): T[] {
  if (!dbInstance) throw new Error('Database not initialized');
  const stmt = dbInstance.prepare(sql);
  stmt.bind(params);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return rows;
}

export function dbGet<T = Record<string, SqlValue>>(sql: string, params: SqlValue[] = []): T | null {
  const rows = dbAll<T>(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export async function initDatabase(): Promise<Database> {
  if (dbInstance) return dbInstance;
  ensureDataDir();
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const fileBuf = fs.readFileSync(DB_PATH);
    dbInstance = new SQL.Database(fileBuf);
  } else {
    dbInstance = new SQL.Database();
  }

  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'ADMIN',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS account_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      starting_capital REAL NOT NULL,
      available_balance REAL NOT NULL,
      realized_daily_pnl REAL NOT NULL,
      cumulative_pnl REAL NOT NULL,
      trades_today INTEGER NOT NULL,
      consecutive_losses INTEGER NOT NULL,
      daily_profit_lock INTEGER NOT NULL,
      daily_loss_lock INTEGER NOT NULL,
      kill_switch INTEGER NOT NULL,
      crude_winning_trades_today INTEGER NOT NULL,
      trading_date_ist TEXT NOT NULL,
      equity_curve_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS risk_rules (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      config_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS proposals (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT UNIQUE NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT UNIQUE NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS positions (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL,
      opened_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS overnight_reports (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS morning_accuracy_log (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS model_registry (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      role TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS backtest_runs (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS eia_blackouts (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT NOT NULL,
      category TEXT NOT NULL,
      severity TEXT NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT NOT NULL,
      prev_hash TEXT NOT NULL,
      row_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_call_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at INTEGER NOT NULL,
      provider TEXT NOT NULL,
      prompt_version TEXT NOT NULL,
      task TEXT NOT NULL,
      latency_ms INTEGER NOT NULL,
      validated INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS signal_messages (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_indicators (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS swing_signals (
      id TEXT PRIMARY KEY,
      symbol TEXT NOT NULL,
      status TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS monthly_predictions (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);

  // Seed one editable custom indicator so users see it immediately on TradingView chart
  const existingCustomInd = dbGet('SELECT id FROM custom_indicators LIMIT 1');
  if (!existingCustomInd) {
    const seedInd = {
      id: 'ind-apex-fast-ema',
      name: 'My Fast Trigger EMA',
      formula: 'EMA',
      period: 12,
      multiplier: 1,
      color: '#E879F9',
      lineStyle: 'solid',
      enabled: true,
      signalRule: 'CROSS_ABOVE_PRICE',
      createdAt: Date.now(),
    };
    dbInstance.run(
      'INSERT INTO custom_indicators (id, payload_json, created_at) VALUES (?, ?, ?)',
      [seedInd.id, JSON.stringify(seedInd), seedInd.createdAt],
    );
  }

  // Seed default account state if empty
  const existingAccount = dbGet('SELECT id FROM account_state WHERE id = 1');
  if (!existingAccount) {
    const today = getIstDateString();
    const initialCurve = [{time: '09:15', equity: 100000, pnl: 0}];
    dbInstance.run(
      `INSERT INTO account_state (
        id, starting_capital, available_balance, realized_daily_pnl, cumulative_pnl,
        trades_today, consecutive_losses, daily_profit_lock, daily_loss_lock,
        kill_switch, crude_winning_trades_today, trading_date_ist, equity_curve_json
      ) VALUES (1, 100000, 100000, 0, 0, 0, 0, 0, 0, 0, 0, ?, ?)`,
      [today, JSON.stringify(initialCurve)],
    );
  }

  // Seed default risk rules if empty
  const existingRules = dbGet('SELECT id FROM risk_rules WHERE id = 1');
  if (!existingRules) {
    const defaultRules = {
      maxTradesPerDay: 3,
      maxRiskPerTrade: 500,
      maxDailyLoss: 2200,
      maxOpenPositions: 2,
      maxCapitalPerTrade: 25000,
      dailyProfitTarget: 1500,
      dailyStretchTarget: 3000,
      consecutiveLossCap: 2,
      minStrategyScore: 88,
      minProbability: 70,
      minAdx: 22,
      rsiBullMin: 55,
      rsiBullMax: 68,
      rsiBearMin: 32,
      rsiBearMax: 45,
      pcrBullMin: 1.05,
      pcrBullMax: 1.45,
      pcrBearMin: 0.60,
      pcrBearMax: 0.90,
      maxSpreadPct: 0.15,
      depthImbalanceRatio: 1.3,
      proposalTtlSeconds: 60,
      fibWindowSeconds: 20,
      slippageBps: 6,
      eiaBlackoutEnabled: true,
      crudeMaxWinningTradesPerSession: 1,
      customRules: [],
    };
    dbInstance.run('INSERT INTO risk_rules (id, config_json, updated_at) VALUES (1, ?, ?)', [
      JSON.stringify(defaultRules),
      Date.now(),
    ]);
  }

  // Seed default EIA blackout windows
  const existingEia = dbGet('SELECT id FROM eia_blackouts LIMIT 1');
  if (!existingEia) {
    const defaults = [
      {
        id: 'eia-wed-weekly',
        title: 'US EIA Weekly Crude Oil Inventory Report',
        dayLabel: 'Every Wednesday (IST)',
        startIst: '19:45',
        endIst: '20:30',
        enabled: true,
      },
      {
        id: 'opec-meeting',
        title: 'OPEC+ Ministerial Output Announcement',
        dayLabel: 'Scheduled Event Day',
        startIst: '18:00',
        endIst: '21:00',
        enabled: true,
      },
      {
        id: 'mcx-close-buffer',
        title: 'MCX Pre-Close Liquidity Buffer',
        dayLabel: 'Daily (IST)',
        startIst: '22:30',
        endIst: '23:30',
        enabled: true,
      },
    ];
    for (const w of defaults) {
      dbInstance.run('INSERT INTO eia_blackouts (id, payload_json) VALUES (?, ?)', [w.id, JSON.stringify(w)]);
    }
  }

  // Seed default Champion / Challenger / Shadow models
  const existingModels = dbGet('SELECT id FROM model_registry LIMIT 1');
  if (!existingModels) {
    const now = Date.now();
    const models = [
      {
        id: 'mdl-apex-champ-v1',
        name: 'APEX-Calibrated-GBDT v1.4',
        role: 'CHAMPION',
        regimeFocus: 'All Regimes (Intraday)',
        sampleTrades: 184,
        expectancy: 318.4,
        profitFactor: 1.84,
        maxDrawdown: 3420,
        brierScore: 0.168,
        winRatePct: 54.9,
        driftAlert: false,
        statusNote: 'Active baseline promoted after 4-week walk-forward validation.',
        updatedAt: now - 86400000 * 3,
      },
      {
        id: 'mdl-apex-chal-v2',
        name: 'APEX-RegimeAware-Logit v2.1',
        role: 'CHALLENGER',
        regimeFocus: 'Trending Bull & Bear',
        sampleTrades: 92,
        expectancy: 364.2,
        profitFactor: 2.02,
        maxDrawdown: 2890,
        brierScore: 0.154,
        winRatePct: 56.5,
        driftAlert: false,
        statusNote: 'Outperforming on Expectancy (+14.4%) and Calibration; awaiting min 120 OOS samples.',
        updatedAt: now - 3600000 * 12,
      },
      {
        id: 'mdl-apex-shadow-crude',
        name: 'MCX-Evening-VolFilter v1.0',
        role: 'SHADOW',
        regimeFocus: 'MCX Crude Evening Session',
        sampleTrades: 41,
        expectancy: 210.5,
        profitFactor: 1.48,
        maxDrawdown: 1980,
        brierScore: 0.194,
        winRatePct: 48.8,
        driftAlert: true,
        statusNote: 'Drift warning: elevated spread sensitivity during EIA event weeks.',
        updatedAt: now - 3600000 * 4,
      },
    ];
    for (const m of models) {
      dbInstance.run('INSERT INTO model_registry (id, payload_json, role, updated_at) VALUES (?, ?, ?, ?)', [
        m.id,
        JSON.stringify(m),
        m.role,
        m.updatedAt,
      ]);
    }
  }

  // Seed default morning accuracy logs if empty
  const existingMorning = dbGet('SELECT id FROM morning_accuracy_log LIMIT 1');
  if (!existingMorning) {
    const logs = [
      {
        id: 'morn-prev-1',
        date: 'Session T-2',
        predictedScenario: 'GAP_UP (+0.45%): Bias bullish if 15m ORB holds above VWAP',
        actualOpening: 'Opened +0.38%, held ORB high for 42 mins',
        orbConfirmed: true,
        vwapAligned: true,
        emaAligned: true,
        vixOk: true,
        optionLiquidityOk: true,
        outcomeMatch: 'MATCH',
        notes: 'Valid CE setup aligned with HDFCBANK/ICICIBANK above 5m VWAP.',
        createdAt: Date.now() - 86400000 * 2,
      },
      {
        id: 'morn-prev-2',
        date: 'Session T-1',
        predictedScenario: 'FLAT: Neutral range unless ADX expands above 22',
        actualOpening: 'Opened +0.08%, choppy inside 15m ORB range',
        orbConfirmed: false,
        vwapAligned: false,
        emaAligned: false,
        vixOk: true,
        optionLiquidityOk: true,
        outcomeMatch: 'MATCH',
        notes: 'Engine stayed NO TRADE all morning — avoided whipsaw.',
        createdAt: Date.now() - 86400000,
      },
    ];
    for (const l of logs) {
      dbInstance.run('INSERT INTO morning_accuracy_log (id, payload_json, created_at) VALUES (?, ?, ?)', [
        l.id,
        JSON.stringify(l),
        l.createdAt,
      ]);
    }
  }

  persistDbNow();
  return dbInstance;
}

export function createDatabaseBackup(): {backupFile: string; sizeBytes: number} {
  persistDbNow();
  const backupDir = path.resolve(process.cwd(), 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, {recursive: true});
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = `jarvis_apex_${stamp}.sqlite`;
  const targetPath = path.resolve(backupDir, backupFile);
  if (!targetPath.startsWith(backupDir + path.sep)) {
    throw new Error('Invalid backup target path');
  }
  fs.copyFileSync(DB_PATH, targetPath);
  const stat = fs.statSync(targetPath);
  return {backupFile, sizeBytes: stat.size};
}
