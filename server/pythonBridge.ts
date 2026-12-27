import {spawn, type ChildProcess} from 'child_process';
import path from 'path';
import type {MonthlyProfitPrediction} from '../src/types/terminal.js';

const PYTHON_HOST = '127.0.0.1';
const PYTHON_PORT = Number(process.env.PYTHON_BACKEND_PORT || 8001);
const PYTHON_BASE_URL = `http://${PYTHON_HOST}:${PYTHON_PORT}`;
const PYTHON_SCRIPT = path.resolve(process.cwd(), 'python_backend', 'app.py');

let child: ChildProcess | null = null;
let lastStatus: 'RUNNING' | 'UNAVAILABLE' = 'UNAVAILABLE';
let lastVersion: string | null = null;
let shuttingDown = false;
let cleanupRegistered = false;

export function getPythonStatus(): {
  status: 'RUNNING' | 'UNAVAILABLE';
  version: string | null;
  port: number;
} {
  return {
    status: lastStatus,
    version: lastVersion,
    port: PYTHON_PORT,
  };
}

export function stopPythonBackend(): void {
  shuttingDown = true;
  if (child && !child.killed) {
    try {
      child.kill('SIGTERM');
    } catch {
      // ignore exit races
    }
  }
  child = null;
  lastStatus = 'UNAVAILABLE';
}

export function startPythonBackend(): void {
  if (child && !child.killed) return;
  shuttingDown = false;

  if (!cleanupRegistered) {
    cleanupRegistered = true;
    process.on('exit', stopPythonBackend);
    process.on('SIGINT', () => {
      stopPythonBackend();
      process.exit(0);
    });
    process.on('SIGTERM', () => {
      stopPythonBackend();
      process.exit(0);
    });
  }

  try {
    const proc = spawn('python3', [PYTHON_SCRIPT, '--host', PYTHON_HOST, '--port', String(PYTHON_PORT)], {
      env: {
        ...process.env,
        JARVIS_DB_PATH: path.resolve(process.cwd(), 'data', 'jarvis_apex.sqlite'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child = proc;

    proc.stdout?.on('data', (buf: Buffer) => {
      const msg = buf.toString('utf8').trim();
      if (msg) console.log(`[python] ${msg}`);
    });
    proc.stderr?.on('data', (buf: Buffer) => {
      const msg = buf.toString('utf8').trim();
      if (msg) console.warn(`[python] ${msg}`);
    });
    proc.on('exit', (code) => {
      child = null;
      lastStatus = 'UNAVAILABLE';
      if (!shuttingDown) {
        console.warn(`[python] backend exited with code ${code}`);
      }
    });

    // Probe health once startup settles
    setTimeout(() => {
      void probePythonHealth();
    }, 450);
  } catch (err) {
    console.warn('[python] Failed to start Python backend:', err);
    lastStatus = 'UNAVAILABLE';
  }
}

export async function probePythonHealth(): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(`${PYTHON_BASE_URL}/py/health`, {
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) {
      lastStatus = 'UNAVAILABLE';
      return null;
    }
    const json = (await res.json()) as Record<string, unknown>;
    lastStatus = 'RUNNING';
    if (typeof json.pythonVersion === 'string') lastVersion = json.pythonVersion;
    return json;
  } catch {
    lastStatus = 'UNAVAILABLE';
    return null;
  }
}

export async function fetchPythonJson<T>(
  pyPath: string,
  options?: {method?: 'GET' | 'POST'; body?: unknown; timeoutMs?: number},
): Promise<T> {
  const res = await fetch(`${PYTHON_BASE_URL}${pyPath}`, {
    method: options?.method ?? 'GET',
    headers: options?.body !== undefined ? {'Content-Type': 'application/json'} : undefined,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(options?.timeoutMs ?? 4500),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Python backend HTTP ${res.status}: ${text}`);
  }
  lastStatus = 'RUNNING';
  return JSON.parse(text) as T;
}

export async function requestPythonMonthlyPrediction(
  badge: string,
): Promise<MonthlyProfitPrediction | null> {
  try {
    const pred = await fetchPythonJson<MonthlyProfitPrediction>('/py/swing/predict', {
      method: 'POST',
      body: {badge},
      timeoutMs: 3500,
    });
    return pred;
  } catch {
    return null;
  }
}
