import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';
import type { AdminPermission, AuthSessionUser } from '../shared/types';

function getOrCreateTokenSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;

  const dataDir = path.resolve(process.cwd(), 'data');
  const secretPath = path.join(dataDir, 'session.secret');
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const existing = fs.readFileSync(secretPath, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    // Fall through and create a secret for this process.
  }

  const generated = crypto.randomBytes(32).toString('hex');
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(secretPath, generated, { encoding: 'utf8', mode: 0o600 });
  } catch {
    // An ephemeral secret is used only when the data directory is unavailable.
  }
  return generated;
}

const TOKEN_SECRET = getOrCreateTokenSecret();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

interface TokenPayload {
  sub: string;
  name: string;
  email: string;
  alias?: string;
  role: 'owner' | 'staff' | 'buyer';
  permissions: AdminPermission[];
  exp: number;
}

export function signAuthToken(user: AuthSessionUser, ttlSeconds = 60 * 60 * 24 * 7): string {
  const payload: TokenPayload = {
    sub: user.id,
    name: user.name,
    email: user.email,
    alias: user.alias,
    role: user.role,
    permissions: user.permissions,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token: string): AuthSessionUser | null {
  try {
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', TOKEN_SECRET)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return {
      id: payload.sub,
      name: payload.name,
      email: payload.email,
      alias: payload.alias,
      role: payload.role,
      permissions: payload.permissions || [],
    };
  } catch {
    return null;
  }
}

export function extractBearerUser(req: Request): AuthSessionUser | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  return verifyAuthToken(token);
}

export interface AuthenticatedRequest extends Request {
  user?: AuthSessionUser;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = extractBearerUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in first.' });
    return;
  }
  req.user = user;
  next();
}

export function requireAdmin(requiredPermission?: AdminPermission) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const user = extractBearerUser(req);
    if (!user || (user.role !== 'owner' && user.role !== 'staff')) {
      res.status(403).json({ error: 'Access denied. Authorized gallery owner or staff only.' });
      return;
    }
    if (
      requiredPermission &&
      user.role !== 'owner' &&
      !user.permissions.includes(requiredPermission)
    ) {
      res.status(403).json({ error: `Permission '${requiredPermission}' is required for this action.` });
      return;
    }
    req.user = user;
    next();
  };
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(options: { windowMs: number; max: number; keyPrefix: string }) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);

    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (bucket.count >= options.max) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
      });
      return;
    }

    bucket.count += 1;
    next();
  };
}

import dns from 'dns';

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'guerrillamail.com',
  'guerrillamail.info',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamailblock.com',
  'sharklasers.com',
  'grr.la',
  'tempmail.com',
  'temp-mail.org',
  'temp-mail.io',
  '10minutemail.com',
  '10minutemail.net',
  'trashmail.com',
  'trashmail.net',
  'throwawaymail.com',
  'fakeinbox.com',
  'dispostable.com',
  'getnada.com',
  'maildrop.cc',
  'mintemail.com',
  'mohmal.com',
  'emailondeck.com',
  'mytemp.email',
  'burnermail.io',
  'mailnesia.com',
  'spamgourmet.com',
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'test.org',
  'fake.com',
  'domain.com',
  'email.com',
  'mail.test',
  'localhost',
]);

export function validateAndNormalizeEmail(
  rawEmail: unknown
): { ok: true; email: string; domain: string } | { ok: false; error: string } {
  if (typeof rawEmail !== 'string') {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  const email = rawEmail.trim().toLowerCase();
  if (!email || email.length > 120) {
    return { ok: false, error: 'Please enter a valid email address (max 120 characters).' };
  }
  const emailRegex = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
  if (!emailRegex.test(email)) {
    return { ok: false, error: 'Invalid email format. Use a real email like name@domain.com.' };
  }
  const [localPart, domain] = email.split('@');
  if (
    !localPart ||
    !domain ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    domain.includes('..')
  ) {
    return { ok: false, error: 'Invalid email address format.' };
  }
  const labels = domain.split('.');
  const tld = labels[labels.length - 1] || '';
  if (tld.length < 2 || /^\d+$/.test(tld) || tld === 'invalid' || tld === 'local' || tld === 'test') {
    return { ok: false, error: 'Please use a real, valid email domain.' };
  }
  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return {
      ok: false,
      error: 'Temporary, disposable, or placeholder email addresses are not allowed.',
    };
  }
  return { ok: true, email, domain };
}

export async function verifyEmailDomainMx(
  domain: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const timeoutMs = 3000;
  const withTimeout = <T>(p: Promise<T>): Promise<T> =>
    Promise.race([
      p,
      new Promise<T>((_, reject) =>
        setTimeout(() => reject(Object.assign(new Error('DNS timeout'), { code: 'ETIMEOUT' })), timeoutMs)
      ),
    ]);

  try {
    const mxRecords = await withTimeout(dns.promises.resolveMx(domain));
    if (Array.isArray(mxRecords) && mxRecords.some((r) => r.exchange && r.exchange.trim() !== '.')) {
      return { ok: true };
    }
    return {
      ok: false,
      error: 'This email domain has no active mail server (MX record). Please use a real email address.',
    };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === 'ENODATA') {
      try {
        const aRecords = await withTimeout(dns.promises.resolve4(domain));
        if (Array.isArray(aRecords) && aRecords.length > 0) return { ok: true };
      } catch {
        // Fall through to invalid domain
      }
      return {
        ok: false,
        error: 'This email domain cannot receive emails. Please use a valid email provider.',
      };
    }
    if (code === 'ENOTFOUND' || code === 'NXDOMAIN' || code === 'EBADNAME') {
      return {
        ok: false,
        error: 'This email domain does not exist. Please check your email address.',
      };
    }
    // Transient network DNS timeout (e.g. offline sandbox) — let SMTP delivery step perform final verification
    return { ok: true };
  }
}

export function validateStrongPassword(
  password: unknown
): { ok: true } | { ok: false; error: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters long.' };
  }
  if (password.length > 128) {
    return { ok: false, error: 'Password is too long (max 128 characters).' };
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      ok: false,
      error: 'Password must include both letters and numbers for account security.',
    };
  }
  return { ok: true };
}

export function hashOtpCode(email: string, code: string): string {
  return crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(`${email.toLowerCase()}:${code.trim()}`)
    .digest('hex');
}

export function verifyOtpCode(email: string, code: string, storedHash: string): boolean {
  const candidate = hashOtpCode(email, code);
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sanitizeImageOrDocUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizeText(value: unknown, maxLen = 2000): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}
