import crypto from 'crypto';
import type {NextFunction, Request, Response} from 'express';
import {appendAuditLog} from './audit.js';
import {dbGet, dbRun} from './db.js';

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_AUTH_ATTEMPTS = 20;

const authAttempts = new Map<string, {count: number; resetAt: number}>();

export interface AuthedRequest extends Request {
  user?: {id: number; email: string; role: string};
  tokenHash?: string;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function hasAdminAccount(): boolean {
  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPasscode.length > 0) return true;
  const row = dbGet<{cnt: number}>('SELECT COUNT(*) as cnt FROM users');
  return (row?.cnt ?? 0) > 0;
}

export function getAuthStatus(): {
  needsSetup: boolean;
  envPasscodeActive: boolean;
} {
  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  const row = dbGet<{cnt: number}>('SELECT COUNT(*) as cnt FROM users');
  return {
    needsSetup: envPasscode.length === 0 && (row?.cnt ?? 0) === 0,
    envPasscodeActive: envPasscode.length > 0,
  };
}

export function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const existing = authAttempts.get(ip);
  if (!existing || now > existing.resetAt) {
    authAttempts.set(ip, {count: 1, resetAt: now + RATE_WINDOW_MS});
    return true;
  }
  existing.count += 1;
  return existing.count <= RATE_MAX_AUTH_ATTEMPTS;
}

function issueSession(userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = Date.now();
  dbRun(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, revoked) VALUES (?, ?, ?, ?, 0)',
    [tokenHash, userId, now, now + SESSION_TTL_MS],
  );
  return token;
}

export function claimFirstAdmin(email: string, password: string): {token: string; user: {id: number; email: string; role: string}} {
  const status = getAuthStatus();
  if (!status.needsSetup) {
    throw new Error('Admin account has already been configured.');
  }
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail.includes('@') || cleanEmail.length < 5) {
    throw new Error('Please provide a valid email address.');
  }
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
  const pwHash = hashPassword(password);
  dbRun('INSERT INTO users (email, password_hash, role, created_at) VALUES (?, ?, ?, ?)', [
    cleanEmail,
    pwHash,
    'ADMIN',
    Date.now(),
  ]);
  const user = dbGet<{id: number; email: string; role: string}>('SELECT id, email, role FROM users WHERE email = ?', [
    cleanEmail,
  ]);
  if (!user) throw new Error('Failed to create admin account.');
  const token = issueSession(user.id);
  appendAuditLog({
    category: 'AUTH',
    severity: 'INFO',
    actor: cleanEmail,
    action: 'ADMIN_ACCOUNT_CLAIMED',
    details: 'First-run admin account created with salted scrypt password hash.',
  });
  return {token, user};
}

export function loginUser(email: string, password: string): {token: string; user: {id: number; email: string; role: string}} {
  const cleanEmail = email.trim().toLowerCase();
  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();

  if (envPasscode.length > 0) {
    const passBuf = Buffer.from(password);
    const envBuf = Buffer.from(envPasscode);
    const ok = passBuf.length === envBuf.length && crypto.timingSafeEqual(passBuf, envBuf);
    if (!ok) {
      appendAuditLog({
        category: 'AUTH',
        severity: 'WARN',
        actor: cleanEmail || 'unknown',
        action: 'LOGIN_FAILED',
        details: 'Invalid passcode against server ADMIN_PASSCODE.',
      });
      throw new Error('Invalid email or password.');
    }
    let user = dbGet<{id: number; email: string; role: string}>('SELECT id, email, role FROM users WHERE email = ?', [
      cleanEmail || 'admin@jarvis-apex.local',
    ]);
    if (!user) {
      const dummyHash = hashPassword(crypto.randomBytes(24).toString('hex'));
      dbRun('INSERT INTO users (email, password_hash, role, created_at) VALUES (?, ?, ?, ?)', [
        cleanEmail || 'admin@jarvis-apex.local',
        dummyHash,
        'ADMIN',
        Date.now(),
      ]);
      user = dbGet<{id: number; email: string; role: string}>('SELECT id, email, role FROM users WHERE email = ?', [
        cleanEmail || 'admin@jarvis-apex.local',
      ]);
    }
    if (!user) throw new Error('Login failed.');
    const token = issueSession(user.id);
    appendAuditLog({
      category: 'AUTH',
      severity: 'INFO',
      actor: user.email,
      action: 'LOGIN_SUCCESS',
      details: 'Authenticated via server ADMIN_PASSCODE.',
    });
    return {token, user};
  }

  const row = dbGet<{id: number; email: string; password_hash: string; role: string}>(
    'SELECT id, email, password_hash, role FROM users WHERE email = ?',
    [cleanEmail],
  );
  if (!row || !verifyPassword(password, row.password_hash)) {
    appendAuditLog({
      category: 'AUTH',
      severity: 'WARN',
      actor: cleanEmail || 'unknown',
      action: 'LOGIN_FAILED',
      details: 'Invalid credentials submitted.',
    });
    throw new Error('Invalid email or password.');
  }

  const token = issueSession(row.id);
  const user = {id: row.id, email: row.email, role: row.role};
  appendAuditLog({
    category: 'AUTH',
    severity: 'INFO',
    actor: user.email,
    action: 'LOGIN_SUCCESS',
    details: 'Issued bearer session token.',
  });
  return {token, user};
}

export function revokeSession(tokenHash: string, actor: string): void {
  dbRun('UPDATE sessions SET revoked = 1 WHERE token_hash = ?', [tokenHash]);
  appendAuditLog({
    category: 'AUTH',
    severity: 'INFO',
    actor,
    action: 'LOGOUT',
    details: 'Session token revoked.',
  });
}

export function verifyTokenString(rawToken: string): {user: {id: number; email: string; role: string}; tokenHash: string} | null {
  if (!rawToken || rawToken.length < 16) return null;
  const tokenHash = hashToken(rawToken);
  const session = dbGet<{user_id: number; expires_at: number; revoked: number}>(
    'SELECT user_id, expires_at, revoked FROM sessions WHERE token_hash = ?',
    [tokenHash],
  );
  if (!session || session.revoked === 1 || session.expires_at < Date.now()) {
    return null;
  }
  const user = dbGet<{id: number; email: string; role: string}>('SELECT id, email, role FROM users WHERE id = ?', [
    session.user_id,
  ]);
  if (!user) return null;
  return {user, tokenHash};
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const rawToken = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const verified = verifyTokenString(rawToken);
  if (!verified) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  req.user = verified.user;
  req.tokenHash = verified.tokenHash;
  next();
}
